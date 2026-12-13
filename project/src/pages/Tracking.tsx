import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Truck, Pencil, Trash2, ExternalLink, PackageCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatDate } from '@/lib/utils';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import { useLiveSync } from '@/hooks/useLiveSync';
import type { Customer, Order } from '@/lib/types';

const STATUSES: Order['status'][] = ['pending', 'packed', 'dispatched', 'in_transit', 'delivered', 'cancelled'];

const statusStyle: Record<Order['status'], string> = {
  pending: 'bg-gold-pale text-gold-dark',
  packed: 'bg-blue-100 text-blue-800',
  dispatched: 'bg-purple-100 text-purple-800',
  in_transit: 'bg-amber-100 text-amber-800',
  delivered: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-ink/10 text-ink-soft',
};

const COURIER_TRACKERS: Record<string, (tn: string) => string> = {
  Delhivery: (tn) => `https://track.delhivery.com/awb/${encodeURIComponent(tn)}`,
  'Bluedart': (tn) => `https://www.bluedart.com/tracking?trackno=${encodeURIComponent(tn)}`,
  'DTDC': (tn) => `https://tracking.dtdc.com/tracking?action=home&awb=${encodeURIComponent(tn)}`,
  'India Post': (tn) => `https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?awb=${encodeURIComponent(tn)}`,
  'Shiprocket': (tn) => `https://shiprocket.co/tracking/${encodeURIComponent(tn)}`,
  'Ekart': (tn) => `https://ekartlogistics.com/shipmenttrack/${encodeURIComponent(tn)}`,
};

const emptyForm = { customer_id: '', customer_name: '', items_summary: '', total: '', courier_name: '', tracking_number: '', status: 'pending' as Order['status'], dispatch_date: '', notes: '' };

