import { Router } from "express";
import { db } from "../db";
import { segmentsTable, customersTable } from "../db/schema";
import { eq, desc, gte, lte, sql } from "drizzle-orm";
import { logger } from "../lib/logger";
import Groq from "groq-sdk";

const router = Router();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

router.get("/", async (req, res) => {
  try {
    const segments = await db.select().from(segmentsTable).orderBy(desc(segmentsTable.createdAt));
    res.json(segments.map((s) => ({ ...s, criteria: s.criteria ?? {} })));
  } catch (err) {
    logger.error({ err }, "listSegments failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, description, criteria } = req.body;
    if (!name) { res.status(400).json({ error: "name is required" }); return; }
    const customers = await applySegmentCriteria(criteria ?? {});
    const [segment] = await db.insert(segmentsTable).values({ name, description: description ?? "", criteria: criteria ?? {}, customerCount: customers.length }).returning();
    res.status(201).json({ ...segment, criteria: segment.criteria ?? {} });
  } catch (err) {
    logger.error({ err }, "createSegment failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [segment] = await db.select().from(segmentsTable).where(eq(segmentsTable.id, id));
    if (!segment) { res.status(404).json({ error: "Not found" }); return; }
    const customers = await applySegmentCriteria((segment.criteria as Record<string, unknown>) ?? {});
    res.json({ ...segment, criteria: segment.criteria ?? {}, customers: customers.map((c) => ({ ...c, totalSpend: parseFloat(c.totalSpend ?? "0") })) });
  } catch (err) {
    logger.error({ err }, "getSegment failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(segmentsTable).where(eq(segmentsTable.id, id));
    res.status(204).send();
  } catch (err) {
    logger.error({ err }, "deleteSegment failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/ai/suggest", async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) { res.status(400).json({ error: "prompt is required" }); return; }

    const allCustomers = await db.select().from(customersTable).limit(200);
    const spends = allCustomers.map(c => parseFloat(c.totalSpend ?? "0"));
    const cities = [...new Set(allCustomers.map(c => c.city))];

    const systemPrompt = `You are a CRM data analyst. Given a natural language query about customer segmentation, respond with a JSON object:
{
  "segmentName": "string",
  "description": "string",
  "criteria": { "minSpend": number|null, "maxSpend": number|null, "inactiveDays": number|null, "city": string|null, "topN": number|null },
  "insights": "string (2-3 sentences)"
}

Customer summary: ${allCustomers.length} customers, spend range: ${Math.min(...spends).toFixed(0)}-${Math.max(...spends).toFixed(0)}, cities: ${cities.join(", ")}.
Respond ONLY with valid JSON, no markdown.`;

    const completion = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "system", content: systemPrompt }, { role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 500,
    });

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(completion.choices[0]?.message?.content ?? "{}");
    } catch {
      parsed = { segmentName: "Custom Segment", description: prompt, criteria: {}, insights: "Segment based on your query." };
    }

    const criteria = (parsed.criteria as Record<string, unknown>) ?? {};
    const customers = await applySegmentCriteria(criteria);

    res.json({
      segmentName: parsed.segmentName ?? "Custom Segment",
      description: parsed.description ?? prompt,
      criteria,
      customers: customers.map((c) => ({ ...c, totalSpend: parseFloat(c.totalSpend ?? "0") })),
      insights: parsed.insights ?? "Segment generated from your query.",
    });
  } catch (err) {
    logger.error({ err }, "aiSuggestSegment failed");
    res.status(500).json({ error: "AI segment generation failed" });
  }
});

async function applySegmentCriteria(criteria: Record<string, unknown>) {
  let query = db.select().from(customersTable);
  const conditions = [];

  if (criteria.minSpend != null) conditions.push(gte(customersTable.totalSpend, String(criteria.minSpend)));
  if (criteria.maxSpend != null) conditions.push(lte(customersTable.totalSpend, String(criteria.maxSpend)));
  if (criteria.city != null) conditions.push(eq(customersTable.city, String(criteria.city)));
  if (criteria.inactiveDays != null) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(criteria.inactiveDays));
    conditions.push(sql`(${customersTable.lastPurchaseDate} IS NULL OR ${customersTable.lastPurchaseDate} < ${cutoff.toISOString().split("T")[0]})`);
  }

  if (conditions.length > 0) {
    for (const c of conditions) {
      query = query.where(c) as typeof query;
    }
  }

  let result = await (query as ReturnType<typeof db.select>).orderBy(desc(customersTable.totalSpend));
  if (criteria.topN != null) result = result.slice(0, Number(criteria.topN));
  return result;
}

export default router;
