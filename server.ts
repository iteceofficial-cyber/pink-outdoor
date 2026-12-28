import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import QRCode from 'qrcode';
import { db } from './src/db/index.ts';
import {
  bookingItems,
  bookings,
  branches,
  categories,
  customers,
  inventoryMovements,
  notifications,
  plans,
  products,
  productUnits,
  roles,
  subscriptions,
  tenants,
  tenantSettings,
  users,
} from './src/db/schema.ts';
import { ensureBaseSeed, provisionTenantDefaults } from './src/db/seed.ts';
import {
  recordAudit,
  requireAuth,
  requireTenant,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  checkAvailabilityForRange,
  generateDocCode,
  handleError,
  nextSequenceCount,
  parsePositiveInt,
  recalculateProductStock,
  sanitizeDecimalString,
} from './src/server/helpers.ts';
import { opsRouter } from './src/server/routes-ops.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------- PUBLIC ENDPOINTS (NO PII LEAK) ----------
app.get('/api/public/plans', async (_req, res) => {
  try {
    await ensureBaseSeed();
    const list = await db
      .select()
      .from(plans)
      .where(eq(plans.isActive, true))
      .orderBy(plans.sortOrder);
    res.json({ plans: list });
  } catch (error) {
    handleError(res, error, 'Gagal memuat daftar paket langganan.');
  }
});

app.get('/api/public/store/:slug', async (req, res) => {
  try {
    await ensureBaseSeed();
    const slug = String(req.params.slug || 'pink-outdoor').toLowerCase();
    const tenantRows = await db
      .select({
        id: tenants.id,
        slug: tenants.slug,
        name: tenants.name,
        logoUrl: tenants.logoUrl,
        address: tenants.address,
        whatsapp: tenants.whatsapp,
        website: tenants.website,
        primaryColor: tenants.primaryColor,
        secondaryColor: tenants.secondaryColor,
        status: tenants.status,
      })
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);

    const tenant = tenantRows[0];
    if (!tenant || tenant.status === 'suspended') {
      res.status(404).json({ error: 'Halaman toko rental tidak ditemukan atau sedang nonaktif.' });
      return;
    }

    const [catList, prodList, branchList, settingsRows] = await Promise.all([
      db
        .select({
          id: categories.id,
          slug: categories.slug,
          name: categories.name,
        })
        .from(categories)
        .where(eq(categories.tenantId, tenant.id))
        .orderBy(categories.sortOrder),
      db
        .select({
          id: products.id,
          categoryId: products.categoryId,
          name: products.name,
          sku: products.sku,
          brand: products.brand,
          model: products.model,
          imageUrl: products.imageUrl,
          description: products.description,
          price12h: products.price12h,
          price24h: products.price24h,
          priceWeekly: products.priceWeekly,
          depositDefault: products.depositDefault,
          stockAvailable: products.stockAvailable,
          stockTotal: products.stockTotal,
          trackingMode: products.trackingMode,
        })
        .from(products)
        .where(
          and(
            eq(products.tenantId, tenant.id),
            eq(products.isForRent, true),
            eq(products.status, 'active'),
          ),
        )
        .orderBy(products.id),
      db
        .select({ id: branches.id, name: branches.name, address: branches.address })
        .from(branches)
        .where(and(eq(branches.tenantId, tenant.id), eq(branches.isActive, true))),
      db
        .select({ termsText: tenantSettings.termsText })
        .from(tenantSettings)
        .where(eq(tenantSettings.tenantId, tenant.id))
        .limit(1),
    ]);

    res.json({
      tenant,
      termsText: settingsRows[0]?.termsText ?? '',
      categories: catList,
      products: prodList,
      branches: branchList,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat katalog booking publik.');
  }
});

app.post('/api/public/store/:slug/availability', async (req, res) => {
  try {
    await ensureBaseSeed();
    const slug = String(req.params.slug || 'pink-outdoor').toLowerCase();
    const [tenant] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);
    if (!tenant) {
      res.status(404).json({ error: 'Toko rental tidak ditemukan.' });
      return;
    }
    const productId = parsePositiveInt(req.body.productId);
    const startDate = new Date(req.body.startDate);
    const endDate = new Date(req.body.endDate);
    if (!productId || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      res.status(400).json({ error: 'Rentang tanggal tidak valid.' });
      return;
    }
    const avail = await checkAvailabilityForRange(tenant.id, productId, startDate, endDate);
    res.json({
      availableQty: avail.availableQty,
      totalRentable: avail.totalRentable,
    });
  } catch (error) {
    handleError(res, error, 'Gagal mengecek ketersediaan produk.');
  }
});

const publicBookingSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerWhatsapp: z.string().min(8).max(30),
  customerEmail: z.string().email().optional().or(z.literal('')),
  customerNotes: z.string().max(500).optional(),
  startDate: z.string(),
  endDate: z.string(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().positive().max(20),
      }),
    )
    .min(1),
});

app.post('/api/public/store/:slug/book', async (req, res) => {
  try {
    await ensureBaseSeed();
    const slug = String(req.params.slug || 'pink-outdoor').toLowerCase();
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);
    if (!tenant || tenant.status === 'suspended') {
      res.status(404).json({ error: 'Toko rental tidak ditemukan.' });
      return;
    }

    const parsed = publicBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Mohon lengkapi data pemesanan dengan benar.' });
      return;
    }

    const start = new Date(parsed.data.startDate);
    const end = new Date(parsed.data.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      res.status(400).json({ error: 'Tanggal pengembalian harus setelah pengambilan.' });
      return;
    }

    const durationHours = Math.max(12, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600)));
    const durationDays = Math.max(1, Math.ceil(durationHours / 24));

    let subtotal = 0;
    let depositAmount = 0;
    const prepared: Array<{
      productId: number;
      productUnitId: number | null;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];

    for (const it of parsed.data.items) {
      const avail = await checkAvailabilityForRange(tenant.id, it.productId, start, end);
      if (avail.availableQty < it.quantity) {
        res.status(409).json({
          error: `Stok tidak mencukupi pada tanggal yang dipilih (sisa ${avail.availableQty}).`,
        });
        return;
      }
      const [prod] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, it.productId), eq(products.tenantId, tenant.id)))
        .limit(1);
      if (!prod) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }
      const rate = parseFloat(prod.price24h || prod.rentalPrice || '0');
      const lineTotal = rate * durationDays * it.quantity;
      subtotal += lineTotal;
      depositAmount += parseFloat(prod.depositDefault || '0') * it.quantity;

      prepared.push({
        productId: prod.id,
        productUnitId: prod.trackingMode === 'serialized' ? avail.availableUnits[0]?.id ?? null : null,
        quantity: it.quantity,
        unitPrice: rate,
        lineTotal,
      });
    }

    const seq = await nextSequenceCount(tenant.id, 'bookings');
    const bookingCode = generateDocCode('WEB', seq);

    const created = await db.transaction(async (tx) => {
      const existingCust = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.tenantId, tenant.id), eq(customers.whatsapp, parsed.data.customerWhatsapp)))
        .limit(1);

      let customerId: number;
      if (existingCust[0]) {
        if (existingCust[0].isBlacklisted) {
          throw new Error('Nomor WhatsApp ini tidak dapat melakukan reservasi online.');
        }
        customerId = existingCust[0].id;
      } else {
        const [newCust] = await tx
          .insert(customers)
          .values({
            tenantId: tenant.id,
            name: parsed.data.customerName,
            whatsapp: parsed.data.customerWhatsapp,
            email: parsed.data.customerEmail ?? '',
          })
          .returning();
        customerId = newCust.id;
      }

      const [b] = await tx
        .insert(bookings)
        .values({
          tenantId: tenant.id,
          customerId,
          bookingCode,
          startDate: start,
          endDate: end,
          durationHours,
          durationUnit: '24h',
          status: 'pending_confirmation',
          source: 'public_web',
          subtotal: subtotal.toFixed(2),
          depositAmount: depositAmount.toFixed(2),
          totalAmount: subtotal.toFixed(2),
          paymentStatus: 'unpaid',
          customerNotes: parsed.data.customerNotes ?? '',
        })
        .returning();

      for (const p of prepared) {
        await tx.insert(bookingItems).values({
          tenantId: tenant.id,
          bookingId: b.id,
          productId: p.productId,
          productUnitId: p.productUnitId,
          quantity: p.quantity,
          unitPrice: p.unitPrice.toFixed(2),
          lineTotal: p.lineTotal.toFixed(2),
        });
      }

      await tx.insert(notifications).values({
        tenantId: tenant.id,
        channel: 'whatsapp',
        recipientName: parsed.data.customerName,
        recipientPhone: parsed.data.customerWhatsapp,
        templateKey: 'booking_received',
        message: `Halo ${parsed.data.customerName}, reservasi online ${bookingCode} untuk ${tenant.name} diterima. Menunggu konfirmasi admin.`,
        status: process.env['WHATSAPP_API_TOKEN'] ? 'queued' : 'pending_provider',
        errorMessage: process.env['WHATSAPP_API_TOKEN']
          ? null
          : 'Provider WhatsApp Business API belum dikonfigurasi.',
      });

      return b;
    });

    res.status(201).json({
      bookingCode: created.bookingCode,
      totalAmount: parseFloat(created.totalAmount),
      depositAmount: parseFloat(created.depositAmount),
      status: created.status,
    });
  } catch (error) {
    handleError(res, error, 'Gagal mengirim reservasi online.');
  }
});

