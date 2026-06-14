import { Router } from "express";
import { db } from "../db";
import { campaignsTable } from "../db/schema";
import { desc, sum } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

router.get("/overview", async (req, res) => {
  try {
    const [totals] = await db.select({
      totalSent: sum(campaignsTable.sentCount),
      totalDelivered: sum(campaignsTable.deliveredCount),
      totalFailed: sum(campaignsTable.failedCount),
      totalOpened: sum(campaignsTable.openedCount),
      totalRead: sum(campaignsTable.readCount),
      totalClicked: sum(campaignsTable.clickedCount),
    }).from(campaignsTable);

    const sent = Number(totals.totalSent ?? 0);
    const delivered = Number(totals.totalDelivered ?? 0);
    const opened = Number(totals.totalOpened ?? 0);
    const clicked = Number(totals.totalClicked ?? 0);

    res.json({
      totalSent: sent,
      totalDelivered: delivered,
      totalFailed: Number(totals.totalFailed ?? 0),
      totalOpened: opened,
      totalRead: Number(totals.totalRead ?? 0),
      totalClicked: clicked,
      overallConversionRate: sent > 0 ? Math.round((clicked / sent) * 100 * 10) / 10 : 0,
      deliveryRate: sent > 0 ? Math.round((delivered / sent) * 100 * 10) / 10 : 0,
      openRate: delivered > 0 ? Math.round((opened / delivered) * 100 * 10) / 10 : 0,
      clickRate: opened > 0 ? Math.round((clicked / opened) * 100 * 10) / 10 : 0,
    });
  } catch (err) {
    logger.error({ err }, "getAnalyticsOverview failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/campaigns", async (req, res) => {
  try {
    const campaigns = await db.select().from(campaignsTable).orderBy(desc(campaignsTable.createdAt));
    res.json(campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      channel: c.channel,
      sentCount: c.sentCount,
      deliveredCount: c.deliveredCount,
      openedCount: c.openedCount,
      clickedCount: c.clickedCount,
      conversionRate: c.sentCount > 0 ? Math.round((c.clickedCount / c.sentCount) * 100 * 10) / 10 : 0,
      createdAt: c.createdAt?.toISOString() ?? new Date().toISOString(),
    })));
  } catch (err) {
    logger.error({ err }, "getCampaignAnalytics failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/channels", async (req, res) => {
  try {
    const rows = await db.select({
      channel: campaignsTable.channel,
      totalSent: sum(campaignsTable.sentCount),
      totalDelivered: sum(campaignsTable.deliveredCount),
      totalOpened: sum(campaignsTable.openedCount),
      totalClicked: sum(campaignsTable.clickedCount),
    }).from(campaignsTable).groupBy(campaignsTable.channel);

    res.json(rows.map((r) => {
      const sent = Number(r.totalSent ?? 0);
      const clicked = Number(r.totalClicked ?? 0);
      return {
        channel: r.channel,
        totalSent: sent,
        totalDelivered: Number(r.totalDelivered ?? 0),
        totalOpened: Number(r.totalOpened ?? 0),
        totalClicked: clicked,
        conversionRate: sent > 0 ? Math.round((clicked / sent) * 100 * 10) / 10 : 0,
      };
    }));
  } catch (err) {
    logger.error({ err }, "getChannelAnalytics failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
