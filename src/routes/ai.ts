import { Router } from "express";
import { db } from "../db";
import { customersTable, campaignsTable } from "../db/schema";
import { count, sum } from "drizzle-orm";
import { logger } from "../lib/logger";
import Groq from "groq-sdk";

const router = Router();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

router.post("/chat", async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message) { res.status(400).json({ error: "message is required" }); return; }

    const [[custRow], [campRow], [msgRow]] = await Promise.all([
      db.select({ count: count() }).from(customersTable),
      db.select({ count: count() }).from(campaignsTable),
      db.select({ sent: sum(campaignsTable.sentCount), delivered: sum(campaignsTable.deliveredCount) }).from(campaignsTable),
    ]);

    const systemPrompt = `You are an expert AI Marketing Assistant for ReachIQ, helping brand managers and marketers in India make data-driven decisions.

CRM Context:
- Total Customers: ${custRow.count}
- Total Campaigns: ${campRow.count}
- Messages Sent: ${msgRow.sent ?? 0}, Delivered: ${msgRow.delivered ?? 0}

You help with campaign strategy, message copywriting, segmentation, performance analysis, and seasonal promotions.
Keep responses concise (under 200 words). End with 2-3 follow-up prompts in the "suggestions" field.
Respond with JSON: { "reply": "your response", "suggestions": ["follow-up 1", "follow-up 2", "follow-up 3"] }
No markdown, pure JSON.`;

    const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
      { role: "system", content: systemPrompt },
      ...(history ?? []).slice(-10).map((h: { role: string; content: string }) => ({ role: h.role as "user" | "assistant", content: h.content })),
      { role: "user", content: message },
    ];

    const completion = await groq.chat.completions.create({ model: "llama-3.3-70b-versatile", messages, temperature: 0.7, max_tokens: 600 });

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(completion.choices[0]?.message?.content ?? "{}");
    } catch {
      parsed = { reply: completion.choices[0]?.message?.content ?? "I can help you with your marketing campaigns.", suggestions: ["Create a campaign for inactive customers", "Suggest a high-conversion audience", "Generate a festival promotion"] };
    }

    res.json({ reply: parsed.reply ?? "", suggestions: parsed.suggestions ?? [] });
  } catch (err) {
    logger.error({ err }, "aiChat failed");
    res.status(500).json({ error: "AI assistant unavailable" });
  }
});

export default router;
