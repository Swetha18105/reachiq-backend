import { pgTable, serial, integer, text, numeric, date, timestamp } from "drizzle-orm/pg-core";

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").notNull(),
  productName: text("product_name").notNull(),
  orderValue: numeric("order_value", { precision: 12, scale: 2 }).notNull(),
  orderDate: date("order_date", { mode: "string" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Order = typeof ordersTable.$inferSelect;
export type InsertOrder = typeof ordersTable.$inferInsert;
