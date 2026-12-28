import React, { useEffect, useState } from 'react';
import { Calendar, Check, MapPin, Phone, ShoppingBag, Sun, Moon, X } from 'lucide-react';
import type { Category, Plan, Product } from '../types';
import { formatCurrency } from '../lib/format';
import { GearThumbnail } from './GearThumbnail';

interface PublicPortalProps {
  onSignIn: () => void;
  onEnterApp?: () => void;
  isSignedIn: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
  storeSlug?: string;
}

const HERO_IMAGE = '/src/assets/images/hero_camp_pink_1798441593864.jpg';

export const PublicPortal: React.FC<PublicPortalProps> = ({
  onSignIn,
  onEnterApp,
  isSignedIn,
  darkMode,
  onToggleTheme,
  storeSlug = 'pink-outdoor',
}) => {
  const [store, setStore] = useState<{
    name: string;
    slug: string;
    address: string;
    whatsapp: string;
    website: string;
  } | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<Array<{ product: Product; quantity: number }>>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const twoDaysStr = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(twoDaysStr);
  const [custName, setCustName] = useState('');
  const [custWa, setCustWa] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<{
    bookingCode: string;
    totalAmount: number;
    depositAmount: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/public/store/${storeSlug}`).then((r) => r.json()),
      fetch('/api/public/plans').then((r) => r.json()),
    ])
      .then(([storeData, planData]) => {
        if (!active) return;
        setStore(storeData.tenant ?? null);
        setCategories(storeData.categories ?? []);
        setProducts(storeData.products ?? []);
        setPlans(planData.plans ?? []);
      })
      .catch(() => {
        if (active) setErrorMsg('Gagal memuat katalog rental.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [storeSlug]);

  const filteredProducts =
    activeCategory === 'all'
      ? products
      : products.filter((p) => p.categoryId === activeCategory);

  const addToCart = (product: Product) => {
    setErrorMsg('');
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(product.stockAvailable, i.quantity + 1) }
            : i,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    setCheckoutOpen(true);
  };

  const days = Math.max(
    1,
    Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) || 1,
  );

  const cartSubtotal = cart.reduce(
    (sum, item) => sum + parseFloat(item.product.price24h || '0') * days * item.quantity,
    0,
  );
  const cartDeposit = cart.reduce(
    (sum, item) => sum + parseFloat(item.product.depositDefault || '0') * item.quantity,
    0,
  );

  const submitPublicBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/public/store/${storeSlug}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: custName,
          customerWhatsapp: custWa,
          customerEmail: custEmail,
          customerNotes: custNotes,
          startDate,
          endDate,
          items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengirim reservasi.');
      setBookingResult(data);
      setCart([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: strictly 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {store?.name || 'Pink Outdoor'}
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#katalog" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0">
              Katalog Alat
            </a>
            <a href="#cara-sewa" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0">
              Cara Sewa
            </a>
            <a href="#paket-saas" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0">
              Platform SaaS
            </a>
            <a href="#kontak" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0">
              Kontak
            </a>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onToggleTheme}
              aria-label="Ubah tema"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {isSignedIn && onEnterApp ? (
              <button
                onClick={onEnterApp}
                className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Buka Dashboard
              </button>
            ) : (
              <button
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-brand-600 hover:bg-slate-800 dark:hover:bg-brand-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Masuk dengan Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="top" className="border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-brand-600 dark:text-brand-400 mb-3">
              Bandung & Jakarta Selatan · Sistem Sewa Real-Time
            </p>
            <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.1] text-balance">
              Perlengkapan outdoor terawat untuk setiap pendakian
            </h1>
            <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Cek ketersediaan unit secara langsung, pesan tenda, carrier, dan perlengkapan masak tanpa risiko jadwal bentrok. Dikelola dengan platform rental multi-cabang Pink Outdoor Rental Pro.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#katalog"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Pilih Perlengkapan
              </a>
              <button
                onClick={isSignedIn && onEnterApp ? onEnterApp : onSignIn}
                className="px-5 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Kelola Bisnis Rental Anda
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <img
                src={HERO_IMAGE}
                alt="Perkemahan pegunungan Indonesia dengan tenda Pink Outdoor saat matahari terbit"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent flex items-end p-6">
                <div className="text-white">
                  <p className="text-sm font-semibold">Alpine Rose 4P & Ridge 60L</p>
                  <p className="text-xs text-slate-200 mt-0.5">
                    Inspeksi & sterilisasi wajib setelah setiap penyewaan
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column summary strip below hero */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Katalog Aktif</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white mt-1">
                {products.length} Item
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Kategori Peralatan</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white mt-1">
                {categories.length || 18} Kategori
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Pencegahan Bentrok</p>
              <p className="text-lg font-semibold text-slate-900 dark:text-white mt-1.5">
                Kalender Real-Time
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Jaminan Deposit</p>
              <p className="text-lg font-semibold text-slate-900 dark:text-white mt-1.5">
                Tercatat Terpisah
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Section */}
      <section id="katalog" className="max-w-7xl mx-auto px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white">
              Katalog Penyewaan
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Tarif transparan per 24 jam · deposit dikembalikan penuh saat barang aman.
            </p>
          </div>
          {cart.length > 0 && (
            <button
              onClick={() => setCheckoutOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              Keranjang ({cart.reduce((s, i) => s + i.quantity, 0)})
            </button>
          )}
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-8">
          <button
            onClick={() => setActiveCategory('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === 'all'
                ? 'bg-slate-900 text-white dark:bg-brand-600'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            Semua Alat
          </button>
          {categories.slice(0, 10).map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat.id
                  ? 'bg-slate-900 text-white dark:bg-brand-600'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((p) => {
              const catName = categories.find((c) => c.id === p.categoryId)?.name ?? '';
              return (
                <div
                  key={p.id}
                  className="group border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-100 dark:border-slate-800">
                    <GearThumbnail
                      src={p.imageUrl}
                      alt={p.name}
                      category={catName}
                      className="w-full h-full group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {catName} · {p.brand || 'Pink Outdoor'} · {p.stockAvailable} tersedia
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-1">
                      {p.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2 flex-1">
                      {p.description}
                    </p>
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(p.price24h)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          per 24 jam · Deposit {formatCurrency(p.depositDefault)}
                        </p>
                      </div>
                      <button
                        disabled={p.stockAvailable <= 0}
                        onClick={() => addToCart(p)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        {p.stockAvailable > 0 ? 'Booking' : 'Habis'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* How it works */}
      <section id="cara-sewa" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Alur Penyewaan Transparan
          </h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <p className="font-mono text-xs text-brand-600 dark:text-brand-400">01.</p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-1">
                Pilih Tanggal & Peralatan
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Sistem menghitung durasi sewa serta memvalidasi ketersediaan stok asli untuk mencegah bentrok jadwal.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-brand-600 dark:text-brand-400">02.</p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-1">
                Serah Terima & Deposit Aman
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Uang deposit dicatat terpisah sebagai kewajiban pelanggan, bukan omzet bisnis, dengan nomor invoice resmi.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-brand-600 dark:text-brand-400">03.</p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-1">
                Pengembalian & Checklist
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Pemeriksaan kelengkapan berdasarkan kategori memastikan pengembalian deposit cepat dan akurat.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SaaS Pricing Section (Mode B) */}
      <section id="paket-saas" className="max-w-7xl mx-auto px-6 py-16 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white">
            Paket Platform SaaS Rental Pro
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Jalankan bisnis penyewaan alat outdoor Anda sendiri dengan ruang data terpisah, katalog booking publik, POS kasir, dan pembukuan terintegrasi.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`border rounded-xl p-5 flex flex-col bg-white dark:bg-slate-900 ${
                plan.code === 'professional'
                  ? 'border-brand-500'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <p className="text-xs font-medium text-brand-600 dark:text-brand-400">
                {plan.code === 'professional' ? 'Pilihan populer' : 'Paket SaaS'}
              </p>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1">
                {plan.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 min-h-[32px]">
                {plan.targetAudience}
              </p>
              <p className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-4">
                {parseFloat(plan.priceMonthly) === 0
                  ? 'Gratis'
                  : formatCurrency(plan.priceMonthly)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {parseFloat(plan.priceMonthly) === 0 ? '14 hari evaluasi' : 'per bulan'}
              </p>
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5 text-slate-600 dark:text-slate-300 flex-1">
                <p className="tabular-nums">Maks. {plan.maxUsers >= 999 ? 'Tak terbatas' : `${plan.maxUsers} staf`}</p>
                <p className="tabular-nums">Maks. {plan.maxProducts >= 99999 ? 'Tak terbatas' : `${plan.maxProducts} produk`}</p>
                <p className="tabular-nums">Maks. {plan.maxBranches >= 99 ? 'Tak terbatas' : `${plan.maxBranches} cabang`}</p>
                {plan.features.slice(0, 3).map((f) => (
                  <p key={f} className="flex items-start gap-1.5 pt-1">
                    <Check className="w-3.5 h-3.5 text-brand-600 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </p>
                ))}
              </div>
              <button
                onClick={isSignedIn && onEnterApp ? onEnterApp : onSignIn}
                className={`mt-5 w-full py-2 text-xs font-semibold rounded-lg transition-colors ${
                  plan.code === 'professional'
                    ? 'bg-brand-600 hover:bg-brand-700 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white'
                }`}
              >
                Mulai Sekarang
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer id="kontak" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="font-display text-base font-bold text-slate-900 dark:text-white">
              {store?.name || 'Pink Outdoor'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {store?.address || 'Jl. Dago Pakar No. 18, Bandung'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5" />
              WhatsApp: {store?.whatsapp || '6281234567890'}
            </p>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            © 2026 Pink Outdoor Rental Pro. Hak cipta dilindungi.
          </p>
        </div>
      </footer>

      {/* Public Booking Drawer Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Formulir Booking Online
              </h3>
              <button
                onClick={() => {
                  setCheckoutOpen(false);
                  setBookingResult(null);
                }}
                className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bookingResult ? (
              <div className="py-6 space-y-4">
                <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
                  <Check className="w-5 h-5" />
                </div>
                <h4 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Reservasi Berhasil Dicatat
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Kode booking Anda: <span className="font-mono font-semibold text-slate-900 dark:text-white">{bookingResult.bookingCode}</span>
                </p>
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 text-sm space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Biaya Sewa</span>
                    <span className="font-mono tabular-nums font-semibold">{formatCurrency(bookingResult.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Deposit Jaminan (Dikembalikan)</span>
                    <span className="font-mono tabular-nums font-semibold">{formatCurrency(bookingResult.depositAmount)}</span>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Admin akan mengonfirmasi reservasi Anda. Notifikasi WhatsApp tercatat di antrean pengiriman.
                </p>
                <button
                  onClick={() => {
                    setCheckoutOpen(false);
                    setBookingResult(null);
                  }}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 dark:bg-brand-600 rounded-lg"
                >
                  Selesai
                </button>
              </div>
            ) : (
              <form onSubmit={submitPublicBooking} className="mt-4 space-y-4">
                {errorMsg && (
                  <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg p-3">
                    {errorMsg}
                  </p>
                )}
                <div className="space-y-2">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center justify-between text-sm py-2 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">{item.product.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatCurrency(item.product.price24h)} × {days} hari × {item.quantity}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((i) => i.product.id !== item.product.id))}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1 mb-1">
                      <Calendar className="w-3.5 h-3.5" /> Pengambilan
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1 mb-1">
                      <Calendar className="w-3.5 h-3.5" /> Pengembalian
                    </label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      required
                      value={custName}
                      onChange={(e) => setCustName(e.target.value)}
                      placeholder="Contoh: Bima Arya"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      Nomor WhatsApp
                    </label>
                    <input
                      required
                      value={custWa}
                      onChange={(e) => setCustWa(e.target.value)}
                      placeholder="62812..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    Email (Opsional)
                  </label>
                  <input
                    type="email"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    Catatan Pengambilan
                  </label>
                  <textarea
                    rows={2}
                    value={custNotes}
                    onChange={(e) => setCustNotes(e.target.value)}
                    placeholder="Jam ambil atau kebutuhan khusus"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Durasi</span>
                    <span className="tabular-nums font-medium">{days} hari</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Estimasi Sewa</span>
                    <span className="font-mono tabular-nums font-semibold">{formatCurrency(cartSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Deposit Jaminan (Terpisah)</span>
                    <span className="font-mono tabular-nums">{formatCurrency(cartDeposit)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || cart.length === 0}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:bg-slate-400 rounded-lg transition-colors"
                >
                  {submitting ? 'Memproses...' : 'Kirim Permintaan Booking'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
