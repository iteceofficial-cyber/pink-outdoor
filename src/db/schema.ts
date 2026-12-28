import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  numeric,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. SaaS Plans
export const plans = pgTable('plans', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // trial, starter, professional, business, enterprise
  name: text('name').notNull(),
  targetAudience: text('target_audience').notNull().default('Untuk bisnis rental berkembang'),
  description: text('description').notNull().default(''),
  priceMonthly: numeric('price_monthly', { precision: 14, scale: 2 }).notNull().default('0'),
  priceYearly: numeric('price_yearly', { precision: 14, scale: 2 }).notNull().default('0'),
  maxUsers: integer('max_users').notNull().default(3),
  maxProducts: integer('max_products').notNull().default(50),
  maxBranches: integer('max_branches').notNull().default(1),
  features: jsonb('features').$type<string[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Tenants
export const tenants = pgTable(
  'tenants',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    businessType: text('business_type').notNull().default('outdoor_rental'),
    logoUrl: text('logo_url'),
    address: text('address').notNull().default(''),
    whatsapp: text('whatsapp').notNull().default(''),
    website: text('website').notNull().default(''),
    customDomain: text('custom_domain'),
    primaryColor: text('primary_color').notNull().default('#be2b60'),
    secondaryColor: text('secondary_color').notNull().default('#0f172a'),
    isFlagship: boolean('is_flagship').notNull().default(false),
    status: text('status').notNull().default('active'), // active, trial, suspended
    trialEndsAt: timestamp('trial_ends_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('tenants_slug_idx').on(table.slug)],
);

// 3. Tenant Settings
export const tenantSettings = pgTable('tenant_settings', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id')
    .notNull()
    .unique()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  currency: text('currency').notNull().default('IDR'),
  taxRatePercent: numeric('tax_rate_percent', { precision: 5, scale: 2 }).notNull().default('0'),
  lateFeePerHour: numeric('late_fee_per_hour', { precision: 14, scale: 2 }).notNull().default('15000'),
  lateFeePerDay: numeric('late_fee_per_day', { precision: 14, scale: 2 }).notNull().default('50000'),
  defaultDepositPercent: numeric('default_deposit_percent', { precision: 5, scale: 2 })
    .notNull()
    .default('30'),
  invoicePrefix: text('invoice_prefix').notNull().default('INV'),
  bookingPrefix: text('booking_prefix').notNull().default('BKG'),
  rentalPrefix: text('rental_prefix').notNull().default('RNT'),
  termsText: text('terms_text')
    .notNull()
    .default(
      'Barang yang disewa wajib dijaga dan dikembalikan tepat waktu sesuai kondisi awal. Keterlambatan dan kerusakan dikenakan biaya sesuai tarif berlaku.',
    ),
  receiptFooter: text('receipt_footer').notNull().default('Terima kasih telah menyewa bersama kami.'),
  whatsappProvider: text('whatsapp_provider').notNull().default('unconfigured'),
  paymentGatewayProvider: text('payment_gateway_provider').notNull().default('manual'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Subscriptions
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    planId: integer('plan_id')
      .notNull()
      .references(() => plans.id),
    status: text('status').notNull().default('active'), // trialing, active, past_due, canceled, suspended
    billingCycle: text('billing_cycle').notNull().default('monthly'), // monthly, yearly
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull().default('0'),
    currentPeriodStart: timestamp('current_period_start').defaultNow().notNull(),
    currentPeriodEnd: timestamp('current_period_end').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('subscriptions_tenant_idx').on(table.tenantId)],
);

// 5. Roles (RBAC)
export const roles = pgTable(
  'roles',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }), // null for global templates
    code: text('code').notNull(), // super_admin, owner, admin, kasir, gudang, keuangan, marketing, teknisi
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    isSystem: boolean('is_system').notNull().default(false),
  },
  (table) => [index('roles_tenant_idx').on(table.tenantId)],
);

// 6. Permissions
export const permissions = pgTable(
  'permissions',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    resource: text('resource').notNull(), // dashboard, inventory, bookings, rentals, pos, customers, finance, maintenance, settings, saas
    canView: boolean('can_view').notNull().default(true),
    canCreate: boolean('can_create').notNull().default(false),
    canEdit: boolean('can_edit').notNull().default(false),
    canDelete: boolean('can_delete').notNull().default(false),
  },
  (table) => [uniqueIndex('permissions_role_resource_idx').on(table.roleId, table.resource)],
);

