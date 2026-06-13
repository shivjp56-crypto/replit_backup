import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, fuelPriceAlertsTable, fuelPricesTable } from "@workspace/db";
import { checkAndUpdatePrices } from "../lib/marketPrices";
import { format } from "date-fns";

const router: IRouter = Router();

// GET /prices/alerts — list unread alerts
router.get("/prices/alerts", async (_req, res): Promise<void> => {
  const alerts = await db
    .select()
    .from(fuelPriceAlertsTable)
    .where(eq(fuelPriceAlertsTable.isRead, false))
    .orderBy(desc(fuelPriceAlertsTable.createdAt));

  res.json(
    alerts.map(a => ({
      id: a.id,
      fuelType: a.fuelType,
      oldPrice: Number(a.oldPrice),
      newPrice: Number(a.newPrice),
      detectedAt: a.detectedAt,
      createdAt: a.createdAt,
    }))
  );
});

// POST /prices/check-market — trigger a market price check
router.post("/prices/check-market", async (_req, res): Promise<void> => {
  const result = await checkAndUpdatePrices();
  res.json(result);
});

// POST /prices/alerts/:id/accept — accept new price and update stored price
router.post("/prices/alerts/:id/accept", async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [alert] = await db.select().from(fuelPriceAlertsTable).where(eq(fuelPriceAlertsTable.id, id));
  if (!alert) { res.status(404).json({ error: "Alert not found" }); return; }

  const today = format(new Date(), "yyyy-MM-dd");

  // Upsert the price for today
  const existing = await db
    .select()
    .from(fuelPricesTable)
    .where(eq(fuelPricesTable.fuelType, alert.fuelType))
    .orderBy(desc(fuelPricesTable.effectiveFrom))
    .limit(1);

  if (existing.length > 0 && existing[0].effectiveFrom === today) {
    await db
      .update(fuelPricesTable)
      .set({ pricePerLitre: alert.newPrice })
      .where(eq(fuelPricesTable.id, existing[0].id));
  } else {
    await db.insert(fuelPricesTable).values({
      fuelType: alert.fuelType,
      pricePerLitre: alert.newPrice,
      effectiveFrom: today,
    });
  }

  // Mark alert as read
  await db.update(fuelPriceAlertsTable).set({ isRead: true }).where(eq(fuelPriceAlertsTable.id, id));

  res.json({ success: true });
});

// POST /prices/alerts/:id/dismiss — dismiss without updating price
router.post("/prices/alerts/:id/dismiss", async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.update(fuelPriceAlertsTable).set({ isRead: true }).where(eq(fuelPriceAlertsTable.id, id));
  res.json({ success: true });
});

export default router;
