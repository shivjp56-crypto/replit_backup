import * as cheerio from "cheerio";
import { and, desc, eq, lte } from "drizzle-orm";
import { db, fuelPricesTable, fuelPriceAlertsTable } from "@workspace/db";
import { format } from "date-fns";
import { logger } from "./logger";

// goodreturns.in city-specific pages for Bangalore
const SOURCES = {
  petrol: "https://www.goodreturns.in/petrol-price-in-bangalore.html",
  diesel: "https://www.goodreturns.in/diesel-price-in-bangalore.html",
};

// Realistic browser headers to avoid 403 blocks
const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-IN,en;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
  "Cache-Control": "no-cache",
  "Referer": "https://www.google.com/",
};

// Expected price ranges (₹/L) — used for sanity check
const PRICE_RANGES: Record<string, [number, number]> = {
  petrol: [90, 135],
  diesel: [75, 115],
};

export async function fetchMarketPrice(fuelType: "petrol" | "diesel"): Promise<number | null> {
  try {
    const res = await fetch(SOURCES[fuelType], {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      logger.warn({ fuelType, status: res.status }, "Market price fetch HTTP error");
      return null;
    }
    const html = await res.text();
    const $ = cheerio.load(html);

    const [minPrice, maxPrice] = PRICE_RANGES[fuelType];
    const candidates: number[] = [];

    // Strategy 1: specific goodreturns price element patterns
    $('[class*="fuel"], [class*="price"], [class*="rate"]').each((_, el) => {
      const text = $(el).text().trim();
      const m = text.match(/(\d{2,3}\.\d{2})/);
      if (m) {
        const p = parseFloat(m[1]);
        if (p >= minPrice && p <= maxPrice) candidates.push(p);
      }
    });

    // Strategy 2: scan all text nodes for ₹ pattern
    if (candidates.length === 0) {
      const allMatches = [...html.matchAll(/₹\s*(\d{2,3}(?:\.\d{1,2})?)/g)];
      for (const m of allMatches) {
        const p = parseFloat(m[1]);
        if (p >= minPrice && p <= maxPrice) candidates.push(p);
      }
    }

    // Strategy 3: "Rs." pattern
    if (candidates.length === 0) {
      const allMatches = [...html.matchAll(/Rs\.?\s*(\d{2,3}(?:\.\d{1,2})?)/g)];
      for (const m of allMatches) {
        const p = parseFloat(m[1]);
        if (p >= minPrice && p <= maxPrice) candidates.push(p);
      }
    }

    if (candidates.length === 0) {
      logger.warn({ fuelType }, "Could not extract market price from page");
      return null;
    }

    // Use the most frequently occurring value, or the first one
    const freq: Record<number, number> = {};
    for (const c of candidates) {
      freq[c] = (freq[c] || 0) + 1;
    }
    const price = Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
    const result = parseFloat(price);

    logger.info({ fuelType, price: result, candidateCount: candidates.length }, "Market price fetched");
    return result;
  } catch (err) {
    logger.error({ err, fuelType }, "Error fetching market price");
    return null;
  }
}

async function getStoredPrice(fuelType: string): Promise<{ id: number; price: number } | null> {
  const today = format(new Date(), "yyyy-MM-dd");
  const [row] = await db
    .select()
    .from(fuelPricesTable)
    .where(and(eq(fuelPricesTable.fuelType, fuelType), lte(fuelPricesTable.effectiveFrom, today)))
    .orderBy(desc(fuelPricesTable.effectiveFrom))
    .limit(1);
  return row ? { id: row.id, price: Number(row.pricePerLitre) } : null;
}

export async function checkAndUpdatePrices(): Promise<{
  checked: boolean;
  changes: { fuelType: string; oldPrice: number; newPrice: number }[];
}> {
  const today = format(new Date(), "yyyy-MM-dd");
  const changes: { fuelType: string; oldPrice: number; newPrice: number }[] = [];

  for (const fuelType of ["petrol", "diesel"] as const) {
    const marketPrice = await fetchMarketPrice(fuelType);
    if (marketPrice === null) continue;

    const stored = await getStoredPrice(fuelType);
    const storedPrice = stored?.price ?? null;

    // Consider changed if differs by more than ₹0.01
    if (storedPrice === null || Math.abs(marketPrice - storedPrice) > 0.01) {
      changes.push({ fuelType, oldPrice: storedPrice ?? 0, newPrice: marketPrice });

      // Insert alert
      await db.insert(fuelPriceAlertsTable).values({
        fuelType,
        oldPrice: String(storedPrice ?? 0),
        newPrice: String(marketPrice),
        detectedAt: today,
        isRead: false,
      });

      logger.info({ fuelType, storedPrice, marketPrice }, "Fuel price change detected — alert created");
    } else {
      logger.info({ fuelType, marketPrice }, "Fuel price unchanged");
    }
  }

  return { checked: true, changes };
}
