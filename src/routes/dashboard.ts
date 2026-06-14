import { Router } from "express";
import { db } from "../db";
import { customersTable, ordersTable, campaignsTable } from "../db/schema";
import { desc, count, sum } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

router.get("/stats", async (req, res) => {
  try {
    const [[custRow], [orderRow], [campRow], [msgRow]] = await Promise.all([
      db.select({ count: count() }).from(customersTable),
      db.select({ count: count(), revenue: sum(ordersTable.orderValue) }).from(ordersTable),
      db.select({ count: count() }).from(campaignsTable),
      db.select({ sent: sum(campaignsTable.sentCount), delivered: sum(campaignsTable.deliveredCount), opened: sum(campaignsTable.openedCount), clicked: sum(campaignsTable.clickedCount) }).from(campaignsTable),
    ]);

    const sent = Number(msgRow.sent ?? 0);
    const clicked = Number(msgRow.clicked ?? 0);

    res.json({
      totalCustomers: Number(custRow.count),
      totalOrders: Number(orderRow.count),
      totalCampaigns: Number(campRow.count),
      messagesSent: sent,
      messagesDelivered: Number(msgRow.delivered ?? 0),
      messagesOpened: Number(msgRow.opened ?? 0),
      messagesClicked: clicked,
      conversionRate: sent > 0 ? Math.round((clicked / sent) * 100 * 10) / 10 : 0,
      totalRevenue: parseFloat(String(orderRow.revenue ?? "0")),
    });
  } catch (err) {
    logger.error({ err }, "getDashboardStats failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/recent-activity", async (req, res) => {
  try {
    const [recentCampaigns, recentCustomers, recentOrders] = await Promise.all([
      db.select().from(campaignsTable).orderBy(desc(campaignsTable.createdAt)).limit(3),
      db.select().from(customersTable).orderBy(desc(customersTable.createdAt)).limit(3),
      db.select().from(ordersTable).orderBy(desc(ordersTable.createdAt)).limit(3),
    ]);

    const activity = [
      ...recentCampaigns.map((c, i) => ({ id: i + 1, type: "campaign", title: `Campaign: ${c.name}`, description: `${c.channel} campaign — status: ${c.status}`, timestamp: c.createdAt?.toISOString() ?? new Date().toISOString() })),
      ...recentCustomers.map((c, i) => ({ id: 100 + i, type: "customer", title: `New Customer: ${c.name}`, description: `${c.city} — ${c.email}`, timestamp: c.createdAt?.toISOString() ?? new Date().toISOString() })),
      ...recentOrders.map((o, i) => ({ id: 200 + i, type: "order", title: `Order: ${o.productName}`, description: `Value: ₹${parseFloat(o.orderValue ?? "0").toLocaleString("en-IN")}`, timestamp: o.createdAt?.toISOString() ?? new Date().toISOString() })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 10);

    res.json(activity);
  } catch (err) {
    logger.error({ err }, "getRecentActivity failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
