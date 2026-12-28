import type { Response } from 'express';
import { and, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  bookings,
  bookingItems,
  products,
  productUnits,
  rentals,
  rentalItems,
} from '../db/schema.ts';

export function parsePositiveInt(raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export function sanitizeDecimalString(raw: unknown, fallback = '0'): string {
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? fallback));
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n.toFixed(2);
}

export function handleError(res: Response, error: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, error);
  if (error instanceof Error && 'code' in error) {
    const pgCode = (error as { code?: string }).code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'Data dengan kode tersebut sudah terdaftar.' });
      return;
    }
    if (pgCode === '23503') {
      res.status(400).json({ error: 'Referensi data terkait tidak ditemukan atau masih digunakan.' });
      return;
    }
  }
  const msg = error instanceof Error ? error.message : fallbackMessage;
  res.status(500).json({ error: msg || fallbackMessage });
}

export function generateDocCode(prefix: string, seqNum: number): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(seqNum).padStart(4, '0')}`;
}

export async function recalculateProductStock(tenantId: number, productId: number) {
  const prodRows = await db
    .select({ id: products.id, trackingMode: products.trackingMode })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.tenantId, tenantId)))
    .limit(1);

  if (!prodRows[0] || prodRows[0].trackingMode !== 'serialized') return;

  const units = await db
    .select({ status: productUnits.status })
    .from(productUnits)
    .where(and(eq(productUnits.tenantId, tenantId), eq(productUnits.productId, productId)));

  const total = units.filter((u) => u.status !== 'inactive' && u.status !== 'lost').length;
  const available = units.filter((u) => u.status === 'available').length;
  const rented = units.filter((u) => u.status === 'rented' || u.status === 'overdue').length;
  const damaged = units.filter((u) =>
    ['repairing', 'damaged', 'inspecting'].includes(u.status),
  ).length;

  await db
    .update(products)
    .set({
      stockTotal: total,
      stockAvailable: available,
      stockRented: rented,
      stockDamaged: damaged,
      updatedAt: new Date(),
    })
    .where(and(eq(products.id, productId), eq(products.tenantId, tenantId)));
}

export async function checkAvailabilityForRange(
  tenantId: number,
  productId: number,
  startDate: Date,
  endDate: Date,
  excludeBookingId?: number,
): Promise<{
  totalRentable: number;
  reservedQty: number;
  availableQty: number;
  availableUnits: Array<{ id: number; unitCode: string; condition: string }>;
}> {
  const prodRows = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.tenantId, tenantId)))
    .limit(1);

  const product = prodRows[0];
  if (!product) {
    return { totalRentable: 0, reservedQty: 0, availableQty: 0, availableUnits: [] };
  }

  // Overlapping active bookings
  const bookingConditions = [
    eq(bookings.tenantId, tenantId),
    inArray(bookings.status, ['pending_confirmation', 'awaiting_payment', 'paid', 'ready_for_pickup']),
    lte(bookings.startDate, endDate),
    gte(bookings.endDate, startDate),
  ];
  if (excludeBookingId) {
    bookingConditions.push(ne(bookings.id, excludeBookingId));
  }

  const overlappingBookingItems = await db
    .select({
      quantity: bookingItems.quantity,
      unitId: bookingItems.productUnitId,
    })
    .from(bookingItems)
    .innerJoin(bookings, eq(bookingItems.bookingId, bookings.id))
    .where(and(...bookingConditions, eq(bookingItems.productId, productId)));

  // Overlapping active rentals
  const overlappingRentalItems = await db
    .select({
      quantity: rentalItems.quantity,
      unitId: rentalItems.productUnitId,
    })
    .from(rentalItems)
    .innerJoin(rentals, eq(rentalItems.rentalId, rentals.id))
    .where(
      and(
        eq(rentals.tenantId, tenantId),
        inArray(rentals.status, ['confirmed', 'active', 'overdue']),
        eq(rentalItems.itemType, 'rent'),
        eq(rentalItems.productId, productId),
        lte(rentals.pickupAt, endDate),
        gte(rentals.dueAt, startDate),
      ),
    );

  if (product.trackingMode === 'serialized') {
    const blockedUnitIds = new Set<number>();
    let anonymousReserved = 0;

    for (const bi of overlappingBookingItems) {
      if (bi.unitId) blockedUnitIds.add(bi.unitId);
      else anonymousReserved += bi.quantity;
    }
    for (const ri of overlappingRentalItems) {
      if (ri.unitId) blockedUnitIds.add(ri.unitId);
      else anonymousReserved += ri.quantity;
    }

    const units = await db
      .select({
        id: productUnits.id,
        unitCode: productUnits.unitCode,
        condition: productUnits.condition,
        status: productUnits.status,
      })
      .from(productUnits)
      .where(and(eq(productUnits.tenantId, tenantId), eq(productUnits.productId, productId)));

    const eligible = units.filter((u) =>
      ['available', 'booked', 'rented', 'overdue'].includes(u.status),
    );
    const freeUnits = eligible.filter(
      (u) => !blockedUnitIds.has(u.id) && (u.status === 'available' || u.status === 'booked'),
    );

    const effectiveAvail = Math.max(0, freeUnits.length - anonymousReserved);
    return {
      totalRentable: eligible.length,
      reservedQty: eligible.length - effectiveAvail,
      availableQty: effectiveAvail,
      availableUnits: freeUnits.map((u) => ({
        id: u.id,
        unitCode: u.unitCode,
        condition: u.condition,
      })),
    };
  }

  // Collective / bulk tracking mode
  const reservedFromBookings = overlappingBookingItems.reduce((sum, i) => sum + i.quantity, 0);
  const reservedFromRentals = overlappingRentalItems.reduce((sum, i) => sum + i.quantity, 0);
  const totalRentable = Math.max(0, product.stockTotal - product.stockDamaged);
  const reservedQty = reservedFromBookings + reservedFromRentals;
  const availableQty = Math.max(0, totalRentable - reservedQty);

  return {
    totalRentable,
    reservedQty,
    availableQty,
    availableUnits: [],
  };
}

export async function nextSequenceCount(tenantId: number, table: 'bookings' | 'rentals' | 'invoices'): Promise<number> {
  if (table === 'bookings') {
    const r = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(bookings)
      .where(eq(bookings.tenantId, tenantId));
    return (r[0]?.c ?? 0) + 1;
  }
  if (table === 'rentals') {
    const r = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(rentals)
      .where(eq(rentals.tenantId, tenantId));
    return (r[0]?.c ?? 0) + 1;
  }
  const r = await db.execute(
    sql`SELECT COUNT(*)::int AS c FROM invoices WHERE tenant_id = ${tenantId}`,
  );
  const row = r.rows[0] as { c?: number } | undefined;
  return Number(row?.c ?? 0) + 1;
}
