import { eq, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  plans,
  tenants,
  tenantSettings,
  subscriptions,
  roles,
  permissions,
  branches,
  categories,
  products,
  productUnits,
  accounts,
  customers,
  bookings,
  bookingItems,
  rentals,
  rentalItems,
  invoices,
  payments,
  deposits,
  expenses,
  cashTransactions,
  maintenanceRecords,
  inventoryMovements,
  notifications,
} from '../db/schema.ts';

export const DEFAULT_CATEGORIES = [
  {
    slug: 'tenda',
    name: 'Tenda',
    description: 'Tenda dome, ultralight, dan tenda keluarga.',
    checklistTemplate: ['Kondisi kain', 'Frame / tiang', 'Pasak lengkap', 'Tali guyline', 'Flysheet', 'Tas & resleting'],
  },
  {
    slug: 'sleeping-bag',
    name: 'Sleeping Bag',
    description: 'Kantong tidur bulu angsa dan polar.',
    checklistTemplate: ['Kebersihan dalam/luar', 'Resleting lancar', 'Tali serut hood', 'Kantong kompresi'],
  },
  {
    slug: 'carrier',
    name: 'Carrier',
    description: 'Tas gunung kapasitas 45L - 80L.',
    checklistTemplate: ['Resleting utama', 'Buckle pinggang & dada', 'Jahitan strap bahu', 'Raincover', 'Backsystem'],
  },
  {
    slug: 'daypack',
    name: 'Daypack',
    description: 'Tas summit dan hiking harian 15L - 35L.',
    checklistTemplate: ['Resleting', 'Strap bahu', 'Raincover', 'Kebersihan kain'],
  },
  {
    slug: 'matras',
    name: 'Matras',
    description: 'Matras foil, spon, dan inflatable.',
    checklistTemplate: ['Permukaan tidak sobek', 'Karet pengikat', 'Katup udara (jika ada)'],
  },
  {
    slug: 'trekking-pole',
    name: 'Trekking Pole',
    description: 'Tongkat pendakian aluminium dan carbon.',
    checklistTemplate: ['Pengunci flip/twist', 'Ujung tip & rubber cap', 'Basket lumpur', 'Strap pergelangan'],
  },
  {
    slug: 'sepatu-hiking',
    name: 'Sepatu Hiking',
    description: 'Sepatu trekking mid dan high cut.',
    checklistTemplate: ['Sol & grip utuh', 'Tali sepatu', 'Insole bersih', 'Kondisi waterproof'],
  },
  {
    slug: 'jaket-outdoor',
    name: 'Jaket Outdoor',
    description: 'Jaket windbreaker, polar, dan hardshell.',
    checklistTemplate: ['Resleting utama', 'Seam seal', 'Kebersihan', 'Velcro pergelangan'],
  },
  {
    slug: 'headlamp',
    name: 'Headlamp',
    description: 'Senter kepala tahan air untuk pendakian malam.',
    checklistTemplate: ['Lampu nyala normal', 'Strap elastis', 'Kabel/baterai', 'Tombol mode'],
  },
  {
    slug: 'kompor-portable',
    name: 'Kompor Portable',
    description: 'Kompor gas mini, windproof, dan multifuel.',
    checklistTemplate: ['Pemantik api', 'Kaki penyangga', 'Konektor gas', 'Kotak penyimpanan'],
  },
  {
    slug: 'nesting',
    name: 'Nesting',
    description: 'Set panci masak aluminium dan titanium.',
    checklistTemplate: ['Jumlah panci lengkap', 'Pegangan lipat kokoh', 'Kebersihan', 'Tas jaring'],
  },
  {
    slug: 'flysheet',
    name: 'Flysheet',
    description: 'Terpal peneduh anti air berbagai ukuran.',
    checklistTemplate: ['Tidak sobek/bocor', 'Loop webbing utuh', 'Tali pengikat', 'Kantong'],
  },
  {
    slug: 'kursi-camping',
    name: 'Kursi Camping',
    description: 'Kursi lipat ultralight dan santai.',
    checklistTemplate: ['Rangka aluminium', 'Kain dudukan', 'Karet kaki kursi', 'Tas bawa'],
  },
  {
    slug: 'meja-camping',
    name: 'Meja Camping',
    description: 'Meja lipat outdoor aluminium.',
    checklistTemplate: ['Permukaan meja', 'Engsel lipat', 'Kunci pengait', 'Tas bawa'],
  },
  {
    slug: 'lampu-camping',
    name: 'Lampu Camping',
    description: 'Lentera LED tenda dan string light.',
    checklistTemplate: ['Daya baterai & nyala', 'Pengait gantung', 'Kabel charger'],
  },
  {
    slug: 'peralatan-memasak',
    name: 'Peralatan Memasak',
    description: 'Alat makan, teko, dan gas adapter.',
    checklistTemplate: ['Kelengkapan item', 'Kebersihan', 'Fungsi katup/tutup'],
  },
  {
    slug: 'peralatan-climbing',
    name: 'Peralatan Climbing',
    description: 'Harness, carabiner, helm, dan tali kernmantle.',
    checklistTemplate: ['Kondisi webbing', 'Gate carabiner', 'Sertifikasi/aus', 'Tidak ada retak'],
  },
  {
    slug: 'perlengkapan-lainnya',
    name: 'Perlengkapan Lainnya',
    description: 'Hammock, powerbank, HT, dan aksesori camping.',
    checklistTemplate: ['Fungsi normal', 'Kelengkapan kabel/aksesoris', 'Kondisi fisik'],
  },
];

