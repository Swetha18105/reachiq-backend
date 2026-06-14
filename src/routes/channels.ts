import { Router } from "express";
import { db } from "../db";
import { campaignsTable, campaignLogsTable } from "../db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

router.post("/callback", async (req, res) => {
  try {
    const { campaignId, results } = req.body;
    if (!campaignId || !Array.isArray(results)) {
      res.status(400).json({ error: "campaignId and results[] are required" });
      return;
    }

    const [campaign] = await db.select().from(campaignsTable).where(eq(campaignsTable.id, campaignId));
    if (!campaign) { res.status(404).json({ error: "Campaign not found" }); return; }

    if (results.length > 0) {
      await db.insert(campaignLogsTable).values(results.map((r: { customerId: number; status: string }) => ({ campaignId, customerId: r.customerId, status: r.status, channel: campaign.channel })));
    }

    const allLogs = await db.select().from(campaignLogsTable).where(eq(campaignLogsTable.campaignId, campaignId));
    const counts = allLogs.reduce((acc, l) => { acc[l.status] = (acc[l.status] ?? 0) + 1; return acc; }, {} as Record<string, number>);
    const delivered = (counts.delivered ?? 0) + (counts.opened ?? 0) + (counts.read ?? 0) + (counts.clicked ?? 0);

    await db.update(campaignsTable).set({
      sentCount: allLogs.length,
      deliveredCount: delivered,
      failedCount: counts.failed ?? 0,
      openedCount: counts.opened ?? 0,
      readCount: counts.read ?? 0,
      clickedCount: counts.clicked ?? 0,
    }).where(eq(campaignsTable.id, campaignId));

    res.json({ success: true, processed: results.length });
  } catch (err) {
    logger.error({ err }, "channelCallback failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
