import { pgTable, serial, text, numeric, date, boolean, timestamp } from "drizzle-orm/pg-core";

export const fuelPriceAlertsTable = pgTable("fuel_price_alerts", {
  id: serial("id").primaryKey(),
  fuelType: text("fuel_type").notNull(), // petrol | diesel
  oldPrice: numeric("old_price").notNull(),
  newPrice: numeric("new_price").notNull(),
  detectedAt: date("detected_at", { mode: "string" }).notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type FuelPriceAlert = typeof fuelPriceAlertsTable.$inferSelect;
