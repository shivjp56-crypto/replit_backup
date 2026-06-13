import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, cashCollectionsTable, creditEntriesTable, nozzleConfigTable } from "@workspace/db";
import { format } from "date-fns";

const router: IRouter = Router();

// GET /cash-collections?date=YYYY-MM-DD — get collections for a date
router.get("/cash-collections", async (req, res): Promise<void> => {
  const date = (req.query.date as string) || format(new Date(), "yyyy-MM-dd");

  const collections = await db
    .select()
    .from(cashCollectionsTable)
    .where(eq(cashCollectionsTable.date, date))
    .orderBy(cashCollectionsTable.pumpId);

  // For each collection, get associated credits
  const result = await Promise.all(
    collections.map(async (c) => {
      const credits = await db
        .select()
        .from(creditEntriesTable)
        .where(eq(creditEntriesTable.cashCollectionId, c.id))
        .orderBy(creditEntriesTable.createdAt);
      return {
        ...c,
        expectedRevenue: Number(c.expectedRevenue),
        upiAmount: Number(c.upiAmount),
        creditAmount: Number(c.creditAmount),
        miscAmount: Number(c.miscAmount),
        cashAmount: Number(c.cashAmount),
        credits: credits.map(cr => ({ ...cr, amount: Number(cr.amount) })),
      };
    })
  );

  res.json(result);
});

// GET /cash-collections/pump-revenue?date=YYYY-MM-DD — get expected revenue per pump from readings
router.get("/cash-collections/pump-revenue", async (req, res): Promise<void> => {
  const date = (req.query.date as string) || format(new Date(), "yyyy-MM-dd");

  // Get distinct pump IDs and names from nozzle config
  const pumps = await db
    .selectDistinct({ pumpId: nozzleConfigTable.pumpId, pumpName: nozzleConfigTable.pumpName })
    .from(nozzleConfigTable)
    .where(eq(nozzleConfigTable.isActive, true))
    .orderBy(nozzleConfigTable.pumpId);

  res.json({ date, pumps });
});

// POST /cash-collections — upsert collection for a pump on a date
router.post("/cash-collections", async (req, res): Promise<void> => {
  const { date, pumpId, pumpName, expectedRevenue, upiAmount, creditAmount, miscAmount, credits, notes } = req.body;

  if (!date || !pumpId) {
    res.status(400).json({ error: "date and pumpId are required" });
    return;
  }

  const cashAmount = Math.max(0, Number(expectedRevenue) - Number(upiAmount || 0) - Number(creditAmount || 0) - Number(miscAmount || 0));

  // Upsert: check if exists for this date+pump
  const existing = await db
    .select()
    .from(cashCollectionsTable)
    .where(and(eq(cashCollectionsTable.date, date), eq(cashCollectionsTable.pumpId, pumpId)))
    .limit(1);

  let collectionId: number;

  if (existing.length > 0) {
    await db
      .update(cashCollectionsTable)
      .set({
        pumpName: pumpName || existing[0].pumpName,
        expectedRevenue: String(expectedRevenue),
        upiAmount: String(upiAmount || 0),
        creditAmount: String(creditAmount || 0),
        miscAmount: String(miscAmount || 0),
        cashAmount: String(cashAmount),
        notes: notes || null,
        updatedAt: new Date(),
      })
      .where(eq(cashCollectionsTable.id, existing[0].id));
    collectionId = existing[0].id;

    // Remove old credits for this collection and re-insert
    await db.delete(creditEntriesTable).where(eq(creditEntriesTable.cashCollectionId, collectionId));
  } else {
    const [inserted] = await db
      .insert(cashCollectionsTable)
      .values({
        date,
        pumpId: Number(pumpId),
        pumpName: pumpName || `Pump ${pumpId}`,
        expectedRevenue: String(expectedRevenue),
        upiAmount: String(upiAmount || 0),
        creditAmount: String(creditAmount || 0),
        miscAmount: String(miscAmount || 0),
        cashAmount: String(cashAmount),
        notes: notes || null,
      })
      .returning();
    collectionId = inserted.id;
  }

  // Insert credit entries
  if (Array.isArray(credits) && credits.length > 0) {
    await db.insert(creditEntriesTable).values(
      credits.map((cr: { customerName: string; amount: number; notes?: string }) => ({
        cashCollectionId: collectionId,
        date,
        pumpId: Number(pumpId),
        customerName: cr.customerName,
        amount: String(cr.amount),
        notes: cr.notes || null,
      }))
    );
  }

  const collection = await db.select().from(cashCollectionsTable).where(eq(cashCollectionsTable.id, collectionId)).limit(1);
  const creditRows = await db.select().from(creditEntriesTable).where(eq(creditEntriesTable.cashCollectionId, collectionId));

  res.json({
    ...collection[0],
    expectedRevenue: Number(collection[0].expectedRevenue),
    upiAmount: Number(collection[0].upiAmount),
    creditAmount: Number(collection[0].creditAmount),
    miscAmount: Number(collection[0].miscAmount),
    cashAmount: Number(collection[0].cashAmount),
    credits: creditRows.map(cr => ({ ...cr, amount: Number(cr.amount) })),
  });
});

// GET /credits — list all outstanding credits (unpaid), optionally filtered by pumpId
router.get("/credits", async (req, res): Promise<void> => {
  const pumpId = req.query.pumpId ? Number(req.query.pumpId) : undefined;

  let rows;
  if (pumpId) {
    rows = await db
      .select()
      .from(creditEntriesTable)
      .where(and(eq(creditEntriesTable.isPaid, false), eq(creditEntriesTable.pumpId, pumpId)))
      .orderBy(desc(creditEntriesTable.createdAt));
  } else {
    rows = await db
      .select()
      .from(creditEntriesTable)
      .where(eq(creditEntriesTable.isPaid, false))
      .orderBy(desc(creditEntriesTable.createdAt));
  }

  res.json(rows.map(cr => ({ ...cr, amount: Number(cr.amount) })));
});

// GET /credits/all — all credits (paid + unpaid)
router.get("/credits/all", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(creditEntriesTable)
    .orderBy(desc(creditEntriesTable.createdAt));
  res.json(rows.map(cr => ({ ...cr, amount: Number(cr.amount) })));
});

// POST /credits/:id/mark-paid
router.post("/credits/:id/mark-paid", async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [row] = await db.select().from(creditEntriesTable).where(eq(creditEntriesTable.id, id));
  if (!row) { res.status(404).json({ error: "Credit not found" }); return; }

  await db.update(creditEntriesTable)
    .set({ isPaid: true, paidAt: new Date() })
    .where(eq(creditEntriesTable.id, id));

  // Update the creditAmount on the parent cash collection
  const remaining = await db
    .select()
    .from(creditEntriesTable)
    .where(and(eq(creditEntriesTable.cashCollectionId, row.cashCollectionId), eq(creditEntriesTable.isPaid, false)));

  const newCreditTotal = remaining.reduce((s, r) => s + Number(r.amount), 0);
  const [coll] = await db.select().from(cashCollectionsTable).where(eq(cashCollectionsTable.id, row.cashCollectionId));
  if (coll) {
    const newCash = Number(coll.expectedRevenue) - Number(coll.upiAmount) - newCreditTotal - Number(coll.miscAmount);
    await db.update(cashCollectionsTable)
      .set({ creditAmount: String(newCreditTotal), cashAmount: String(Math.max(0, newCash)) })
      .where(eq(cashCollectionsTable.id, row.cashCollectionId));
  }

  res.json({ success: true });
});

export default router;
