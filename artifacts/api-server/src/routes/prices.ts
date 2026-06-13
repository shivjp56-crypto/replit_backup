import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, fuelPricesTable } from "@workspace/db";
import {
  UpsertPriceBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/prices", async (_req, res): Promise<void> => {
  // Return the latest price for each fuel type
  const prices = await db
    .select()
    .from(fuelPricesTable)
    .orderBy(fuelPricesTable.effectiveFrom);

  // Group by fuel type, pick the latest per type
  const latestByType: Record<string, typeof prices[0]> = {};
  for (const price of prices) {
    latestByType[price.fuelType] = price;
  }

  res.json(Object.values(latestByType).map(p => ({
    ...p,
    pricePerLitre: Number(p.pricePerLitre),
  })));
});

router.post("/prices", async (req, res): Promise<void> => {
  const parsed = UpsertPriceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [price] = await db
    .insert(fuelPricesTable)
    .values({
      fuelType: parsed.data.fuelType,
      pricePerLitre: String(parsed.data.pricePerLitre),
      effectiveFrom: parsed.data.effectiveFrom,
    })
    .returning();

  res.json({
    ...price,
    pricePerLitre: Number(price.pricePerLitre),
  });
});

export default router;
