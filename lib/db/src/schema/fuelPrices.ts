import { pgTable, serial, text, numeric, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const fuelPricesTable = pgTable("fuel_prices", {
  id: serial("id").primaryKey(),
  fuelType: text("fuel_type").notNull(), // petrol | diesel
  pricePerLitre: numeric("price_per_litre").notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertFuelPriceSchema = createInsertSchema(fuelPricesTable).omit({ id: true, createdAt: true });
export type InsertFuelPrice = z.infer<typeof insertFuelPriceSchema>;
export type FuelPrice = typeof fuelPricesTable.$inferSelect;
