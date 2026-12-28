export function formatCurrency(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : Number(value ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatShortDate(dateValue: string | Date | null | undefined): string {
  if (!dateValue) return '—';
  const d = typeof dateValue === 'string' ? new Date(dateValue) : dateValue;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTime(dateValue: string | Date | null | undefined): string {
  if (!dateValue) return '—';
  const d = typeof dateValue === 'string' ? new Date(dateValue) : dateValue;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function toNumber(value: number | string | null | undefined): number {
  const n = typeof value === 'string' ? parseFloat(value) : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function safeImageUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
    return null;
  } catch {
    return null;
  }
}

export const UNIT_STATUS_LABELS: Record<string, string> = {
  available: 'Tersedia',
  booked: 'Dibooking',
  rented: 'Sedang disewa',
  overdue: 'Terlambat',
  inspecting: 'Dalam pemeriksaan',
  repairing: 'Dalam perbaikan',
  damaged: 'Rusak',
  lost: 'Hilang',
  inactive: 'Tidak aktif',
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending_confirmation: 'Menunggu konfirmasi',
  awaiting_payment: 'Menunggu pembayaran',
  paid: 'Terbayar',
  ready_for_pickup: 'Siap diambil',
  active: 'Sedang disewa',
  completed: 'Selesai',
  canceled: 'Dibatalkan',
};

export const RENTAL_STATUS_LABELS: Record<string, string> = {
  confirmed: 'Terkonfirmasi',
  active: 'Sedang disewa',
  overdue: 'Terlambat',
  completed: 'Selesai',
  canceled: 'Dibatalkan',
};

export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  purchase: 'Pembelian barang',
  maintenance: 'Perawatan',
  repair: 'Perbaikan',
  salary: 'Gaji',
  operational: 'Operasional',
  transport: 'Transportasi',
  internet: 'Internet',
  marketing: 'Marketing',
  other: 'Lainnya',
};