export const ROLE_DEFINITIONS = [
  { code: 'super_admin', name: 'Super Admin', description: 'Pemilik platform SaaS dengan akses penuh seluruh tenant.' },
  { code: 'owner', name: 'Owner', description: 'Pemilik bisnis rental dengan akses penuh pada tenant sendiri.' },
  { code: 'admin', name: 'Admin', description: 'Mengelola operasional harian, booking, transaksi, dan pelanggan.' },
  { code: 'kasir', name: 'Kasir', description: 'Menangani POS, pembayaran, serah terima, dan struk.' },
  { code: 'gudang', name: 'Gudang', description: 'Mengelola inventaris, unit individual, QR label, dan stok.' },
  { code: 'keuangan', name: 'Keuangan', description: 'Mengelola kas, bank, piutang, deposit, pengeluaran, dan laporan.' },
  { code: 'marketing', name: 'Marketing', description: 'Mengelola katalog publik, promo, pelanggan, dan notifikasi.' },
  { code: 'teknisi', name: 'Teknisi', description: 'Mengelola inspeksi, perawatan berkala, dan perbaikan unit.' },
];

const RESOURCES = [
  'dashboard',
  'inventory',
  'bookings',
  'rentals',
  'pos',
  'customers',
  'finance',
  'maintenance',
  'settings',
  'saas',
];

let seedPromise: Promise<void> | null = null;

export async function provisionTenantDefaults(tenantId: number, planCode = 'starter') {
  // Ensure categories for this tenant
  for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) {
    const cat = DEFAULT_CATEGORIES[i];
    await db
      .insert(categories)
      .values({
        tenantId,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        checklistTemplate: cat.checklistTemplate,
        sortOrder: i + 1,
      })
      .onConflictDoNothing();
  }

  // Ensure settings
  await db.insert(tenantSettings).values({ tenantId }).onConflictDoNothing();

  // Ensure main branch
  await db
    .insert(branches)
    .values({
      tenantId,
      code: 'HQ',
      name: 'Cabang Utama',
      isMain: true,
    })
    .onConflictDoNothing();

  // Ensure financial accounts
  const defaultAccounts = [
    { code: 'KAS-UTAMA', name: 'Kas Utama', type: 'cash', bankName: '', accountNumber: '' },
    { code: 'KAS-KECIL', name: 'Kas Kecil', type: 'petty_cash', bankName: '', accountNumber: '' },
    { code: 'BANK-BCA', name: 'Bank BCA', type: 'bank', bankName: 'BCA', accountNumber: '' },
    { code: 'QRIS', name: 'QRIS Bisnis', type: 'qris', bankName: 'QRIS', accountNumber: '' },
  ];
  for (const acc of defaultAccounts) {
    await db
      .insert(accounts)
      .values({ tenantId, ...acc, balance: '0' })
      .onConflictDoNothing();
  }

  // Ensure active subscription if missing
  const existingSub = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .limit(1);

  if (existingSub.length === 0) {
    const planRows = await db.select().from(plans).where(eq(plans.code, planCode)).limit(1);
    if (planRows[0]) {
      const end = new Date();
      end.setDate(end.getDate() + (planCode === 'trial' ? 14 : 30));
      await db.insert(subscriptions).values({
        tenantId,
        planId: planRows[0].id,
        status: planCode === 'trial' ? 'trialing' : 'active',
        billingCycle: 'monthly',
        amount: planRows[0].priceMonthly,
        currentPeriodStart: new Date(),
        currentPeriodEnd: end,
      });
    }
  }
}

