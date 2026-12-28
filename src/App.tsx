import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  Package,
  CalendarDays,
  ClipboardList,
  ShoppingCart,
  Users,
  Wallet,
  Wrench,
  FileText,
  MessageSquare,
  Settings,
  Shield,
  Globe,
  LogOut,
  Menu,
  X,
  Search,
  Sun,
  Moon,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import type { AuthUser, NavSection, TenantSummary } from './types';
import { PublicPortal } from './components/PublicPortal';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { BookingsView, RentalsView } from './components/BookingsRentalsView';
import { PosView } from './components/PosView';
import {
  CustomersView,
  FinanceView,
  InvoicesView,
  MaintenanceView,
  NotificationsView,
  SettingsView,
  SuperAdminView,
} from './components/OperationsViews';

const NAV_ITEMS: Array<{ key: NavSection; label: string; icon: React.FC<{ className?: string }> }> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'inventory', label: 'Inventaris', icon: Package },
  { key: 'bookings', label: 'Booking', icon: CalendarDays },
  { key: 'rentals', label: 'Transaksi & Kembali', icon: ClipboardList },
  { key: 'pos', label: 'Kasir (POS)', icon: ShoppingCart },
  { key: 'customers', label: 'Pelanggan', icon: Users },
  { key: 'finance', label: 'Keuangan', icon: Wallet },
  { key: 'maintenance', label: 'Perawatan', icon: Wrench },
  { key: 'invoices', label: 'Invoice', icon: FileText },
  { key: 'notifications', label: 'Notifikasi WA', icon: MessageSquare },
  { key: 'settings', label: 'Pengaturan', icon: Settings },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [activeTenant, setActiveTenant] = useState<TenantSummary | null>(null);
  const [availableTenants, setAvailableTenants] = useState<TenantSummary[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<number | null>(null);
  const [tenantVersion, setTenantVersion] = useState(0);

  const [mode, setMode] = useState<'public' | 'erp'>('public');
  const [section, setSection] = useState<NavSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('po_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('po_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchProfile = async (overrideTenantId?: number | null) => {
    try {
      const headers: Record<string, string> = {};
      if (overrideTenantId) headers['x-tenant-id'] = String(overrideTenantId);
      const res = await authFetch('/api/me', { headers });
      if (!res.ok) return;
      const json = await res.json();
      setProfile(json.user);
      setActiveTenant(json.tenant);
      setAvailableTenants(json.availableTenants ?? []);
      if (json.tenant?.id && !overrideTenantId) {
        setSelectedTenantId(json.tenant.id);
      }
      setTenantVersion((v) => v + 1);
    } catch {
      // handled cleanly
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u) {
        await fetchProfile(selectedTenantId);
        setMode('erp');
      } else {
        setProfile(null);
        setActiveTenant(null);
        setMode('public');
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    }
  };

  const handleSwitchTenant = async (newTenantId: number) => {
    setSelectedTenantId(newTenantId);
    // Attach header globally via a lightweight fetch wrapper pattern
    await fetchProfile(newTenantId);
    showToast('Workspace tenant berhasil diganti.');
  };

  // Monkey-patch note: we pass tenant header via global fetch override only for /api/ calls when Super Admin selects tenant
  useEffect(() => {
    if (!profile?.isSuperAdmin || !selectedTenantId) return;
    const origFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('/api/') && !url.startsWith('/api/public/') && !url.startsWith('/api/admin/')) {
        const headers = new Headers(init?.headers);
        headers.set('x-tenant-id', String(selectedTenantId));
        return origFetch(input, { ...init, headers });
      }
      return origFetch(input, init);
    };
    return () => {
      window.fetch = origFetch;
    };
  }, [profile?.isSuperAdmin, selectedTenantId]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        Memuat Pink Outdoor Rental Pro...
      </div>
    );
  }

  if (mode === 'public' || !firebaseUser) {
    return (
      <PublicPortal
        isSignedIn={Boolean(firebaseUser)}
        onSignIn={handleSignIn}
        onEnterApp={() => setMode('erp')}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
        storeSlug={activeTenant?.slug || 'pink-outdoor'}
      />
    );
  }

  const navWithAdmin = profile?.isSuperAdmin
    ? [...NAV_ITEMS, { key: 'admin' as NavSection, label: 'Super Admin', icon: Shield }]
    : NAV_ITEMS;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-navy-900 text-slate-200 flex flex-col border-r border-slate-800 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white truncate">
              {activeTenant?.name || 'Pink Outdoor'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              Rental Pro · {profile?.roleCode?.replace('_', ' ') || 'owner'}
            </p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {profile?.isSuperAdmin && availableTenants.length > 1 && (
          <div className="px-4 py-3 border-b border-slate-800">
            <label className="text-[10px] text-slate-400 block mb-1">Workspace Tenant</label>
            <select
              value={selectedTenantId ?? ''}
              onChange={(e) => void handleSwitchTenant(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-800 border border-slate-700 text-white"
            >
              {availableTenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.status})
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {navWithAdmin.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  setSection(item.key);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-1">
          <button
            onClick={() => setMode('public')}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg"
          >
            <Globe className="w-4 h-4" />
            Lihat Web Booking
          </button>
          <button
            onClick={() => void logOut()}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative max-w-md w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari SKU, unit, atau produk..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Ubah tema"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-900 dark:text-white leading-none">
                {profile?.name || firebaseUser.displayName || 'Admin'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-none">
                {profile?.email || firebaseUser.email}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {section === 'dashboard' && <DashboardView tenantVersion={tenantVersion} onNavigate={setSection} />}
          {section === 'inventory' && <InventoryView tenantVersion={tenantVersion} searchQuery={searchQuery} onNotify={showToast} />}
          {section === 'bookings' && <BookingsView tenantVersion={tenantVersion} onNotify={showToast} />}
          {section === 'rentals' && <RentalsView tenantVersion={tenantVersion} onNotify={showToast} />}
          {section === 'pos' && <PosView tenantVersion={tenantVersion} onNotify={showToast} />}
          {section === 'customers' && <CustomersView tenantVersion={tenantVersion} onNotify={showToast} />}
          {section === 'finance' && <FinanceView tenantVersion={tenantVersion} onNotify={showToast} />}
          {section === 'maintenance' && <MaintenanceView tenantVersion={tenantVersion} onNotify={showToast} />}
          {section === 'invoices' && <InvoicesView tenantVersion={tenantVersion} />}
          {section === 'notifications' && <NotificationsView tenantVersion={tenantVersion} onNotify={showToast} />}
          {section === 'settings' && (
            <SettingsView
              tenantVersion={tenantVersion}
              onTenantCreated={() => void fetchProfile(selectedTenantId)}
              onNotify={showToast}
            />
          )}
          {section === 'admin' && profile?.isSuperAdmin && (
            <SuperAdminView
              onNotify={showToast}
              onRefreshTenants={() => void fetchProfile(selectedTenantId)}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 dark:bg-brand-600 rounded-lg shadow-lg border border-slate-700 dark:border-brand-500">
          {toast}
        </div>
      )}
    </div>
  );
}
