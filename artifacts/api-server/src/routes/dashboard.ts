import { Router, type IRouter } from "express";
import { eq, and, lte, desc } from "drizzle-orm";
import { db, readingsTable, fuelPricesTable } from "@workspace/db";
import { GetDailySummaryQueryParams } from "@workspace/api-zod";
import { subDays, format } from "date-fns";

const router: IRouter = Router();

// Get the latest price per litre for a fuel type on or before a given date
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

// Define all 8 nozzles
const NOZZLES = [
  { pumpId: 1, nozzleId: 1, fuelType: "petrol" },
  { pumpId: 1, nozzleId: 2, fuelType: "petrol" },
  { pumpId: 1, nozzleId: 3, fuelType: "diesel" },
  { pumpId: 1, nozzleId: 4, fuelType: "diesel" },
  { pumpId: 2, nozzleId: 1, fuelType: "petrol" },
  { pumpId: 2, nozzleId: 2, fuelType: "petrol" },
  { pumpId: 2, nozzleId: 3, fuelType: "diesel" },
  { pumpId: 2, nozzleId: 4, fuelType: "diesel" },
];

function getNozzleLabel(pumpId: number, nozzleId: number, fuelType: string): string {
  return `Pump ${pumpId} - Nozzle ${nozzleId} (${fuelType.charAt(0).toUpperCase() + fuelType.slice(1)})`;
}

router.get("/daily-summary", async (req, res): Promise<void> => {
  const parsed = GetDailySummaryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { date } = parsed.data;

  // Get all night readings for this date (closing) and the previous night (opening)
  const nightReadingsToday = await db
    .select()
    .from(readingsTable)
    .where(and(eq(readingsTable.date, date), eq(readingsTable.readingType, "night")));

  // Opening = morning reading for this date OR previous night reading
  const morningReadingsToday = await db
    .select()
    .from(readingsTable)
    .where(and(eq(readingsTable.date, date), eq(readingsTable.readingType, "morning")));

  const petrolPrice = await getPriceForDate("petrol", date);
  const dieselPrice = await getPriceForDate("diesel", date);

  let totalPetrolLitres = 0;
  let totalDieselLitres = 0;
  let totalRevenue = 0;

  const nozzleSummaries = NOZZLES.map((nozzle) => {
    const nozzleLabel = getNozzleLabel(nozzle.pumpId, nozzle.nozzleId, nozzle.fuelType);

    // Find the closing (night) reading for this nozzle today
    const closingReading = nightReadingsToday.find(
      r => Number(r.pumpId) === nozzle.pumpId && Number(r.nozzleId) === nozzle.nozzleId
    );

    // Find opening: morning reading for today
    const openingReading = morningReadingsToday.find(
      r => Number(r.pumpId) === nozzle.pumpId && Number(r.nozzleId) === nozzle.nozzleId
    );

    const opening = openingReading ? Number(openingReading.meterValue) : null;
    const closing = closingReading ? Number(closingReading.meterValue) : null;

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
      nozzleLabel,
      fuelType: nozzle.fuelType,
      openingReading: opening,
      closingReading: closing,
      consumption,
      pricePerLitre,
      revenue,
    };
  });

  res.json({
    date,
    nozzles: nozzleSummaries,
    totalPetrolLitres,
    totalDieselLitres,
    totalRevenue,
  });
});

router.get("/weekly-summary", async (_req, res): Promise<void> => {
  const today = new Date();
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    days.push(format(subDays(today, i), "yyyy-MM-dd"));
  }

  const results = await Promise.all(
    days.map(async (date) => {
      const nightReadings = await db
        .select()
        .from(readingsTable)
        .where(and(eq(readingsTable.date, date), eq(readingsTable.readingType, "night")));

      const morningReadings = await db
        .select()
        .from(readingsTable)
        .where(and(eq(readingsTable.date, date), eq(readingsTable.readingType, "morning")));

      const petrolPrice = await getPriceForDate("petrol", date);
      const dieselPrice = await getPriceForDate("diesel", date);

      let petrolLitres = 0;
      let dieselLitres = 0;
      let totalRevenue = 0;

      for (const nozzle of NOZZLES) {
        const closing = nightReadings.find(
          r => Number(r.pumpId) === nozzle.pumpId && Number(r.nozzleId) === nozzle.nozzleId
        );
        const opening = morningReadings.find(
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