// 7. Branches
export const branches = pgTable(
  'branches',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    address: text('address').notNull().default(''),
    phone: text('phone').notNull().default(''),
    isMain: boolean('is_main').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('branches_tenant_code_idx').on(table.tenantId, table.code)],
);

// 8. Users (linked to Firebase Auth UID)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    tenantId: integer('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    roleId: integer('role_id').references(() => roles.id, { onDelete: 'set null' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    email: text('email').notNull(),
    name: text('name').notNull().default(''),
    phone: text('phone').notNull().default(''),
    isSuperAdmin: boolean('is_super_admin').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_uid_idx').on(table.uid),
    index('users_tenant_idx').on(table.tenantId),
  ],
);

// 9. Categories (with default return checklist items)
export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    checklistTemplate: jsonb('checklist_template').$type<string[]>().notNull().default([]),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('categories_tenant_slug_idx').on(table.tenantId, table.slug)],
);

// 10. Suppliers
export const suppliers = pgTable(
  'suppliers',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    contactPerson: text('contact_person').notNull().default(''),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('suppliers_tenant_idx').on(table.tenantId)],
);

// 11. Products (supports collective 'bulk' & individual 'serialized' units)
export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    sku: text('sku').notNull(),
    barcode: text('barcode').notNull().default(''),
    brand: text('brand').notNull().default(''),
    model: text('model').notNull().default(''),
    trackingMode: text('tracking_mode').notNull().default('bulk'), // bulk | serialized
    isForRent: boolean('is_for_rent').notNull().default(true),
    isForSale: boolean('is_for_sale').notNull().default(false),
    imageUrl: text('image_url'),
    description: text('description').notNull().default(''),
    purchasePrice: numeric('purchase_price', { precision: 14, scale: 2 }).notNull().default('0'),
    salePrice: numeric('sale_price', { precision: 14, scale: 2 }).notNull().default('0'),
    rentalPrice: numeric('rental_price', { precision: 14, scale: 2 }).notNull().default('0'),
    price12h: numeric('price_12h', { precision: 14, scale: 2 }).notNull().default('0'),
    price24h: numeric('price_24h', { precision: 14, scale: 2 }).notNull().default('0'),
    priceWeekly: numeric('price_weekly', { precision: 14, scale: 2 }).notNull().default('0'),
    priceMonthly: numeric('price_monthly', { precision: 14, scale: 2 }).notNull().default('0'),
    depositDefault: numeric('deposit_default', { precision: 14, scale: 2 }).notNull().default('0'),
    stockTotal: integer('stock_total').notNull().default(0),
    stockAvailable: integer('stock_available').notNull().default(0),
    stockRented: integer('stock_rented').notNull().default(0),
    stockDamaged: integer('stock_damaged').notNull().default(0),
    minStockAlert: integer('min_stock_alert').notNull().default(2),
    storageLocation: text('storage_location').notNull().default('Gudang Utama'),
    status: text('status').notNull().default('active'), // active | inactive
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('products_tenant_sku_idx').on(table.tenantId, table.sku),
    index('products_tenant_category_idx').on(table.tenantId, table.categoryId),
  ],
);

// 12. Product Units (individual serialized asset items, e.g., TND-001)
export const productUnits = pgTable(
  'product_units',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    unitCode: text('unit_code').notNull(), // e.g., TND-001
    serialNumber: text('serial_number').notNull().default(''),
    condition: text('condition').notNull().default('baik'), // baik | cukup | perlu_servis | rusak
    status: text('status').notNull().default('available'),
    // available | booked | rented | overdue | inspecting | repairing | damaged | lost | inactive
    purchaseDate: text('purchase_date'),
    assetValue: numeric('asset_value', { precision: 14, scale: 2 }).notNull().default('0'),
    usefulLifeMonths: integer('useful_life_months').notNull().default(36),
    conditionPhotoUrl: text('condition_photo_url'),
    lastServiceAt: timestamp('last_service_at'),
    nextServiceAt: timestamp('next_service_at'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('product_units_tenant_code_idx').on(table.tenantId, table.unitCode),
    index('product_units_product_status_idx').on(table.productId, table.status),
  ],
);

