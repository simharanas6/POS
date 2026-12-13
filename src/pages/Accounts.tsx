import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Landmark, Trash2, TrendingUp, TrendingDown, Upload, Download, FileText, Wallet, Package, FileSpreadsheet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import { exportXlsx } from '@/lib/excel';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import CsvImport from '@/components/CsvImport';
import { useLiveSync } from '@/hooks/useLiveSync';
import type { CsvField } from '@/lib/csv';
import type { Invoice, Product, Transaction } from '@/lib/types';

const CATEGORIES = ['sales', 'raw materials', 'packaging', 'stall fee', 'transport', 'salary', 'rent', 'utilities', 'misc'];
const EXPENSE_HEADS = ['raw materials', 'packaging', 'stall fee', 'transport', 'salary', 'rent', 'utilities', 'misc'];

type Period = 'month' | 'year' | 'all';

const emptyForm = { type: 'expense' as Transaction['type'], category: 'misc', amount: '', description: '', reference: '', transaction_date: new Date().toISOString().slice(0, 10) };

const txnFields: CsvField[] = [
  { key: 'type', label: 'Type (income/expense)', aliases: ['type', 'entry type', 'income/expense', 'debit/credit'] },
  { key: 'category', label: 'Category', aliases: ['category', 'head'] },
  { key: 'amount', label: 'Amount', aliases: ['amount', 'value', 'sum'] },
  { key: 'description', label: 'Description', aliases: ['description', 'details', 'narration', 'particulars'] },
  { key: 'reference', label: 'Reference', aliases: ['reference', 'ref', 'bill no', 'receipt no'] },
  { key: 'transaction_date', label: 'Date', aliases: ['date', 'txn date', 'transaction date'] },
];

