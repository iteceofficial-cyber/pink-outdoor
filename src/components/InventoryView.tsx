import React, { useEffect, useState } from 'react';
import { Plus, QrCode, Download, X, Printer } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { UNIT_STATUS_LABELS, formatCurrency } from '../lib/format';
import type { Category, Product } from '../types';
import { GearThumbnail } from './GearThumbnail';

interface InventoryViewProps {
  tenantVersion: number;
  searchQuery: string;
  onNotify: (msg: string) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  tenantVersion,
  searchQuery,
  onNotify,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCat, setSelectedCat] = useState<number | 'all'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'bulk' | 'serialized'>('all');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [expandedProduct, setExpandedProduct] = useState<Product | null>(null);
  const [qrModal, setQrModal] = useState<{ title: string; code: string; dataUrl: string } | null>(null);
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitSerial, setNewUnitSerial] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Add Product Form State
  const [formName, setFormName] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formCatId, setFormCatId] = useState<number>(0);
  const [formBrand, setFormBrand] = useState('');
  const [formMode, setFormMode] = useState<'bulk' | 'serialized'>('bulk');
  const [formPrice12, setFormPrice12] = useState('0');
  const [formPrice24, setFormPrice24] = useState('50000');
  const [formPriceWeekly, setFormPriceWeekly] = useState('280000');
  const [formDeposit, setFormDeposit] = useState('50000');
  const [formPurchase, setFormPurchase] = useState('0');
  const [formSalePrice, setFormSalePrice] = useState('0');
  const [formIsSale, setFormIsSale] = useState(false);
  const [formStock, setFormStock] = useState('5');
  const [formUnitsText, setFormUnitsText] = useState('');
  const [formLocation, setFormLocation] = useState('Gudang Utama');

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [prodRes, catRes] = await Promise.all([
        authFetch('/api/products'),
        authFetch('/api/categories'),
      ]);
      const prodJson = await prodRes.json();
      const catJson = await catRes.json();
      if (!prodRes.ok) throw new Error(prodJson.error || 'Gagal memuat inventaris.');
      setProducts(prodJson.products ?? []);
      setCategories(catJson.categories ?? []);
      if (catJson.categories?.[0] && formCatId === 0) {
        setFormCatId(catJson.categories[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat inventaris.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [tenantVersion]);

  const filtered = products.filter((p) => {
    if (selectedCat !== 'all' && p.categoryId !== selectedCat) return false;
    if (modeFilter !== 'all' && p.trackingMode !== modeFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand ?? '').toLowerCase().includes(q) ||
        (p.units ?? []).some((u) => u.unitCode.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const unitCodes =
        formMode === 'serialized'
          ? formUnitsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

      const res = await authFetch('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          name: formName,
          sku: formSku,
          categoryId: formCatId,
          brand: formBrand,
          trackingMode: formMode,
          isForRent: true,
          isForSale: formIsSale,
          purchasePrice: formPurchase,
          salePrice: formSalePrice,
          price12h: formPrice12,
          price24h: formPrice24,
          priceWeekly: formPriceWeekly,
          depositDefault: formDeposit,
          stockTotal: Number(formStock) || 0,
          storageLocation: formLocation,
          unitCodes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menambah produk.');
      setShowAdd(false);
      setFormName('');
      setFormSku('');
      setFormUnitsText('');
      onNotify('Produk baru berhasil disimpan ke database.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah produk.');
    }
  };

  const openQr = async (title: string, code: string) => {
    try {
      const res = await authFetch(`/api/qr?text=${encodeURIComponent(code)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setQrModal({ title, code, dataUrl: json.qrDataUrl });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membuat QR Code.');
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expandedProduct || !newUnitCode.trim()) return;
    try {
      const res = await authFetch(`/api/products/${expandedProduct.id}/units`, {
        method: 'POST',
        body: JSON.stringify({
          unitCode: newUnitCode.trim(),
          serialNumber: newUnitSerial.trim(),
          assetValue: expandedProduct.purchasePrice || '0',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menambah unit.');
      setNewUnitCode('');
      setNewUnitSerial('');
      onNotify(`Unit ${json.unit.unitCode} ditambahkan.`);
      await loadData();
      setExpandedProduct((prev) =>
        prev ? { ...prev, units: [...(prev.units ?? []), json.unit] } : null,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah unit.');
    }
  };

  const handleUnitStatus = async (unitId: number, status: string) => {
    try {
      const res = await authFetch(`/api/units/${unitId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onNotify('Status unit diperbarui.');
      await loadData();
      setExpandedProduct((prev) =>
        prev
          ? {
              ...prev,
              units: (prev.units ?? []).map((u) => (u.id === unitId ? { ...u, status } : u)),
            }
          : null,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status.');
    }
  };

  const exportCsv = async () => {
    const res = await authFetch('/api/export/products');
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'inventaris-pink-outdoor.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Inventaris Alat Outdoor
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Stok kolektif dan unit individual ({products.length} produk · {categories.length} kategori).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Produk
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
          {(
            [
              { key: 'all', label: 'Semua Tipe' },
              { key: 'serialized', label: 'Unit Individual' },
              { key: 'bulk', label: 'Stok Kolektif' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              onClick={() => setModeFilter(f.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                modeFilter === f.key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <select
          value={selectedCat}
          onChange={(e) => setSelectedCat(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        >
          <option value="all">Semua Kategori ({categories.length})</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
                <th className="px-4 py-3 font-medium">Produk</th>
                <th className="px-4 py-3 font-medium">SKU / Mode</th>
                <th className="px-4 py-3 font-medium">Tarif 24 Jam</th>
                <th className="px-4 py-3 font-medium text-right">Tersedia</th>
                <th className="px-4 py-3 font-medium text-right">Disewa</th>
                <th className="px-4 py-3 font-medium text-right">Servis</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Memuat inventaris dari database...
                  </td>
                </tr>
              )}
              {!loading &&
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <div className="w-12 h-10 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                          <GearThumbnail src={p.imageUrl} alt={p.name} category={p.categoryName} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">{p.name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {p.categoryName} · {p.brand || 'Umum'} · {p.storageLocation || 'Gudang'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs text-slate-900 dark:text-slate-100">{p.sku}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {p.trackingMode === 'serialized' ? 'Unit Individual' : 'Stok Kolektif'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-white">
                        {formatCurrency(p.price24h)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Dep {formatCurrency(p.depositDefault)}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {p.stockAvailable} / {p.stockTotal}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-right text-slate-700 dark:text-slate-300">
                      {p.stockRented ?? 0}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-right text-amber-700 dark:text-amber-400">
                      {p.stockDamaged ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {p.trackingMode === 'serialized' && (
                          <button
                            onClick={() => setExpandedProduct(p)}
                            className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline whitespace-nowrap"
                          >
                            Kelola Unit ({p.units?.length ?? 0})
                          </button>
                        )}
                        <button
                          onClick={() => openQr(p.name, `SKU:${p.sku}`)}
                          aria-label="Lihat QR Code"
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                    Tidak ada produk yang sesuai filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Product Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Tambah Produk Inventaris
              </h3>
              <button onClick={() => setShowAdd(false)} className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="mt-4 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Nama Produk</label>
                  <input required value={formName} onChange={(e) => setFormName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Kode SKU</label>
                  <input required value={formSku} onChange={(e) => setFormSku(e.target.value)} placeholder="TND-PO-02" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Kategori</label>
                  <select value={formCatId} onChange={(e) => setFormCatId(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Merek</label>
                  <input value={formBrand} onChange={(e) => setFormBrand(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Jenis Pelacakan Stok</label>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setFormMode('bulk')} className={`py-2 px-3 rounded-lg border text-xs font-medium ${formMode === 'bulk' ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/30 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700'}`}>
                    Stok Kolektif (Jumlah)
                  </button>
                  <button type="button" onClick={() => setFormMode('serialized')} className={`py-2 px-3 rounded-lg border text-xs font-medium ${formMode === 'serialized' ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/30 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700'}`}>
                    Unit Individual (Kode Seri)
                  </button>
                </div>
              </div>

              {formMode === 'bulk' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Jumlah Stok Awal</label>
                    <input type="number" min="0" value={formStock} onChange={(e) => setFormStock(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Lokasi Rak</label>
                    <input value={formLocation} onChange={(e) => setFormLocation(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    Daftar Kode Unit (pisahkan dengan koma)
                  </label>
                  <input value={formUnitsText} onChange={(e) => setFormUnitsText(e.target.value)} placeholder="TND-005, TND-006, TND-007" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Harga Beli</label>
                  <input type="number" min="0" value={formPurchase} onChange={(e) => setFormPurchase(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Sewa 12 Jam</label>
                  <input type="number" min="0" value={formPrice12} onChange={(e) => setFormPrice12(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Sewa 24 Jam</label>
                  <input type="number" min="0" value={formPrice24} onChange={(e) => setFormPrice24(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Sewa Mingguan</label>
                  <input type="number" min="0" value={formPriceWeekly} onChange={(e) => setFormPriceWeekly(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Deposit Default</label>
                  <input type="number" min="0" value={formDeposit} onChange={(e) => setFormDeposit(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pb-2">
                  <input type="checkbox" checked={formIsSale} onChange={(e) => setFormIsSale(e.target.checked)} />
                  Juga dijual di POS
                </label>
              </div>
              {formIsSale && (
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">Harga Jual POS</label>
                  <input type="number" min="0" value={formSalePrice} onChange={(e) => setFormSalePrice(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg">
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Serialized Units Manager Modal */}
      {expandedProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Unit Individual — {expandedProduct.name}
                </h3>
                <p className="text-xs text-slate-500 font-mono">{expandedProduct.sku}</p>
              </div>
              <button onClick={() => setExpandedProduct(null)} className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddUnit} className="mt-4 flex flex-col sm:flex-row gap-2">
              <input
                required
                value={newUnitCode}
                onChange={(e) => setNewUnitCode(e.target.value)}
                placeholder="Kode Unit baru (mis. TND-005)"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                value={newUnitSerial}
                onChange={(e) => setNewUnitSerial(e.target.value)}
                placeholder="Serial number (opsional)"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg whitespace-nowrap">
                Tambah Unit
              </button>
            </form>

            <div className="mt-4 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                    <th className="px-3 py-2 font-medium">Kode Unit</th>
                    <th className="px-3 py-2 font-medium">Serial</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium text-right">Label</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(expandedProduct.units ?? []).map((u) => (
                    <tr key={u.id}>
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 dark:text-white">{u.unitCode}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{u.serialNumber || '—'}</td>
                      <td className="px-3 py-2.5">
                        <select
                          value={u.status}
                          onChange={(e) => void handleUnitStatus(u.id, e.target.value)}
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {Object.entries(UNIT_STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>{label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          onClick={() => openQr(`${expandedProduct.name} (${u.unitCode})`, `UNIT:${u.unitCode}`)}
                          className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                        >
                          <QrCode className="w-3.5 h-3.5" /> QR
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Label Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center">
            <p className="font-display text-sm font-bold text-slate-900 dark:text-white">{qrModal.title}</p>
            <img src={qrModal.dataUrl} alt={qrModal.code} className="w-44 h-44 mx-auto my-4 rounded border border-slate-200" />
            <p className="font-mono text-xs text-slate-600 dark:text-slate-300">{qrModal.code}</p>
            <div className="mt-5 flex items-center justify-center gap-2 no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">
                <Printer className="w-3.5 h-3.5" /> Cetak Label
              </button>
              <button onClick={() => setQrModal(null)} className="px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
