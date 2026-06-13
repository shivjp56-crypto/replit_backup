import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, readingsTable } from "@workspace/db";
import {
  ListReadingsQueryParams,
  CreateReadingBody,
  GetReadingParams,
  UpdateReadingParams,
  UpdateReadingBody,
  DeleteReadingParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Nozzle label helper
function getNozzleLabel(pumpId: number, nozzleId: number, fuelType: string): string {
  return `Pump ${pumpId} - Nozzle ${nozzleId} (${fuelType.charAt(0).toUpperCase() + fuelType.slice(1)})`;
}

router.get("/readings", async (req, res): Promise<void> => {
  const parsed = ListReadingsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let query = db.select().from(readingsTable).$dynamic();

  const conditions = [];
  if (parsed.data.date) {
    conditions.push(eq(readingsTable.date, parsed.data.date));
  }
  if (parsed.data.nozzleId !== undefined) {
    conditions.push(eq(readingsTable.nozzleId, String(parsed.data.nozzleId)));
  }

  if (conditions.length > 0) {
    query = query.where(and(...conditions));
  }

  const readings = await query.orderBy(readingsTable.date, readingsTable.createdAt);
  res.json(readings.map(r => ({
    ...r,
    nozzleId: Number(r.nozzleId),
    pumpId: Number(r.pumpId),
    meterValue: Number(r.meterValue),
    nozzleLabel: getNozzleLabel(Number(r.pumpId), Number(r.nozzleId), r.fuelType),
  })));
});

router.post("/readings", async (req, res): Promise<void> => {
  const parsed = CreateReadingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { nozzleId, pumpId, fuelType, meterValue, ...rest } = parsed.data;
  const nozzleLabel = getNozzleLabel(pumpId, nozzleId, fuelType);

  const [reading] = await db
    .insert(readingsTable)
    .values({
      ...rest,
      nozzleId: String(nozzleId),
      pumpId: String(pumpId),
      fuelType,
      meterValue: String(meterValue),
      nozzleLabel,
    })
    .returning();

  res.status(201).json({
    ...reading,
    nozzleId: Number(reading.nozzleId),
    pumpId: Number(reading.pumpId),
    meterValue: Number(reading.meterValue),
    nozzleLabel,
  });
});

router.get("/readings/:id", async (req, res): Promise<void> => {
  const params = GetReadingParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [reading] = await db
    .select()
    .from(readingsTable)
    .where(eq(readingsTable.id, params.data.id));

  if (!reading) {
    res.status(404).json({ error: "Reading not found" });
    return;
  }

  res.json({
    ...reading,
    nozzleId: Number(reading.nozzleId),
    pumpId: Number(reading.pumpId),
    meterValue: Number(reading.meterValue),
  });
});

router.patch("/readings/:id", async (req, res): Promise<void> => {
  const params = UpdateReadingParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateReadingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, string | undefined> = {};
  if (parsed.data.meterValue !== undefined) updateData.meterValue = String(parsed.data.meterValue);
  if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;

  const [reading] = await db
    .update(readingsTable)
    .set(updateData)
    .where(eq(readingsTable.id, params.data.id))
    .returning();

  if (!reading) {
    res.status(404).json({ error: "Reading not found" });
    return;
  }

  res.json({
    ...reading,
    nozzleId: Number(reading.nozzleId),
    pumpId: Number(reading.pumpId),
    meterValue: Number(reading.meterValue),
  });
});

router.delete("/readings/:id", async (req, res): Promise<void> => {
  const params = DeleteReadingParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [reading] = await db
    .delete(readingsTable)
    .where(eq(readingsTable.id, params.data.id))
    .returning();

  if (!reading) {
    res.status(404).json({ error: "Reading not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
