import { pgTable, serial, integer, text, numeric, date, boolean, timestamp } from "drizzle-orm/pg-core";

export const cashCollectionsTable = pgTable("cash_collections", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  pumpId: integer("pump_id").notNull(),
  pumpName: text("pump_name").notNull(),
  expectedRevenue: numeric("expected_revenue").notNull(),
  upiAmount: numeric("upi_amount").notNull().default("0"),
  creditAmount: numeric("credit_amount").notNull().default("0"),
  miscAmount: numeric("misc_amount").notNull().default("0"),
  cashAmount: numeric("cash_amount").notNull().default("0"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const creditEntriesTable = pgTable("credit_entries", {
  id: serial("id").primaryKey(),
  cashCollectionId: integer("cash_collection_id").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  pumpId: integer("pump_id").notNull(),
  customerName: text("customer_name").notNull(),
  amount: numeric("amount").notNull(),
  isPaid: boolean("is_paid").notNull().default(false),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CashCollection = typeof cashCollectionsTable.$inferSelect;
export type CreditEntry = typeof creditEntriesTable.$inferSelect;
