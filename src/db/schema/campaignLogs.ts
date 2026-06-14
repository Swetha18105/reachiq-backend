import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";

export const campaignLogsTable = pgTable("campaign_logs", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull(),
  customerId: integer("customer_id").notNull(),
  status: text("status").notNull(),
  channel: text("channel").notNull(),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
});

export type CampaignLog = typeof campaignLogsTable.$inferSelect;
export type InsertCampaignLog = typeof campaignLogsTable.$inferInsert;
