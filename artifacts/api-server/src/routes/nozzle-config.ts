import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, nozzleConfigTable } from "@workspace/db";
import {
  ListNozzleConfigQueryParams,
  CreateNozzleConfigBody,
  UpdateNozzleConfigParams,
  UpdateNozzleConfigBody,
  DeleteNozzleConfigParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/nozzle-config", async (req, res): Promise<void> => {
  const parsed = ListNozzleConfigQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  let rows = await db
    .select()
    .from(nozzleConfigTable)
    .orderBy(nozzleConfigTable.pumpId, nozzleConfigTable.nozzleId);

  if (parsed.data.activeOnly) rows = rows.filter(r => r.isActive);
  res.json(rows);
});

router.post("/nozzle-config", async (req, res): Promise<void> => {
  const parsed = CreateNozzleConfigBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { pumpId, pumpName, nozzleId, fuelType, isActive } = parsed.data;
  const [created] = await db
    .insert(nozzleConfigTable)
    .values({ pumpId, pumpName, nozzleId, fuelType, isActive: isActive ?? true })
    .returning();
  res.status(201).json(created);
});

router.patch("/nozzle-config/:id", async (req, res): Promise<void> => {
  const paramsParsed = UpdateNozzleConfigParams.safeParse(req.params);
  if (!paramsParsed.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const bodyParsed = UpdateNozzleConfigBody.safeParse(req.body);
  if (!bodyParsed.success) { res.status(400).json({ error: bodyParsed.error.message }); return; }

  const updates: Partial<typeof nozzleConfigTable.$inferInsert> = {};
  if (bodyParsed.data.pumpName !== undefined) updates.pumpName = bodyParsed.data.pumpName;
  if (bodyParsed.data.fuelType !== undefined) updates.fuelType = bodyParsed.data.fuelType;
  if (bodyParsed.data.isActive !== undefined) updates.isActive = bodyParsed.data.isActive;

  const [updated] = await db
    .update(nozzleConfigTable)
    .set(updates)
    .where(eq(nozzleConfigTable.id, paramsParsed.data.id))
    .returning();

  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.delete("/nozzle-config/:id", async (req, res): Promise<void> => {
  const paramsParsed = DeleteNozzleConfigParams.safeParse(req.params);
  if (!paramsParsed.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [deleted] = await db
    .delete(nozzleConfigTable)
    .where(eq(nozzleConfigTable.id, paramsParsed.data.id))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Not found" }); return; }
  res.status(204).send();
});

export default router;