export default function Tracking() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Order | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | Order['status']>('all');

  const fetchAll = async () => {
    setLoading(true);
    const [ordRes, custRes] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase.from('customers').select('*').order('name'),
    ]);
    setOrders((ordRes.data ?? []) as Order[]);
    setCustomers((custRes.data ?? []) as Customer[]);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, []);
  useLiveSync(['orders', 'invoices'], () => void fetchAll());

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (o: Order) => {
    setEditing(o);
    setForm({
      customer_id: o.customer_id ?? '',
      customer_name: o.customer_name,
      items_summary: o.items_summary ?? '',
      total: String(o.total),
      courier_name: o.courier_name ?? '',
      tracking_number: o.tracking_number ?? '',
      status: o.status,
      dispatch_date: o.dispatch_date ?? '',
      notes: o.notes ?? '',
    });
    setError(null);
    setModalOpen(true);
  };

  const onCustomerPick = (id: string) => {
    setForm((f) => {
      if (!id) return { ...f, customer_id: '' };
      const c = customers.find((x) => x.id === id);
      return { ...f, customer_id: id, customer_name: c?.name ?? f.customer_name };
    });
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      customer_id: form.customer_id || null,
      customer_name: form.customer_name.trim(),
      items_summary: form.items_summary.trim() || null,
      total: Number(form.total) || 0,
      courier_name: form.courier_name.trim() || null,
      tracking_number: form.tracking_number.trim() || null,
      status: form.status,
      dispatch_date: form.dispatch_date || null,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
      delivered_at: form.status === 'delivered' ? new Date().toISOString() : null,
    };
    const { error: err } = editing
      ? await supabase.from('orders').update(payload).eq('id', editing.id)
      : await supabase.from('orders').insert({ ...payload, order_no: `KK-ORD-${Date.now().toString().slice(-8)}` });
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setModalOpen(false);
    void fetchAll();
    setSaving(false);
  };

  const remove = async (o: Order) => {
    if (!window.confirm(`Delete order ${o.order_no}?`)) return;
    await supabase.from('orders').delete().eq('id', o.id);
    void fetchAll();
  };

  const setQuickStatus = async (o: Order, status: Order['status']) => {
    await supabase
      .from('orders')
      .update({ status, updated_at: new Date().toISOString(), delivered_at: status === 'delivered' ? new Date().toISOString() : null })
      .eq('id', o.id);
    void fetchAll();
  };

  const trackerLink = (o: Order): string | null => {
    if (!o.tracking_number) return null;
    const fn = o.courier_name ? COURIER_TRACKERS[o.courier_name] : undefined;
    return fn ? fn(o.tracking_number) : null;
  };

  const visible = filter === 'all' ? orders : orders.filter((o) => o.status === filter);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Order Tracking</h1>
          <p className="text-ink-soft text-sm mt-1">Dispatch status and courier tracking for online orders.</p>
        </div>
        <button onClick={openNew} className="btn-primary"><Plus className="w-4 h-4" /> Add order</button>
      </div>

      <div className="flex gap-2 mt-5 overflow-x-auto pb-1">
        {(['all', ...STATUSES] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`badge capitalize shrink-0 border transition-colors ${filter === s ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10 hover:border-brand/40'}`}
          >
            {s === 'in_transit' ? 'in transit' : s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Loading orders…</p>
      ) : visible.length === 0 ? (
        <div className="card mt-4">
          <EmptyState icon={<Truck className="w-6 h-6" />} title="No orders here" hint="Online sales from the POS tab appear here automatically." />
        </div>
      ) : (
        <div className="space-y-3 mt-4">
          {visible.map((o) => {
            const link = trackerLink(o);
            return (
              <div key={o.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-ink">{o.order_no}</p>
                      <span className={`badge ${statusStyle[o.status]}`}>{o.status.replace('_', ' ')}</span>
                    </div>
                    <p className="text-sm text-ink-soft mt-1">
                      {o.customer_name} · {formatDate(o.created_at)} · {formatCurrency(o.total)}
                    </p>
                    {o.items_summary && <p className="text-xs text-ink-faint mt-0.5 truncate max-w-md">{o.items_summary}</p>}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button onClick={() => openEdit(o)} className="p-2 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => void remove(o)} className="p-2 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {(o.courier_name || o.tracking_number) && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm bg-cream rounded-lg px-3 py-2">
                    <span className="flex items-center gap-1.5 text-ink-soft">
                      <Truck className="w-4 h-4 text-brand" />
                      {o.courier_name ?? 'Courier'} · {o.tracking_number}
                    </span>
                    {link && (
                      <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
                        Track <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {o.dispatch_date && <span className="text-xs text-ink-faint">Dispatched {formatDate(o.dispatch_date)}</span>}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {STATUSES.filter((s) => s !== 'cancelled').map((s) => (
                    <button
                      key={s}
                      onClick={() => void setQuickStatus(o, s)}
                      className={`badge capitalize border transition-colors ${o.status === s ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10 hover:border-brand/40'}`}
                    >
                      {s === 'delivered' && <PackageCheck className="w-3 h-3" />}
                      {s === 'in_transit' ? 'in transit' : s.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <Modal title={editing ? `Edit ${editing.order_no}` : 'Add order'} onClose={() => setModalOpen(false)}>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Existing customer</label>
                <select className="input" value={form.customer_id} onChange={(e) => onCustomerPick(e.target.value)}>
                  <option value="">— New customer —</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Customer name *</label>
                <input className="input" required value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Order total (₹)</label>
                <input className="input" type="number" min="0" step="0.01" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Items summary</label>
                <input className="input" value={form.items_summary} onChange={(e) => setForm({ ...form, items_summary: e.target.value })} placeholder="e.g. Chilli Powder 250g × 2" />
              </div>
              <div>
                <label className="label">Courier</label>
                <input className="input" list="couriers" value={form.courier_name} onChange={(e) => setForm({ ...form, courier_name: e.target.value })} placeholder="Delhivery, DTDC…" />
                <datalist id="couriers">
                  {Object.keys(COURIER_TRACKERS).map((c) => <option key={c} value={c} />)}
                </datalist>
              </div>
              <div>
                <label className="label">Tracking number</label>
                <input className="input" value={form.tracking_number} onChange={(e) => setForm({ ...form, tracking_number: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Order['status'] })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Dispatch date</label>
                <input className="input" type="date" value={form.dispatch_date} onChange={(e) => setForm({ ...form, dispatch_date: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Notes</label>
                <textarea className="input min-h-[60px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add order'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