// 13. Inventory Movements
export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    productUnitId: integer('product_unit_id').references(() => productUnits.id, {
      onDelete: 'set null',
    }),
    movementType: text('movement_type').notNull(),
    // restock | rental_out | rental_in | sale | maintenance_out | maintenance_in | damage | adjustment
    quantity: integer('quantity').notNull(),
    referenceType: text('reference_type').notNull().default('manual'),
    referenceId: integer('reference_id'),
    note: text('note').notNull().default(''),
    createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('inv_movements_tenant_product_idx').on(table.tenantId, table.productId)],
);

// 14. Customers
export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    whatsapp: text('whatsapp').notNull(),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    idNumber: text('id_number').notNull().default(''),
    idPhotoConsent: boolean('id_photo_consent').notNull().default(false),
    isBlacklisted: boolean('is_blacklisted').notNull().default(false),
    blacklistReason: text('blacklist_reason').notNull().default(''),
    blacklistedAt: timestamp('blacklisted_at'),
    adminNotes: text('admin_notes').notNull().default(''),
    totalRentals: integer('total_rentals').notNull().default(0),
    totalPaid: numeric('total_paid', { precision: 14, scale: 2 }).notNull().default('0'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('customers_tenant_idx').on(table.tenantId)],
);

// 15. Bookings
export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    bookingCode: text('booking_code').notNull(),
    startDate: timestamp('start_date').notNull(),
    endDate: timestamp('end_date').notNull(),
    durationHours: integer('duration_hours').notNull().default(24),
    durationUnit: text('duration_unit').notNull().default('24h'), // 12h | 24h | weekly | monthly
    status: text('status').notNull().default('pending_confirmation'),
    // pending_confirmation | awaiting_payment | paid | ready_for_pickup | active | completed | canceled
    source: text('source').notNull().default('admin'), // admin | public_web
    subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull().default('0'),
    discount: numeric('discount', { precision: 14, scale: 2 }).notNull().default('0'),
    tax: numeric('tax', { precision: 14, scale: 2 }).notNull().default('0'),
    extraFees: numeric('extra_fees', { precision: 14, scale: 2 }).notNull().default('0'),
    depositAmount: numeric('deposit_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    totalAmount: numeric('total_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | partial | paid
    proofUrl: text('proof_url'),
    customerNotes: text('customer_notes').notNull().default(''),
    createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('bookings_tenant_code_idx').on(table.tenantId, table.bookingCode),
    index('bookings_tenant_dates_idx').on(table.tenantId, table.startDate, table.endDate),
  ],
);

// 16. Booking Items
export const bookingItems = pgTable(
  'booking_items',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    bookingId: integer('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    productUnitId: integer('product_unit_id').references(() => productUnits.id, {
      onDelete: 'set null',
    }),
    quantity: integer('quantity').notNull().default(1),
    unitPrice: numeric('unit_price', { precision: 14, scale: 2 }).notNull().default('0'),
    lineTotal: numeric('line_total', { precision: 14, scale: 2 }).notNull().default('0'),
  },
  (table) => [index('booking_items_booking_idx').on(table.bookingId)],
);

