import React, { useEffect, useState } from 'react';
import { Printer, Search, Trash2, Check } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatCurrency } from '../lib/format';
import type { Customer, Product } from '../types';
import { GearThumbnail } from './GearThumbnail';

interface PosViewProps {
  tenantVersion: number;
  onNotify: (msg: string) => void;
}

interface CartLine {
  product: Product;
  itemType: 'rent' | 'sale';
  quantity: number;
  days: number;
}

export const PosView: React.FC<PosViewProps> = ({ tenantVersion, onNotify }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<number>(0);
  const [discount, setDiscount] = useState('0');
  const [taxPercent, setTaxPercent] = useState('0');
  const [method, setMethod] = useState<'cash' | 'transfer' | 'qris'>('cash');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    rentalCode: string;
    invoiceNumber: string;
    total: number;
    deposit: number;
    method: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    Promise.all([authFetch('/api/products'), authFetch('/api/customers')])
      .then(async ([pRes, cRes]) => {
        const pJson = await pRes.json();
        const cJson = await cRes.json();
        setProducts(pJson.products ?? []);
        setCustomers(cJson.customers ?? []);
        if (cJson.customers?.[0]) setCustomerId(cJson.customers[0].id);
      })
      .catch(() => setErrorMsg('Gagal memuat katalog POS.'));
  }, [tenantVersion]);

  const filtered = products.filter((p) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode ?? '').toLowerCase().includes(q)
    );
  });

  const addLine = (product: Product, itemType: 'rent' | 'sale') => {
    setErrorMsg('');
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id && l.itemType === itemType);
      if (idx >= 0) {
        return prev.map((l, i) =>
          i === idx
            ? { ...l, quantity: Math.min(product.stockAvailable, l.quantity + 1) }
            : l,
        );
      }
      return [...prev, { product, itemType, quantity: 1, days: 1 }];
    });
  };

  const subtotal = cart.reduce((s, l) => {
    const rate = l.itemType === 'sale' ? parseFloat(l.product.salePrice || '0') : parseFloat(l.product.price24h || '0');
    const mult = l.itemType === 'sale' ? 1 : l.days;
    return s + rate * mult * l.quantity;
  }, 0);

  const discNum = Math.max(0, Number(discount) || 0);
  const taxable = Math.max(0, subtotal - discNum);
  const taxNum = (taxable * Math.max(0, Number(taxPercent) || 0)) / 100;
  const total = taxable + taxNum;
  const deposit = cart
    .filter((l) => l.itemType === 'rent')
    .reduce((s, l) => s + parseFloat(l.product.depositDefault || '0') * l.quantity, 0);

  const handleCheckout = async () => {
    if (cart.length === 0 || !customerId) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const hasRent = cart.some((l) => l.itemType === 'rent');
      const hasSale = cart.some((l) => l.itemType === 'sale');
      const maxDays = Math.max(1, ...cart.map((l) => l.days));
      const dueAt = new Date(Date.now() + maxDays * 86400000).toISOString();

      const res = await authFetch('/api/rentals', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          transactionType: hasRent && hasSale ? 'pos_mixed' : hasRent ? 'rental' : 'pos_sale',
          dueAt,
          discount: discNum,
          taxPercent: Number(taxPercent) || 0,
          depositHeld: deposit,
          paidAmount: total,
          paymentMethod: method,
          items: cart.map((l) => ({
            productId: l.product.id,
            itemType: l.itemType,
            quantity: l.quantity,
            days: l.days,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Checkout gagal.');

      setReceipt({
        rentalCode: json.rental.rentalCode,
        invoiceNumber: json.invoice.invoiceNumber,
        total,
        deposit,
        method,
      });
      setCart([]);
      onNotify(`Transaksi ${json.rental.rentalCode} berhasil diproses.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Point of Sale (Kasir)
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Cari produk atau ketik barcode untuk penyewaan cepat dan penjualan langsung.
        </p>
      </div>

      {errorMsg && (
        <p className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Product Grid */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama produk, SKU, atau scan barcode..."
              className="w-full pl-9 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((p) => (
              <div key={p.id} className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-white dark:bg-slate-900 flex gap-3">
                <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-100 dark:border-slate-800 shrink-0">
                  <GearThumbnail src={p.imageUrl} alt={p.name} category={p.categoryName} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{p.name}</p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {p.sku} · Stok {p.stockAvailable}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {p.isForRent && (
                      <button
                        disabled={p.stockAvailable <= 0}
                        onClick={() => addLine(p, 'rent')}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 rounded-md"
                      >
                        Sewa {formatCurrency(p.price24h)}
                      </button>
                    )}
                    {p.isForSale && parseFloat(p.salePrice || '0') > 0 && (
                      <button
                        disabled={p.stockAvailable <= 0}
                        onClick={() => addLine(p, 'sale')}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 disabled:bg-slate-300 rounded-md"
                      >
                        Beli {formatCurrency(p.salePrice)}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cart & Checkout */}
        <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-4 sticky top-20">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Keranjang Kasir
          </h2>

          {receipt ? (
            <div className="py-4 space-y-3 text-sm">
              <div className="flex items-center gap-2 text-emerald-600 font-semibold">
                <Check className="w-4 h-4" /> Struk Berhasil Dibuat
              </div>
              <div className="p-4 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg font-mono text-xs space-y-1">
                <p>Transaksi: {receipt.rentalCode}</p>
                <p>Invoice: {receipt.invoiceNumber}</p>
                <p>Metode: {receipt.method.toUpperCase()}</p>
                <p className="pt-1 font-bold">Total: {formatCurrency(receipt.total)}</p>
                {receipt.deposit > 0 && <p>Deposit Jaminan: {formatCurrency(receipt.deposit)}</p>}
              </div>
              <div className="flex gap-2 no-print">
                <button onClick={() => window.print()} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg">
                  <Printer className="w-3.5 h-3.5" /> Cetak Struk
                </button>
                <button onClick={() => setReceipt(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">
                  Transaksi Baru
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-medium text-slate-500 block mb-1">Pelanggan</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.whatsapp})
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {cart.map((l, idx) => (
                  <div key={`${l.product.id}-${l.itemType}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 dark:text-white truncate">{l.product.name}</p>
                      <p className="text-slate-500">
                        {l.itemType === 'sale' ? 'Beli' : `Sewa ${l.days} hari`} × {l.quantity}
                      </p>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={l.product.stockAvailable}
                      value={l.quantity}
                      onChange={(e) =>
                        setCart((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, quantity: Math.max(1, Number(e.target.value)) } : item)),
                        )
                      }
                      className="w-12 px-1.5 py-1 text-center font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))} className="text-red-500 p-1">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {cart.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">Pilih produk di sebelah kiri untuk menambahkan ke keranjang.</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Diskon (Rp)</label>
                  <input type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Pajak (%)</label>
                  <input type="number" min="0" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['cash', 'transfer', 'qris'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      method === m
                        ? 'bg-slate-900 dark:bg-brand-600 text-white border-transparent'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m === 'cash' ? 'Tunai' : m === 'transfer' ? 'Transfer' : 'QRIS'}
                  </button>
                ))}
              </div>

              <div className="space-y-1 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pajak</span>
                  <span className="font-mono tabular-nums">{formatCurrency(taxNum)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-1">
                  <span>Total Bayar</span>
                  <span className="font-mono tabular-nums">{formatCurrency(total)}</span>
                </div>
                {deposit > 0 && (
                  <div className="flex justify-between text-slate-500 pt-0.5">
                    <span>Deposit Jaminan (Terpisah)</span>
                    <span className="font-mono tabular-nums">{formatCurrency(deposit)}</span>
                  </div>
                )}
              </div>

              <button
                disabled={submitting || cart.length === 0}
                onClick={handleCheckout}
                className="w-full py-2.5 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors"
              >
                {submitting ? 'Memproses...' : 'Bayar & Cetak Struk'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
