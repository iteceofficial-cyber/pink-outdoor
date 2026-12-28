import React, { useEffect, useState } from 'react';
import { Plus, Download, QrCode, Printer, X, Check } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  EXPENSE_CATEGORY_LABELS,
  formatCurrency,
  formatDateTime,
  formatShortDate,
} from '../lib/format';
import type { Customer, Plan, Product } from '../types';

// ================= CUSTOMERS =================
export const CustomersView: React.FC<{ tenantVersion: number; onNotify: (m: string) => void }> = ({
  tenantVersion,
  onNotify,
}) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [wa, setWa] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const load = async () => {
    const res = await authFetch('/api/customers');
    const json = await res.json();
    setCustomers(json.customers ?? []);
  };

  useEffect(() => {
    void load();
  }, [tenantVersion]);

  const addCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await authFetch('/api/customers', {
      method: 'POST',
      body: JSON.stringify({ name, whatsapp: wa, email, address, idNumber, idPhotoConsent: true }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error);
      return;
    }
    setShowAdd(false);
    setName('');
    setWa('');
    setEmail('');
    setAddress('');
    setIdNumber('');
    onNotify('Pelanggan baru disimpan.');
    await load();
  };

  const toggleBlacklist = async (c: Customer) => {
    const nextState = !c.isBlacklisted;
    const reason = nextState ? 'Diblacklist oleh admin operasional' : '';
    const res = await authFetch(`/api/customers/${c.id}/blacklist`, {
      method: 'POST',
      body: JSON.stringify({ isBlacklisted: nextState, reason }),
    });
    if (res.ok) {
      onNotify(nextState ? `${c.name} dimasukkan ke blacklist.` : `${c.name} dihapus dari blacklist.`);
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Database Pelanggan
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Riwayat penyewaan, piutang, deposit aktif, dan kontrol blacklist.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Pelanggan
        </button>
      </div>

      {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
              <th className="px-4 py-3 font-medium">Nama</th>
              <th className="px-4 py-3 font-medium">WhatsApp / Email</th>
              <th className="px-4 py-3 font-medium text-right">Total Sewa</th>
              <th className="px-4 py-3 font-medium text-right">Piutang</th>
              <th className="px-4 py-3 font-medium text-right">Deposit Aktif</th>
              <th className="px-4 py-3 font-medium text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {customers.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                  <p className="font-mono">{c.whatsapp}</p>
                  <p className="text-slate-400">{c.email || '—'}</p>
                </td>
                <td className="px-4 py-3 font-mono tabular-nums text-xs text-right">{c.totalRentals}×</td>
                <td className="px-4 py-3 font-mono tabular-nums text-xs text-right">{formatCurrency(c.receivables)}</td>
                <td className="px-4 py-3 font-mono tabular-nums text-xs text-right">{formatCurrency(c.activeDeposit)}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => void toggleBlacklist(c)}
                    className={`text-xs font-medium hover:underline ${
                      c.isBlacklisted ? 'text-red-600' : 'text-slate-500 hover:text-red-600'
                    }`}
                  >
                    {c.isBlacklisted ? 'Blacklist (Aktifkan)' : 'Normal (Blacklist)'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold">Tambah Pelanggan</h3>
              <button onClick={() => setShowAdd(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={addCustomer} className="mt-4 space-y-3 text-sm">
              <input required placeholder="Nama lengkap" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input required placeholder="WhatsApp (628...)" value={wa} onChange={(e) => setWa(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Nomor identitas (opsional)" value={idNumber} onChange={(e) => setIdNumber(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <textarea placeholder="Alamat" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ================= FINANCE & ACCOUNTING =================
export const FinanceView: React.FC<{ tenantVersion: number; onNotify: (m: string) => void }> = ({
  tenantVersion,
  onNotify,
}) => {
  const [data, setData] = useState<{
    summary: { revenueTotal: number; expenseTotal: number; netProfit: number; depositLiability: number; cashBalanceTotal: number };
    accounts: Array<{ id: number; name: string; type: string; balance: string }>;
    expenses: Array<{ id: number; category: string; description: string; amount: string; expenseDate: string }>;
    deposits: Array<{ id: number; customerName: string; type: string; amount: string; notes: string; createdAt: string }>;
    cashTransactions: Array<{ id: number; direction: string; sourceType: string; amount: string; description: string; occurredAt: string }>;
  } | null>(null);
  const [showExp, setShowExp] = useState(false);
  const [expDesc, setExpDesc] = useState('');
  const [expCat, setExpCat] = useState('operational');
  const [expAmt, setExpAmt] = useState('');
  const [expAcc, setExpAcc] = useState<number>(0);

  const load = async () => {
    const res = await authFetch('/api/finance/overview');
    const json = await res.json();
    setData(json);
    if (json.accounts?.[0] && expAcc === 0) setExpAcc(json.accounts[0].id);
  };

  useEffect(() => {
    void load();
  }, [tenantVersion]);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/finance/expenses', {
      method: 'POST',
      body: JSON.stringify({
        description: expDesc,
        category: expCat,
        amount: Number(expAmt),
        accountId: expAcc || null,
      }),
    });
    if (res.ok) {
      setShowExp(false);
      setExpDesc('');
      setExpAmt('');
      onNotify('Pengeluaran dicatat pada buku kas.');
      await load();
    }
  };

  const exportExpenses = async () => {
    const res = await authFetch('/api/export/expenses');
    const blob = new Blob([await res.text()], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laporan-pengeluaran.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Keuangan & Pembukuan
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Deposit pelanggan dipisahkan sebagai kewajiban dan tidak dihitung sebagai omzet.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportExpenses} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">
            <Download className="w-3.5 h-3.5" /> Ekspor CSV
          </button>
          <button onClick={() => setShowExp(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">
            <Plus className="w-3.5 h-3.5" /> Catat Biaya
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 border-b sm:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Pendapatan Usaha</p>
          <p className="font-mono tabular-nums text-xl font-semibold mt-1">{formatCurrency(s?.revenueTotal ?? 0)}</p>
        </div>
        <div className="p-5 border-b lg:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Total Pengeluaran</p>
          <p className="font-mono tabular-nums text-xl font-semibold mt-1">{formatCurrency(s?.expenseTotal ?? 0)}</p>
        </div>
        <div className="p-5 border-b sm:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Laba Bersih</p>
          <p className="font-mono tabular-nums text-xl font-semibold text-emerald-700 dark:text-emerald-400 mt-1">{formatCurrency(s?.netProfit ?? 0)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Kewajiban Deposit</p>
          <p className="font-mono tabular-nums text-xl font-semibold text-amber-700 dark:text-amber-400 mt-1">{formatCurrency(s?.depositLiability ?? 0)}</p>
        </div>
      </div>

      {/* Accounts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(data?.accounts ?? []).map((a) => (
          <div key={a.id} className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900">
            <p className="text-xs text-slate-500">{a.name}</p>
            <p className="font-mono tabular-nums text-base font-semibold mt-1">{formatCurrency(a.balance)}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
            Arus Kas Terbaru
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {(data?.cashTransactions ?? []).map((tx) => (
              <div key={tx.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="text-slate-900 dark:text-white truncate">{tx.description}</p>
                  <p className="text-slate-500">{formatDateTime(tx.occurredAt)}</p>
                </div>
                <span className={`font-mono tabular-nums font-semibold shrink-0 ${tx.direction === 'in' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                  {tx.direction === 'in' ? '+' : '-'}{formatCurrency(tx.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
            Buku Kewajiban Deposit Pelanggan
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {(data?.deposits ?? []).map((d) => (
              <div key={d.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{d.customerName}</p>
                  <p className="text-slate-500">{d.type === 'received' ? 'Diterima' : d.type === 'refunded' ? 'Dikembalikan' : 'Potongan Denda'} · {d.notes}</p>
                </div>
                <span className="font-mono tabular-nums font-semibold shrink-0">{formatCurrency(d.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showExp && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold">Catat Pengeluaran</h3>
              <button onClick={() => setShowExp(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={addExpense} className="mt-4 space-y-3 text-sm">
              <select value={expCat} onChange={(e) => setExpCat(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
              <input required placeholder="Keterangan pengeluaran" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input required type="number" min="1" placeholder="Nominal (Rp)" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={expAcc} onChange={(e) => setExpAcc(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {(data?.accounts ?? []).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowExp(false)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">Simpan Biaya</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ================= MAINTENANCE =================
export const MaintenanceView: React.FC<{ tenantVersion: number; onNotify: (m: string) => void }> = ({
  tenantVersion,
  onNotify,
}) => {
  const [records, setRecords] = useState<Array<{
    id: number;
    productName: string;
    unitCode: string | null;
    technicianName: string;
    type: string;
    status: string;
    issueDescription: string;
    repairCost: string;
    scheduledDate: string;
  }>>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [productId, setProductId] = useState<number>(0);
  const [issue, setIssue] = useState('');
  const [tech, setTech] = useState('Tim Teknisi');
  const [cost, setCost] = useState('0');

  const load = async () => {
    const [mRes, pRes] = await Promise.all([authFetch('/api/maintenance'), authFetch('/api/products')]);
    const mJson = await mRes.json();
    const pJson = await pRes.json();
    setRecords(mJson.records ?? []);
    setProducts(pJson.products ?? []);
    if (pJson.products?.[0] && productId === 0) setProductId(pJson.products[0].id);
  };

  useEffect(() => {
    void load();
  }, [tenantVersion]);

  const createRec = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/maintenance', {
      method: 'POST',
      body: JSON.stringify({ productId, issueDescription: issue, technicianName: tech, repairCost: cost, status: 'in_progress' }),
    });
    if (res.ok) {
      setShowAdd(false);
      setIssue('');
      setCost('0');
      onNotify('Catatan perawatan dibuat.');
      await load();
    }
  };

  const markDone = async (id: number) => {
    const res = await authFetch(`/api/maintenance/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'completed' }),
    });
    if (res.ok) {
      onNotify('Perawatan selesai. Unit kembali ke stok tersedia.');
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Maintenance & Perawatan
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Barang dalam perbaikan otomatis dikeluarkan dari stok tersedia.
          </p>
        </div>
        <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">
          <Plus className="w-3.5 h-3.5" /> Tambah Servis
        </button>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
              <th className="px-4 py-3 font-medium">Barang / Unit</th>
              <th className="px-4 py-3 font-medium">Masalah / Perawatan</th>
              <th className="px-4 py-3 font-medium">Teknisi</th>
              <th className="px-4 py-3 font-medium text-right">Biaya</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {records.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900 dark:text-white">{r.productName}</p>
                  <p className="text-xs font-mono text-slate-500">{r.unitCode || 'Kolektif'}</p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs">{r.issueDescription}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{r.technicianName}</td>
                <td className="px-4 py-3 font-mono tabular-nums text-xs text-right">{formatCurrency(r.repairCost)}</td>
                <td className="px-4 py-3 text-xs">{r.status === 'completed' ? 'Selesai' : 'Berjalan'}</td>
                <td className="px-4 py-3 text-right">
                  {r.status !== 'completed' && (
                    <button onClick={() => void markDone(r.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
                      <Check className="w-3.5 h-3.5" /> Tandai Selesai
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold">Catat Servis / Inspeksi</h3>
              <button onClick={() => setShowAdd(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={createRec} className="mt-4 space-y-3 text-sm">
              <select value={productId} onChange={(e) => setProductId(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <textarea required rows={3} placeholder="Deskripsi kerusakan atau jadwal perawatan" value={issue} onChange={(e) => setIssue(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Teknisi" value={tech} onChange={(e) => setTech(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min="0" placeholder="Estimasi biaya perbaikan" value={cost} onChange={(e) => setCost(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ================= INVOICES =================
export const InvoicesView: React.FC<{ tenantVersion: number }> = ({ tenantVersion }) => {
  const [invoices, setInvoices] = useState<Array<{
    id: number;
    invoiceNumber: string;
    customerName: string;
    status: string;
    issuedAt: string;
    totalAmount: string;
    depositAmount: string;
    paidAmount: string;
  }>>([]);
  const [qrView, setQrView] = useState<{ invoiceNumber: string; dataUrl: string; total: string; deposit: string; customer: string } | null>(null);

  useEffect(() => {
    authFetch('/api/invoices').then((r) => r.json()).then((d) => setInvoices(d.invoices ?? []));
  }, [tenantVersion]);

  const openQr = async (inv: (typeof invoices)[number]) => {
    const res = await authFetch(`/api/invoices/${inv.id}/qr`);
    const json = await res.json();
    setQrView({
      invoiceNumber: inv.invoiceNumber,
      dataUrl: json.qrDataUrl,
      total: inv.totalAmount,
      deposit: inv.depositAmount,
      customer: inv.customerName || 'Pelanggan',
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Invoice & Dokumen
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Invoice otomatis lengkap dengan QR verifikasi dan format cetak PDF.
        </p>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
              <th className="px-4 py-3 font-medium">No. Invoice</th>
              <th className="px-4 py-3 font-medium">Pelanggan</th>
              <th className="px-4 py-3 font-medium">Tanggal</th>
              <th className="px-4 py-3 font-medium text-right">Total</th>
              <th className="px-4 py-3 font-medium text-right">Deposit</th>
              <th className="px-4 py-3 font-medium text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {invoices.map((inv) => (
              <tr key={inv.id}>
                <td className="px-4 py-3 font-mono text-xs font-semibold">{inv.invoiceNumber}</td>
                <td className="px-4 py-3">{inv.customerName || '—'}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{formatShortDate(inv.issuedAt)}</td>
                <td className="px-4 py-3 font-mono tabular-nums text-xs text-right font-semibold">{formatCurrency(inv.totalAmount)}</td>
                <td className="px-4 py-3 font-mono tabular-nums text-xs text-right text-slate-500">{formatCurrency(inv.depositAmount)}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => void openQr(inv)} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
                    <QrCode className="w-3.5 h-3.5" /> Lihat & Cetak
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {qrView && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold">Invoice Rental</h3>
                <p className="font-mono text-xs text-slate-500">{qrView.invoiceNumber}</p>
              </div>
              <button onClick={() => setQrView(null)} className="no-print"><X className="w-4 h-4" /></button>
            </div>
            <div className="text-sm space-y-1">
              <p className="text-slate-500 text-xs">Ditagihkan kepada</p>
              <p className="font-semibold">{qrView.customer}</p>
            </div>
            <div className="flex justify-between items-center border border-slate-200 dark:border-slate-800 rounded-lg p-4">
              <div className="space-y-1 text-xs">
                <p className="text-slate-500">Total Tagihan</p>
                <p className="font-mono text-lg font-bold">{formatCurrency(qrView.total)}</p>
                <p className="text-slate-500">Deposit Jaminan: {formatCurrency(qrView.deposit)}</p>
              </div>
              <img src={qrView.dataUrl} alt={qrView.invoiceNumber} className="w-24 h-24 rounded border border-slate-200" />
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">
                <Printer className="w-3.5 h-3.5" /> Cetak PDF
              </button>
              <button onClick={() => setQrView(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg">
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ================= NOTIFICATIONS (WHATSAPP HONEST QUEUE) =================
export const NotificationsView: React.FC<{ tenantVersion: number; onNotify: (m: string) => void }> = ({
  tenantVersion,
  onNotify,
}) => {
  const [rows, setRows] = useState<Array<{
    id: number;
    recipientName: string;
    recipientPhone: string;
    templateKey: string;
    message: string;
    status: string;
    errorMessage: string | null;
    createdAt: string;
  }>>([]);
  const [configured, setConfigured] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [templateKey, setTemplateKey] = useState('return_reminder');
  const [message, setMessage] = useState('Halo, pengingat pengembalian perlengkapan outdoor jatuh tempo besok.');

  const load = async () => {
    const res = await authFetch('/api/notifications');
    const json = await res.json();
    setRows(json.notifications ?? []);
    setConfigured(Boolean(json.whatsappConfigured));
  };

  useEffect(() => {
    void load();
  }, [tenantVersion]);

  const queueMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ recipientName, recipientPhone, templateKey, message }),
    });
    if (res.ok) {
      setRecipientName('');
      setRecipientPhone('');
      onNotify(configured ? 'Notifikasi masuk antrean pengiriman.' : 'Notifikasi dicatat. Provider WhatsApp belum dikonfigurasi.');
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Antrean Notifikasi WhatsApp
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {configured
            ? 'Provider WhatsApp Business API terhubung.'
            : 'Provider WhatsApp Business API belum dikonfigurasi di server — pesan disimpan dalam antrean dan tidak diklaim terkirim.'}
        </p>
      </div>

      <form onSubmit={queueMsg} className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
        <input required placeholder="Nama penerima" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input placeholder="Nomor WA (628...)" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <select value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="booking_received">Booking diterima</option>
          <option value="booking_confirmed">Booking dikonfirmasi</option>
          <option value="payment_reminder">Pengingat pembayaran</option>
          <option value="return_reminder">Pengingat pengembalian</option>
          <option value="late_notice">Pemberitahuan keterlambatan</option>
          <option value="deposit_refund">Konfirmasi refund deposit</option>
        </select>
        <button type="submit" className="px-4 py-2 font-semibold text-white bg-brand-600 rounded-lg">Catat Antrean</button>
        <input required value={message} onChange={(e) => setMessage(e.target.value)} className="md:col-span-4 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
      </form>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((n) => (
          <div key={n.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{n.recipientName} · {n.recipientPhone || '—'}</p>
              <p className="text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
              {n.errorMessage && <p className="text-amber-700 dark:text-amber-400 mt-1">{n.errorMessage}</p>}
            </div>
            <span className="font-medium text-slate-500 shrink-0">
              {n.status === 'pending_provider' ? 'Menunggu Provider' : n.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

// ================= SETTINGS & MODE B TENANT ONBOARDING =================
export const SettingsView: React.FC<{
  tenantVersion: number;
  onTenantCreated: () => void;
  onNotify: (m: string) => void;
}> = ({ tenantVersion, onTenantCreated, onNotify }) => {
  const [data, setData] = useState<{
    tenant: { name: string; slug: string; address: string; whatsapp: string; website: string; primaryColor: string } | null;
    settings: { taxRatePercent: string; lateFeePerHour: string; lateFeePerDay: string; defaultDepositPercent: string; receiptFooter: string } | null;
    branches: Array<{ id: number; code: string; name: string; address: string; isMain: boolean }>;
    subscription: { planName: string; status: string; maxUsers: number; maxProducts: number; maxBranches: number } | null;
    team: Array<{ id: number; name: string; email: string; roleName: string }>;
    auditLogs: Array<{ id: number; action: string; entityType: string; userEmail: string; createdAt: string }>;
  } | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [address, setAddress] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [taxRate, setTaxRate] = useState('0');
  const [lateDay, setLateDay] = useState('50000');
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [newBizName, setNewBizName] = useState('');
  const [newBizWa, setNewBizWa] = useState('');
  const [newBizPlan, setNewBizPlan] = useState('trial');

  const load = async () => {
    const res = await authFetch('/api/settings');
    const json = await res.json();
    setData(json);
    if (json.tenant) {
      setBusinessName(json.tenant.name || '');
      setAddress(json.tenant.address || '');
      setWhatsapp(json.tenant.whatsapp || '');
    }
    if (json.settings) {
      setTaxRate(json.settings.taxRatePercent || '0');
      setLateDay(json.settings.lateFeePerDay || '50000');
    }
  };

  useEffect(() => {
    void load();
  }, [tenantVersion]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ businessName, address, whatsapp, taxRatePercent: taxRate, lateFeePerDay: lateDay }),
    });
    if (res.ok) {
      onNotify('Pengaturan bisnis diperbarui.');
      await load();
    }
  };

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/branches', {
      method: 'POST',
      body: JSON.stringify({ code: branchCode, name: branchName }),
    });
    if (res.ok) {
      setBranchCode('');
      setBranchName('');
      onNotify('Cabang baru ditambahkan.');
      await load();
    }
  };

  const registerTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/tenants/register', {
      method: 'POST',
      body: JSON.stringify({ name: newBizName, whatsapp: newBizWa, planCode: newBizPlan }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewBizName('');
      setNewBizWa('');
      onNotify(`Workspace tenant baru "${json.tenant.name}" berhasil dibuat.`);
      onTenantCreated();
    } else {
      onNotify(json.error || 'Gagal membuat tenant.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Pengaturan Bisnis & Cabang
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Paket aktif: <span className="font-semibold text-slate-900 dark:text-white">{data?.subscription?.planName || 'Enterprise'}</span> · Slug publik: <span className="font-mono">{data?.tenant?.slug}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveSettings} className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-3 text-sm">
          <h2 className="font-display text-base font-semibold">Profil & Tarif Default</h2>
          <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Nama bisnis" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="WhatsApp" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Alamat" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500 block mb-1">Pajak Default (%)</label>
              <input value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Denda Telat / Hari</label>
              <input value={lateDay} onChange={(e) => setLateDay(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 rounded-lg">Simpan Pengaturan</button>
        </form>

        <div className="space-y-6">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-display text-base font-semibold">Multi-Cabang</h2>
            <div className="space-y-1.5 text-xs">
              {(data?.branches ?? []).map((b) => (
                <div key={b.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-medium">{b.name}</span>
                  <span className="font-mono text-slate-500">{b.code}{b.isMain ? ' · Utama' : ''}</span>
                </div>
              ))}
            </div>
            <form onSubmit={addBranch} className="flex gap-2 pt-2">
              <input required placeholder="Kode" value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="w-20 px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input required placeholder="Nama cabang" value={branchName} onChange={(e) => setBranchName(e.target.value)} className="flex-1 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-brand-600 rounded-lg">Tambah</button>
            </form>
          </div>

          <form onSubmit={registerTenant} className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <h2 className="font-display text-base font-semibold">Mode B — Buat Bisnis Rental Baru (SaaS Tenant)</h2>
            <input required placeholder="Nama bisnis rental baru" value={newBizName} onChange={(e) => setNewBizName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="WhatsApp" value={newBizWa} onChange={(e) => setNewBizWa(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={newBizPlan} onChange={(e) => setNewBizPlan(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="trial">Free Trial (14 Hari)</option>
                <option value="starter">Starter</option>
                <option value="professional">Professional</option>
                <option value="business">Business</option>
              </select>
            </div>
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-brand-600 rounded-lg">Buat Workspace Terpisah</button>
          </form>
        </div>
      </div>

      {/* Audit Log */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
          Audit Log Aktivitas
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto text-xs">
          {(data?.auditLogs ?? []).map((log) => (
            <div key={log.id} className="px-4 py-2.5 flex justify-between gap-4">
              <span><strong className="font-mono">{log.action}</strong> · {log.entityType} · {log.userEmail}</span>
              <span className="text-slate-400 shrink-0">{formatDateTime(log.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ================= SUPER ADMIN =================
export const SuperAdminView: React.FC<{ onNotify: (m: string) => void; onRefreshTenants: () => void }> = ({
  onNotify,
  onRefreshTenants,
}) => {
  const [data, setData] = useState<{
    stats: { totalTenants: number; activeTenants: number; trialTenants: number; suspendedTenants: number; monthlySaasRevenue: number };
    tenants: Array<{ id: number; name: string; slug: string; status: string; isFlagship: boolean; subscription: { planName: string; amount: string } | null }>;
    plans: Plan[];
  } | null>(null);

  const load = async () => {
    const res = await authFetch('/api/admin/overview');
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleStatus = async (id: number, current: string) => {
    const next = current === 'suspended' ? 'active' : 'suspended';
    const res = await authFetch(`/api/admin/tenants/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      onNotify(`Status tenant diperbarui menjadi ${next}.`);
      onRefreshTenants();
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Super Admin Platform SaaS
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Kelola seluruh tenant, status langganan, limit paket, dan pendapatan platform.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 border-b sm:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Total Tenant</p>
          <p className="font-mono text-2xl font-semibold mt-1">{data?.stats.totalTenants ?? 0}</p>
        </div>
        <div className="p-5 border-b lg:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Aktif</p>
          <p className="font-mono text-2xl font-semibold text-emerald-600 mt-1">{data?.stats.activeTenants ?? 0}</p>
        </div>
        <div className="p-5 border-b sm:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Trial / Nonaktif</p>
          <p className="font-mono text-2xl font-semibold mt-1">{(data?.stats.trialTenants ?? 0)} / {(data?.stats.suspendedTenants ?? 0)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Pendapatan Langganan/Bln</p>
          <p className="font-mono text-xl font-semibold mt-1">{formatCurrency(data?.stats.monthlySaasRevenue ?? 0)}</p>
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
              <th className="px-4 py-3 font-medium">Tenant</th>
              <th className="px-4 py-3 font-medium">Slug</th>
              <th className="px-4 py-3 font-medium">Paket</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Kontrol</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.tenants ?? []).map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3 font-medium">{t.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{t.slug}</td>
                <td className="px-4 py-3 text-xs">{t.subscription?.planName || '—'}</td>
                <td className="px-4 py-3 text-xs">{t.status}</td>
                <td className="px-4 py-3 text-right">
                  {!t.isFlagship && (
                    <button onClick={() => void toggleStatus(t.id, t.status)} className="text-xs font-medium text-brand-600 hover:underline">
                      {t.status === 'suspended' ? 'Aktifkan' : 'Tangguhkan'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
