import { Router, type IRouter } from "express";
import { eq, and, lte, desc } from "drizzle-orm";
import { db, readingsTable, fuelPricesTable, nozzleConfigTable } from "@workspace/db";
import { GetDailySummaryQueryParams } from "@workspace/api-zod";
import { subDays, format } from "date-fns";

const router: IRouter = Router();

async function getPriceForDate(fuelType: string, date: string): Promise<number | null> {
  const [price] = await db
    .select()
    .from(fuelPricesTable)
    .where(
      and(
        eq(fuelPricesTable.fuelType, fuelType),
        lte(fuelPricesTable.effectiveFrom, date)
      )
    )
    .orderBy(desc(fuelPricesTable.effectiveFrom))
    .limit(1);
  return price ? Number(price.pricePerLitre) : null;
}

async function getActiveNozzles() {
  return db
    .select()
    .from(nozzleConfigTable)
    .where(eq(nozzleConfigTable.isActive, true))
    .orderBy(nozzleConfigTable.pumpId, nozzleConfigTable.nozzleId);
}

function nozzleLabel(pumpName: string, nozzleId: number, fuelType: string): string {
  return `${pumpName} - Nozzle ${nozzleId} (${fuelType.charAt(0).toUpperCase() + fuelType.slice(1)})`;
}

router.get("/daily-summary", async (req, res): Promise<void> => {
  const parsed = GetDailySummaryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { date } = parsed.data;
  const previousDate = format(subDays(new Date(date + "T00:00:00"), 1), "yyyy-MM-dd");

  const [nozzles, closingReadings, openingReadings, petrolPrice, dieselPrice] = await Promise.all([
    getActiveNozzles(),
    db.select().from(readingsTable).where(and(eq(readingsTable.date, date), eq(readingsTable.readingType, "night"))),
    db.select().from(readingsTable).where(and(eq(readingsTable.date, previousDate), eq(readingsTable.readingType, "night"))),
    getPriceForDate("petrol", date),
    getPriceForDate("diesel", date),
  ]);

  let totalPetrolLitres = 0;
  let totalDieselLitres = 0;
  let totalRevenue = 0;

  const nozzleSummaries = nozzles.map((nozzle) => {
    const label = nozzleLabel(nozzle.pumpName, nozzle.nozzleId, nozzle.fuelType);

    const closingRow = closingReadings.find(
      r => Number(r.pumpId) === nozzle.pumpId && Number(r.nozzleId) === nozzle.nozzleId
    );
    const openingRow = openingReadings.find(
      r => Number(r.pumpId) === nozzle.pumpId && Number(r.nozzleId) === nozzle.nozzleId
    );

    const opening = openingRow ? Number(openingRow.meterValue) : null;
    const closing = closingRow ? Number(closingRow.meterValue) : null;

    let consumption: number | null = null;
    let pricePerLitre: number | null = null;
    let revenue: number | null = null;

    if (opening !== null && closing !== null) {
      consumption = Math.max(0, closing - opening);
      pricePerLitre = nozzle.fuelType === "petrol" ? petrolPrice : dieselPrice;
      if (pricePerLitre !== null) {
        revenue = consumption * pricePerLitre;
        if (nozzle.fuelType === "petrol") totalPetrolLitres += consumption;
        else totalDieselLitres += consumption;
        totalRevenue += revenue;
      }
    }

    return {
      nozzleId: nozzle.nozzleId,
      pumpId: nozzle.pumpId,
      nozzleLabel: label,
      fuelType: nozzle.fuelType,
      openingReading: opening,
      closingReading: closing,
      consumption,
      pricePerLitre,
      revenue,
    };
  });

  res.json({ date, nozzles: nozzleSummaries, totalPetrolLitres, totalDieselLitres, totalRevenue });
});

router.get("/weekly-summary", async (_req, res): Promise<void> => {
  const today = new Date();
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    days.push(format(subDays(today, i), "yyyy-MM-dd"));
  }

  const nozzles = await getActiveNozzles();

  const results = await Promise.all(
    days.map(async (date) => {
      const previousDate = format(subDays(new Date(date + "T00:00:00"), 1), "yyyy-MM-dd");

      const [closingReadings, openingReadings, petrolPrice, dieselPrice] = await Promise.all([
        db.select().from(readingsTable).where(and(eq(readingsTable.date, date), eq(readingsTable.readingType, "night"))),
        db.select().from(readingsTable).where(and(eq(readingsTable.date, previousDate), eq(readingsTable.readingType, "night"))),
        getPriceForDate("petrol", date),
        getPriceForDate("diesel", date),
      ]);

      let petrolLitres = 0;
      let dieselLitres = 0;
      let totalRevenue = 0;

      for (const nozzle of nozzles) {
        const closing = closingReadings.find(
          r => Number(r.pumpId) === nozzle.pumpId && Number(r.nozzleId) === nozzle.nozzleId
        );
        const opening = openingReadings.find(
          r => Number(r.pumpId) === nozzle.pumpId && Number(r.nozzleId) === nozzle.nozzleId
        );

        if (opening && closing) {
          const consumption = Math.max(0, Number(closing.meterValue) - Number(opening.meterValue));
          const price = nozzle.fuelType === "petrol" ? petrolPrice : dieselPrice;
          if (nozzle.fuelType === "petrol") petrolLitres += consumption;
          else dieselLitres += consumption;
          if (price !== null) totalRevenue += consumption * price;
        }
      }

      return { date, petrolLitres, dieselLitres, totalRevenue };
    })
  );

  res.json(results);
});

export default router;
