import { Router } from 'express';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import QRCode from 'qrcode';
import { db } from '../db/index.ts';
import {
  accounts,
  auditLogs,
  bookingItems,
  bookings,
  branches,
  cashTransactions,
  categories,
  customers,
  deposits,
  expenses,
  inventoryMovements,
  invoices,
  maintenanceRecords,
  notifications,
  payments,
  plans,
  products,
  productUnits,
  rentalItems,
  rentalReturns,
  rentals,
  returnChecklists,
  roles,
  subscriptions,
  tenants,
  tenantSettings,
  users,
} from '../db/schema.ts';
import {
  recordAudit,
  requireAuth,
  requireSuperAdmin,
  requireTenant,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  checkAvailabilityForRange,
  generateDocCode,
  handleError,
  nextSequenceCount,
  parsePositiveInt,
  recalculateProductStock,
  sanitizeDecimalString,
} from './helpers.ts';
import { provisionTenantDefaults } from '../db/seed.ts';

export const opsRouter = Router();

// ---------- DASHBOARD ----------
opsRouter.get('/dashboard', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const period = String(req.query.period || 'monthly');
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfRange = new Date(now);
    if (period === 'daily') startOfRange.setDate(now.getDate() - 6);
    else if (period === 'weekly') startOfRange.setDate(now.getDate() - 27);
    else if (period === 'yearly') startOfRange.setMonth(now.getMonth() - 11);
    else startOfRange.setDate(now.getDate() - 29);

    const [
      payToday,
      payMonth,
      expMonth,
      depositInRes,
      depositOutRes,
      rentalStats,
      bookingActiveRes,
      productStockRes,
      receivableRes,
      recentRentals,
      recentBookings,
      recentMaintenance,
      paymentsForChart,
      expensesForChart,
    ] = await Promise.all([
      db
        .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
        .from(payments)
        .where(
          and(
            eq(payments.tenantId, tenantId),
            eq(payments.status, 'settled'),
            gte(payments.paidAt, startOfToday),
          ),
        ),
      db
        .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
        .from(payments)
        .where(
          and(
            eq(payments.tenantId, tenantId),
            eq(payments.status, 'settled'),
            gte(payments.paidAt, startOfMonth),
          ),
        ),
      db
        .select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text` })
        .from(expenses)
        .where(eq(expenses.tenantId, tenantId)),
      db
        .select({ total: sql<string>`coalesce(sum(${deposits.amount}), 0)::text` })
        .from(deposits)
        .where(and(eq(deposits.tenantId, tenantId), eq(deposits.type, 'received'))),
      db
        .select({ total: sql<string>`coalesce(sum(${deposits.amount}), 0)::text` })
        .from(deposits)
        .where(
          and(
            eq(deposits.tenantId, tenantId),
            inArray(deposits.type, ['refunded', 'deducted_late', 'deducted_damage']),
          ),
        ),
      db
        .select({
          totalCount: sql<number>`count(*)::int`,
          activeCount: sql<number>`count(*) filter (where ${rentals.status} in ('active','confirmed'))::int`,
          overdueCount: sql<number>`count(*) filter (where ${rentals.status} = 'overdue' or (${rentals.status} = 'active' and ${rentals.dueAt} < now()))::int`,
        })
        .from(rentals)
        .where(eq(rentals.tenantId, tenantId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, tenantId),
            inArray(bookings.status, ['pending_confirmation', 'awaiting_payment', 'paid', 'ready_for_pickup']),
          ),
        ),
      db
        .select({
          available: sql<number>`coalesce(sum(${products.stockAvailable}), 0)::int`,
          rented: sql<number>`coalesce(sum(${products.stockRented}), 0)::int`,
          damaged: sql<number>`coalesce(sum(${products.stockDamaged}), 0)::int`,
          total: sql<number>`coalesce(sum(${products.stockTotal}), 0)::int`,
        })
        .from(products)
        .where(eq(products.tenantId, tenantId)),
      db
        .select({
          total: sql<string>`coalesce(sum(greatest(${rentals.totalAmount} - ${rentals.paidAmount}, 0)), 0)::text`,
        })
        .from(rentals)
        .where(and(eq(rentals.tenantId, tenantId), sql`${rentals.status} != 'canceled'`)),
      db
        .select({
          id: rentals.id,
          code: rentals.rentalCode,
          customerName: customers.name,
          totalAmount: rentals.totalAmount,
          paidAmount: rentals.paidAmount,
          status: rentals.status,
          type: rentals.transactionType,
          createdAt: rentals.createdAt,
        })
        .from(rentals)
        .innerJoin(customers, eq(rentals.customerId, customers.id))
        .where(eq(rentals.tenantId, tenantId))
        .orderBy(desc(rentals.createdAt))
        .limit(6),
      db
        .select({
          id: bookings.id,
          code: bookings.bookingCode,
          customerName: customers.name,
          startDate: bookings.startDate,
          endDate: bookings.endDate,
          totalAmount: bookings.totalAmount,
          status: bookings.status,
          source: bookings.source,
        })
        .from(bookings)
        .innerJoin(customers, eq(bookings.customerId, customers.id))
        .where(eq(bookings.tenantId, tenantId))
        .orderBy(desc(bookings.createdAt))
        .limit(5),
      db
        .select({
          id: maintenanceRecords.id,
          productName: products.name,
          issue: maintenanceRecords.issueDescription,
          status: maintenanceRecords.status,
          repairCost: maintenanceRecords.repairCost,
        })
        .from(maintenanceRecords)
        .innerJoin(products, eq(maintenanceRecords.productId, products.id))
        .where(eq(maintenanceRecords.tenantId, tenantId))
        .orderBy(desc(maintenanceRecords.createdAt))
        .limit(4),
      db
        .select({
          amount: payments.amount,
          paidAt: payments.paidAt,
          category: payments.category,
        })
        .from(payments)
        .where(
          and(
            eq(payments.tenantId, tenantId),
            eq(payments.status, 'settled'),
            gte(payments.paidAt, startOfRange),
          ),
        ),
      db
        .select({
          amount: expenses.amount,
          expenseDate: expenses.expenseDate,
        })
        .from(expenses)
        .where(eq(expenses.tenantId, tenantId)),
    ]);

    const revenueToday = parseFloat(payToday[0]?.total ?? '0');
    const revenueMonth = parseFloat(payMonth[0]?.total ?? '0');
    const totalExpenses = parseFloat(expMonth[0]?.total ?? '0');
    const depositLiability = Math.max(
      0,
      parseFloat(depositInRes[0]?.total ?? '0') - parseFloat(depositOutRes[0]?.total ?? '0'),
    );
    const netProfit = revenueMonth - totalExpenses;

    // Build chart series buckets
    const buckets = new Map<string, { label: string; revenue: number; expense: number; transactions: number }>();
    const daysCount = period === 'daily' ? 7 : period === 'weekly' ? 14 : 10;
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
      buckets.set(key, { label, revenue: 0, expense: 0, transactions: 0 });
    }
    for (const p of paymentsForChart) {
      const key = new Date(p.paidAt).toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (b) {
        b.revenue += parseFloat(p.amount);
        b.transactions += 1;
      }
    }
    for (const e of expensesForChart) {
      const b = buckets.get(e.expenseDate);
      if (b) b.expense += parseFloat(e.amount);
    }

    res.json({
      period,
      metrics: {
        revenueToday,
        revenueMonth,
        totalTransactions: rentalStats[0]?.totalCount ?? 0,
        activeRentals: rentalStats[0]?.activeCount ?? 0,
        overdueRentals: rentalStats[0]?.overdueCount ?? 0,
        activeBookings: bookingActiveRes[0]?.count ?? 0,
        stockAvailable: productStockRes[0]?.available ?? 0,
        stockRented: productStockRes[0]?.rented ?? 0,
        stockDamaged: productStockRes[0]?.damaged ?? 0,
        stockTotal: productStockRes[0]?.total ?? 0,
        receivables: parseFloat(receivableRes[0]?.total ?? '0'),
        depositLiability,
        expenses: totalExpenses,
        netProfit,
      },
      chartSeries: Array.from(buckets.values()),
      recentRentals,
      recentBookings,
      recentMaintenance,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat ringkasan dashboard.');
  }
});

// ---------- CUSTOMERS ----------
opsRouter.get('/customers', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select()
      .from(customers)
      .where(eq(customers.tenantId, tenantId))
      .orderBy(desc(customers.createdAt));

    // Attach receivables & active deposit per customer
    const rentalAgg = await db
      .select({
        customerId: rentals.customerId,
        receivables: sql<string>`coalesce(sum(greatest(${rentals.totalAmount} - ${rentals.paidAmount}, 0)), 0)::text`,
        activeDeposit: sql<string>`coalesce(sum(${rentals.depositHeld}), 0)::text`,
      })
      .from(rentals)
      .where(and(eq(rentals.tenantId, tenantId), sql`${rentals.status} != 'canceled'`))
      .groupBy(rentals.customerId);

    const aggMap = new Map(rentalAgg.map((a) => [a.customerId, a]));

    res.json({
      customers: rows.map((c) => ({
        ...c,
        receivables: parseFloat(aggMap.get(c.id)?.receivables ?? '0'),
        activeDeposit: parseFloat(aggMap.get(c.id)?.activeDeposit ?? '0'),
      })),
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat data pelanggan.');
  }
});

const customerSchema = z.object({
  name: z.string().min(2).max(120),
  whatsapp: z.string().min(6).max(30),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().max(300).optional(),
  idNumber: z.string().max(40).optional(),
  idPhotoConsent: z.boolean().optional(),
  adminNotes: z.string().max(500).optional(),
});

opsRouter.post('/customers', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const parsed = customerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data pelanggan tidak valid.' });
      return;
    }
    const [created] = await db
      .insert(customers)
      .values({
        tenantId: req.activeTenantId!,
        name: parsed.data.name,
        whatsapp: parsed.data.whatsapp,
        email: parsed.data.email ?? '',
        address: parsed.data.address ?? '',
        idNumber: parsed.data.idNumber ?? '',
        idPhotoConsent: parsed.data.idPhotoConsent ?? false,
        adminNotes: parsed.data.adminNotes ?? '',
      })
      .returning();
    await recordAudit(req, 'create_customer', 'customer', created.id, { name: created.name });
    res.status(201).json({ customer: created });
  } catch (error) {
    handleError(res, error, 'Gagal menambahkan pelanggan.');
  }
});

opsRouter.post('/customers/:id/blacklist', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID pelanggan tidak valid.' });
      return;
    }
    const isBlacklisted = Boolean(req.body.isBlacklisted);
    const reason = String(req.body.reason ?? '').trim();

    const [updated] = await db
      .update(customers)
      .set({
        isBlacklisted,
        blacklistReason: isBlacklisted ? reason : '',
        blacklistedAt: isBlacklisted ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(and(eq(customers.id, id), eq(customers.tenantId, req.activeTenantId!)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
      return;
    }
    await recordAudit(req, isBlacklisted ? 'blacklist_customer' : 'unblacklist_customer', 'customer', id, { reason });
    res.json({ customer: updated });
  } catch (error) {
    handleError(res, error, 'Gagal memperbarui status blacklist pelanggan.');
  }
});

// ---------- BOOKINGS & ANTI DOUBLE-BOOKING ----------
opsRouter.post('/bookings/check-availability', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const productId = parsePositiveInt(req.body.productId);
    const startDate = new Date(req.body.startDate);
    const endDate = new Date(req.body.endDate);
    if (!productId || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      res.status(400).json({ error: 'Pilih produk dan rentang tanggal yang valid.' });
      return;
    }
    const result = await checkAvailabilityForRange(req.activeTenantId!, productId, startDate, endDate);
    res.json(result);
  } catch (error) {
    handleError(res, error, 'Gagal memeriksa ketersediaan barang.');
  }
});

opsRouter.get('/bookings', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: bookings.id,
        bookingCode: bookings.bookingCode,
        customerId: bookings.customerId,
        customerName: customers.name,
        customerWhatsapp: customers.whatsapp,
        startDate: bookings.startDate,
        endDate: bookings.endDate,
        durationHours: bookings.durationHours,
        durationUnit: bookings.durationUnit,
        status: bookings.status,
        source: bookings.source,
        subtotal: bookings.subtotal,
        discount: bookings.discount,
        depositAmount: bookings.depositAmount,
        extraFees: bookings.extraFees,
        totalAmount: bookings.totalAmount,
        paymentStatus: bookings.paymentStatus,
        customerNotes: bookings.customerNotes,
        createdAt: bookings.createdAt,
      })
      .from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .where(eq(bookings.tenantId, tenantId))
      .orderBy(desc(bookings.startDate));

    const items = await db
      .select({
        id: bookingItems.id,
        bookingId: bookingItems.bookingId,
        productId: bookingItems.productId,
        productName: products.name,
        unitCode: productUnits.unitCode,
        quantity: bookingItems.quantity,
        unitPrice: bookingItems.unitPrice,
        lineTotal: bookingItems.lineTotal,
      })
      .from(bookingItems)
      .innerJoin(products, eq(bookingItems.productId, products.id))
      .leftJoin(productUnits, eq(bookingItems.productUnitId, productUnits.id))
      .where(eq(bookingItems.tenantId, tenantId));

    const itemsByBooking = new Map<number, typeof items>();
    for (const item of items) {
      const list = itemsByBooking.get(item.bookingId) ?? [];
      list.push(item);
      itemsByBooking.set(item.bookingId, list);
    }

    res.json({
      bookings: rows.map((r) => ({ ...r, items: itemsByBooking.get(r.id) ?? [] })),
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat daftar booking.');
  }
});

const createBookingSchema = z.object({
  customerId: z.number().int().positive(),
  startDate: z.string(),
  endDate: z.string(),
  durationUnit: z.enum(['12h', '24h', 'weekly', 'monthly']).default('24h'),
  discount: z.union([z.number(), z.string()]).optional(),
  extraFees: z.union([z.number(), z.string()]).optional(),
  depositAmount: z.union([z.number(), z.string()]).optional(),
  customerNotes: z.string().max(600).optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        productUnitId: z.number().int().positive().nullable().optional(),
        quantity: z.number().int().positive().default(1),
      }),
    )
    .min(1),
});

opsRouter.post('/bookings', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Formulir booking tidak lengkap atau tidak valid.' });
      return;
    }
    const tenantId = req.activeTenantId!;
    const start = new Date(parsed.data.startDate);
    const end = new Date(parsed.data.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      res.status(400).json({ error: 'Tanggal pengembalian harus setelah tanggal pengambilan.' });
      return;
    }

    // Verify customer belongs to tenant & is not blacklisted
    const custRows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, parsed.data.customerId), eq(customers.tenantId, tenantId)))
      .limit(1);
    if (!custRows[0]) {
      res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
      return;
    }
    if (custRows[0].isBlacklisted) {
      res.status(400).json({ error: `Pelanggan sedang dalam daftar blacklist: ${custRows[0].blacklistReason || 'Cek admin'}` });
      return;
    }

    const durationHours = Math.max(12, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600)));
    const durationDays = Math.max(1, Math.ceil(durationHours / 24));

    let subtotal = 0;
    let depositCalc = 0;
    const preparedItems: Array<{
      productId: number;
      productUnitId: number | null;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];

    for (const item of parsed.data.items) {
      const avail = await checkAvailabilityForRange(tenantId, item.productId, start, end);
      if (avail.availableQty < item.quantity) {
        res.status(409).json({
          error: `Stok produk tidak mencukupi pada tanggal tersebut (tersedia ${avail.availableQty} unit). Double booking dicegah.`,
        });
        return;
      }

      const [prod] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, item.productId), eq(products.tenantId, tenantId)))
        .limit(1);
      if (!prod) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }

      const chosenUnitId =
        prod.trackingMode === 'serialized'
          ? item.productUnitId ?? avail.availableUnits[0]?.id ?? null
          : null;

      if (prod.trackingMode === 'serialized' && chosenUnitId) {
        const isFree = avail.availableUnits.some((u) => u.id === chosenUnitId);
        if (!isFree) {
          res.status(409).json({ error: 'Unit individual yang dipilih sudah dibooking atau disewa di tanggal tersebut.' });
          return;
        }
      }

      const rate = parseFloat(prod.price24h || prod.rentalPrice || '0');
      const lineTotal = rate * durationDays * item.quantity;
      subtotal += lineTotal;
      depositCalc += parseFloat(prod.depositDefault || '0') * item.quantity;

      preparedItems.push({
        productId: prod.id,
        productUnitId: chosenUnitId,
        quantity: item.quantity,
        unitPrice: rate,
        lineTotal,
      });
    }

    const discount = parseFloat(sanitizeDecimalString(parsed.data.discount, '0'));
    const extraFees = parseFloat(sanitizeDecimalString(parsed.data.extraFees, '0'));
    const depositAmount =
      parsed.data.depositAmount !== undefined
        ? parseFloat(sanitizeDecimalString(parsed.data.depositAmount, '0'))
        : depositCalc;
    const totalAmount = Math.max(0, subtotal - discount + extraFees);

    const seq = await nextSequenceCount(tenantId, 'bookings');
    const bookingCode = generateDocCode('BKG', seq);

    const created = await db.transaction(async (tx) => {
      const [b] = await tx
        .insert(bookings)
        .values({
          tenantId,
          customerId: custRows[0].id,
          bookingCode,
          startDate: start,
          endDate: end,
          durationHours,
          durationUnit: parsed.data.durationUnit,
          status: 'pending_confirmation',
          source: 'admin',
          subtotal: subtotal.toFixed(2),
          discount: discount.toFixed(2),
          extraFees: extraFees.toFixed(2),
          depositAmount: depositAmount.toFixed(2),
          totalAmount: totalAmount.toFixed(2),
          customerNotes: parsed.data.customerNotes ?? '',
          createdBy: req.authUser?.id ?? null,
        })
        .returning();

      for (const pi of preparedItems) {
        await tx.insert(bookingItems).values({
          tenantId,
          bookingId: b.id,
          productId: pi.productId,
          productUnitId: pi.productUnitId,
          quantity: pi.quantity,
          unitPrice: pi.unitPrice.toFixed(2),
          lineTotal: pi.lineTotal.toFixed(2),
        });
      }

      // Queue honest notification record (never claimed sent if provider unconfigured)
      await tx.insert(notifications).values({
        tenantId,
        channel: 'whatsapp',
        recipientName: custRows[0].name,
        recipientPhone: custRows[0].whatsapp,
        templateKey: 'booking_received',
        message: `Halo ${custRows[0].name}, booking ${bookingCode} telah diterima. Total sewa Rp${totalAmount.toLocaleString('id-ID')} + Deposit jaminan Rp${depositAmount.toLocaleString('id-ID')}.`,
        status: process.env['WHATSAPP_API_TOKEN'] ? 'queued' : 'pending_provider',
        errorMessage: process.env['WHATSAPP_API_TOKEN']
          ? null
          : 'Provider WhatsApp Business API belum dikonfigurasi.',
      });

      return b;
    });

    await recordAudit(req, 'create_booking', 'booking', created.id, { bookingCode, totalAmount });
    res.status(201).json({ booking: created });
  } catch (error) {
    handleError(res, error, 'Gagal membuat booking.');
  }
});

opsRouter.patch('/bookings/:id/status', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const status = String(req.body.status ?? '');
    const allowed = [
      'pending_confirmation',
      'awaiting_payment',
      'paid',
      'ready_for_pickup',
      'active',
      'completed',
      'canceled',
    ];
    if (!id || !allowed.includes(status)) {
      res.status(400).json({ error: 'Status booking tidak valid.' });
      return;
    }

    const [updated] = await db
      .update(bookings)
      .set({
        status,
        paymentStatus: status === 'paid' ? 'paid' : undefined,
        updatedAt: new Date(),
      })
      .where(and(eq(bookings.id, id), eq(bookings.tenantId, req.activeTenantId!)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Booking tidak ditemukan.' });
      return;
    }
    await recordAudit(req, 'update_booking_status', 'booking', id, { status });
    res.json({ booking: updated });
  } catch (error) {
    handleError(res, error, 'Gagal memperbarui status booking.');
  }
});

// Convert Booking -> Active Rental
opsRouter.post('/bookings/:id/convert', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const bookingId = parsePositiveInt(req.params.id);
    if (!bookingId) {
      res.status(400).json({ error: 'ID booking tidak valid.' });
      return;
    }

    const [b] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, tenantId)))
      .limit(1);
    if (!b) {
      res.status(404).json({ error: 'Booking tidak ditemukan.' });
      return;
    }

    const bItems = await db
      .select()
      .from(bookingItems)
      .where(and(eq(bookingItems.bookingId, bookingId), eq(bookingItems.tenantId, tenantId)));

    const rentalSeq = await nextSequenceCount(tenantId, 'rentals');
    const rentalCode = generateDocCode('RNT', rentalSeq);
    const invSeq = await nextSequenceCount(tenantId, 'invoices');
    const invoiceNumber = generateDocCode('INV', invSeq);

    const accList = await db
      .select()
      .from(accounts)
      .where(eq(accounts.tenantId, tenantId))
      .limit(1);
    const defaultAccount = accList[0];
    const paidAmount = parseFloat(String(req.body.paidAmount ?? b.totalAmount));
    const depositHeld = parseFloat(String(req.body.depositReceived ?? b.depositAmount));

    const createdRental = await db.transaction(async (tx) => {
      const [rental] = await tx
        .insert(rentals)
        .values({
          tenantId,
          branchId: b.branchId,
          bookingId: b.id,
          customerId: b.customerId,
          rentalCode,
          transactionType: 'rental',
          status: 'active',
          pickupAt: new Date(),
          dueAt: b.endDate,
          subtotal: b.subtotal,
          discount: b.discount,
          extraFees: b.extraFees,
          depositRequired: b.depositAmount,
          depositHeld: depositHeld.toFixed(2),
          totalAmount: b.totalAmount,
          paidAmount: paidAmount.toFixed(2),
          paymentMethod: String(req.body.paymentMethod ?? 'transfer'),
          handoverNotes: String(req.body.handoverNotes ?? b.customerNotes ?? ''),
          createdBy: req.authUser?.id ?? null,
        })
        .returning();

      for (const bi of bItems) {
        await tx.insert(rentalItems).values({
          tenantId,
          rentalId: rental.id,
          productId: bi.productId,
          productUnitId: bi.productUnitId,
          itemType: 'rent',
          quantity: bi.quantity,
          unitPrice: bi.unitPrice,
          lineTotal: bi.lineTotal,
          conditionOut: 'baik',
        });

        if (bi.productUnitId) {
          await tx
            .update(productUnits)
            .set({ status: 'rented', updatedAt: new Date() })
            .where(and(eq(productUnits.id, bi.productUnitId), eq(productUnits.tenantId, tenantId)));
        } else {
          await tx
            .update(products)
            .set({
              stockAvailable: sql`greatest(${products.stockAvailable} - ${bi.quantity}, 0)`,
              stockRented: sql`${products.stockRented} + ${bi.quantity}`,
              updatedAt: new Date(),
            })
            .where(and(eq(products.id, bi.productId), eq(products.tenantId, tenantId)));
        }

        await tx.insert(inventoryMovements).values({
          tenantId,
          productId: bi.productId,
          productUnitId: bi.productUnitId,
          movementType: 'rental_out',
          quantity: -bi.quantity,
          referenceType: 'rental',
          referenceId: rental.id,
          note: `Serah terima booking ${b.bookingCode} -> ${rentalCode}`,
          createdBy: req.authUser?.id ?? null,
        });
      }

      const [inv] = await tx
        .insert(invoices)
        .values({
          tenantId,
          rentalId: rental.id,
          bookingId: b.id,
          customerId: b.customerId,
          invoiceNumber,
          type: 'rental',
          status: paidAmount >= parseFloat(b.totalAmount) ? 'paid' : paidAmount > 0 ? 'partial' : 'issued',
          subtotal: b.subtotal,
          discount: b.discount,
          totalAmount: b.totalAmount,
          depositAmount: depositHeld.toFixed(2),
          paidAmount: paidAmount.toFixed(2),
          qrPayload: `RENTALPRO:${invoiceNumber}:${b.totalAmount}`,
        })
        .returning();

      if (paidAmount > 0) {
        await tx.insert(payments).values({
          tenantId,
          rentalId: rental.id,
          bookingId: b.id,
          invoiceId: inv.id,
          accountId: defaultAccount?.id ?? null,
          category: 'rental',
          method: String(req.body.paymentMethod ?? 'transfer'),
          amount: paidAmount.toFixed(2),
          status: 'settled',
          notes: `Pembayaran sewa ${rentalCode}`,
          recordedBy: req.authUser?.id ?? null,
        });
        await tx.insert(cashTransactions).values({
          tenantId,
          accountId: defaultAccount?.id ?? null,
          direction: 'in',
          sourceType: 'payment',
          sourceId: rental.id,
          amount: paidAmount.toFixed(2),
          description: `Pembayaran sewa ${rentalCode}`,
          recordedBy: req.authUser?.id ?? null,
        });
        if (defaultAccount) {
          await tx
            .update(accounts)
            .set({ balance: sql`${accounts.balance} + ${paidAmount}` })
            .where(eq(accounts.id, defaultAccount.id));
        }
      }

      if (depositHeld > 0) {
        await tx.insert(deposits).values({
          tenantId,
          customerId: b.customerId,
          rentalId: rental.id,
          accountId: defaultAccount?.id ?? null,
          type: 'received',
          amount: depositHeld.toFixed(2),
          paymentMethod: String(req.body.paymentMethod ?? 'transfer'),
          notes: `Deposit kewajiban ${rentalCode}`,
          createdBy: req.authUser?.id ?? null,
        });
        await tx.insert(cashTransactions).values({
          tenantId,
          accountId: defaultAccount?.id ?? null,
          direction: 'in',
          sourceType: 'deposit_in',
          sourceId: rental.id,
          amount: depositHeld.toFixed(2),
          description: `Deposit jaminan ${rentalCode} (bukan omzet)`,
          recordedBy: req.authUser?.id ?? null,
        });
      }

      await tx
        .update(bookings)
        .set({ status: 'active', paymentStatus: 'paid', updatedAt: new Date() })
        .where(eq(bookings.id, b.id));

      return rental;
    });

    for (const bi of bItems) {
      await recalculateProductStock(tenantId, bi.productId);
    }

    await recordAudit(req, 'convert_booking', 'rental', createdRental.id, { bookingCode: b.bookingCode, rentalCode });
    res.status(201).json({ rental: createdRental });
  } catch (error) {
    handleError(res, error, 'Gagal mengonversi booking menjadi transaksi sewa.');
  }
});

// ---------- RENTALS & POS CHECKOUT ----------
opsRouter.get('/rentals', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: rentals.id,
        rentalCode: rentals.rentalCode,
        transactionType: rentals.transactionType,
        customerId: rentals.customerId,
        customerName: customers.name,
        customerWhatsapp: customers.whatsapp,
        status: rentals.status,
        pickupAt: rentals.pickupAt,
        dueAt: rentals.dueAt,
        returnedAt: rentals.returnedAt,
        subtotal: rentals.subtotal,
        discount: rentals.discount,
        tax: rentals.tax,
        lateFee: rentals.lateFee,
        damageFee: rentals.damageFee,
        depositRequired: rentals.depositRequired,
        depositHeld: rentals.depositHeld,
        depositRefunded: rentals.depositRefunded,
        totalAmount: rentals.totalAmount,
        paidAmount: rentals.paidAmount,
        paymentMethod: rentals.paymentMethod,
        handoverNotes: rentals.handoverNotes,
        returnNotes: rentals.returnNotes,
        createdAt: rentals.createdAt,
      })
      .from(rentals)
      .innerJoin(customers, eq(rentals.customerId, customers.id))
      .where(eq(rentals.tenantId, tenantId))
      .orderBy(desc(rentals.createdAt));

    const items = await db
      .select({
        id: rentalItems.id,
        rentalId: rentalItems.rentalId,
        productId: rentalItems.productId,
        categoryId: products.categoryId,
        productName: products.name,
        sku: products.sku,
        unitCode: productUnits.unitCode,
        productUnitId: rentalItems.productUnitId,
        itemType: rentalItems.itemType,
        quantity: rentalItems.quantity,
        unitPrice: rentalItems.unitPrice,
        lineTotal: rentalItems.lineTotal,
        conditionOut: rentalItems.conditionOut,
        checklistTemplate: categories.checklistTemplate,
      })
      .from(rentalItems)
      .innerJoin(products, eq(rentalItems.productId, products.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(productUnits, eq(rentalItems.productUnitId, productUnits.id))
      .where(eq(rentalItems.tenantId, tenantId));

    const map = new Map<number, typeof items>();
    for (const it of items) {
      const arr = map.get(it.rentalId) ?? [];
      arr.push(it);
      map.set(it.rentalId, arr);
    }

    res.json({
      rentals: rows.map((r) => ({ ...r, items: map.get(r.id) ?? [] })),
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat transaksi rental.');
  }
});

const createRentalSchema = z.object({
  customerId: z.number().int().positive(),
  transactionType: z.enum(['rental', 'pos_sale', 'pos_mixed']).default('rental'),
  dueAt: z.string().optional(),
  discount: z.union([z.number(), z.string()]).optional(),
  taxPercent: z.union([z.number(), z.string()]).optional(),
  depositHeld: z.union([z.number(), z.string()]).optional(),
  paidAmount: z.union([z.number(), z.string()]).optional(),
  paymentMethod: z.enum(['cash', 'transfer', 'qris', 'gateway']).default('cash'),
  accountId: z.number().int().positive().nullable().optional(),
  handoverNotes: z.string().max(600).optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        productUnitId: z.number().int().positive().nullable().optional(),
        itemType: z.enum(['rent', 'sale']).default('rent'),
        quantity: z.number().int().positive().default(1),
        days: z.number().int().positive().default(1),
      }),
    )
    .min(1),
});

opsRouter.post('/rentals', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const parsed = createRentalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data transaksi tidak lengkap.' });
      return;
    }
    const tenantId = req.activeTenantId!;
    const [cust] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, parsed.data.customerId), eq(customers.tenantId, tenantId)))
      .limit(1);
    if (!cust) {
      res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
      return;
    }
    if (cust.isBlacklisted) {
      res.status(400).json({ error: 'Pelanggan berada dalam daftar blacklist dan tidak dapat bertransaksi.' });
      return;
    }

    const pickupAt = new Date();
    const dueAt = parsed.data.dueAt
      ? new Date(parsed.data.dueAt)
      : new Date(pickupAt.getTime() + 24 * 3600 * 1000);

    let subtotal = 0;
    let depositAuto = 0;
    const prepared: Array<{
      productId: number;
      trackingMode: string;
      productUnitId: number | null;
      itemType: 'rent' | 'sale';
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];

    for (const item of parsed.data.items) {
      const [prod] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, item.productId), eq(products.tenantId, tenantId)))
        .limit(1);
      if (!prod) {
        res.status(404).json({ error: 'Salah satu produk tidak ditemukan.' });
        return;
      }

      if (prod.stockAvailable < item.quantity) {
        res.status(409).json({
          error: `Stok ${prod.name} tidak cukup (tersedia ${prod.stockAvailable}).`,
        });
        return;
      }

      let unitId: number | null = null;
      if (prod.trackingMode === 'serialized' && item.itemType === 'rent') {
        const freeUnits = await db
          .select()
          .from(productUnits)
          .where(
            and(
              eq(productUnits.tenantId, tenantId),
              eq(productUnits.productId, prod.id),
              eq(productUnits.status, 'available'),
            ),
          );
        const chosen = item.productUnitId
          ? freeUnits.find((u) => u.id === item.productUnitId)
          : freeUnits[0];
        if (!chosen) {
          res.status(409).json({ error: `Unit individual untuk ${prod.name} tidak tersedia.` });
          return;
        }
        unitId = chosen.id;
      }

      const unitPrice =
        item.itemType === 'sale'
          ? parseFloat(prod.salePrice || '0')
          : parseFloat(prod.price24h || prod.rentalPrice || '0');
      const multiplier = item.itemType === 'sale' ? 1 : item.days;
      const lineTotal = unitPrice * multiplier * item.quantity;
      subtotal += lineTotal;
      if (item.itemType === 'rent') {
        depositAuto += parseFloat(prod.depositDefault || '0') * item.quantity;
      }

      prepared.push({
        productId: prod.id,
        trackingMode: prod.trackingMode,
        productUnitId: unitId,
        itemType: item.itemType,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
      });
    }

    const discount = parseFloat(sanitizeDecimalString(parsed.data.discount, '0'));
    const taxPercent = parseFloat(sanitizeDecimalString(parsed.data.taxPercent, '0'));
    const taxable = Math.max(0, subtotal - discount);
    const tax = (taxable * taxPercent) / 100;
    const totalAmount = taxable + tax;
    const depositHeld =
      parsed.data.transactionType === 'pos_sale'
        ? 0
        : parsed.data.depositHeld !== undefined
          ? parseFloat(sanitizeDecimalString(parsed.data.depositHeld, '0'))
          : depositAuto;
    const paidAmount =
      parsed.data.paidAmount !== undefined
        ? parseFloat(sanitizeDecimalString(parsed.data.paidAmount, '0'))
        : totalAmount;

    const seq = await nextSequenceCount(tenantId, 'rentals');
    const prefix = parsed.data.transactionType === 'pos_sale' ? 'POS' : 'RNT';
    const rentalCode = generateDocCode(prefix, seq);
    const invSeq = await nextSequenceCount(tenantId, 'invoices');
    const invoiceNumber = generateDocCode('INV', invSeq);

    const hasRentItems = prepared.some((p) => p.itemType === 'rent');

    // Determine target account
    let targetAccountId = parsed.data.accountId ?? null;
    if (!targetAccountId) {
      const targetType =
        parsed.data.paymentMethod === 'cash'
          ? 'cash'
          : parsed.data.paymentMethod === 'qris'
            ? 'qris'
            : 'bank';
      const accRows = await db
        .select()
        .from(accounts)
        .where(and(eq(accounts.tenantId, tenantId), eq(accounts.type, targetType)))
        .limit(1);
      targetAccountId = accRows[0]?.id ?? null;
    }

    const result = await db.transaction(async (tx) => {
      const [rental] = await tx
        .insert(rentals)
        .values({
          tenantId,
          customerId: cust.id,
          rentalCode,
          transactionType: parsed.data.transactionType,
          status: hasRentItems ? 'active' : 'completed',
          pickupAt,
          dueAt,
          returnedAt: hasRentItems ? null : new Date(),
          subtotal: subtotal.toFixed(2),
          discount: discount.toFixed(2),
          tax: tax.toFixed(2),
          depositRequired: depositHeld.toFixed(2),
          depositHeld: depositHeld.toFixed(2),
          totalAmount: totalAmount.toFixed(2),
          paidAmount: paidAmount.toFixed(2),
          paymentMethod: parsed.data.paymentMethod,
          handoverNotes: parsed.data.handoverNotes ?? '',
          createdBy: req.authUser?.id ?? null,
        })
        .returning();

      for (const p of prepared) {
        await tx.insert(rentalItems).values({
          tenantId,
          rentalId: rental.id,
          productId: p.productId,
          productUnitId: p.productUnitId,
          itemType: p.itemType,
          quantity: p.quantity,
          unitPrice: p.unitPrice.toFixed(2),
          lineTotal: p.lineTotal.toFixed(2),
          conditionOut: 'baik',
        });

        if (p.itemType === 'sale') {
          await tx
            .update(products)
            .set({
              stockTotal: sql`greatest(${products.stockTotal} - ${p.quantity}, 0)`,
              stockAvailable: sql`greatest(${products.stockAvailable} - ${p.quantity}, 0)`,
              updatedAt: new Date(),
            })
            .where(and(eq(products.id, p.productId), eq(products.tenantId, tenantId)));
        } else if (p.productUnitId) {
          await tx
            .update(productUnits)
            .set({ status: 'rented', updatedAt: new Date() })
            .where(and(eq(productUnits.id, p.productUnitId), eq(productUnits.tenantId, tenantId)));
        } else {
          await tx
            .update(products)
            .set({
              stockAvailable: sql`greatest(${products.stockAvailable} - ${p.quantity}, 0)`,
              stockRented: sql`${products.stockRented} + ${p.quantity}`,
              updatedAt: new Date(),
            })
            .where(and(eq(products.id, p.productId), eq(products.tenantId, tenantId)));
        }

        await tx.insert(inventoryMovements).values({
          tenantId,
          productId: p.productId,
          productUnitId: p.productUnitId,
          movementType: p.itemType === 'sale' ? 'sale' : 'rental_out',
          quantity: -p.quantity,
          referenceType: 'rental',
          referenceId: rental.id,
          note: `${p.itemType === 'sale' ? 'Penjualan POS' : 'Sewa keluar'} ${rentalCode}`,
          createdBy: req.authUser?.id ?? null,
        });
      }

      const [inv] = await tx
        .insert(invoices)
        .values({
          tenantId,
          rentalId: rental.id,
          customerId: cust.id,
          invoiceNumber,
          type: hasRentItems ? 'rental' : 'pos',
          status: paidAmount >= totalAmount ? 'paid' : paidAmount > 0 ? 'partial' : 'issued',
          issuedAt: pickupAt,
          dueAt,
          subtotal: subtotal.toFixed(2),
          discount: discount.toFixed(2),
          tax: tax.toFixed(2),
          totalAmount: totalAmount.toFixed(2),
          depositAmount: depositHeld.toFixed(2),
          paidAmount: paidAmount.toFixed(2),
          qrPayload: `RENTALPRO:${invoiceNumber}:${totalAmount.toFixed(0)}`,
        })
        .returning();

      if (paidAmount > 0) {
        await tx.insert(payments).values({
          tenantId,
          rentalId: rental.id,
          invoiceId: inv.id,
          accountId: targetAccountId,
          category: hasRentItems ? 'rental' : 'sale',
          method: parsed.data.paymentMethod,
          amount: paidAmount.toFixed(2),
          status: 'settled',
          notes: `Pembayaran ${rentalCode}`,
          recordedBy: req.authUser?.id ?? null,
        });
        await tx.insert(cashTransactions).values({
          tenantId,
          accountId: targetAccountId,
          direction: 'in',
          sourceType: 'payment',
          sourceId: rental.id,
          amount: paidAmount.toFixed(2),
          description: `Pembayaran ${rentalCode} (${cust.name})`,
          recordedBy: req.authUser?.id ?? null,
        });
        if (targetAccountId) {
          await tx
            .update(accounts)
            .set({ balance: sql`${accounts.balance} + ${paidAmount}` })
            .where(eq(accounts.id, targetAccountId));
        }
      }

      if (depositHeld > 0) {
        await tx.insert(deposits).values({
          tenantId,
          customerId: cust.id,
          rentalId: rental.id,
          accountId: targetAccountId,
          type: 'received',
          amount: depositHeld.toFixed(2),
          paymentMethod: parsed.data.paymentMethod,
          notes: `Deposit kewajiban ${rentalCode} (terpisah dari omzet)`,
          createdBy: req.authUser?.id ?? null,
        });
        await tx.insert(cashTransactions).values({
          tenantId,
          accountId: targetAccountId,
          direction: 'in',
          sourceType: 'deposit_in',
          sourceId: rental.id,
          amount: depositHeld.toFixed(2),
          description: `Deposit pelanggan ${rentalCode}`,
          recordedBy: req.authUser?.id ?? null,
        });
        if (targetAccountId) {
          await tx
            .update(accounts)
            .set({ balance: sql`${accounts.balance} + ${depositHeld}` })
            .where(eq(accounts.id, targetAccountId));
        }
      }

      await tx
        .update(customers)
        .set({
          totalRentals: sql`${customers.totalRentals} + 1`,
          totalPaid: sql`${customers.totalPaid} + ${paidAmount}`,
          updatedAt: new Date(),
        })
        .where(eq(customers.id, cust.id));

      return { rental, invoice: inv };
    });

    for (const p of prepared) {
      if (p.trackingMode === 'serialized') {
        await recalculateProductStock(tenantId, p.productId);
      }
    }

    await recordAudit(req, 'create_rental', 'rental', result.rental.id, { rentalCode, totalAmount });
    res.status(201).json(result);
  } catch (error) {
    handleError(res, error, 'Gagal menyimpan transaksi.');
  }
});

// Return Rental with Checklist, Late Fee, Damage Fee, and Deposit Liability Reconciliation
opsRouter.post('/rentals/:id/return', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rentalId = parsePositiveInt(req.params.id);
    if (!rentalId) {
      res.status(400).json({ error: 'ID transaksi tidak valid.' });
      return;
    }

    const [rental] = await db
      .select()
      .from(rentals)
      .where(and(eq(rentals.id, rentalId), eq(rentals.tenantId, tenantId)))
      .limit(1);
    if (!rental) {
      res.status(404).json({ error: 'Transaksi rental tidak ditemukan.' });
      return;
    }
    if (rental.status === 'completed') {
      res.status(400).json({ error: 'Transaksi ini sudah dikembalikan sebelumnya.' });
      return;
    }

    const items = await db
      .select()
      .from(rentalItems)
      .where(and(eq(rentalItems.rentalId, rentalId), eq(rentalItems.tenantId, tenantId)));

    const now = new Date();
    const diffMs = now.getTime() - new Date(rental.dueAt).getTime();
    const lateHours = diffMs > 0 ? Math.ceil(diffMs / (1000 * 3600)) : 0;

    const lateFee = parseFloat(sanitizeDecimalString(req.body.lateFee, '0'));
    const damageFee = parseFloat(sanitizeDecimalString(req.body.damageFee, '0'));
    const missingFee = parseFloat(sanitizeDecimalString(req.body.missingFee, '0'));
    const totalPenalties = lateFee + damageFee + missingFee;
    const depositHeld = parseFloat(rental.depositHeld || '0');
    const depositDeducted = Math.min(depositHeld, totalPenalties);
    const depositRefunded = Math.max(0, depositHeld - depositDeducted);
    const notes = String(req.body.notes ?? '');
    const checklist: Array<{ itemLabel: string; isOk: boolean; repairCost?: number; note?: string }> =
      Array.isArray(req.body.checklist) ? req.body.checklist : [];
    const sendDamagedIds: number[] = Array.isArray(req.body.damagedProductIds)
      ? req.body.damagedProductIds.map((x: unknown) => Number(x)).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];

    const accList = await db.select().from(accounts).where(eq(accounts.tenantId, tenantId)).limit(1);
    const targetAccountId = accList[0]?.id ?? null;

    await db.transaction(async (tx) => {
      const [ret] = await tx
        .insert(rentalReturns)
        .values({
          tenantId,
          rentalId,
          checkedBy: req.authUser?.id ?? null,
          lateHours,
          lateFee: lateFee.toFixed(2),
          damageFee: damageFee.toFixed(2),
          missingFee: missingFee.toFixed(2),
          depositDeducted: depositDeducted.toFixed(2),
          depositRefunded: depositRefunded.toFixed(2),
          notes,
        })
        .returning();

      for (const ch of checklist) {
        await tx.insert(returnChecklists).values({
          tenantId,
          returnId: ret.id,
          itemLabel: String(ch.itemLabel ?? 'Pemeriksaan'),
          isOk: Boolean(ch.isOk),
          repairCost: sanitizeDecimalString(ch.repairCost, '0'),
          note: String(ch.note ?? ''),
        });
      }

      for (const it of items) {
        if (it.itemType !== 'rent') continue;
        const isDamaged = sendDamagedIds.includes(it.productId);
        if (it.productUnitId) {
          await tx
            .update(productUnits)
            .set({
              status: isDamaged ? 'repairing' : 'available',
              condition: isDamaged ? 'perlu_servis' : 'baik',
              updatedAt: new Date(),
            })
            .where(eq(productUnits.id, it.productUnitId));
        } else {
          await tx
            .update(products)
            .set({
              stockRented: sql`greatest(${products.stockRented} - ${it.quantity}, 0)`,
              stockAvailable: isDamaged
                ? products.stockAvailable
                : sql`${products.stockAvailable} + ${it.quantity}`,
              stockDamaged: isDamaged
                ? sql`${products.stockDamaged} + ${it.quantity}`
                : products.stockDamaged,
              updatedAt: new Date(),
            })
            .where(eq(products.id, it.productId));
        }

        if (isDamaged) {
          await tx.insert(maintenanceRecords).values({
            tenantId,
            productId: it.productId,
            productUnitId: it.productUnitId,
            technicianName: 'Tim Teknisi',
            type: 'repair',
            status: 'in_progress',
            issueDescription: notes || `Ditemukan kerusakan saat pengembalian ${rental.rentalCode}`,
            repairCost: damageFee.toFixed(2),
            scheduledDate: now.toISOString().slice(0, 10),
          });
        }

        await tx.insert(inventoryMovements).values({
          tenantId,
          productId: it.productId,
          productUnitId: it.productUnitId,
          movementType: 'rental_in',
          quantity: it.quantity,
          referenceType: 'return',
          referenceId: ret.id,
          note: `Pengembalian ${rental.rentalCode}${isDamaged ? ' (masuk perbaikan)' : ''}`,
          createdBy: req.authUser?.id ?? null,
        });
      }

      if (depositDeducted > 0) {
        await tx.insert(deposits).values({
          tenantId,
          customerId: rental.customerId,
          rentalId,
          accountId: targetAccountId,
          type: damageFee + missingFee >= lateFee ? 'deducted_damage' : 'deducted_late',
          amount: depositDeducted.toFixed(2),
          notes: `Potongan denda/kerusakan dari deposit ${rental.rentalCode}`,
          createdBy: req.authUser?.id ?? null,
        });
        await tx.insert(payments).values({
          tenantId,
          rentalId,
          accountId: targetAccountId,
          category: lateFee > 0 ? 'late_fee' : 'damage_fee',
          method: 'transfer',
          amount: depositDeducted.toFixed(2),
          status: 'settled',
          notes: `Pendapatan denda/kerusakan dari potongan deposit ${rental.rentalCode}`,
          recordedBy: req.authUser?.id ?? null,
        });
      }

      if (depositRefunded > 0) {
        await tx.insert(deposits).values({
          tenantId,
          customerId: rental.customerId,
          rentalId,
          accountId: targetAccountId,
          type: 'refunded',
          amount: depositRefunded.toFixed(2),
          notes: `Pengembalian sisa deposit ${rental.rentalCode}`,
          createdBy: req.authUser?.id ?? null,
        });
        await tx.insert(cashTransactions).values({
          tenantId,
          accountId: targetAccountId,
          direction: 'out',
          sourceType: 'deposit_out',
          sourceId: rentalId,
          amount: depositRefunded.toFixed(2),
          description: `Refund deposit ${rental.rentalCode}`,
          recordedBy: req.authUser?.id ?? null,
        });
        if (targetAccountId) {
          await tx
            .update(accounts)
            .set({ balance: sql`${accounts.balance} - ${depositRefunded}` })
            .where(eq(accounts.id, targetAccountId));
        }
      }

      await tx
        .update(rentals)
        .set({
          status: 'completed',
          returnedAt: now,
          lateFee: lateFee.toFixed(2),
          damageFee: (damageFee + missingFee).toFixed(2),
          depositHeld: '0',
          depositRefunded: depositRefunded.toFixed(2),
          returnNotes: notes,
          updatedAt: now,
        })
        .where(eq(rentals.id, rentalId));

      if (rental.bookingId) {
        await tx
          .update(bookings)
          .set({ status: 'completed', updatedAt: now })
          .where(eq(bookings.id, rental.bookingId));
      }
    });

    for (const it of items) {
      await recalculateProductStock(tenantId, it.productId);
    }

    await recordAudit(req, 'return_rental', 'rental', rentalId, { lateFee, damageFee, depositRefunded });
    res.json({
      success: true,
      lateHours,
      depositDeducted,
      depositRefunded,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memproses pengembalian barang.');
  }
});

// ---------- INVOICES + QR ----------
opsRouter.get('/invoices', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        rentalId: invoices.rentalId,
        customerName: customers.name,
        customerWhatsapp: customers.whatsapp,
        type: invoices.type,
        status: invoices.status,
        issuedAt: invoices.issuedAt,
        dueAt: invoices.dueAt,
        subtotal: invoices.subtotal,
        discount: invoices.discount,
        tax: invoices.tax,
        totalAmount: invoices.totalAmount,
        depositAmount: invoices.depositAmount,
        paidAmount: invoices.paidAmount,
        qrPayload: invoices.qrPayload,
      })
      .from(invoices)
      .leftJoin(customers, eq(invoices.customerId, customers.id))
      .where(eq(invoices.tenantId, tenantId))
      .orderBy(desc(invoices.issuedAt));
    res.json({ invoices: rows });
  } catch (error) {
    handleError(res, error, 'Gagal memuat daftar invoice.');
  }
});

opsRouter.get('/invoices/:id/qr', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID invoice tidak valid.' });
      return;
    }
    const [inv] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.tenantId, req.activeTenantId!)))
      .limit(1);
    if (!inv) {
      res.status(404).json({ error: 'Invoice tidak ditemukan.' });
      return;
    }
    const dataUrl = await QRCode.toDataURL(inv.qrPayload || inv.invoiceNumber, { width: 220, margin: 1 });
    res.json({ qrDataUrl: dataUrl, payload: inv.qrPayload || inv.invoiceNumber });
  } catch (error) {
    handleError(res, error, 'Gagal membuat kode QR.');
  }
});

// ---------- FINANCE & ACCOUNTING ----------
opsRouter.get('/finance/overview', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const [accList, expList, payList, depList, cashList] = await Promise.all([
      db.select().from(accounts).where(eq(accounts.tenantId, tenantId)).orderBy(accounts.id),
      db.select().from(expenses).where(eq(expenses.tenantId, tenantId)).orderBy(desc(expenses.createdAt)),
      db.select().from(payments).where(eq(payments.tenantId, tenantId)).orderBy(desc(payments.paidAt)),
      db
        .select({
          id: deposits.id,
          customerName: customers.name,
          type: deposits.type,
          amount: deposits.amount,
          paymentMethod: deposits.paymentMethod,
          notes: deposits.notes,
          createdAt: deposits.createdAt,
        })
        .from(deposits)
        .innerJoin(customers, eq(deposits.customerId, customers.id))
        .where(eq(deposits.tenantId, tenantId))
        .orderBy(desc(deposits.createdAt)),
      db
        .select({
          id: cashTransactions.id,
          direction: cashTransactions.direction,
          sourceType: cashTransactions.sourceType,
          amount: cashTransactions.amount,
          description: cashTransactions.description,
          occurredAt: cashTransactions.occurredAt,
        })
        .from(cashTransactions)
        .where(eq(cashTransactions.tenantId, tenantId))
        .orderBy(desc(cashTransactions.occurredAt))
        .limit(40),
    ]);

    const revenueTotal = payList
      .filter((p) => p.status === 'settled')
      .reduce((s, p) => s + parseFloat(p.amount), 0);
    const expenseTotal = expList.reduce((s, e) => s + parseFloat(e.amount), 0);
    const depositIn = depList.filter((d) => d.type === 'received').reduce((s, d) => s + parseFloat(d.amount), 0);
    const depositOut = depList.filter((d) => d.type !== 'received').reduce((s, d) => s + parseFloat(d.amount), 0);

    res.json({
      summary: {
        revenueTotal,
        expenseTotal,
        netProfit: revenueTotal - expenseTotal,
        depositLiability: Math.max(0, depositIn - depositOut),
        cashBalanceTotal: accList.reduce((s, a) => s + parseFloat(a.balance), 0),
      },
      accounts: accList,
      expenses: expList,
      payments: payList,
      deposits: depList,
      cashTransactions: cashList,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat ringkasan keuangan.');
  }
});

opsRouter.post('/finance/expenses', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const description = String(req.body.description ?? '').trim();
    const category = String(req.body.category ?? 'operational');
    const amount = parseFloat(sanitizeDecimalString(req.body.amount, '0'));
    const expenseDate = String(req.body.expenseDate || new Date().toISOString().slice(0, 10));
    const accountId = req.body.accountId ? parsePositiveInt(req.body.accountId) : null;

    if (!description || amount <= 0) {
      res.status(400).json({ error: 'Keterangan dan nominal pengeluaran wajib diisi.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [exp] = await tx
        .insert(expenses)
        .values({
          tenantId,
          accountId,
          category,
          description,
          amount: amount.toFixed(2),
          expenseDate,
          referenceNo: String(req.body.referenceNo ?? ''),
          recordedBy: req.authUser?.id ?? null,
        })
        .returning();

      await tx.insert(cashTransactions).values({
        tenantId,
        accountId,
        direction: 'out',
        sourceType: 'expense',
        sourceId: exp.id,
        amount: amount.toFixed(2),
        description: `Pengeluaran: ${description}`,
        recordedBy: req.authUser?.id ?? null,
      });

      if (accountId) {
        await tx
          .update(accounts)
          .set({ balance: sql`${accounts.balance} - ${amount}` })
          .where(and(eq(accounts.id, accountId), eq(accounts.tenantId, tenantId)));
      }
      return exp;
    });

    await recordAudit(req, 'create_expense', 'expense', created.id, { amount, category });
    res.status(201).json({ expense: created });
  } catch (error) {
    handleError(res, error, 'Gagal mencatat pengeluaran.');
  }
});

// ---------- MAINTENANCE ----------
opsRouter.get('/maintenance', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: maintenanceRecords.id,
        productId: maintenanceRecords.productId,
        productName: products.name,
        productUnitId: maintenanceRecords.productUnitId,
        unitCode: productUnits.unitCode,
        technicianName: maintenanceRecords.technicianName,
        type: maintenanceRecords.type,
        status: maintenanceRecords.status,
        issueDescription: maintenanceRecords.issueDescription,
        repairCost: maintenanceRecords.repairCost,
        scheduledDate: maintenanceRecords.scheduledDate,
        completedAt: maintenanceRecords.completedAt,
        notes: maintenanceRecords.notes,
        createdAt: maintenanceRecords.createdAt,
      })
      .from(maintenanceRecords)
      .innerJoin(products, eq(maintenanceRecords.productId, products.id))
      .leftJoin(productUnits, eq(maintenanceRecords.productUnitId, productUnits.id))
      .where(eq(maintenanceRecords.tenantId, req.activeTenantId!))
      .orderBy(desc(maintenanceRecords.createdAt));
    res.json({ records: rows });
  } catch (error) {
    handleError(res, error, 'Gagal memuat jadwal maintenance.');
  }
});

opsRouter.post('/maintenance', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const productId = parsePositiveInt(req.body.productId);
    const productUnitId = req.body.productUnitId ? parsePositiveInt(req.body.productUnitId) : null;
    const issueDescription = String(req.body.issueDescription ?? '').trim();
    if (!productId || !issueDescription) {
      res.status(400).json({ error: 'Pilih barang dan jelaskan kerusakan atau jadwal perawatan.' });
      return;
    }

    const repairCost = sanitizeDecimalString(req.body.repairCost, '0');
    const status = String(req.body.status || 'in_progress');

    const [created] = await db
      .insert(maintenanceRecords)
      .values({
        tenantId,
        productId,
        productUnitId,
        technicianName: String(req.body.technicianName || 'Tim Teknisi'),
        type: String(req.body.type || 'repair'),
        status,
        issueDescription,
        repairCost,
        scheduledDate: String(req.body.scheduledDate || new Date().toISOString().slice(0, 10)),
        notes: String(req.body.notes ?? ''),
      })
      .returning();

    if (status === 'in_progress' && productUnitId) {
      await db
        .update(productUnits)
        .set({ status: 'repairing', condition: 'perlu_servis', updatedAt: new Date() })
        .where(and(eq(productUnits.id, productUnitId), eq(productUnits.tenantId, tenantId)));
      await recalculateProductStock(tenantId, productId);
    }

    await recordAudit(req, 'create_maintenance', 'maintenance', created.id, { productId, status });
    res.status(201).json({ record: created });
  } catch (error) {
    handleError(res, error, 'Gagal membuat catatan perawatan.');
  }
});

opsRouter.patch('/maintenance/:id', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const id = parsePositiveInt(req.params.id);
    const status = String(req.body.status ?? '');
    if (!id || !['scheduled', 'in_progress', 'completed'].includes(status)) {
      res.status(400).json({ error: 'Status perawatan tidak valid.' });
      return;
    }

    const [updated] = await db
      .update(maintenanceRecords)
      .set({
        status,
        completedAt: status === 'completed' ? new Date() : null,
        notes: req.body.notes !== undefined ? String(req.body.notes) : undefined,
      })
      .where(and(eq(maintenanceRecords.id, id), eq(maintenanceRecords.tenantId, tenantId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Catatan perawatan tidak ditemukan.' });
      return;
    }

    if (updated.productUnitId) {
      await db
        .update(productUnits)
        .set({
          status: status === 'completed' ? 'available' : 'repairing',
          condition: status === 'completed' ? 'baik' : 'perlu_servis',
          lastServiceAt: status === 'completed' ? new Date() : undefined,
          updatedAt: new Date(),
        })
        .where(and(eq(productUnits.id, updated.productUnitId), eq(productUnits.tenantId, tenantId)));
      await recalculateProductStock(tenantId, updated.productId);
    }

    await recordAudit(req, 'update_maintenance', 'maintenance', id, { status });
    res.json({ record: updated });
  } catch (error) {
    handleError(res, error, 'Gagal memperbarui status perawatan.');
  }
});

// ---------- NOTIFICATIONS (Honest WA Queue) ----------
opsRouter.get('/notifications', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.tenantId, req.activeTenantId!))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({
      notifications: rows,
      whatsappConfigured: Boolean(process.env['WHATSAPP_API_TOKEN']),
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat riwayat notifikasi.');
  }
});

opsRouter.post('/notifications', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const recipientName = String(req.body.recipientName ?? '').trim();
    const recipientPhone = String(req.body.recipientPhone ?? '').trim();
    const templateKey = String(req.body.templateKey ?? 'manual_reminder');
    const message = String(req.body.message ?? '').trim();
    if (!recipientName || !message) {
      res.status(400).json({ error: 'Nama penerima dan isi pesan wajib diisi.' });
      return;
    }
    const configured = Boolean(process.env['WHATSAPP_API_TOKEN']);
    const [created] = await db
      .insert(notifications)
      .values({
        tenantId: req.activeTenantId!,
        channel: 'whatsapp',
        recipientName,
        recipientPhone,
        templateKey,
        message,
        status: configured ? 'queued' : 'pending_provider',
        errorMessage: configured ? null : 'Provider WhatsApp Business API belum dikonfigurasi. Pesan dicatat di antrean, tidak dikirim.',
      })
      .returning();
    res.status(201).json({ notification: created });
  } catch (error) {
    handleError(res, error, 'Gagal mencatat antrean notifikasi.');
  }
});

// ---------- SETTINGS & TEAM ----------
opsRouter.get('/settings', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const [tenantRows, settingRows, branchRows, subRows, teamRows, roleRows, auditRows] = await Promise.all([
      db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1),
      db.select().from(tenantSettings).where(eq(tenantSettings.tenantId, tenantId)).limit(1),
      db.select().from(branches).where(eq(branches.tenantId, tenantId)).orderBy(branches.id),
      db
        .select({
          id: subscriptions.id,
          status: subscriptions.status,
          billingCycle: subscriptions.billingCycle,
          amount: subscriptions.amount,
          currentPeriodEnd: subscriptions.currentPeriodEnd,
          planName: plans.name,
          planCode: plans.code,
          maxUsers: plans.maxUsers,
          maxProducts: plans.maxProducts,
          maxBranches: plans.maxBranches,
        })
        .from(subscriptions)
        .innerJoin(plans, eq(subscriptions.planId, plans.id))
        .where(eq(subscriptions.tenantId, tenantId))
        .orderBy(desc(subscriptions.createdAt))
        .limit(1),
      db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          phone: users.phone,
          isSuperAdmin: users.isSuperAdmin,
          isActive: users.isActive,
          roleName: roles.name,
          roleCode: roles.code,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users)
        .leftJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.tenantId, tenantId)),
      db.select().from(roles).orderBy(roles.id),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.tenantId, tenantId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(30),
    ]);

    res.json({
      tenant: tenantRows[0] ?? null,
      settings: settingRows[0] ?? null,
      branches: branchRows,
      subscription: subRows[0] ?? null,
      team: teamRows,
      roles: roleRows,
      auditLogs: auditRows,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat pengaturan bisnis.');
  }
});

opsRouter.patch('/settings', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    if (req.body.businessName || req.body.address !== undefined || req.body.whatsapp !== undefined) {
      await db
        .update(tenants)
        .set({
          name: req.body.businessName ? String(req.body.businessName) : undefined,
          address: req.body.address !== undefined ? String(req.body.address) : undefined,
          whatsapp: req.body.whatsapp !== undefined ? String(req.body.whatsapp) : undefined,
          website: req.body.website !== undefined ? String(req.body.website) : undefined,
          primaryColor: req.body.primaryColor ? String(req.body.primaryColor) : undefined,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenantId));
    }

    const [updatedSettings] = await db
      .update(tenantSettings)
      .set({
        taxRatePercent: req.body.taxRatePercent !== undefined ? sanitizeDecimalString(req.body.taxRatePercent, '0') : undefined,
        lateFeePerHour: req.body.lateFeePerHour !== undefined ? sanitizeDecimalString(req.body.lateFeePerHour, '15000') : undefined,
        lateFeePerDay: req.body.lateFeePerDay !== undefined ? sanitizeDecimalString(req.body.lateFeePerDay, '50000') : undefined,
        defaultDepositPercent:
          req.body.defaultDepositPercent !== undefined
            ? sanitizeDecimalString(req.body.defaultDepositPercent, '30')
            : undefined,
        receiptFooter: req.body.receiptFooter !== undefined ? String(req.body.receiptFooter) : undefined,
        termsText: req.body.termsText !== undefined ? String(req.body.termsText) : undefined,
        updatedAt: new Date(),
      })
      .where(eq(tenantSettings.tenantId, tenantId))
      .returning();

    await recordAudit(req, 'update_settings', 'tenant_settings', tenantId);
    res.json({ settings: updatedSettings });
  } catch (error) {
    handleError(res, error, 'Gagal menyimpan pengaturan.');
  }
});

opsRouter.post('/branches', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const code = String(req.body.code ?? '').trim().toUpperCase();
    const name = String(req.body.name ?? '').trim();
    if (!code || !name) {
      res.status(400).json({ error: 'Kode dan nama cabang wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(branches)
      .values({
        tenantId: req.activeTenantId!,
        code,
        name,
        address: String(req.body.address ?? ''),
        phone: String(req.body.phone ?? ''),
        isMain: false,
      })
      .returning();
    await recordAudit(req, 'create_branch', 'branch', created.id, { code, name });
    res.status(201).json({ branch: created });
  } catch (error) {
    handleError(res, error, 'Gagal menambah cabang.');
  }
});

// ---------- CSV EXPORT ----------
opsRouter.get('/export/:type', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const type = String(req.params.type);
    const esc = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;

    let csv = '';
    if (type === 'products') {
      const rows = await db.select().from(products).where(eq(products.tenantId, tenantId));
      csv = ['SKU,Nama,Tracking,Sewa 24 Jam,Stok Total,Tersedia,Disewa,Rusak']
        .concat(
          rows.map((r) =>
            [r.sku, r.name, r.trackingMode, r.price24h, r.stockTotal, r.stockAvailable, r.stockRented, r.stockDamaged]
              .map(esc)
              .join(','),
          ),
        )
        .join('\n');
    } else if (type === 'rentals') {
      const rows = await db
        .select({
          code: rentals.rentalCode,
          customer: customers.name,
          status: rentals.status,
          total: rentals.totalAmount,
          paid: rentals.paidAmount,
          deposit: rentals.depositHeld,
          dueAt: rentals.dueAt,
        })
        .from(rentals)
        .innerJoin(customers, eq(rentals.customerId, customers.id))
        .where(eq(rentals.tenantId, tenantId));
      csv = ['Kode,Pelanggan,Status,Total,Terbayar,Deposit Ditahan,Jatuh Tempo']
        .concat(rows.map((r) => [r.code, r.customer, r.status, r.total, r.paid, r.deposit, r.dueAt].map(esc).join(',')))
        .join('\n');
    } else if (type === 'expenses') {
      const rows = await db.select().from(expenses).where(eq(expenses.tenantId, tenantId));
      csv = ['Tanggal,Kategori,Keterangan,Nominal']
        .concat(rows.map((r) => [r.expenseDate, r.category, r.description, r.amount].map(esc).join(',')))
        .join('\n');
    } else {
      res.status(400).json({ error: 'Jenis ekspor tidak didukung.' });
      return;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="pink-outdoor-${type}.csv"`);
    res.send(csv);
  } catch (error) {
    handleError(res, error, 'Gagal mengekspor data CSV.');
  }
});

