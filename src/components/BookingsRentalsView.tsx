import React, { useEffect, useState } from 'react';
import { Calendar, Plus, X, CheckCircle2, ArrowRightLeft } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  BOOKING_STATUS_LABELS,
  RENTAL_STATUS_LABELS,
  formatCurrency,
  formatShortDate,
} from '../lib/format';
import type { Booking, Customer, Product, Rental } from '../types';

interface BookingsViewProps {
  tenantVersion: number;
  onNotify: (msg: string) => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({ tenantVersion, onNotify }) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const plusTwo = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const [customerId, setCustomerId] = useState<number>(0);
  const [productId, setProductId] = useState<number>(0);
  const [qty, setQty] = useState(1);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(plusTwo);
  const [notes, setNotes] = useState('');
  const [availInfo, setAvailInfo] = useState<{ availableQty: number; totalRentable: number } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [bRes, cRes, pRes] = await Promise.all([
        authFetch('/api/bookings'),
        authFetch('/api/customers'),
        authFetch('/api/products'),
      ]);
      const bJson = await bRes.json();
      const cJson = await cRes.json();
      const pJson = await pRes.json();
      setBookings(bJson.bookings ?? []);
      setCustomers(cJson.customers ?? []);
      const rentable = (pJson.products ?? []).filter((p: Product) => p.isForRent);
      setProducts(rentable);
      if (cJson.customers?.[0] && customerId === 0) setCustomerId(cJson.customers[0].id);
      if (rentable[0] && productId === 0) setProductId(rentable[0].id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat booking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantVersion]);

  const checkAvail = async () => {
    if (!productId) return;
    setErrorMsg('');
    const res = await authFetch('/api/bookings/check-availability', {
      method: 'POST',
      body: JSON.stringify({ productId, startDate, endDate }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error);
      return;
    }
    setAvailInfo(json);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await authFetch('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        customerId,
        startDate,
        endDate,
        customerNotes: notes,
        items: [{ productId, quantity: qty }],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || 'Gagal membuat booking.');
      return;
    }
    setShowCreate(false);
    setAvailInfo(null);
    onNotify(`Booking ${json.booking.bookingCode} berhasil dibuat.`);
    await load();
  };

  const handleStatus = async (id: number, status: string) => {
    const res = await authFetch(`/api/bookings/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onNotify('Status booking diperbarui.');
      await load();
    }
  };

  const handleConvert = async (b: Booking) => {
    const res = await authFetch(`/api/bookings/${b.id}/convert`, {
      method: 'POST',
      body: JSON.stringify({
        paidAmount: b.totalAmount,
        depositReceived: b.depositAmount,
        paymentMethod: 'transfer',
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || 'Gagal memproses serah terima.');
      return;
    }
    onNotify(`Booking ${b.bookingCode} dikonversi menjadi sewa ${json.rental.rentalCode}.`);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Booking & Kalender Reservasi
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Cek ketersediaan tanggal real-time dengan pencegahan double booking otomatis.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg self-start whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Booking Baru
        </button>
      </div>

      {errorMsg && (
        <p className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </p>
      )}

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
                <th className="px-4 py-3 font-medium">Kode</th>
                <th className="px-4 py-3 font-medium">Pelanggan</th>
                <th className="px-4 py-3 font-medium">Rentang Tanggal</th>
                <th className="px-4 py-3 font-medium">Barang</th>
                <th className="px-4 py-3 font-medium text-right">Total & Deposit</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Memuat jadwal reservasi...
                  </td>
                </tr>
              )}
              {!loading &&
                bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-medium text-slate-900 dark:text-white">{b.bookingCode}</p>
                      <p className="text-[11px] text-slate-500">
                        {b.source === 'public_web' ? 'Website publik' : 'Input admin'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{b.customerName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{b.customerWhatsapp}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {formatShortDate(b.startDate)} – {formatShortDate(b.endDate)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                      {b.items.map((it) => `${it.productName}${it.unitCode ? ` (${it.unitCode})` : ''} ×${it.quantity}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(b.totalAmount)}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Dep {formatCurrency(b.depositAmount)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={b.status}
                        onChange={(e) => void handleStatus(b.id, e.target.value)}
                        className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {Object.entries(BOOKING_STATUS_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>{lbl}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {['pending_confirmation', 'awaiting_payment', 'paid', 'ready_for_pickup'].includes(b.status) && (
                        <button
                          onClick={() => void handleConvert(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-brand-600 hover:bg-slate-800 rounded-md whitespace-nowrap"
                        >
                          <ArrowRightLeft className="w-3 h-3" /> Serah Terima
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              {!loading && bookings.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                    Belum ada booking tercatat.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Buat Booking Manual
              </h3>
              <button onClick={() => setShowCreate(false)} className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Pelanggan</label>
                <select value={customerId} onChange={(e) => setCustomerId(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.whatsapp}){c.isBlacklisted ? ' — BLACKLIST' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1 mb-1">
                    <Calendar className="w-3.5 h-3.5" /> Ambil
                  </label>
                  <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setAvailInfo(null); }} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1 mb-1">
                    <Calendar className="w-3.5 h-3.5" /> Kembali
                  </label>
                  <input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setAvailInfo(null); }} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-3">
                <div className="col-span-3">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Produk</label>
                  <select value={productId} onChange={(e) => { setProductId(Number(e.target.value)); setAvailInfo(null); }} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} — {formatCurrency(p.price24h)}/hari</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Qty</label>
                  <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <button type="button" onClick={checkAvail} className="text-xs font-semibold text-brand-600 hover:underline">
                  Cek Ketersediaan Tanggal
                </button>
                {availInfo && (
                  <span className={`text-xs font-mono font-medium ${availInfo.availableQty >= qty ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                    Tersedia {availInfo.availableQty} / {availInfo.totalRentable}
                  </span>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Catatan</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg">
                  Simpan Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------- RENTALS & RETURN CHECKLIST ----------------
interface RentalsViewProps {
  tenantVersion: number;
  onNotify: (msg: string) => void;
}

export const RentalsView: React.FC<RentalsViewProps> = ({ tenantVersion, onNotify }) => {
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [loading, setLoading] = useState(true);
  const [returning, setReturning] = useState<Rental | null>(null);
  const [lateFee, setLateFee] = useState('0');
  const [damageFee, setDamageFee] = useState('0');
  const [missingFee, setMissingFee] = useState('0');
  const [returnNotes, setReturnNotes] = useState('');
  const [checklistState, setChecklistState] = useState<Array<{ itemLabel: string; isOk: boolean }>>([]);
  const [damagedIds, setDamagedIds] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/rentals');
      const json = await res.json();
      setRentals(json.rentals ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat transaksi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantVersion]);

  const openReturn = (r: Rental) => {
    setReturning(r);
    setLateFee('0');
    setDamageFee('0');
    setMissingFee('0');
    setReturnNotes('');
    setDamagedIds([]);
    const labels: Array<{ itemLabel: string; isOk: boolean }> = [];
    for (const it of r.items) {
      if (it.itemType !== 'rent') continue;
      const tpl = it.checklistTemplate?.length ? it.checklistTemplate : ['Kondisi fisik lengkap & bersih'];
      for (const l of tpl) {
        labels.push({ itemLabel: `${it.productName}: ${l}`, isOk: true });
      }
    }
    setChecklistState(labels);
  };

  const submitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returning) return;
    const res = await authFetch(`/api/rentals/${returning.id}/return`, {
      method: 'POST',
      body: JSON.stringify({
        lateFee: Number(lateFee) || 0,
        damageFee: Number(damageFee) || 0,
        missingFee: Number(missingFee) || 0,
        notes: returnNotes,
        checklist: checklistState,
        damagedProductIds: damagedIds,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || 'Gagal memproses pengembalian.');
      return;
    }
    onNotify(
      `Pengembalian selesai. Deposit dikembalikan: ${formatCurrency(json.depositRefunded)}, potongan denda: ${formatCurrency(json.depositDeducted)}.`,
    );
    setReturning(null);
    await load();
  };

  const depositHeld = parseFloat(returning?.depositHeld ?? '0');
  const totalDeduct = (Number(lateFee) || 0) + (Number(damageFee) || 0) + (Number(missingFee) || 0);
  const estRefund = Math.max(0, depositHeld - totalDeduct);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Transaksi & Pengembalian
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Checklist kondisi barang per kategori, denda keterlambatan, dan rekonsiliasi deposit jaminan.
        </p>
      </div>

      {errorMsg && (
        <p className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </p>
      )}

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
                <th className="px-4 py-3 font-medium">Kode / Tipe</th>
                <th className="px-4 py-3 font-medium">Pelanggan</th>
                <th className="px-4 py-3 font-medium">Jatuh Tempo</th>
                <th className="px-4 py-3 font-medium text-right">Total</th>
                <th className="px-4 py-3 font-medium text-right">Deposit Ditahan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Memuat riwayat transaksi...
                  </td>
                </tr>
              )}
              {!loading &&
                rentals.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-medium text-slate-900 dark:text-white">{r.rentalCode}</p>
                      <p className="text-[11px] text-slate-500">
                        {r.transactionType === 'pos_sale' ? 'Penjualan POS' : 'Penyewaan'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{r.customerName}</p>
                      <p className="text-[11px] text-slate-500">{r.items.length} item</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {formatShortDate(r.dueAt)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-right font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(r.totalAmount)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-right text-slate-600 dark:text-slate-300">
                      {formatCurrency(r.depositHeld)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {RENTAL_STATUS_LABELS[r.status] || r.status}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.status === 'active' || r.status === 'overdue' ? (
                        <button
                          onClick={() => openReturn(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Proses Kembali
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Selesai</span>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Return Checklist Modal */}
      {returning && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Pengembalian & Checklist Barang
                </h3>
                <p className="text-xs text-slate-500 font-mono">{returning.rentalCode} · {returning.customerName}</p>
              </div>
              <button onClick={() => setReturning(null)} className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={submitReturn} className="mt-4 space-y-4 text-sm">
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Checklist Kondisi Per Kategori</p>
                {checklistState.map((ch, idx) => (
                  <label key={idx} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-700 dark:text-slate-300">{ch.itemLabel}</span>
                    <input
                      type="checkbox"
                      checked={ch.isOk}
                      onChange={(e) =>
                        setChecklistState((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, isOk: e.target.checked } : item)),
                        )
                      }
                    />
                  </label>
                ))}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Kirim Unit ke Perbaikan (Otomatis keluar dari stok tersedia)
                </p>
                {returning.items.filter((i) => i.itemType === 'rent').map((it) => (
                  <label key={it.id} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={damagedIds.includes(it.productId)}
                      onChange={(e) =>
                        setDamagedIds((prev) =>
                          e.target.checked ? [...prev, it.productId] : prev.filter((id) => id !== it.productId),
                        )
                      }
                    />
                    {it.productName} {it.unitCode ? `(${it.unitCode})` : ''}
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Denda Telat</label>
                  <input type="number" min="0" value={lateFee} onChange={(e) => setLateFee(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Biaya Rusak</label>
                  <input type="number" min="0" value={damageFee} onChange={(e) => setDamageFee(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Hilang Komponen</label>
                  <input type="number" min="0" value={missingFee} onChange={(e) => setMissingFee(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-500 block mb-1">Catatan Pemeriksaan</label>
                <textarea rows={2} value={returnNotes} onChange={(e) => setReturnNotes(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Deposit Ditahan (Kewajiban)</span>
                  <span className="font-mono tabular-nums font-medium">{formatCurrency(depositHeld)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Denda / Kerusakan</span>
                  <span className="font-mono tabular-nums text-red-600">-{formatCurrency(totalDeduct)}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold pt-1">
                  <span>Sisa Deposit Dikembalikan</span>
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatCurrency(estRefund)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReturning(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg">
                  Selesaikan Pengembalian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
