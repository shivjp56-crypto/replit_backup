import { pgTable, serial, text, numeric, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const readingsTable = pgTable("readings", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  readingType: text("reading_type").notNull(), // morning | night
  nozzleId: numeric("nozzle_id").notNull(),
  nozzleLabel: text("nozzle_label").notNull(),
  pumpId: numeric("pump_id").notNull(),
  fuelType: text("fuel_type").notNull(), // petrol | diesel
  meterValue: numeric("meter_value").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertReadingSchema = createInsertSchema(readingsTable).omit({ id: true, createdAt: true });
export type InsertReading = z.infer<typeof insertReadingSchema>;
export type Reading = typeof readingsTable.$inferSelect;