async function runSeed() {
  // 1. Seed SaaS Plans
  const planData = [
    {
      code: 'trial',
      name: 'Free Trial',
      targetAudience: 'Untuk mencoba seluruh alur operasional selama 14 hari',
      description: 'Evaluasi gratis dengan batas standar sebelum memilih paket berlangganan.',
      priceMonthly: '0',
      priceYearly: '0',
      maxUsers: 2,
      maxProducts: 25,
      maxBranches: 1,
      features: ['Inventaris & unit QR', 'Booking anti double-booking', 'POS kasir dasar', 'Invoice PDF cetak'],
      sortOrder: 1,
    },
    {
      code: 'starter',
      name: 'Starter',
      targetAudience: 'Untuk rental outdoor rintisan satu lokasi',
      description: 'Operasional lengkap harian untuk toko penyewaan skala kecil.',
      priceMonthly: '149000',
      priceYearly: '1490000',
      maxUsers: 4,
      maxProducts: 100,
      maxBranches: 1,
      features: ['Semua fitur Free Trial', 'Checklist pengembalian & denda', 'Pencatatan deposit terpisah', 'Halaman booking publik'],
      sortOrder: 2,
    },
    {
      code: 'professional',
      name: 'Professional',
      targetAudience: 'Untuk tim rental aktif multi-staf',
      description: 'Kontrol keuangan, perawatan unit, dan RBAC lengkap untuk tim berkembang.',
      priceMonthly: '349000',
      priceYearly: '3490000',
      maxUsers: 12,
      maxProducts: 500,
      maxBranches: 3,
      features: ['Hingga 3 cabang & gudang', 'Jadwal maintenance berkala', 'Laporan laba rugi & arus kas', 'Template notifikasi WhatsApp'],
      sortOrder: 3,
    },
    {
      code: 'business',
      name: 'Business',
      targetAudience: 'Untuk jaringan rental outdoor multi-cabang',
      description: 'Skalabilitas stok tinggi dengan analisis utilisasi dan audit trail lengkap.',
      priceMonthly: '699000',
      priceYearly: '6990000',
      maxUsers: 30,
      maxProducts: 2000,
      maxBranches: 10,
      features: ['Hingga 10 cabang & gudang', 'Audit log tindakan admin', 'Custom domain booking', 'Ekspor CSV & laporan performa'],
      sortOrder: 4,
    },
    {
      code: 'enterprise',
      name: 'Enterprise',
      targetAudience: 'Untuk brand besar & operasional flagship',
      description: 'Kapasitas tak terbatas dengan dukungan prioritas dan konfigurasi khusus.',
      priceMonthly: '1499000',
      priceYearly: '14990000',
      maxUsers: 999,
      maxProducts: 99999,
      maxBranches: 99,
      features: ['Multi-cabang tanpa batas praktis', 'Role & permission kustom', 'Integrasi gateway & WhatsApp API', 'Prioritas SLA & backup'],
      sortOrder: 5,
    },
  ];

  for (const p of planData) {
    await db.insert(plans).values(p).onConflictDoNothing();
  }

  // 2. Seed global system roles & permissions
  const existingRoles = await db.select().from(roles);
  if (existingRoles.length === 0) {
    for (const r of ROLE_DEFINITIONS) {
      const [insertedRole] = await db
        .insert(roles)
        .values({ tenantId: null, code: r.code, name: r.name, description: r.description, isSystem: true })
        .returning();

      for (const resource of RESOURCES) {
        const isFull = r.code === 'super_admin' || r.code === 'owner';
        const isAdmin = r.code === 'admin' && resource !== 'saas';
        const canView =
          isFull ||
          isAdmin ||
          (r.code === 'kasir' && ['dashboard', 'pos', 'rentals', 'bookings', 'customers', 'inventory'].includes(resource)) ||
          (r.code === 'gudang' && ['dashboard', 'inventory', 'maintenance', 'bookings', 'rentals'].includes(resource)) ||
          (r.code === 'keuangan' && ['dashboard', 'finance', 'rentals', 'customers'].includes(resource)) ||
          (r.code === 'marketing' && ['dashboard', 'bookings', 'customers', 'inventory'].includes(resource)) ||
          (r.code === 'teknisi' && ['dashboard', 'maintenance', 'inventory'].includes(resource));

        const canMutate =
          isFull ||
          isAdmin ||
          (r.code === 'kasir' && ['pos', 'rentals', 'bookings', 'customers'].includes(resource)) ||
          (r.code === 'gudang' && ['inventory', 'maintenance'].includes(resource)) ||
          (r.code === 'keuangan' && ['finance'].includes(resource)) ||
          (r.code === 'teknisi' && ['maintenance'].includes(resource));

        await db
          .insert(permissions)
          .values({
            roleId: insertedRole.id,
            resource,
            canView,
            canCreate: canMutate,
            canEdit: canMutate,
            canDelete: isFull || (isAdmin && resource !== 'settings'),
          })
          .onConflictDoNothing();
      }
    }
  }

  // 3. Seed Flagship Tenant: Pink Outdoor
  const existingTenants = await db
    .select()
    .from(tenants)
    .where(eq(tenants.slug, 'pink-outdoor'))
    .limit(1);

  let flagshipTenant = existingTenants[0];
  if (!flagshipTenant) {
    const [created] = await db
      .insert(tenants)
      .values({
        slug: 'pink-outdoor',
        name: 'Pink Outdoor',
        businessType: 'outdoor_rental',
        logoUrl: null,
        address: 'Jl. Dago Pakar No. 18, Bandung, Jawa Barat',
        whatsapp: '6281234567890',
        website: 'https://pinkoutdoor.com',
        customDomain: 'pinkoutdoor.com',
        primaryColor: '#be2b60',
        secondaryColor: '#0f172a',
        isFlagship: true,
        status: 'active',
      })
      .returning();
    flagshipTenant = created;
  }

  await provisionTenantDefaults(flagshipTenant.id, 'enterprise');

  // Ensure second branch for Pink Outdoor
  await db
    .insert(branches)
    .values({
      tenantId: flagshipTenant.id,
      code: 'JKS',
      name: 'Cabang Jakarta Selatan',
      address: 'Jl. Kemang Raya No. 42, Jakarta Selatan',
      phone: '081298765432',
      isMain: false,
    })
    .onConflictDoNothing();

  // Check if flagship products already exist before seeding catalog & initial operations
  const existingProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.tenantId, flagshipTenant.id))
    .limit(1);

  if (existingProducts.length > 0) return;

  const tenantBranches = await db
    .select()
    .from(branches)
    .where(eq(branches.tenantId, flagshipTenant.id));
  const mainBranch = tenantBranches.find((b) => b.isMain) ?? tenantBranches[0];

  const tenantCats = await db
    .select()
    .from(categories)
    .where(eq(categories.tenantId, flagshipTenant.id));
  const catMap = new Map(tenantCats.map((c) => [c.slug, c.id]));

  const tenantAccounts = await db
    .select()
    .from(accounts)
    .where(eq(accounts.tenantId, flagshipTenant.id));
  const accMap = new Map(tenantAccounts.map((a) => [a.code, a]));

  // Seed products using generated high-resolution assets
  const productSeeds = [
    {
      categorySlug: 'tenda',
      name: 'Tenda Dome Pink Outdoor 4P',
      sku: 'TND-PO-4P',
      barcode: '899100100001',
      brand: 'Pink Outdoor',
      model: 'Alpine Rose 4',
      trackingMode: 'serialized',
      isForRent: true,
      isForSale: false,
      imageUrl: '/src/assets/images/gear_tent_dome_1798441593808.jpg',
      description: 'Tenda dome kapasitas 4 orang dengan double layer waterproof 3000mm dan frame alloy ringan.',
      purchasePrice: '1850000',
      salePrice: '0',
      rentalPrice: '85000',
      price12h: '55000',
      price24h: '85000',
      priceWeekly: '480000',
      priceMonthly: '1400000',
      depositDefault: '150000',
      storageLocation: 'Rak A-01',
      units: [
        { unitCode: 'TND-001', serialNumber: 'PO-AR4-2401', status: 'available', condition: 'baik' },
        { unitCode: 'TND-002', serialNumber: 'PO-AR4-2402', status: 'rented', condition: 'baik' },
        { unitCode: 'TND-003', serialNumber: 'PO-AR4-2403', status: 'available', condition: 'baik' },
        { unitCode: 'TND-004', serialNumber: 'PO-AR4-2404', status: 'repairing', condition: 'perlu_servis' },
      ],
    },
    {
      categorySlug: 'carrier',
      name: 'Carrier Expedition 60L Pro',
      sku: 'CAR-PO-60L',
      barcode: '899100100002',
      brand: 'Pink Outdoor',
      model: 'Ridge 60',
      trackingMode: 'serialized',
      isForRent: true,
      isForSale: false,
      imageUrl: '/src/assets/images/gear_carrier_pack_1798441594200.jpg',
      description: 'Carrier kapasitas 60L dengan backsystem ergonomis, rangka aluminium, dan raincover terintegrasi.',
      purchasePrice: '1250000',
      salePrice: '0',
      rentalPrice: '45000',
      price12h: '30000',
      price24h: '45000',
      priceWeekly: '250000',
      priceMonthly: '750000',
      depositDefault: '100000',
      storageLocation: 'Rak B-02',
      units: [
        { unitCode: 'PO-001', serialNumber: 'PO-R60-1101', status: 'available', condition: 'baik' },
        { unitCode: 'PO-002', serialNumber: 'PO-R60-1102', status: 'rented', condition: 'baik' },
        { unitCode: 'PO-003', serialNumber: 'PO-R60-1103', status: 'available', condition: 'cukup' },
      ],
    },
    {
      categorySlug: 'sleeping-bag',
      name: 'Sleeping Bag Polar Down -5C',
      sku: 'SLB-PO-DW5',
      barcode: '899100100003',
      brand: 'Pink Outdoor',
      model: 'Thermal Mist',
      trackingMode: 'serialized',
      isForRent: true,
      isForSale: true,
      imageUrl: '/src/assets/images/gear_sleeping_bag_1798441595276.jpg',
      description: 'Sleeping bag mummy nyaman hingga suhu -5°C dengan lapisan dalam lembut warna blush.',
      purchasePrice: '650000',
      salePrice: '790000',
      rentalPrice: '25000',
      price12h: '18000',
      price24h: '25000',
      priceWeekly: '140000',
      priceMonthly: '400000',
      depositDefault: '50000',
      storageLocation: 'Rak C-01',
      units: [
        { unitCode: 'SB-001', serialNumber: 'PO-TM-0901', status: 'available', condition: 'baik' },
        { unitCode: 'SB-002', serialNumber: 'PO-TM-0902', status: 'available', condition: 'baik' },
        { unitCode: 'SB-003', serialNumber: 'PO-TM-0903', status: 'rented', condition: 'baik' },
        { unitCode: 'SB-004', serialNumber: 'PO-TM-0904', status: 'available', condition: 'baik' },
      ],
    },
    {
      categorySlug: 'kompor-portable',
      name: 'Kompor Portable & Nesting Titanium',
      sku: 'KMP-TIT-SET',
      barcode: '899100100004',
      brand: 'Kovea',
      model: 'Trail Cook Kit',
      trackingMode: 'bulk',
      isForRent: true,
      isForSale: true,
      imageUrl: '/src/assets/images/gear_camping_stove_1798441595193.jpg',
      description: 'Paket kompor gas lipat windproof lengkap dengan panci nesting anodized dan lentera mini.',
      purchasePrice: '420000',
      salePrice: '520000',
      rentalPrice: '30000',
      price12h: '20000',
      price24h: '30000',
      priceWeekly: '165000',
      priceMonthly: '450000',
      depositDefault: '50000',
      storageLocation: 'Rak D-01',
      bulkStock: { total: 10, available: 8, rented: 2, damaged: 0 },
    },
    {
      categorySlug: 'matras',
      name: 'Matras Foil Double Layer',
      sku: 'MTR-FL-02',
      barcode: '899100100005',
      brand: 'Eiger',
      model: 'HeatGuard',
      trackingMode: 'bulk',
      isForRent: true,
      isForSale: true,
      imageUrl: null,
      description: 'Matras alas tenda ringan dengan lapisan insulasi panas aluminium foil.',
      purchasePrice: '95000',
      salePrice: '135000',
      rentalPrice: '10000',
      price12h: '7500',
      price24h: '10000',
      priceWeekly: '55000',
      priceMonthly: '160000',
      depositDefault: '20000',
      storageLocation: 'Rak C-04',
      bulkStock: { total: 20, available: 18, rented: 2, damaged: 0 },
    },
    {
      categorySlug: 'trekking-pole',
      name: 'Trekking Pole Carbon Flip Lock',
      sku: 'TRK-CRB-01',
      barcode: '899100100006',
      brand: 'Naturehike',
      model: 'Aero Carbon',
      trackingMode: 'bulk',
      isForRent: true,
      isForSale: false,
      imageUrl: null,
      description: 'Sepasang trekking pole ringan dengan pengunci flip lock cepat dan grip EVA.',
      purchasePrice: '280000',
      salePrice: '0',
      rentalPrice: '20000',
      price12h: '15000',
      price24h: '20000',
      priceWeekly: '110000',
      priceMonthly: '300000',
      depositDefault: '30000',
      storageLocation: 'Rak B-05',
      bulkStock: { total: 14, available: 12, rented: 1, damaged: 1 },
    },
    {
      categorySlug: 'headlamp',
      name: 'Headlamp LED Rechargeable 400L',
      sku: 'HDL-400L',
      barcode: '899100100007',
      brand: 'Black Diamond',
      model: 'Spot 400',
      trackingMode: 'bulk',
      isForRent: true,
      isForSale: true,
      imageUrl: null,
      description: 'Senter kepala tahan cipratan air IPX4 dengan baterai USB-C tahan hingga 12 jam.',
      purchasePrice: '310000',
      salePrice: '395000',
      rentalPrice: '15000',
      price12h: '10000',
      price24h: '15000',
      priceWeekly: '80000',
      priceMonthly: '220000',
      depositDefault: '25000',
      storageLocation: 'Etalase Depan',
      bulkStock: { total: 15, available: 13, rented: 2, damaged: 0 },
    },
    {
      categorySlug: 'kursi-camping',
      name: 'Kursi Camping Lipat Ultralight',
      sku: 'KRS-ULT-01',
      barcode: '899100100008',
      brand: 'Helinox',
      model: 'Camp Chair One',
      trackingMode: 'bulk',
      isForRent: true,
      isForSale: false,
      imageUrl: null,
      description: 'Kursi camping lipat bobot 900 gram dengan daya tahan beban hingga 120 kg.',
      purchasePrice: '350000',
      salePrice: '0',
      rentalPrice: '20000',
      price12h: '15000',
      price24h: '20000',
      priceWeekly: '105000',
      priceMonthly: '290000',
      depositDefault: '40000',
      storageLocation: 'Rak E-01',
      bulkStock: { total: 12, available: 10, rented: 2, damaged: 0 },
    },
    {
      categorySlug: 'flysheet',
      name: 'Flysheet Waterproof 3x4m',
      sku: 'FLY-3X4-WP',
      barcode: '899100100009',
      brand: 'Pink Outdoor',
      model: 'Shelter Pro',
      trackingMode: 'bulk',
      isForRent: true,
      isForSale: false,
      imageUrl: null,
      description: 'Terpal peneduh multifungsi berbahan ripstop dengan 16 titik pengikat.',
      purchasePrice: '260000',
      salePrice: '0',
      rentalPrice: '25000',
      price12h: '18000',
      price24h: '25000',
      priceWeekly: '135000',
      priceMonthly: '380000',
      depositDefault: '40000',
      storageLocation: 'Rak A-04',
      bulkStock: { total: 8, available: 7, rented: 1, damaged: 0 },
    },
    {
      categorySlug: 'peralatan-memasak',
      name: 'Gas Hi-Cook Portable 230g',
      sku: 'GAS-HC-230',
      barcode: '899100100010',
      brand: 'Hi-Cook',
      model: 'Butane 230g',
      trackingMode: 'bulk',
      isForRent: false,
      isForSale: true,
      imageUrl: null,
      description: 'Tabung gas portable untuk dijual langsung di kasir POS.',
      purchasePrice: '18000',
      salePrice: '26000',
      rentalPrice: '0',
      price12h: '0',
      price24h: '0',
      priceWeekly: '0',
      priceMonthly: '0',
      depositDefault: '0',
      storageLocation: 'Kasir POS',
      bulkStock: { total: 40, available: 40, rented: 0, damaged: 0 },
    },
  ];

  const createdProducts: Record<string, typeof products.$inferSelect> = {};
  const createdUnits: Record<string, typeof productUnits.$inferSelect> = {};

  for (const ps of productSeeds) {
    const categoryId = catMap.get(ps.categorySlug) ?? tenantCats[0].id;
    const total = ps.units ? ps.units.length : ps.bulkStock!.total;
    const available = ps.units
      ? ps.units.filter((u) => u.status === 'available').length
      : ps.bulkStock!.available;
    const rented = ps.units
      ? ps.units.filter((u) => u.status === 'rented').length
      : ps.bulkStock!.rented;
    const damaged = ps.units
      ? ps.units.filter((u) => u.status === 'repairing' || u.status === 'damaged').length
      : ps.bulkStock!.damaged;

    const [prod] = await db
      .insert(products)
      .values({
        tenantId: flagshipTenant.id,
        categoryId,
        branchId: mainBranch.id,
        name: ps.name,
        sku: ps.sku,
        barcode: ps.barcode,
        brand: ps.brand,
        model: ps.model,
        trackingMode: ps.trackingMode,
        isForRent: ps.isForRent,
        isForSale: ps.isForSale,
        imageUrl: ps.imageUrl,
        description: ps.description,
        purchasePrice: ps.purchasePrice,
        salePrice: ps.salePrice,
        rentalPrice: ps.rentalPrice,
        price12h: ps.price12h,
        price24h: ps.price24h,
        priceWeekly: ps.priceWeekly,
        priceMonthly: ps.priceMonthly,
        depositDefault: ps.depositDefault,
        stockTotal: total,
        stockAvailable: available,
        stockRented: rented,
        stockDamaged: damaged,
        storageLocation: ps.storageLocation,
        status: 'active',
      })
      .returning();

    createdProducts[ps.sku] = prod;

    if (ps.units) {
      for (const u of ps.units) {
        const [unit] = await db
          .insert(productUnits)
          .values({
            tenantId: flagshipTenant.id,
            productId: prod.id,
            branchId: mainBranch.id,
            unitCode: u.unitCode,
            serialNumber: u.serialNumber,
            condition: u.condition,
            status: u.status,
            purchaseDate: '2025-11-12',
            assetValue: ps.purchasePrice,
            usefulLifeMonths: 36,
          })
          .returning();
        createdUnits[u.unitCode] = unit;
      }
    }

    await db.insert(inventoryMovements).values({
      tenantId: flagshipTenant.id,
      productId: prod.id,
      movementType: 'restock',
      quantity: total,
      referenceType: 'initial_stock',
      note: 'Stok awal inventaris Pink Outdoor',
    });
  }

  // Seed initial customers
  const [cust1, cust2, cust3] = await db
    .insert(customers)
    .values([
      {
        tenantId: flagshipTenant.id,
        name: 'Nadia Pratama',
        whatsapp: '6281223344551',
        email: 'nadia.pratama@example.com',
        address: 'Jl. Setiabudi No. 112, Bandung',
        idNumber: '3273014502980001',
        idPhotoConsent: true,
        totalRentals: 4,
        totalPaid: '680000',
        adminNotes: 'Pelanggan tetap pendakian Prau & Papandayan.',
      },
      {
        tenantId: flagshipTenant.id,
        name: 'Raka Mahendra',
        whatsapp: '6285712349876',
        email: 'raka.mahendra@example.com',
        address: 'Jl. Buah Batu No. 78, Bandung',
        idNumber: '3273051908950004',
        idPhotoConsent: true,
        totalRentals: 2,
        totalPaid: '310000',
      },
      {
        tenantId: flagshipTenant.id,
        name: 'Dimas Saputra',
        whatsapp: '6281998877665',
        email: 'dimas.s@example.com',
        address: 'Jl. Antapani Lama No. 23, Bandung',
        idNumber: '3273110203920007',
        idPhotoConsent: true,
        isBlacklisted: false,
        totalRentals: 1,
        totalPaid: '185000',
      },
    ])
    .returning();

  // Seed one active rental, one overdue rental, and one completed rental
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 48 * 3600 * 1000);
  const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
  const inThreeDays = new Date(now.getTime() + 72 * 3600 * 1000);
  const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 3600 * 1000);

  const bca = accMap.get('BANK-BCA');
  const kasUtama = accMap.get('KAS-UTAMA');
  const qris = accMap.get('QRIS');

  // Active rental (RNT-2026-0001)
  const [r1] = await db
    .insert(rentals)
    .values({
      tenantId: flagshipTenant.id,
      branchId: mainBranch.id,
      customerId: cust1.id,
      rentalCode: 'RNT-2026-0001',
      transactionType: 'rental',
      status: 'active',
      pickupAt: yesterday,
      dueAt: tomorrow,
      subtotal: '310000',
      discount: '0',
      tax: '0',
      extraFees: '0',
      depositRequired: '250000',
      depositHeld: '250000',
      depositRefunded: '0',
      totalAmount: '310000',
      paidAmount: '310000',
      paymentMethod: 'transfer',
      handoverNotes: 'Lengkap dengan pasak 12 pcs dan raincover.',
    })
    .returning();

  await db.insert(rentalItems).values([
    {
      tenantId: flagshipTenant.id,
      rentalId: r1.id,
      productId: createdProducts['TND-PO-4P'].id,
      productUnitId: createdUnits['TND-002'].id,
      itemType: 'rent',
      quantity: 1,
      unitPrice: '85000',
      lineTotal: '170000',
      conditionOut: 'baik',
    },
    {
      tenantId: flagshipTenant.id,
      rentalId: r1.id,
      productId: createdProducts['CAR-PO-60L'].id,
      productUnitId: createdUnits['PO-002'].id,
      itemType: 'rent',
      quantity: 1,
      unitPrice: '45000',
      lineTotal: '90000',
      conditionOut: 'baik',
    },
    {
      tenantId: flagshipTenant.id,
      rentalId: r1.id,
      productId: createdProducts['SLB-PO-DW5'].id,
      productUnitId: createdUnits['SB-003'].id,
      itemType: 'rent',
      quantity: 1,
      unitPrice: '25000',
      lineTotal: '50000',
      conditionOut: 'baik',
    },
  ]);

  const [inv1] = await db
    .insert(invoices)
    .values({
      tenantId: flagshipTenant.id,
      rentalId: r1.id,
      customerId: cust1.id,
      invoiceNumber: 'INV-2026-0001',
      type: 'rental',
      status: 'paid',
      issuedAt: yesterday,
      dueAt: tomorrow,
      subtotal: '310000',
      totalAmount: '310000',
      depositAmount: '250000',
      paidAmount: '310000',
      qrPayload: 'PINKOUTDOOR:INV-2026-0001:310000',
    })
    .returning();

  await db.insert(payments).values({
    tenantId: flagshipTenant.id,
    rentalId: r1.id,
    invoiceId: inv1.id,
    accountId: bca?.id,
    category: 'rental',
    method: 'transfer',
    amount: '310000',
    referenceNo: 'BCA-882104',
    status: 'settled',
    paidAt: yesterday,
    notes: 'Pelunasan sewa 2 malam',
  });

  // Separate deposit liability (NOT revenue!)
  await db.insert(deposits).values({
    tenantId: flagshipTenant.id,
    customerId: cust1.id,
    rentalId: r1.id,
    accountId: bca?.id,
    type: 'received',
    amount: '250000',
    paymentMethod: 'transfer',
    notes: 'Jaminan sewa RNT-2026-0001 (kewajiban pengembalian)',
  });

  // Completed rental (RNT-2026-0002) for historical chart & metrics
  const [r2] = await db
    .insert(rentals)
    .values({
      tenantId: flagshipTenant.id,
      branchId: mainBranch.id,
      customerId: cust2.id,
      rentalCode: 'RNT-2026-0002',
      transactionType: 'rental',
      status: 'completed',
      pickupAt: fiveDaysAgo,
      dueAt: twoDaysAgo,
      returnedAt: twoDaysAgo,
      subtotal: '420000',
      totalAmount: '420000',
      paidAmount: '420000',
      depositRequired: '150000',
      depositHeld: '0',
      depositRefunded: '150000',
      paymentMethod: 'qris',
    })
    .returning();

  await db.insert(payments).values({
    tenantId: flagshipTenant.id,
    rentalId: r2.id,
    accountId: qris?.id,
    category: 'rental',
    method: 'qris',
    amount: '420000',
    referenceNo: 'QRIS-20491',
    status: 'settled',
    paidAt: fiveDaysAgo,
    notes: 'Sewa paket camp akhir pekan',
  });

  // Today POS sale for today's revenue
  const [r3] = await db
    .insert(rentals)
    .values({
      tenantId: flagshipTenant.id,
      branchId: mainBranch.id,
      customerId: cust3.id,
      rentalCode: 'POS-2026-0001',
      transactionType: 'pos_sale',
      status: 'completed',
      pickupAt: now,
      dueAt: now,
      returnedAt: now,
      subtotal: '182000',
      totalAmount: '182000',
      paidAmount: '130000',
      paymentMethod: 'cash',
      handoverNotes: 'Penjualan gas portable & aksesoris.',
    })
    .returning();

  await db.insert(payments).values({
    tenantId: flagshipTenant.id,
    rentalId: r3.id,
    accountId: kasUtama?.id,
    category: 'sale',
    method: 'cash',
    amount: '130000',
    status: 'settled',
    paidAt: now,
    notes: 'Pembayaran awal POS (sisa piutang Rp52.000)',
  });

  // Upcoming booking
  const [b1] = await db
    .insert(bookings)
    .values({
      tenantId: flagshipTenant.id,
      branchId: mainBranch.id,
      customerId: cust2.id,
      bookingCode: 'BKG-2026-0001',
      startDate: tomorrow,
      endDate: inThreeDays,
      durationHours: 48,
      durationUnit: '24h',
      status: 'paid',
      source: 'public_web',
      subtotal: '170000',
      depositAmount: '150000',
      totalAmount: '170000',
      paymentStatus: 'paid',
      customerNotes: 'Ambil jam 09.00 pagi untuk pendakian Gunung Gede.',
    })
    .returning();

  await db.insert(bookingItems).values({
    tenantId: flagshipTenant.id,
    bookingId: b1.id,
    productId: createdProducts['TND-PO-4P'].id,
    productUnitId: createdUnits['TND-001'].id,
    quantity: 1,
    unitPrice: '85000',
    lineTotal: '170000',
  });

  // Maintenance record for repairing unit TND-004
  await db.insert(maintenanceRecords).values({
    tenantId: flagshipTenant.id,
    productId: createdProducts['TND-PO-4P'].id,
    productUnitId: createdUnits['TND-004'].id,
    technicianName: 'Arif Kurniawan',
    type: 'repair',
    status: 'in_progress',
    issueDescription: 'Seam seal flysheet bagian sudut belakang perlu dilapisi ulang.',
    repairCost: '75000',
    scheduledDate: now.toISOString().slice(0, 10),
    notes: 'Estimasi selesai 2 hari kerja sebelum masuk kembali ke stok tersedia.',
  });

  // Sample expenses
  await db.insert(expenses).values([
    {
      tenantId: flagshipTenant.id,
      branchId: mainBranch.id,
      accountId: kasUtama?.id,
      category: 'maintenance',
      description: 'Pembelian seam sealer dan kit perbaikan tenda',
      amount: '75000',
      expenseDate: now.toISOString().slice(0, 10),
    },
    {
      tenantId: flagshipTenant.id,
      branchId: mainBranch.id,
      accountId: bca?.id,
      category: 'internet',
      description: 'Langganan internet toko & operasional kasir',
      amount: '245000',
      expenseDate: now.toISOString().slice(0, 10),
    },
  ]);

  // Cash transactions matching seeded entries
  await db.insert(cashTransactions).values([
    {
      tenantId: flagshipTenant.id,
      accountId: bca?.id,
      direction: 'in',
      sourceType: 'payment',
      sourceId: r1.id,
      amount: '310000',
      description: 'Sewa RNT-2026-0001 (Nadia Pratama)',
    },
    {
      tenantId: flagshipTenant.id,
      accountId: bca?.id,
      direction: 'in',
      sourceType: 'deposit_in',
      sourceId: r1.id,
      amount: '250000',
      description: 'Deposit kewajiban RNT-2026-0001',
    },
    {
      tenantId: flagshipTenant.id,
      accountId: qris?.id,
      direction: 'in',
      sourceType: 'payment',
      sourceId: r2.id,
      amount: '420000',
      description: 'Sewa RNT-2026-0002 (Raka Mahendra)',
    },
    {
      tenantId: flagshipTenant.id,
      accountId: kasUtama?.id,
      direction: 'in',
      sourceType: 'payment',
      sourceId: r3.id,
      amount: '130000',
      description: 'Pembayaran POS-2026-0001',
    },
    {
      tenantId: flagshipTenant.id,
      accountId: kasUtama?.id,
      direction: 'out',
      sourceType: 'expense',
      amount: '75000',
      description: 'Kit perbaikan tenda & seam sealer',
    },
    {
      tenantId: flagshipTenant.id,
      accountId: bca?.id,
      direction: 'out',
      sourceType: 'expense',
      amount: '245000',
      description: 'Biaya internet operasional',
    },
  ]);

  // Update account balances
  if (bca) {
    await db
      .update(accounts)
      .set({ balance: '315000' })
      .where(and(eq(accounts.id, bca.id), eq(accounts.tenantId, flagshipTenant.id)));
  }
  if (qris) {
    await db
      .update(accounts)
      .set({ balance: '420000' })
      .where(and(eq(accounts.id, qris.id), eq(accounts.tenantId, flagshipTenant.id)));
  }
  if (kasUtama) {
    await db
      .update(accounts)
      .set({ balance: '55000' })
      .where(and(eq(accounts.id, kasUtama.id), eq(accounts.tenantId, flagshipTenant.id)));
  }

  // Honest notification queue entry (not claimed sent!)
  await db.insert(notifications).values({
    tenantId: flagshipTenant.id,
    channel: 'whatsapp',
    recipientName: cust1.name,
    recipientPhone: cust1.whatsapp,
    templateKey: 'return_reminder',
    message: 'Halo Nadia Pratama, pengingat pengembalian sewa RNT-2026-0001 jatuh tempo besok. Terima kasih — Pink Outdoor.',
    status: 'pending_provider',
    errorMessage: 'Provider WhatsApp Business API belum dikonfigurasi di server.',
  });
}

export async function ensureBaseSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
