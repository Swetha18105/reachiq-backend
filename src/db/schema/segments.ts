import { pgTable, serial, text, integer, jsonb, timestamp } from "drizzle-orm/pg-core";

export const segmentsTable = pgTable("segments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  criteria: jsonb("criteria").notNull().default({}),
  customerCount: integer("customer_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Segment = typeof segmentsTable.$inferSelect;
export type InsertSegment = typeof segmentsTable.$inferInsert;
