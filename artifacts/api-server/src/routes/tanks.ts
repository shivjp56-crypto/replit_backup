import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, tankStocksTable } from "@workspace/db";
import {
  ListTanksQueryParams,
  CreateTankStockBody,
  UpdateTankStockParams,
  UpdateTankStockBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/tanks", async (req, res): Promise<void> => {
  const parsed = ListTanksQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let query = db.select().from(tankStocksTable).$dynamic();

  if (parsed.data.date) {
    query = query.where(eq(tankStocksTable.date, parsed.data.date));
  }

  const tanks = await query.orderBy(tankStocksTable.date);
  res.json(tanks.map(t => ({
    ...t,
    stockLitres: Number(t.stockLitres),
    deliveryLitres: t.deliveryLitres !== null ? Number(t.deliveryLitres) : null,
  })));
});

router.post("/tanks", async (req, res): Promise<void> => {
  const parsed = CreateTankStockBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [tank] = await db
    .insert(tankStocksTable)
    .values({
      date: parsed.data.date,
      fuelType: parsed.data.fuelType,
      stockLitres: String(parsed.data.stockLitres),
      deliveryLitres: parsed.data.deliveryLitres !== undefined ? String(parsed.data.deliveryLitres) : null,
      notes: parsed.data.notes,
    })
    .returning();

  res.status(201).json({
    ...tank,
    stockLitres: Number(tank.stockLitres),
    deliveryLitres: tank.deliveryLitres !== null ? Number(tank.deliveryLitres) : null,
  });
});

router.patch("/tanks/:id", async (req, res): Promise<void> => {
  const params = UpdateTankStockParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateTankStockBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, string | null | undefined> = {};
  if (parsed.data.stockLitres !== undefined) updateData.stockLitres = String(parsed.data.stockLitres);
  if (parsed.data.deliveryLitres !== undefined) updateData.deliveryLitres = String(parsed.data.deliveryLitres);
  if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;

  const [tank] = await db
    .update(tankStocksTable)
    .set(updateData)
    .where(eq(tankStocksTable.id, params.data.id))
    .returning();

  if (!tank) {
    res.status(404).json({ error: "Tank stock record not found" });
    return;
  }

  res.json({
    ...tank,
    stockLitres: Number(tank.stockLitres),
    deliveryLitres: tank.deliveryLitres !== null ? Number(tank.deliveryLitres) : null,
  });
});

export default router;