// ---------- SUPER ADMIN SAAS PANEL ----------
opsRouter.get('/admin/overview', requireAuth, requireSuperAdmin, async (_req, res) => {
  try {
    const [tenantList, planList, subList, logs] = await Promise.all([
      db.select().from(tenants).orderBy(desc(tenants.createdAt)),
      db.select().from(plans).orderBy(plans.sortOrder),
      db
        .select({
          id: subscriptions.id,
          tenantId: subscriptions.tenantId,
          planName: plans.name,
          status: subscriptions.status,
          amount: subscriptions.amount,
          currentPeriodEnd: subscriptions.currentPeriodEnd,
        })
        .from(subscriptions)
        .innerJoin(plans, eq(subscriptions.planId, plans.id)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(40),
    ]);

    const subMap = new Map(subList.map((s) => [s.tenantId, s]));
    const monthlySaasRevenue = subList
      .filter((s) => s.status === 'active')
      .reduce((acc, s) => acc + parseFloat(s.amount || '0'), 0);

    res.json({
      stats: {
        totalTenants: tenantList.length,
        activeTenants: tenantList.filter((t) => t.status === 'active').length,
        trialTenants: tenantList.filter((t) => t.status === 'trial').length,
        suspendedTenants: tenantList.filter((t) => t.status === 'suspended').length,
        monthlySaasRevenue,
      },
      tenants: tenantList.map((t) => ({ ...t, subscription: subMap.get(t.id) ?? null })),
      plans: planList,
      auditLogs: logs,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat panel Super Admin.');
  }
});

opsRouter.patch('/admin/tenants/:id/status', requireAuth, requireSuperAdmin, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const status = String(req.body.status ?? '');
    if (!id || !['active', 'trial', 'suspended'].includes(status)) {
      res.status(400).json({ error: 'Status tenant tidak valid.' });
      return;
    }
    const [updated] = await db
      .update(tenants)
      .set({ status, updatedAt: new Date() })
      .where(eq(tenants.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    await recordAudit(req, 'admin_update_tenant_status', 'tenant', id, { status });
    res.json({ tenant: updated });
  } catch (error) {
    handleError(res, error, 'Gagal mengubah status tenant.');
  }
});

opsRouter.patch('/admin/plans/:id', requireAuth, requireSuperAdmin, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID paket tidak valid.' });
      return;
    }
    const [updated] = await db
      .update(plans)
      .set({
        priceMonthly:
          req.body.priceMonthly !== undefined
            ? sanitizeDecimalString(req.body.priceMonthly, '0')
            : undefined,
        maxUsers: req.body.maxUsers !== undefined ? Math.max(1, Number(req.body.maxUsers)) : undefined,
        maxProducts: req.body.maxProducts !== undefined ? Math.max(1, Number(req.body.maxProducts)) : undefined,
        maxBranches: req.body.maxBranches !== undefined ? Math.max(1, Number(req.body.maxBranches)) : undefined,
      })
      .where(eq(plans.id, id))
      .returning();
    await recordAudit(req, 'admin_update_plan', 'plan', id, { priceMonthly: updated?.priceMonthly });
    res.json({ plan: updated });
  } catch (error) {
    handleError(res, error, 'Gagal memperbarui paket SaaS.');
  }
});

opsRouter.post('/admin/tenants', requireAuth, requireSuperAdmin, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body.name ?? '').trim();
    const rawSlug = String(req.body.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const planCode = String(req.body.planCode || 'trial');
    if (!name || !rawSlug) {
      res.status(400).json({ error: 'Nama bisnis dan slug wajib diisi.' });
      return;
    }

    const trialEnds = new Date();
    trialEnds.setDate(trialEnds.getDate() + 14);
    const [created] = await db
      .insert(tenants)
      .values({
        name,
        slug: rawSlug,
        whatsapp: String(req.body.whatsapp ?? ''),
        address: String(req.body.address ?? ''),
        status: planCode === 'trial' ? 'trial' : 'active',
        trialEndsAt: planCode === 'trial' ? trialEnds : null,
      })
      .returning();

    await provisionTenantDefaults(created.id, planCode);
    await recordAudit(req, 'admin_create_tenant', 'tenant', created.id, { name, slug: rawSlug });
    res.status(201).json({ tenant: created });
  } catch (error) {
    handleError(res, error, 'Gagal membuat tenant baru.');
  }
});
