import { Router } from "express";
import { db } from "../db";
import { customersTable } from "../db/schema";
import { eq, ilike, or, desc, count, avg } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const search = req.query.search as string | undefined;
    const page = Math.max(1, parseInt((req.query.page as string) || "1"));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "20")));
    const offset = (page - 1) * limit;

    let query = db.select().from(customersTable);
    let countQuery = db.select({ count: count() }).from(customersTable);

    if (search) {
      const condition = or(
        ilike(customersTable.name, `%${search}%`),
        ilike(customersTable.email, `%${search}%`),
        ilike(customersTable.city, `%${search}%`)
      );
      query = query.where(condition) as typeof query;
      countQuery = countQuery.where(condition) as typeof countQuery;
    }

    const [customers, [{ count: total }]] = await Promise.all([
      query.orderBy(desc(customersTable.createdAt)).limit(limit).offset(offset),
      countQuery,
    ]);

    res.json({
      customers: customers.map((c) => ({ ...c, totalSpend: parseFloat(c.totalSpend ?? "0") })),
      total: Number(total),
      page,
      limit,
    });
  } catch (err) {
    logger.error({ err }, "listCustomers failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, email, phone, city, totalSpend, lastPurchaseDate } = req.body;
    if (!name || !email || !phone || !city) {
      res.status(400).json({ error: "name, email, phone, city are required" });
      return;
    }
    const [customer] = await db
      .insert(customersTable)
      .values({ name, email, phone, city, totalSpend: String(totalSpend ?? 0), lastPurchaseDate: lastPurchaseDate ?? null })
      .returning();
    res.status(201).json({ ...customer, totalSpend: parseFloat(customer.totalSpend ?? "0") });
  } catch (err) {
    logger.error({ err }, "createCustomer failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/stats/summary", async (req, res) => {
  try {
    const [totalRow] = await db.select({ count: count() }).from(customersTable);
    const [avgRow] = await db.select({ avg: avg(customersTable.totalSpend) }).from(customersTable);
    const topSpenders = await db.select().from(customersTable).orderBy(desc(customersTable.totalSpend)).limit(5);
    const cityRows = await db
      .select({ city: customersTable.city, count: count() })
      .from(customersTable)
      .groupBy(customersTable.city)
      .orderBy(desc(count()))
      .limit(10);

    res.json({
      total: Number(totalRow.count),
      avgSpend: parseFloat(avgRow.avg ?? "0"),
      topSpenders: topSpenders.map((c) => ({ ...c, totalSpend: parseFloat(c.totalSpend ?? "0") })),
      citiesBreakdown: cityRows.map((r) => ({ city: r.city, count: Number(r.count) })),
    });
  } catch (err) {
    logger.error({ err }, "getCustomerStats failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, id));
    if (!customer) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...customer, totalSpend: parseFloat(customer.totalSpend ?? "0") });
  } catch (err) {
    logger.error({ err }, "getCustomer failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { name, email, phone, city, totalSpend, lastPurchaseDate } = req.body;
    const updates: Record<string, unknown> = {};
    if (name !== undefined) updates.name = name;
    if (email !== undefined) updates.email = email;
    if (phone !== undefined) updates.phone = phone;
    if (city !== undefined) updates.city = city;
    if (totalSpend !== undefined) updates.totalSpend = String(totalSpend);
    if (lastPurchaseDate !== undefined) updates.lastPurchaseDate = lastPurchaseDate;

    const [updated] = await db.update(customersTable).set(updates).where(eq(customersTable.id, id)).returning();
    if (!updated) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...updated, totalSpend: parseFloat(updated.totalSpend ?? "0") });
  } catch (err) {
    logger.error({ err }, "updateCustomer failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(customersTable).where(eq(customersTable.id, id));
    res.status(204).send();
  } catch (err) {
    logger.error({ err }, "deleteCustomer failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