const startOfPeriod = (p: Period): string | null => {
  if (p === 'all') return null;
  const now = new Date();
  if (p === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  return new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
};

const monthLabel = (ym: string) =>
  new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

export default function Accounts() {
  const { user } = useAuth();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('year');
  const [view, setView] = useState<'ledger' | 'statements'>('ledger');
  const [filter, setFilter] = useState<'all' | Transaction['type']>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    const [t, i, p] = await Promise.all([
      supabase.from('transactions').select('*').order('transaction_date', { ascending: false }).limit(1000),
      supabase.from('invoices').select('id, total, payment_status, channel, created_at').order('created_at', { ascending: false }).limit(1000),
      supabase.from('products').select('id, stock, cost_price').eq('is_active', true),
    ]);
    setTxns((t.data ?? []) as Transaction[]);
    setInvoices((i.data ?? []) as Invoice[]);
    setProducts((p.data ?? []) as Product[]);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, []);
  useLiveSync(['transactions', 'invoices', 'products'], () => void fetchAll());

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const { error: err } = await supabase.from('transactions').insert({
      type: form.type,
      category: form.category,
      amount: Number(form.amount) || 0,
      description: form.description.trim() || null,
      reference: form.reference.trim() || null,
      transaction_date: form.transaction_date || new Date().toISOString().slice(0, 10),
      created_by: user?.id,
    });
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setModalOpen(false);
    void fetchAll();
    setSaving(false);
  };

  const remove = async (t: Transaction) => {
    if (!window.confirm(`Delete this ${t.type} entry of ${formatCurrency(t.amount)}?`)) return;
    await supabase.from('transactions').delete().eq('id', t.id);
    void fetchAll();
  };

  const importTxns = async (rows: Record<string, string>[]): Promise<{ count: number; error?: string }> => {
    const payload = rows
      .filter((r) => (Number(r.amount) || 0) > 0)
      .map((r) => {
        const rawType = (r.type ?? '').trim().toLowerCase();
        const type: Transaction['type'] = rawType.startsWith('in') || rawType === 'credit' || rawType === 'cr' ? 'income' : 'expense';
        return {
          type,
          category: (r.category ?? '').trim().toLowerCase() || 'misc',
          amount: Number(r.amount) || 0,
          description: r.description?.trim() || null,
          reference: r.reference?.trim() || null,
          transaction_date: r.transaction_date?.trim() || new Date().toISOString().slice(0, 10),
          created_by: user?.id ?? null,
        };
      });
    if (payload.length === 0) return { count: 0, error: 'No usable rows — each row needs an amount greater than zero.' };
    const { error: err } = await supabase.from('transactions').insert(payload);
    if (err) return { count: 0, error: err.message };
    void fetchAll();
    return { count: payload.length };
  };

  const periodStart = startOfPeriod(period);
  const inPeriod = txns.filter((t) => !periodStart || t.transaction_date >= periodStart);

  const income = inPeriod.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const expense = inPeriod.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
  const net = income - expense;

  const cashPosition = useMemo(() => {
    const allIn = txns.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
    const allOut = txns.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    return allIn - allOut;
  }, [txns]);

  const inventoryValue = products.reduce((s, p) => s + Number(p.stock) * Number(p.cost_price), 0);
  const receivables = invoices.filter((i) => i.payment_status === 'pending').reduce((s, i) => s + Number(i.total), 0);

  const expenseByHead = EXPENSE_HEADS
    .map((h) => ({ head: h, total: inPeriod.filter((t) => t.type === 'expense' && t.category === h).reduce((s, t) => s + Number(t.amount), 0) }))
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total);
  const salesIncome = inPeriod.filter((t) => t.type === 'income' && t.category === 'sales').reduce((s, t) => s + Number(t.amount), 0);
  const otherIncome = income - salesIncome;

  const monthlyFlow = useMemo(() => {
    const map = new Map<string, { in: number; out: number }>();
    const scope = period === 'all' ? txns : txns.filter((t) => t.transaction_date >= (period === 'month' ? new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1).toISOString().slice(0, 10) : new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10)));
    for (const t of scope) {
      const ym = t.transaction_date.slice(0, 7);
      const cur = map.get(ym) ?? { in: 0, out: 0 };
      if (t.type === 'income') cur.in += Number(t.amount);
      else cur.out += Number(t.amount);
      map.set(ym, cur);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [txns, period]);

  const visible = filter === 'all' ? inPeriod : inPeriod.filter((t) => t.type === filter);
  const sortedVisible = [...visible].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));

  const runningBalance = useMemo(() => {
    const asc = [...inPeriod].sort((a, b) => a.transaction_date.localeCompare(b.transaction_date));
    const bal = new Map<string, number>();
    let run = 0;
    for (const t of asc) {
      run += t.type === 'income' ? Number(t.amount) : -Number(t.amount);
      bal.set(t.id, run);
    }
    return bal;
  }, [inPeriod]);

  const maxFlow = Math.max(1, ...monthlyFlow.map(([, f]) => Math.max(f.in, f.out)));

  const periodLabel = period === 'month' ? 'this month' : period === 'year' ? 'this year' : 'all time';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Accounts</h1>
          <p className="text-ink-soft text-sm mt-1">Every rupee in and out — and what the books say about the business.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportXlsx(
                'Ledger',
                `accounts-${new Date().toISOString().slice(0, 10)}.xlsx`,
                sortedVisible.map((t) => ({
                  Date: t.transaction_date,
                  Description: t.description ?? '',
                  Category: t.category,
                  Type: t.type,
                  In: t.type === 'income' ? Number(t.amount) : 0,
                  Out: t.type === 'expense' ? Number(t.amount) : 0,
                  Balance: runningBalance.get(t.id) ?? 0,
                  Reference: t.reference ?? '',
                }))
              )
            }
            className="btn-secondary"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button onClick={() => setCsvOpen(true)} className="btn-secondary">
            <Upload className="w-4 h-4" /> Import CSV
          </button>
          <button onClick={() => { setForm(emptyForm); setError(null); setModalOpen(true); }} className="btn-primary">
            <Plus className="w-4 h-4" /> Add entry
          </button>
        </div>
      </div>

      {error && <div className="mt-4 rounded-xl bg-brand-pale/60 border border-brand-pale px-4 py-3 text-sm text-brand font-medium">{error}</div>}

      <div className="flex flex-wrap gap-2 mt-5">
        {(['month', 'year', 'all'] as Period[]).map((p) => (
          <button key={p} onClick={() => setPeriod(p)} className={`badge capitalize border px-4 py-2 transition-colors ${period === p ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10'}`}>
            {p === 'month' ? 'This month' : p === 'year' ? 'This year' : 'All time'}
          </button>
        ))}
        <span className="flex-1" />
        {(['ledger', 'statements'] as const).map((v) => (
          <button key={v} onClick={() => setView(v)} className={`badge capitalize border px-4 py-2 transition-colors ${view === v ? 'bg-ink text-white border-ink' : 'bg-white text-ink-soft border-ink/10'}`}>
            {v === 'ledger' ? 'All records' : 'Statements'}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-3 gap-3 mt-5">
        <div className="card p-4">
          <div className="flex items-center gap-2 text-emerald-700 mb-1">
            <TrendingUp className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Money in · {periodLabel}</span>
          </div>
          <p className="font-display text-xl font-bold text-ink">{formatCurrency(income)}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 text-brand mb-1">
            <TrendingDown className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Money out · {periodLabel}</span>
          </div>
          <p className="font-display text-xl font-bold text-ink">{formatCurrency(expense)}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 text-gold-dark mb-1">
            <Landmark className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Net · {periodLabel}</span>
          </div>
          <p className={`font-display text-xl font-bold ${net >= 0 ? 'text-emerald-700' : 'text-brand'}`}>{formatCurrency(net)}</p>
        </div>
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Loading the books…</p>
      ) : view === 'ledger' ? (
        <>
          <div className="flex gap-2 mt-5">
            {(['all', 'income', 'expense'] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`badge capitalize border px-4 py-2 transition-colors ${filter === f ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10'}`}>
                {f}
              </button>
            ))}
          </div>

          {sortedVisible.length === 0 ? (
            <div className="card mt-4">
              <EmptyState icon={<Landmark className="w-6 h-6" />} title="No entries in this period" hint="Bills you raise and imports you record show up here automatically." />
            </div>
          ) : (
            <div className="card mt-4 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[720px]">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10 bg-cream/50">
                      <th className="px-5 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Description</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold text-right">In</th>
                      <th className="px-4 py-3 font-semibold text-right">Out</th>
                      <th className="px-4 py-3 font-semibold text-right">Balance</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {sortedVisible.map((t) => (
                      <tr key={t.id} className="hover:bg-cream/40 transition-colors">
                        <td className="px-5 py-3.5 text-ink-soft whitespace-nowrap">{formatDate(t.transaction_date)}</td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-ink">{t.description ?? '—'}</p>
                          {t.reference && <p className="text-xs text-ink-faint">Ref: {t.reference}</p>}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`badge capitalize ${t.type === 'income' ? 'bg-emerald-100 text-emerald-800' : 'bg-brand-pale/70 text-brand'}`}>{t.category}</span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-emerald-700">{t.type === 'income' ? formatCurrency(t.amount) : '—'}</td>
                        <td className="px-4 py-3.5 text-right font-semibold text-brand">{t.type === 'expense' ? formatCurrency(t.amount) : '—'}</td>
                        <td className="px-4 py-3.5 text-right text-ink-soft">{formatCurrency(runningBalance.get(t.id) ?? 0)}</td>
                        <td className="px-4 py-3.5">
                          <button onClick={() => void remove(t)} className="p-2 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Profit & Loss */}
          <section className="card p-5">
            <h2 className="font-display font-bold text-lg flex items-center gap-2 mb-1">
              <FileText className="w-5 h-5 text-brand" /> Profit &amp; loss
            </h2>
            <p className="text-xs text-ink-faint mb-4">How the business performed {periodLabel}.</p>
            <table className="w-full text-sm">
              <tbody>
                <tr className="border-b border-ink/10">
                  <td className="py-2 font-semibold text-ink">Sales income</td>
                  <td className="py-2 text-right font-semibold text-ink">{formatCurrency(salesIncome)}</td>
                </tr>
                {otherIncome !== 0 && (
                  <tr className="border-b border-ink/10">
                    <td className="py-2 font-semibold text-ink">Other income</td>
                    <td className="py-2 text-right font-semibold text-ink">{formatCurrency(otherIncome)}</td>
                  </tr>
                )}
                <tr className="border-b border-ink/10 bg-cream/40">
                  <td className="py-2 font-bold text-ink">Total income</td>
                  <td className="py-2 text-right font-bold text-emerald-700">{formatCurrency(income)}</td>
                </tr>
                {expenseByHead.map((h) => (
                  <tr key={h.head} className="border-b border-ink/5">
                    <td className="py-2 text-ink-soft capitalize pl-4">{h.head}</td>
                    <td className="py-2 text-right text-brand">− {formatCurrency(h.total)}</td>
                  </tr>
                ))}
                <tr className="border-b border-ink/10 bg-cream/40">
                  <td className="py-2 font-bold text-ink">Total expenses</td>
                  <td className="py-2 text-right font-bold text-brand">− {formatCurrency(expense)}</td>
                </tr>
                <tr>
                  <td className={`py-3 font-display font-bold ${net >= 0 ? 'text-emerald-700' : 'text-brand'}`}>{net >= 0 ? 'Net profit' : 'Net loss'}</td>
                  <td className={`py-3 text-right font-display font-bold text-base ${net >= 0 ? 'text-emerald-700' : 'text-brand'}`}>{formatCurrency(Math.abs(net))}</td>
                </tr>
                <tr>
                  <td className="py-1 text-xs text-ink-faint">Profit margin</td>
                  <td className="py-1 text-right text-xs text-ink-faint">{income > 0 ? `${((net / income) * 100).toFixed(1)}%` : '—'}</td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* Financial position */}
          <section className="card p-5">
            <h2 className="font-display font-bold text-lg flex items-center gap-2 mb-1">
              <Wallet className="w-5 h-5 text-brand" /> Where the business stands
            </h2>
            <p className="text-xs text-ink-faint mb-4">A balance-sheet view across all time, not just the selected period.</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-cream p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Cash position</p>
                <p className={`font-display text-lg font-bold mt-1 ${cashPosition >= 0 ? 'text-emerald-700' : 'text-brand'}`}>{formatCurrency(cashPosition)}</p>
                <p className="text-xs text-ink-faint mt-1">All money in minus all money out</p>
              </div>
              <div className="rounded-xl bg-cream p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint flex items-center gap-1.5"><Package className="w-3.5 h-3.5" /> Stock on hand (at cost)</p>
                <p className="font-display text-lg font-bold text-ink mt-1">{formatCurrency(inventoryValue)}</p>
                <p className="text-xs text-ink-faint mt-1">{products.length} active products</p>
              </div>
              <div className="rounded-xl bg-cream p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Yet to collect</p>
                <p className="font-display text-lg font-bold text-ink mt-1">{formatCurrency(receivables)}</p>
                <p className="text-xs text-ink-faint mt-1">Bills marked pending payment</p>
              </div>
            </div>
            <div className="mt-4 flex justify-between rounded-xl bg-ink text-white px-4 py-3">
              <span className="font-semibold text-sm">Estimated worth (cash + stock + dues)</span>
              <span className="font-display font-bold">{formatCurrency(cashPosition + inventoryValue + receivables)}</span>
            </div>
          </section>

          {/* Monthly flow */}
          <section className="card p-5">
            <h2 className="font-display font-bold text-lg flex items-center gap-2 mb-1">
              <FileSpreadsheet className="w-5 h-5 text-brand" /> Money in vs out, month by month
            </h2>
            <p className="text-xs text-ink-faint mb-4">
              {period === 'all' ? 'Across all recorded time.' : period === 'year' ? 'This calendar year.' : 'Last six months.'}
            </p>
            {monthlyFlow.length === 0 ? (
              <p className="text-sm text-ink-faint">No entries yet.</p>
            ) : (
              <div className="space-y-3">
                {monthlyFlow.map(([ym, f]) => {
                  const mNet = f.in - f.out;
                  return (
                    <div key={ym} className="flex items-center gap-3">
                      <span className="w-16 text-xs font-semibold text-ink-soft shrink-0">{monthLabel(ym)}</span>
                      <div className="flex-1 min-w-0">
                        <div className="h-2.5 rounded-full bg-emerald-100 overflow-hidden mb-1">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(f.in / maxFlow) * 100}%` }} />
                        </div>
                        <div className="h-2.5 rounded-full bg-brand-pale/50 overflow-hidden">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${(f.out / maxFlow) * 100}%` }} />
                        </div>
                      </div>
                      <div className="text-right shrink-0 w-32">
                        <p className="text-xs text-emerald-700 font-medium">+{formatCurrency(f.in)}</p>
                        <p className="text-xs text-brand">−{formatCurrency(f.out)}</p>
                      </div>
                      <span className={`text-xs font-bold w-24 text-right ${mNet >= 0 ? 'text-emerald-700' : 'text-brand'}`}>
                        {mNet >= 0 ? '▲' : '▼'} {formatCurrency(Math.abs(mNet))}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {modalOpen && (
        <Modal title="Add accounting entry" onClose={() => setModalOpen(false)}>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Type *</label>
                <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Transaction['type'] })}>
                  <option value="expense">Expense (money out)</option>
                  <option value="income">Income (money in)</option>
                </select>
              </div>
              <div>
                <label className="label">Category</label>
                <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Amount (₹) *</label>
                <input className="input" type="number" min="0" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div>
                <label className="label">Date</label>
                <input className="input" type="date" value={form.transaction_date} onChange={(e) => setForm({ ...form, transaction_date: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Description</label>
                <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Rent for December" />
              </div>
              <div className="col-span-2">
                <label className="label">Reference</label>
                <input className="input" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Bill/receipt number (optional)" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Add entry'}</button>
            </div>
          </form>
        </Modal>
      )}

      {csvOpen && (
        <CsvImport
          title="Import accounting entries"
          fields={txnFields}
          onImport={importTxns}
          onClose={() => setCsvOpen(false)}
          onDone={() => setCsvOpen(false)}
        />
      )}
    </div>
  );
}