// 17. Rentals (active & historical transactions + POS sales)
export const rentals = pgTable(
  'rentals',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    rentalCode: text('rental_code').notNull(),
    transactionType: text('transaction_type').notNull().default('rental'), // rental | pos_sale | pos_mixed
    status: text('status').notNull().default('active'), // confirmed | active | overdue | completed | canceled
    pickupAt: timestamp('pickup_at').defaultNow().notNull(),
    dueAt: timestamp('due_at').notNull(),
    returnedAt: timestamp('returned_at'),
    subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull().default('0'),
    discount: numeric('discount', { precision: 14, scale: 2 }).notNull().default('0'),
    tax: numeric('tax', { precision: 14, scale: 2 }).notNull().default('0'),
    extraFees: numeric('extra_fees', { precision: 14, scale: 2 }).notNull().default('0'),
    lateFee: numeric('late_fee', { precision: 14, scale: 2 }).notNull().default('0'),
    damageFee: numeric('damage_fee', { precision: 14, scale: 2 }).notNull().default('0'),
    depositRequired: numeric('deposit_required', { precision: 14, scale: 2 }).notNull().default('0'),
    depositHeld: numeric('deposit_held', { precision: 14, scale: 2 }).notNull().default('0'),
    depositRefunded: numeric('deposit_refunded', { precision: 14, scale: 2 }).notNull().default('0'),
    totalAmount: numeric('total_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    paidAmount: numeric('paid_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    paymentMethod: text('payment_method').notNull().default('cash'),
    handoverNotes: text('handover_notes').notNull().default(''),
    returnNotes: text('return_notes').notNull().default(''),
    handoverPhotoUrl: text('handover_photo_url'),
    returnPhotoUrl: text('return_photo_url'),
    createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('rentals_tenant_code_idx').on(table.tenantId, table.rentalCode),
    index('rentals_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

// 18. Rental Items
export const rentalItems = pgTable(
  'rental_items',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    rentalId: integer('rental_id')
      .notNull()
      .references(() => rentals.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    productUnitId: integer('product_unit_id').references(() => productUnits.id, {
      onDelete: 'set null',
    }),
    itemType: text('item_type').notNull().default('rent'), // rent | sale
    quantity: integer('quantity').notNull().default(1),
    unitPrice: numeric('unit_price', { precision: 14, scale: 2 }).notNull().default('0'),
    lineTotal: numeric('line_total', { precision: 14, scale: 2 }).notNull().default('0'),
    conditionOut: text('condition_out').notNull().default('baik'),
    conditionIn: text('condition_in'),
  },
  (table) => [index('rental_items_rental_idx').on(table.rentalId)],
);

// 19. Rental Returns
export const rentalReturns = pgTable(
  'rental_returns',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    rentalId: integer('rental_id')
      .notNull()
      .references(() => rentals.id, { onDelete: 'cascade' }),
    returnedAt: timestamp('returned_at').defaultNow().notNull(),
    checkedBy: integer('checked_by').references(() => users.id, { onDelete: 'set null' }),
    lateHours: integer('late_hours').notNull().default(0),
    lateFee: numeric('late_fee', { precision: 14, scale: 2 }).notNull().default('0'),
    damageFee: numeric('damage_fee', { precision: 14, scale: 2 }).notNull().default('0'),
    missingFee: numeric('missing_fee', { precision: 14, scale: 2 }).notNull().default('0'),
    depositDeducted: numeric('deposit_deducted', { precision: 14, scale: 2 }).notNull().default('0'),
    depositRefunded: numeric('deposit_refunded', { precision: 14, scale: 2 }).notNull().default('0'),
    notes: text('notes').notNull().default(''),
  },
  (table) => [index('rental_returns_rental_idx').on(table.rentalId)],
);

// 20. Return Checklists
export const returnChecklists = pgTable(
  'return_checklists',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    returnId: integer('return_id')
      .notNull()
      .references(() => rentalReturns.id, { onDelete: 'cascade' }),
    rentalItemId: integer('rental_item_id').references(() => rentalItems.id, {
      onDelete: 'set null',
    }),
    itemLabel: text('item_label').notNull(),
    isOk: boolean('is_ok').notNull().default(true),
    repairCost: numeric('repair_cost', { precision: 14, scale: 2 }).notNull().default('0'),
    note: text('note').notNull().default(''),
  },
  (table) => [index('return_checklists_return_idx').on(table.returnId)],
);

// 21. Maintenance Records
export const maintenanceRecords = pgTable(
  'maintenance_records',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    productUnitId: integer('product_unit_id').references(() => productUnits.id, {
      onDelete: 'set null',
    }),
    technicianName: text('technician_name').notNull().default('Tim Teknisi'),
    type: text('type').notNull().default('inspection'), // inspection | repair | cleaning | scheduled
    status: text('status').notNull().default('in_progress'), // scheduled | in_progress | completed
    issueDescription: text('issue_description').notNull(),
    beforePhotoUrl: text('before_photo_url'),
    afterPhotoUrl: text('after_photo_url'),
    repairCost: numeric('repair_cost', { precision: 14, scale: 2 }).notNull().default('0'),
    scheduledDate: text('scheduled_date'),
    completedAt: timestamp('completed_at'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('maintenance_tenant_status_idx').on(table.tenantId, table.status)],
);

// 22. Accounts (Cash / Bank / Petty Cash / QRIS)
export const accounts = pgTable(
  'accounts',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    type: text('type').notNull().default('cash'), // cash | petty_cash | bank | qris
    bankName: text('bank_name').notNull().default(''),
    accountNumber: text('account_number').notNull().default(''),
    balance: numeric('balance', { precision: 14, scale: 2 }).notNull().default('0'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('accounts_tenant_code_idx').on(table.tenantId, table.code)],
);

// 23. Invoices
export const invoices = pgTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    rentalId: integer('rental_id').references(() => rentals.id, { onDelete: 'set null' }),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    invoiceNumber: text('invoice_number').notNull(),
    type: text('type').notNull().default('rental'), // rental | pos | subscription
    status: text('status').notNull().default('issued'), // issued | partial | paid | void
    issuedAt: timestamp('issued_at').defaultNow().notNull(),
    dueAt: timestamp('due_at'),
    subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull().default('0'),
    discount: numeric('discount', { precision: 14, scale: 2 }).notNull().default('0'),
    tax: numeric('tax', { precision: 14, scale: 2 }).notNull().default('0'),
    totalAmount: numeric('total_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    depositAmount: numeric('deposit_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    paidAmount: numeric('paid_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    qrPayload: text('qr_payload').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('invoices_tenant_number_idx').on(table.tenantId, table.invoiceNumber)],
);

// 24. Payments (Revenue & Receivables settlement)
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    rentalId: integer('rental_id').references(() => rentals.id, { onDelete: 'set null' }),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    invoiceId: integer('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    category: text('category').notNull().default('rental'),
    // rental | sale | late_fee | damage_fee | subscription | other
    method: text('method').notNull().default('cash'), // cash | transfer | qris | gateway
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    referenceNo: text('reference_no').notNull().default(''),
    status: text('status').notNull().default('settled'), // pending | settled | refunded
    notes: text('notes').notNull().default(''),
    paidAt: timestamp('paid_at').defaultNow().notNull(),
    recordedBy: integer('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [index('payments_tenant_paid_idx').on(table.tenantId, table.paidAt)],
);

// 25. Deposits (STRICTLY SEPARATED LIABILITY — NEVER REVENUE)
export const deposits = pgTable(
  'deposits',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    rentalId: integer('rental_id').references(() => rentals.id, { onDelete: 'set null' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    type: text('type').notNull(), // received | refunded | deducted_late | deducted_damage
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull().default('cash'),
    notes: text('notes').notNull().default(''),
    createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('deposits_tenant_rental_idx').on(table.tenantId, table.rentalId)],
);

// 26. Expenses
export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    category: text('category').notNull().default('operational'),
    // purchase | maintenance | repair | salary | operational | transport | internet | marketing | other
    description: text('description').notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
    referenceNo: text('reference_no').notNull().default(''),
    recordedBy: integer('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('expenses_tenant_date_idx').on(table.tenantId, table.expenseDate)],
);

// 27. Cash Transactions (Cashflow Ledger)
export const cashTransactions = pgTable(
  'cash_transactions',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    direction: text('direction').notNull(), // in | out
    sourceType: text('source_type').notNull(), // payment | expense | deposit_in | deposit_out | transfer | adjustment
    sourceId: integer('source_id'),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    description: text('description').notNull(),
    occurredAt: timestamp('occurred_at').defaultNow().notNull(),
    recordedBy: integer('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [index('cash_tx_tenant_date_idx').on(table.tenantId, table.occurredAt)],
);

// 28. Notifications (Honest WhatsApp & System queue)
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull().default('whatsapp'), // whatsapp | system
    recipientName: text('recipient_name').notNull(),
    recipientPhone: text('recipient_phone').notNull().default(''),
    templateKey: text('template_key').notNull(),
    message: text('message').notNull(),
    status: text('status').notNull().default('pending_provider'),
    // pending_provider | queued | sent | failed
    providerMessageId: text('provider_message_id'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_tenant_idx').on(table.tenantId)],
);

// 29. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    userEmail: text('user_email').notNull().default(''),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull().default(''),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_tenant_idx').on(table.tenantId)],
);
