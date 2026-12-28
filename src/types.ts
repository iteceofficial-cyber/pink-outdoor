export interface TenantSummary {
  id: number;
  name: string;
  slug: string;
  status: string;
  isFlagship: boolean;
  address?: string;
  whatsapp?: string;
  website?: string;
  primaryColor?: string;
}

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  tenantId: number | null;
  branchId: number | null;
  roleId: number | null;
  roleCode: string;
  isSuperAdmin: boolean;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string;
  checklistTemplate: string[];
}

export interface ProductUnit {
  id: number;
  productId: number;
  unitCode: string;
  serialNumber: string;
  condition: string;
  status: string;
  purchaseDate: string | null;
  assetValue: string;
  usefulLifeMonths: number;
  notes: string;
}

export interface Product {
  id: number;
  categoryId: number;
  categoryName?: string;
  name: string;
  sku: string;
  barcode: string;
  brand: string;
  model: string;
  trackingMode: 'bulk' | 'serialized';
  isForRent: boolean;
  isForSale: boolean;
  imageUrl: string | null;
  description: string;
  purchasePrice?: string;
  salePrice?: string;
  rentalPrice?: string;
  price12h: string;
  price24h: string;
  priceWeekly: string;
  priceMonthly?: string;
  depositDefault: string;
  stockTotal: number;
  stockAvailable: number;
  stockRented?: number;
  stockDamaged?: number;
  storageLocation?: string;
  status?: string;
  units?: ProductUnit[];
}

export interface Customer {
  id: number;
  name: string;
  whatsapp: string;
  email: string;
  address: string;
  idNumber: string;
  idPhotoConsent: boolean;
  isBlacklisted: boolean;
  blacklistReason: string;
  adminNotes: string;
  totalRentals: number;
  totalPaid: string;
  receivables: number;
  activeDeposit: number;
}

export interface BookingItem {
  id: number;
  productId: number;
  productName: string;
  unitCode: string | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface Booking {
  id: number;
  bookingCode: string;
  customerId: number;
  customerName: string;
  customerWhatsapp: string;
  startDate: string;
  endDate: string;
  durationHours: number;
  durationUnit: string;
  status: string;
  source: string;
  subtotal: string;
  discount: string;
  depositAmount: string;
  extraFees: string;
  totalAmount: string;
  paymentStatus: string;
  customerNotes: string;
  items: BookingItem[];
}

export interface RentalItem {
  id: number;
  productId: number;
  productName: string;
  sku: string;
  unitCode: string | null;
  productUnitId: number | null;
  itemType: 'rent' | 'sale';
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  conditionOut: string;
  checklistTemplate: string[];
}

export interface Rental {
  id: number;
  rentalCode: string;
  transactionType: string;
  customerId: number;
  customerName: string;
  customerWhatsapp: string;
  status: string;
  pickupAt: string;
  dueAt: string;
  returnedAt: string | null;
  subtotal: string;
  discount: string;
  tax: string;
  lateFee: string;
  damageFee: string;
  depositRequired: string;
  depositHeld: string;
  depositRefunded: string;
  totalAmount: string;
  paidAmount: string;
  paymentMethod: string;
  handoverNotes: string;
  returnNotes: string;
  items: RentalItem[];
}

export interface Plan {
  id: number;
  code: string;
  name: string;
  targetAudience: string;
  description: string;
  priceMonthly: string;
  priceYearly: string;
  maxUsers: number;
  maxProducts: number;
  maxBranches: number;
  features: string[];
  isActive: boolean;
}

export type NavSection =
  | 'dashboard'
  | 'inventory'
  | 'bookings'
  | 'rentals'
  | 'pos'
  | 'customers'
  | 'finance'
  | 'maintenance'
  | 'invoices'
  | 'notifications'
  | 'settings'
  | 'admin';
