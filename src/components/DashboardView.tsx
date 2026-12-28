import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { authFetch } from '../lib/firebase';
import {
  BOOKING_STATUS_LABELS,
  RENTAL_STATUS_LABELS,
  formatCurrency,
  formatShortDate,
} from '../lib/format';
import type { NavSection } from '../types';

interface DashboardData {
  period: string;
  metrics: {
    revenueToday: number;
    revenueMonth: number;
    totalTransactions: number;
    activeRentals: number;
    overdueRentals: number;
    activeBookings: number;
    stockAvailable: number;
    stockRented: number;
    stockDamaged: number;
    stockTotal: number;
    receivables: number;
    depositLiability: number;
    expenses: number;
    netProfit: number;
  };
  chartSeries: Array<{ label: string; revenue: number; expense: number; transactions: number }>;
  recentRentals: Array<{
    id: number;
    code: string;
    customerName: string;
    totalAmount: string;
    paidAmount: string;
    status: string;
    type: string;
    createdAt: string;
  }>;
  recentBookings: Array<{
    id: number;
    code: string;
    customerName: string;
    startDate: string;
    endDate: string;
    totalAmount: string;
    status: string;
    source: string;
  }>;
  recentMaintenance: Array<{
    id: number;
    productName: string;
    issue: string;
    status: string;
    repairCost: string;
  }>;
}

interface DashboardViewProps {
  tenantVersion: number;
  onNavigate: (section: NavSection) => void;
}

const PERIODS = [
  { key: 'daily', label: 'Harian' },
  { key: 'weekly', label: 'Mingguan' },
  { key: 'monthly', label: 'Bulanan' },
  { key: 'yearly', label: 'Tahunan' },
] as const;

export const DashboardView: React.FC<DashboardViewProps> = ({ tenantVersion, onNavigate }) => {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    authFetch(`/api/dashboard?period=${period}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Gagal memuat dashboard.');
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, tenantVersion]);

  const m = data?.metrics;

  const statRows = [
    { label: 'Omzet Hari Ini', value: formatCurrency(m?.revenueToday ?? 0), sub: 'Pembayaran lunas hari ini' },
    { label: 'Omzet Bulan Ini', value: formatCurrency(m?.revenueMonth ?? 0), sub: 'Tidak termasuk deposit jaminan' },
    { label: 'Laba Bersih', value: formatCurrency(m?.netProfit ?? 0), sub: `Biaya tercatat ${formatCurrency(m?.expenses ?? 0)}` },
    { label: 'Deposit Pelanggan', value: formatCurrency(m?.depositLiability ?? 0), sub: 'Kewajiban pengembalian (bukan omzet)' },
    { label: 'Booking Aktif', value: String(m?.activeBookings ?? 0), sub: `${m?.activeRentals ?? 0} sewa sedang berjalan` },
    { label: 'Barang Tersedia', value: String(m?.stockAvailable ?? 0), sub: `Dari total ${m?.stockTotal ?? 0} unit inventaris` },
    { label: 'Sedang Disewa', value: String(m?.stockRented ?? 0), sub: `${m?.overdueRentals ?? 0} transaksi terlambat` },
    { label: 'Total Piutang', value: formatCurrency(m?.receivables ?? 0), sub: `${m?.stockDamaged ?? 0} unit dalam perbaikan` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Ringkasan Operasional
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Metrik keuangan, ketersediaan alat, dan aktivitas sewa secara real-time.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 self-start">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                period === p.key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Flat single-elevation stat grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
        {statRows.map((stat, idx) => (
          <div
            key={stat.label}
            className={`p-5 ${idx % 4 !== 3 ? 'lg:border-r' : ''} ${idx < 4 ? 'lg:border-b' : ''} border-b sm:odd:border-r last:border-b-0 border-slate-200 dark:border-slate-800`}
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
            {loading ? (
              <div className="h-7 w-28 bg-slate-100 dark:bg-slate-800 rounded mt-2 animate-pulse" />
            ) : (
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-1.5">
                {stat.value}
              </p>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{stat.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Grafik Pendapatan & Pengeluaran
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pendapatan rental & penjualan dibandingkan biaya tercatat
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.chartSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value: unknown) => formatCurrency(Number(value ?? 0))}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Pendapatan"
                  stroke="#be2b60"
                  strokeWidth={2}
                  fill="#be2b60"
                  fillOpacity={0.14}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Pengeluaran"
                  stroke="#475569"
                  strokeWidth={2}
                  fill="#475569"
                  fillOpacity={0.08}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Volume Transaksi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total {m?.totalTransactions ?? 0} transaksi tercatat
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.chartSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="transactions" name="Transaksi" fill="#0f172a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Aktivitas Transaksi Terbaru
            </h2>
            <button
              onClick={() => onNavigate('rentals')}
              className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
            >
              Lihat semua
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <th className="px-5 py-2.5 font-medium">Kode</th>
                  <th className="px-5 py-2.5 font-medium">Pelanggan</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recentRentals ?? []).map((r) => (
                  <tr key={r.id} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3 font-mono text-xs text-slate-900 dark:text-slate-100">{r.code}</td>
                    <td className="px-5 py-3 text-slate-700 dark:text-slate-300">{r.customerName}</td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {RENTAL_STATUS_LABELS[r.status] || r.status}
                    </td>
                    <td className="px-5 py-3 font-mono tabular-nums text-xs text-right font-medium text-slate-900 dark:text-white">
                      {formatCurrency(r.totalAmount)}
                    </td>
                  </tr>
                ))}
                {!loading && (data?.recentRentals ?? []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                      Belum ada transaksi tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Booking & Jadwal Perawatan
            </h2>
            <button
              onClick={() => onNavigate('bookings')}
              className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
            >
              Kelola
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentBookings ?? []).map((b) => (
              <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {b.customerName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {b.code} · {formatShortDate(b.startDate)} · {BOOKING_STATUS_LABELS[b.status] || b.status}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100 shrink-0">
                  {formatCurrency(b.totalAmount)}
                </span>
              </div>
            ))}
            {(data?.recentMaintenance ?? []).map((mt) => (
              <div key={`mt-${mt.id}`} className="px-5 py-3 flex items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-800/20">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400 truncate">
                    Servis: {mt.productName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{mt.issue}</p>
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                  {mt.status === 'in_progress' ? 'Berjalan' : mt.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
