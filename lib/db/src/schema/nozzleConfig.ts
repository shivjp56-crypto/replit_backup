import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";

export const nozzleConfigTable = pgTable("nozzle_config", {
  id: serial("id").primaryKey(),
  pumpId: integer("pump_id").notNull(),
  pumpName: text("pump_name").notNull(),
  nozzleId: integer("nozzle_id").notNull(),
  fuelType: text("fuel_type").notNull(), // petrol | diesel
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type NozzleConfig = typeof nozzleConfigTable.$inferSelect;