// ---------- AUTH / SESSION / TENANT SWITCH ----------
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    let activeTenant = null;
    let tenantList: Array<{ id: number; name: string; slug: string; status: string; isFlagship: boolean }> = [];
    let branchList: Array<{ id: number; name: string; code: string; isMain: boolean }> = [];
    let activeSub = null;

    if (req.activeTenantId) {
      const [tRows, bRows, sRows] = await Promise.all([
        db.select().from(tenants).where(eq(tenants.id, req.activeTenantId)).limit(1),
        db
          .select({ id: branches.id, name: branches.name, code: branches.code, isMain: branches.isMain })
          .from(branches)
          .where(eq(branches.tenantId, req.activeTenantId)),
        db
          .select({
            planName: plans.name,
            planCode: plans.code,
            status: subscriptions.status,
            currentPeriodEnd: subscriptions.currentPeriodEnd,
          })
          .from(subscriptions)
          .innerJoin(plans, eq(subscriptions.planId, plans.id))
          .where(eq(subscriptions.tenantId, req.activeTenantId))
          .orderBy(desc(subscriptions.createdAt))
          .limit(1),
      ]);
      activeTenant = tRows[0] ?? null;
      branchList = bRows;
      activeSub = sRows[0] ?? null;
    }

    if (authUser.isSuperAdmin) {
      tenantList = await db
        .select({
          id: tenants.id,
          name: tenants.name,
          slug: tenants.slug,
          status: tenants.status,
          isFlagship: tenants.isFlagship,
        })
        .from(tenants)
        .orderBy(desc(tenants.isFlagship), tenants.name);
    } else if (activeTenant) {
      tenantList = [
        {
          id: activeTenant.id,
          name: activeTenant.name,
          slug: activeTenant.slug,
          status: activeTenant.status,
          isFlagship: activeTenant.isFlagship,
        },
      ];
    }

    res.json({
      user: authUser,
      tenant: activeTenant,
      subscription: activeSub,
      branches: branchList,
      availableTenants: tenantList,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat profil pengguna.');
  }
});

