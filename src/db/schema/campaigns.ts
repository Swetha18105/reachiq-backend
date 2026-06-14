import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const campaignsTable = pgTable("campaigns", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  objective: text("objective").notNull(),
  channel: text("channel").notNull(),
  status: text("status").notNull().default("draft"),
  segmentId: integer("segment_id"),
  message: text("message").notNull().default(""),
  sentCount: integer("sent_count").notNull().default(0),
  deliveredCount: integer("delivered_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  openedCount: integer("opened_count").notNull().default(0),
  readCount: integer("read_count").notNull().default(0),
  clickedCount: integer("clicked_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Campaign = typeof campaignsTable.$inferSelect;
export type InsertCampaign = typeof campaignsTable.$inferInsert;
