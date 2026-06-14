import { Router } from "express";
import { db } from "../db";
import { campaignsTable, campaignLogsTable, segmentsTable, customersTable } from "../db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";
import Groq from "groq-sdk";

const router = Router();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const DELIVERY_STATUSES = ["delivered", "delivered", "delivered", "opened", "read", "clicked", "failed"] as const;
type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
function randomStatus(): DeliveryStatus {
  return DELIVERY_STATUSES[Math.floor(Math.random() * DELIVERY_STATUSES.length)];
}

router.get("/", async (req, res) => {
  try {
    const campaigns = await db.select().from(campaignsTable).orderBy(desc(campaignsTable.createdAt));
    const segments = await db.select().from(segmentsTable);
    const segmentMap = new Map(segments.map((s) => [s.id, s.name]));
    res.json(campaigns.map((c) => ({ ...c, segmentName: c.segmentId ? (segmentMap.get(c.segmentId) ?? null) : null })));
  } catch (err) {
    logger.error({ err }, "listCampaigns failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, objective, channel, message, segmentId } = req.body;
    if (!name || !objective || !channel || !message) {
      res.status(400).json({ error: "name, objective, channel, message are required" });
      return;
    }
    const [campaign] = await db.insert(campaignsTable).values({ name, objective, channel, message, segmentId: segmentId ?? null, status: "draft" }).returning();
    res.status(201).json({ ...campaign, segmentName: null });
  } catch (err) {
    logger.error({ err }, "createCampaign failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/ai/generate-message", async (req, res) => {
  try {
    const { objective, channel, segmentDescription } = req.body;
    if (!objective || !channel) { res.status(400).json({ error: "objective and channel are required" }); return; }

    const completion = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: `You are an expert marketing copywriter for Indian brands. Generate personalized, engaging marketing messages for ${channel} campaigns. Keep messages concise and action-oriented. Include a clear CTA. Respond with JSON: { "message": "main message with {name} placeholder", "suggestions": ["alt 1", "alt 2"] }. No markdown.` },
        { role: "user", content: `Campaign objective: ${objective}\nChannel: ${channel}\nTarget audience: ${segmentDescription ?? "general customers"}` },
      ],
      temperature: 0.7,
      max_tokens: 600,
    });

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(completion.choices[0]?.message?.content ?? "{}");
    } catch {
      parsed = { message: completion.choices[0]?.message?.content ?? "", suggestions: [] };
    }

    res.json({ message: parsed.message ?? "", suggestions: parsed.suggestions ?? [] });
  } catch (err) {
    logger.error({ err }, "aiGenerateMessage failed");
    res.status(500).json({ error: "AI message generation failed" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [campaign] = await db.select().from(campaignsTable).where(eq(campaignsTable.id, id));
    if (!campaign) { res.status(404).json({ error: "Not found" }); return; }

    const logs = await db
      .select({ id: campaignLogsTable.id, campaignId: campaignLogsTable.campaignId, customerId: campaignLogsTable.customerId, customerName: customersTable.name, status: campaignLogsTable.status, channel: campaignLogsTable.channel, timestamp: campaignLogsTable.timestamp })
      .from(campaignLogsTable)
      .leftJoin(customersTable, eq(campaignLogsTable.customerId, customersTable.id))
      .where(eq(campaignLogsTable.campaignId, id))
      .orderBy(desc(campaignLogsTable.timestamp))
      .limit(100);

    const [seg] = campaign.segmentId ? await db.select().from(segmentsTable).where(eq(segmentsTable.id, campaign.segmentId)) : [null];

    res.json({
      ...campaign,
      segmentName: seg?.name ?? null,
      logs: logs.map((l) => ({ ...l, customerName: l.customerName ?? "Unknown", timestamp: l.timestamp?.toISOString() ?? new Date().toISOString() })),
    });
  } catch (err) {
    logger.error({ err }, "getCampaign failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(campaignLogsTable).where(eq(campaignLogsTable.campaignId, id));
    await db.delete(campaignsTable).where(eq(campaignsTable.id, id));
    res.status(204).send();
  } catch (err) {
    logger.error({ err }, "deleteCampaign failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/:id/send", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [campaign] = await db.select().from(campaignsTable).where(eq(campaignsTable.id, id));
    if (!campaign) { res.status(404).json({ error: "Not found" }); return; }

    const customers = await db.select().from(customersTable).limit(50);
    const results: { customerId: number; status: DeliveryStatus }[] = customers.map((c) => ({ customerId: c.id, status: randomStatus() }));

    if (results.length > 0) {
      await db.insert(campaignLogsTable).values(results.map((r) => ({ campaignId: id, customerId: r.customerId, status: r.status, channel: campaign.channel })));
    }

    const counts = results.reduce((acc, r) => { acc[r.status] = (acc[r.status] ?? 0) + 1; return acc; }, {} as Record<string, number>);
    await db.update(campaignsTable).set({
      status: "completed",
      sentCount: results.length,
      deliveredCount: (counts.delivered ?? 0) + (counts.opened ?? 0) + (counts.read ?? 0) + (counts.clicked ?? 0),
      failedCount: counts.failed ?? 0,
      openedCount: counts.opened ?? 0,
      readCount: counts.read ?? 0,
      clickedCount: counts.clicked ?? 0,
    }).where(eq(campaignsTable.id, id));

    res.json({ success: true, message: `Campaign sent to ${results.length} customers`, totalSent: results.length });
  } catch (err) {
    logger.error({ err }, "sendCampaign failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id/logs", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const logs = await db
      .select({ id: campaignLogsTable.id, campaignId: campaignLogsTable.campaignId, customerId: campaignLogsTable.customerId, customerName: customersTable.name, status: campaignLogsTable.status, channel: campaignLogsTable.channel, timestamp: campaignLogsTable.timestamp })
      .from(campaignLogsTable)
      .leftJoin(customersTable, eq(campaignLogsTable.customerId, customersTable.id))
      .where(eq(campaignLogsTable.campaignId, id))
      .orderBy(desc(campaignLogsTable.timestamp));
    res.json(logs.map((l) => ({ ...l, customerName: l.customerName ?? "Unknown", timestamp: l.timestamp?.toISOString() ?? new Date().toISOString() })));
  } catch (err) {
    logger.error({ err }, "getCampaignLogs failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