// Mode B: Self-service SaaS Tenant Onboarding
app.post('/api/tenants/register', requireAuth, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body.name ?? '').trim();
    const rawSlug = String(req.body.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const planCode = String(req.body.planCode || 'trial');
    const whatsapp = String(req.body.whatsapp ?? '').trim();
    const address = String(req.body.address ?? '').trim();
    const primaryColor = String(req.body.primaryColor || '#be2b60');

    if (!name || !rawSlug) {
      res.status(400).json({ error: 'Nama bisnis rental wajib diisi.' });
      return;
    }

    const trialEnds = new Date();
    trialEnds.setDate(trialEnds.getDate() + 14);
    const [created] = await db
      .insert(tenants)
      .values({
        name,
        slug: rawSlug,
        whatsapp,
        address,
        primaryColor,
        status: planCode === 'trial' ? 'trial' : 'active',
        trialEndsAt: planCode === 'trial' ? trialEnds : null,
      })
      .returning();

    await provisionTenantDefaults(created.id, planCode);

    // If caller is not super admin, link them to the new workspace as owner
    if (!req.authUser!.isSuperAdmin) {
      const [ownerRole] = await db.select().from(roles).where(eq(roles.code, 'owner')).limit(1);
      await db
        .update(users)
        .set({ tenantId: created.id, roleId: ownerRole?.id ?? null })
        .where(eq(users.id, req.authUser!.id));
    }

    await recordAudit(req, 'register_tenant', 'tenant', created.id, { name, slug: rawSlug, planCode });
    res.status(201).json({ tenant: created });
  } catch (error) {
    handleError(res, error, 'Gagal mendaftarkan bisnis rental baru.');
  }
});

// ---------- INVENTORY: CATEGORIES, PRODUCTS, UNITS ----------
app.get('/api/categories', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.tenantId, req.activeTenantId!))
      .orderBy(categories.sortOrder, categories.name);
    res.json({ categories: rows });
  } catch (error) {
    handleError(res, error, 'Gagal memuat kategori.');
  }
});

app.get('/api/products', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        name: products.name,
        sku: products.sku,
        barcode: products.barcode,
        brand: products.brand,
        model: products.model,
        trackingMode: products.trackingMode,
        isForRent: products.isForRent,
        isForSale: products.isForSale,
        imageUrl: products.imageUrl,
        description: products.description,
        purchasePrice: products.purchasePrice,
        salePrice: products.salePrice,
        rentalPrice: products.rentalPrice,
        price12h: products.price12h,
        price24h: products.price24h,
        priceWeekly: products.priceWeekly,
        priceMonthly: products.priceMonthly,
        depositDefault: products.depositDefault,
        stockTotal: products.stockTotal,
        stockAvailable: products.stockAvailable,
        stockRented: products.stockRented,
        stockDamaged: products.stockDamaged,
        storageLocation: products.storageLocation,
        status: products.status,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(products.tenantId, tenantId))
      .orderBy(products.id);

    const units = await db
      .select()
      .from(productUnits)
      .where(eq(productUnits.tenantId, tenantId))
      .orderBy(productUnits.unitCode);

    const unitsMap = new Map<number, typeof units>();
    for (const u of units) {
      const list = unitsMap.get(u.productId) ?? [];
      list.push(u);
      unitsMap.set(u.productId, list);
    }

    res.json({
      products: rows.map((p) => ({
        ...p,
        units: unitsMap.get(p.id) ?? [],
      })),
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat inventaris produk.');
  }
});

const productSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().min(2).max(150),
  sku: z.string().min(2).max(60),
  barcode: z.string().max(60).optional(),
  brand: z.string().max(80).optional(),
  model: z.string().max(80).optional(),
  trackingMode: z.enum(['bulk', 'serialized']).default('bulk'),
  isForRent: z.boolean().default(true),
  isForSale: z.boolean().default(false),
  description: z.string().max(600).optional(),
  purchasePrice: z.union([z.number(), z.string()]).optional(),
  salePrice: z.union([z.number(), z.string()]).optional(),
  price12h: z.union([z.number(), z.string()]).optional(),
  price24h: z.union([z.number(), z.string()]).optional(),
  priceWeekly: z.union([z.number(), z.string()]).optional(),
  priceMonthly: z.union([z.number(), z.string()]).optional(),
  depositDefault: z.union([z.number(), z.string()]).optional(),
  stockTotal: z.number().int().min(0).optional(),
  storageLocation: z.string().max(100).optional(),
  unitCodes: z.array(z.string().min(1)).optional(),
});

app.post('/api/products', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data produk belum lengkap atau tidak valid.' });
      return;
    }
    const tenantId = req.activeTenantId!;
    const p24 = sanitizeDecimalString(parsed.data.price24h, '0');
    const unitCodes = (parsed.data.unitCodes ?? []).map((u) => u.trim()).filter(Boolean);
    const total =
      parsed.data.trackingMode === 'serialized'
        ? unitCodes.length
        : Math.max(0, parsed.data.stockTotal ?? 0);

    const created = await db.transaction(async (tx) => {
      const [prod] = await tx
        .insert(products)
        .values({
          tenantId,
          categoryId: parsed.data.categoryId,
          name: parsed.data.name,
          sku: parsed.data.sku.toUpperCase(),
          barcode: parsed.data.barcode ?? '',
          brand: parsed.data.brand ?? '',
          model: parsed.data.model ?? '',
          trackingMode: parsed.data.trackingMode,
          isForRent: parsed.data.isForRent,
          isForSale: parsed.data.isForSale,
          description: parsed.data.description ?? '',
          purchasePrice: sanitizeDecimalString(parsed.data.purchasePrice, '0'),
          salePrice: sanitizeDecimalString(parsed.data.salePrice, '0'),
          rentalPrice: p24,
          price12h: sanitizeDecimalString(parsed.data.price12h, '0'),
          price24h: p24,
          priceWeekly: sanitizeDecimalString(parsed.data.priceWeekly, '0'),
          priceMonthly: sanitizeDecimalString(parsed.data.priceMonthly, '0'),
          depositDefault: sanitizeDecimalString(parsed.data.depositDefault, '0'),
          stockTotal: total,
          stockAvailable: total,
          storageLocation: parsed.data.storageLocation ?? 'Gudang Utama',
        })
        .returning();

      if (parsed.data.trackingMode === 'serialized' && unitCodes.length > 0) {
        for (const code of unitCodes) {
          await tx.insert(productUnits).values({
            tenantId,
            productId: prod.id,
            unitCode: code.toUpperCase(),
            assetValue: sanitizeDecimalString(parsed.data.purchasePrice, '0'),
            status: 'available',
            condition: 'baik',
          });
        }
      }

      if (total > 0) {
        await tx.insert(inventoryMovements).values({
          tenantId,
          productId: prod.id,
          movementType: 'restock',
          quantity: total,
          referenceType: 'product_create',
          note: 'Stok awal produk baru',
          createdBy: req.authUser?.id ?? null,
        });
      }

      return prod;
    });

    await recordAudit(req, 'create_product', 'product', created.id, { sku: created.sku, name: created.name });
    res.status(201).json({ product: created });
  } catch (error) {
    handleError(res, error, 'Gagal menambahkan produk.');
  }
});

