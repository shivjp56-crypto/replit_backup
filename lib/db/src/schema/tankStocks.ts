import { pgTable, serial, text, numeric, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tankStocksTable = pgTable("tank_stocks", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  fuelType: text("fuel_type").notNull(), // petrol | diesel
  stockLitres: numeric("stock_litres").notNull(),
  deliveryLitres: numeric("delivery_litres"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertTankStockSchema = createInsertSchema(tankStocksTable).omit({ id: true, createdAt: true });
export type InsertTankStock = z.infer<typeof insertTankStockSchema>;
export type TankStock = typeof tankStocksTable.$inferSelect;
