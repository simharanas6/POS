import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Store, Pencil, Trash2, PackageOpen, Users, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import CsvImport from '@/components/CsvImport';
import { useLiveSync } from '@/hooks/useLiveSync';
import type { CsvField } from '@/lib/csv';
import type { Product, Stall, StallSale, StallStock } from '@/lib/types';

const STATUSES: Stall['status'][] = ['planned', 'active', 'closed'];

const statusStyle: Record<Stall['status'], string> = {
  planned: 'bg-blue-100 text-blue-800',
  active: 'bg-emerald-100 text-emerald-800',
  closed: 'bg-ink/10 text-ink-soft',
};

const emptyForm = { name: '', location: '', start_date: '', end_date: '', status: 'planned' as Stall['status'], notes: '' };

const stallStockFields: CsvField[] = [
  { key: 'stall', label: 'Stall name', aliases: ['stall', 'stall name', 'event', 'stall'] },
  { key: 'product', label: 'Product name', aliases: ['product', 'product name', 'item'] },
  { key: 'opening', label: 'Opening quantity', aliases: ['opening', 'opening quantity', 'opening qty', 'taken'] },
  { key: 'closing', label: 'Closing quantity', aliases: ['closing', 'closing quantity', 'closing qty', 'returned'] },
];

export default function Stalls() {
  const { user } = useAuth();
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Stall | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Stall | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    const [stallRes, prodRes] = await Promise.all([
      supabase.from('stalls').select('*').order('start_date', { ascending: false, nullsFirst: false }),
      supabase.from('products').select('*').eq('is_active', true).order('name'),
    ]);
    setStalls((stallRes.data ?? []) as Stall[]);
    setProducts((prodRes.data ?? []) as Product[]);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, []);
  useLiveSync(['stalls', 'stall_stock', 'stall_sales'], () => void fetchAll());

  const fetchStock = async (stallId: string): Promise<StallStock[]> => {
    const { data } = await supabase.from('stall_stock').select('*').eq('stall_id', stallId);
    return (data ?? []) as StallStock[];
  };

  const fetchSales = async (stallId: string): Promise<StallSale[]> => {
    const { data } = await supabase.from('stall_sales').select('*').eq('stall_id', stallId).order('sold_at', { ascending: false });
    return (data ?? []) as StallSale[];
  };

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (s: Stall) => {
    setEditing(s);
    setForm({
      name: s.name, location: s.location ?? '', start_date: s.start_date ?? '',
      end_date: s.end_date ?? '', status: s.status, notes: s.notes ?? '',
    });
    setError(null);
    setModalOpen(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      name: form.name.trim(),
      location: form.location.trim() || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      status: form.status,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editing
      ? await supabase.from('stalls').update(payload).eq('id', editing.id)
      : await supabase.from('stalls').insert(payload);
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setModalOpen(false);
    void fetchAll();
    setSaving(false);
  };

  const remove = async (s: Stall) => {
    if (!window.confirm(`Delete stall "${s.name}"? Its stock allocations and sales records are removed too.`)) return;
    await supabase.from('stalls').delete().eq('id', s.id);
    void fetchAll();
  };

  const openDetail = async (s: Stall) => {
    const [stock, sales] = await Promise.all([fetchStock(s.id), fetchSales(s.id)]);
    setDetail({ ...s, _stock: stock, _sales: sales } as Stall & { _stock: StallStock[]; _sales: StallSale[] });
  };

  const addManualSale = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detail) return;
    const fd = new FormData(e.currentTarget);
    const productId = String(fd.get('product_id') ?? '');
    const product = products.find((p) => p.id === productId);
    const qty = Number(fd.get('quantity')) || 0;
    const price = product ? Number(product.price) : Number(fd.get('unit_price')) || 0;
    const customerName = String(fd.get('customer_name') ?? '').trim();
    if (qty <= 0) return;
    const { error: err } = await supabase.from('stall_sales').insert({
      stall_id: detail.id,
      product_id: productId || null,
      customer_id: null,
      customer_name: customerName || null,
      quantity: qty,
      unit_price: price,
      line_total: qty * price,
      sold_by: user?.id ?? null,
      sold_at: new Date().toISOString(),
    });
    if (err) {
      setCsvError(err.message);
      return;
    }
    await openDetail(detail);
  };

  const importStock = async (rows: Record<string, string>[]): Promise<{ count: number; error?: string }> => {
    let imported = 0;
    for (const row of rows) {
      const stallName = (row.stall ?? '').trim().toLowerCase();
      const stall = stalls.find((s) => s.name.toLowerCase() === stallName);
      if (!stall) continue;
      const productName = (row.product ?? '').trim().toLowerCase();
      const product = products.find((p) => p.name.toLowerCase() === productName);
      if (!product) continue;
      const opening = Number(row.opening) || 0;
      const closingRaw = row.closing?.trim();
      const closing = closingRaw === undefined || closingRaw === '' ? null : Number(closingRaw);
      const existing = await supabase
        .from('stall_stock')
        .select('id')
        .eq('stall_id', stall.id)
        .eq('product_id', product.id)
        .maybeSingle();
      if (existing.data) {
        await supabase
          .from('stall_stock')
          .update({ opening_quantity: opening, closing_quantity: closing })
          .eq('id', (existing.data as { id: string }).id);
      } else {
        await supabase
          .from('stall_stock')
          .insert({ stall_id: stall.id, product_id: product.id, opening_quantity: opening, closing_quantity: closing });
      }
      imported++;
    }
    void fetchAll();
    if (detail) await openDetail(detail);
    return { count: imported };
  };

  const setOpening = async (stallId: string, productId: string, qty: number) => {
    const existing = ((detail as (Stall & { _stock: StallStock[] }) | null)?._stock ?? []).find((x) => x.product_id === productId);
    if (existing) {
      await supabase.from('stall_stock').update({ opening_quantity: qty }).eq('id', existing.id);
    } else {
      await supabase.from('stall_stock').insert({ stall_id: stallId, product_id: productId, opening_quantity: qty });
    }
    await openDetail(detail!);
  };

  const setClosing = async (stallId: string, productId: string, qty: number) => {
    const existing = ((detail as (Stall & { _stock: StallStock[] }) | null)?._stock ?? []).find((x) => x.product_id === productId);
    if (existing) {
      await supabase.from('stall_stock').update({ closing_quantity: qty }).eq('id', existing.id);
    } else {
      await supabase.from('stall_stock').insert({ stall_id: stallId, product_id: productId, opening_quantity: 0, closing_quantity: qty });
    }
    await openDetail(detail!);
  };

  const salesByProduct = (sales: StallSale[]) => {
    const map = new Map<string, { name: string; qty: number; total: number }>();
    for (const s of sales) {
      const key = s.product_id ?? 'unknown';
      const cur = map.get(key) ?? { name: `Product ${key.slice(0, 8)}`, qty: 0, total: 0 };
      cur.qty += Number(s.quantity);
      cur.total += Number(s.line_total);
      map.set(key, cur);
    }
    return Array.from(map.values());
  };

  const customersAtStall = (sales: StallSale[]) => {
    const map = new Map<string, string>();
    for (const s of sales) {
      if (s.customer_name) map.set(s.customer_id ?? s.customer_name, s.customer_name);
    }
    return Array.from(map.values());
  };

  const detailData = detail as (Stall & { _stock: StallStock[]; _sales: StallSale[] }) | null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Stalls</h1>
          <p className="text-ink-soft text-sm mt-1">Sales events with opening & closing stock counts.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setCsvOpen(true)} className="btn-secondary">
            <Upload className="w-4 h-4" /> Import stock sheet
          </button>
          <button onClick={openNew} className="btn-primary"><Plus className="w-4 h-4" /> Add stall</button>
        </div>
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Loading stalls…</p>
      ) : stalls.length === 0 ? (
        <div className="card mt-4">
          <EmptyState icon={<Store className="w-6 h-6" />} title="No stalls yet" hint="Create a stall for your next market or exhibition event." />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
          {stalls.map((s) => (
            <div key={s.id} className="card p-4 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink truncate">{s.name}</p>
                  <p className="text-xs text-ink-faint mt-0.5">{s.location ?? 'No location'}</p>
                </div>
                <span className={`badge shrink-0 ${statusStyle[s.status]}`}>{s.status}</span>
              </div>
              <p className="text-xs text-ink-faint mt-2">
                {formatDate(s.start_date)} → {formatDate(s.end_date)}
              </p>
              <div className="mt-auto pt-3 flex items-center justify-between">
                <button onClick={() => void openDetail(s)} className="text-sm font-semibold text-brand hover:underline">
                  Open stock sheet →
                </button>
                <div className="flex gap-1">
                  <button onClick={() => openEdit(s)} className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={() => void remove(s)} className="p-1.5 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <Modal title={editing ? 'Edit stall' : 'Add stall'} onClose={() => setModalOpen(false)}>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Stall name *</label>
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Bangalore Food Fest — Stall 12" />
              </div>
              <div>
                <label className="label">Location</label>
                <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Stall['status'] })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Start date</label>
                <input className="input" type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </div>
              <div>
                <label className="label">End date</label>
                <input className="input" type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Notes</label>
                <textarea className="input min-h-[60px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add stall'}</button>
            </div>
          </form>
        </Modal>
      )}

      {detailData && (
        <Modal title={`Stock sheet — ${detailData.name}`} wide onClose={() => setDetail(null)}>
          <div className="space-y-6">
            <section>
              <h4 className="label flex items-center gap-2"><PackageOpen className="w-4 h-4 text-brand" /> Opening & closing quantities</h4>
              <p className="text-xs text-ink-faint mb-3">Set what you took to the stall and what came back. Sold = opening − closing.</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[520px]">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10">
                      <th className="py-2 font-semibold">Product</th>
                      <th className="px-2 py-2 font-semibold text-right">Opening</th>
                      <th className="px-2 py-2 font-semibold text-right">Sold (bills)</th>
                      <th className="px-2 py-2 font-semibold text-right">Closing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {products.map((p) => {
                      const stock = detailData._stock.find((x) => x.product_id === p.id);
                      const soldQty = salesByProduct(detailData._sales).find((x) => x.name.startsWith(p.name))?.qty ?? 0;
                      return (
                        <tr key={p.id}>
                          <td className="py-2 font-medium text-ink">{p.name} <span className="text-ink-faint text-xs">({p.unit})</span></td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number" min="0" step="1"
                              className="w-20 rounded-md border border-ink/15 px-2 py-1 text-right text-sm"
                              value={stock ? Number(stock.opening_quantity) : 0}
                              onChange={(e) => void setOpening(detailData.id, p.id, Number(e.target.value) || 0)}
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-semibold text-ink">{soldQty}</td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number" min="0" step="1"
                              className="w-20 rounded-md border border-ink/15 px-2 py-1 text-right text-sm"
                              value={stock?.closing_quantity === null || stock?.closing_quantity === undefined ? '' : Number(stock.closing_quantity)}
                              placeholder="—"
                              onChange={(e) => void setClosing(detailData.id, p.id, e.target.value === '' ? NaN : Number(e.target.value))}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h4 className="label flex items-center gap-2"><Plus className="w-4 h-4 text-brand" /> Add an older sale manually</h4>
              <p className="text-xs text-ink-faint mb-3">For stalls you ran before this system — type the sale in by hand.</p>
              <form onSubmit={addManualSale} className="flex flex-wrap gap-2 items-end">
                <div>
                  <label className="label">Product</label>
                  <select name="product_id" className="input min-w-[160px]" required>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Qty</label>
                  <input name="quantity" type="number" min="1" step="1" defaultValue="1" className="input w-20" required />
                </div>
                <div>
                  <label className="label">Customer (optional)</label>
                  <input name="customer_name" className="input w-40" placeholder="Walk-in" />
                </div>
                <button type="submit" className="btn-primary">Add sale</button>
              </form>
            </section>

            <section>
              <h4 className="label flex items-center gap-2"><Store className="w-4 h-4 text-brand" /> What sold at this stall</h4>
              {detailData._sales.length === 0 ? (
                <p className="text-sm text-ink-faint">No sales recorded yet. Counter bills made in Invoicing/POS with this stall selected appear here.</p>
              ) : (
                <ul className="divide-y divide-ink/5">
                  {salesByProduct(detailData._sales).map((r) => (
                    <li key={r.name} className="py-2 flex justify-between text-sm">
                      <span className="text-ink font-medium">{r.name} × {r.qty}</span>
                      <span className="font-semibold text-ink">{formatCurrency(r.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h4 className="label flex items-center gap-2"><Users className="w-4 h-4 text-brand" /> Customers who came by</h4>
              {customersAtStall(detailData._sales).length === 0 ? (
                <p className="text-sm text-ink-faint">No named customers recorded — walk-in sales only so far.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {customersAtStall(detailData._sales).map((n) => (
                    <span key={n} className="badge bg-cream text-ink-soft border border-ink/10">{n}</span>
                  ))}
                </div>
              )}
            </section>
          </div>
        </Modal>
      )}

      {csvOpen && (
        <CsvImport
          title="Import stall stock sheet"
          fields={stallStockFields}
          onImport={importStock}
          onClose={() => setCsvOpen(false)}
          onDone={() => setCsvOpen(false)}
        />
      )}
    </div>
  );
}