app.post('/api/products/:id/units', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const productId = parsePositiveInt(req.params.id);
    const unitCode = String(req.body.unitCode ?? '').trim().toUpperCase();
    if (!productId || !unitCode) {
      res.status(400).json({ error: 'Kode unit wajib diisi.' });
      return;
    }

    const [created] = await db
      .insert(productUnits)
      .values({
        tenantId,
        productId,
        unitCode,
        serialNumber: String(req.body.serialNumber ?? ''),
        condition: String(req.body.condition || 'baik'),
        status: 'available',
        purchaseDate: req.body.purchaseDate ? String(req.body.purchaseDate) : null,
        assetValue: sanitizeDecimalString(req.body.assetValue, '0'),
        notes: String(req.body.notes ?? ''),
      })
      .returning();

    await recalculateProductStock(tenantId, productId);
    await db.insert(inventoryMovements).values({
      tenantId,
      productId,
      productUnitId: created.id,
      movementType: 'restock',
      quantity: 1,
      referenceType: 'unit_add',
      note: `Penambahan unit ${unitCode}`,
      createdBy: req.authUser?.id ?? null,
    });

    res.status(201).json({ unit: created });
  } catch (error) {
    handleError(res, error, 'Gagal menambah unit individual.');
  }
});

app.patch('/api/units/:id', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const unitId = parsePositiveInt(req.params.id);
    if (!unitId) {
      res.status(400).json({ error: 'ID unit tidak valid.' });
      return;
    }
    const allowed = [
      'available',
      'booked',
      'rented',
      'overdue',
      'inspecting',
      'repairing',
      'damaged',
      'lost',
      'inactive',
    ];
    const status = req.body.status ? String(req.body.status) : undefined;
    if (status && !allowed.includes(status)) {
      res.status(400).json({ error: 'Status unit tidak valid.' });
      return;
    }

    const [updated] = await db
      .update(productUnits)
      .set({
        status,
        condition: req.body.condition ? String(req.body.condition) : undefined,
        notes: req.body.notes !== undefined ? String(req.body.notes) : undefined,
        updatedAt: new Date(),
      })
      .where(and(eq(productUnits.id, unitId), eq(productUnits.tenantId, tenantId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }
    await recalculateProductStock(tenantId, updated.productId);
    res.json({ unit: updated });
  } catch (error) {
    handleError(res, error, 'Gagal memperbarui status unit.');
  }
});

app.get('/api/qr', requireAuth, async (req, res) => {
  try {
    const text = String(req.query.text ?? '').trim();
    if (!text) {
      res.status(400).json({ error: 'Parameter text wajib diisi.' });
      return;
    }
    const dataUrl = await QRCode.toDataURL(text, { width: 240, margin: 1 });
    res.json({ qrDataUrl: dataUrl });
  } catch (error) {
    handleError(res, error, 'Gagal membuat kode QR.');
  }
});

app.get('/api/inventory/movements', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: inventoryMovements.id,
        productName: products.name,
        sku: products.sku,
        unitCode: productUnits.unitCode,
        movementType: inventoryMovements.movementType,
        quantity: inventoryMovements.quantity,
        note: inventoryMovements.note,
        createdAt: inventoryMovements.createdAt,
      })
      .from(inventoryMovements)
      .innerJoin(products, eq(inventoryMovements.productId, products.id))
      .leftJoin(productUnits, eq(inventoryMovements.productUnitId, productUnits.id))
      .where(eq(inventoryMovements.tenantId, req.activeTenantId!))
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(50);
    res.json({ movements: rows });
  } catch (error) {
    handleError(res, error, 'Gagal memuat riwayat pergerakan stok.');
  }
});

app.delete('/api/products/:id', requireAuth, requireTenant, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }
    const [updated] = await db
      .update(products)
      .set({ status: 'inactive', updatedAt: new Date() })
      .where(and(eq(products.id, id), eq(products.tenantId, req.activeTenantId!)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    await recordAudit(req, 'deactivate_product', 'product', id);
    res.json({ product: updated });
  } catch (error) {
    handleError(res, error, 'Gagal menonaktifkan produk.');
  }
});

// Mount operational routes
app.use('/api', opsRouter);

// Serve Vite in dev or static dist in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pink Outdoor Rental Pro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
