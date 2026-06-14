import { Router } from "express";
import { db } from "../db";
import { ordersTable, customersTable } from "../db/schema";
import { eq, desc, count, avg, sum, sql } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const customerId = req.query.customerId ? parseInt(req.query.customerId as string) : undefined;
    const page = Math.max(1, parseInt((req.query.page as string) || "1"));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "20")));
    const offset = (page - 1) * limit;

    const baseQuery = db
      .select({
        id: ordersTable.id,
        customerId: ordersTable.customerId,
        customerName: customersTable.name,
        productName: ordersTable.productName,
        orderValue: ordersTable.orderValue,
        orderDate: ordersTable.orderDate,
        createdAt: ordersTable.createdAt,
      })
      .from(ordersTable)
      .leftJoin(customersTable, eq(ordersTable.customerId, customersTable.id));

    const query = customerId ? baseQuery.where(eq(ordersTable.customerId, customerId)) : baseQuery;
    const countBase = db.select({ count: count() }).from(ordersTable);
    const countQ = customerId ? countBase.where(eq(ordersTable.customerId, customerId)) : countBase;

    const [orders, [{ count: total }]] = await Promise.all([
      (query as typeof baseQuery).orderBy(desc(ordersTable.orderDate)).limit(limit).offset(offset),
      countQ,
    ]);

    res.json({
      orders: orders.map((o) => ({ ...o, customerName: o.customerName ?? "Unknown", orderValue: parseFloat(o.orderValue ?? "0") })),
      total: Number(total),
      page,
      limit,
    });
  } catch (err) {
    logger.error({ err }, "listOrders failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { customerId, productName, orderValue, orderDate } = req.body;
    if (!customerId || !productName || !orderValue || !orderDate) {
      res.status(400).json({ error: "customerId, productName, orderValue, orderDate are required" });
      return;
    }
    const [order] = await db.insert(ordersTable).values({ customerId, productName, orderValue: String(orderValue), orderDate }).returning();

    await db.execute(
      sql`UPDATE customers SET total_spend = (SELECT COALESCE(SUM(order_value),0) FROM orders WHERE customer_id = ${customerId}), last_purchase_date = (SELECT MAX(order_date) FROM orders WHERE customer_id = ${customerId}) WHERE id = ${customerId}`
    );

    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, customerId));
    res.status(201).json({ ...order, customerName: customer?.name ?? "Unknown", orderValue: parseFloat(order.orderValue ?? "0") });
  } catch (err) {
    logger.error({ err }, "createOrder failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/stats/summary", async (req, res) => {
  try {
    const [totalRow] = await db.select({ count: count(), total: sum(ordersTable.orderValue), avg: avg(ordersTable.orderValue) }).from(ordersTable);
    const recentOrders = await db
      .select({ id: ordersTable.id, customerId: ordersTable.customerId, customerName: customersTable.name, productName: ordersTable.productName, orderValue: ordersTable.orderValue, orderDate: ordersTable.orderDate, createdAt: ordersTable.createdAt })
      .from(ordersTable)
      .leftJoin(customersTable, eq(ordersTable.customerId, customersTable.id))
      .orderBy(desc(ordersTable.orderDate))
      .limit(5);

    res.json({
      total: Number(totalRow.count),
      totalRevenue: parseFloat(totalRow.total ?? "0"),
      avgOrderValue: parseFloat(totalRow.avg ?? "0"),
      recentOrders: recentOrders.map((o) => ({ ...o, customerName: o.customerName ?? "Unknown", orderValue: parseFloat(o.orderValue ?? "0") })),
    });
  } catch (err) {
    logger.error({ err }, "getOrderStats failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [order] = await db
      .select({ id: ordersTable.id, customerId: ordersTable.customerId, customerName: customersTable.name, productName: ordersTable.productName, orderValue: ordersTable.orderValue, orderDate: ordersTable.orderDate, createdAt: ordersTable.createdAt })
      .from(ordersTable)
      .leftJoin(customersTable, eq(ordersTable.customerId, customersTable.id))
      .where(eq(ordersTable.id, id));
    if (!order) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...order, customerName: order.customerName ?? "Unknown", orderValue: parseFloat(order.orderValue ?? "0") });
  } catch (err) {
    logger.error({ err }, "getOrder failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
