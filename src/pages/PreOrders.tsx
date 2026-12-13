import { useEffect, useState, type FormEvent } from 'react';
import { Plus, ClipboardList, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatDate, logActivity } from '@/lib/utils';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import { useLiveSync } from '@/hooks/useLiveSync';
import type { Customer, PreOrder } from '@/lib/types';

const STATUSES: PreOrder['status'][] = ['pending', 'confirmed', 'ready', 'fulfilled', 'cancelled'];

const statusStyle: Record<PreOrder['status'], string> = {
  pending: 'bg-gold-pale text-gold-dark',
  confirmed: 'bg-blue-100 text-blue-800',
  ready: 'bg-purple-100 text-purple-800',
  fulfilled: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-ink/10 text-ink-soft',
};

const emptyForm = { customer_id: '', customer_name: '', phone: '', item_description: '', quantity: '1', expected_date: '', status: 'pending' as PreOrder['status'], notes: '' };

export default function PreOrders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<PreOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PreOrder | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    const [poRes, custRes] = await Promise.all([
      supabase.from('pre_orders').select('*').order('created_at', { ascending: false }),
      supabase.from('customers').select('*').order('name'),
    ]);
    setOrders((poRes.data ?? []) as PreOrder[]);
    setCustomers((custRes.data ?? []) as Customer[]);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, []);
  useLiveSync(['pre_orders'], () => void fetchAll());

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (po: PreOrder) => {
    setEditing(po);
    setForm({
      customer_id: po.customer_id ?? '',
      customer_name: po.customer_name,
      phone: po.phone ?? '',
      item_description: po.item_description,
      quantity: String(po.quantity),
      expected_date: po.expected_date ?? '',
      status: po.status,
      notes: po.notes ?? '',
    });
    setError(null);
    setModalOpen(true);
  };

  const onCustomerPick = (id: string) => {
    setForm((f) => {
      if (!id) return { ...f, customer_id: '' };
      const c = customers.find((x) => x.id === id);
      return { ...f, customer_id: id, customer_name: c?.name ?? f.customer_name, phone: c?.phone ?? f.phone };
    });
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      customer_id: form.customer_id || null,
      customer_name: form.customer_name.trim(),
      phone: form.phone.trim() || null,
      item_description: form.item_description.trim(),
      quantity: Number(form.quantity) || 1,
      expected_date: form.expected_date || null,
      status: form.status,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editing
      ? await supabase.from('pre_orders').update(payload).eq('id', editing.id)
      : await supabase.from('pre_orders').insert({ ...payload, created_by: user?.id });
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    if (user) {
      logActivity('Pre-order saved', `${payload.customer_name} · ${payload.item_description} × ${payload.quantity}`, user.user_id, user.id);
    }
    setModalOpen(false);
    void fetchAll();
    setSaving(false);
  };

  const remove = async (po: PreOrder) => {
    if (!window.confirm(`Delete pre-order for "${po.customer_name}"?`)) return;
    await supabase.from('pre_orders').delete().eq('id', po.id);
    void fetchAll();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Pre-orders</h1>
          <p className="text-ink-soft text-sm mt-1">Custom or bulk orders booked ahead of stock.</p>
        </div>
        <button onClick={openNew} className="btn-primary"><Plus className="w-4 h-4" /> Book pre-order</button>
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Loading pre-orders…</p>
      ) : orders.length === 0 ? (
        <div className="card mt-4">
          <EmptyState icon={<ClipboardList className="w-6 h-6" />} title="No pre-orders yet" hint="Book one when a customer asks for an item ahead of time." />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
          {orders.map((po) => (
            <div key={po.id} className="card p-4 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink truncate">{po.customer_name}</p>
                  <p className="text-xs text-ink-faint">{po.phone ?? 'No phone'}</p>
                </div>
                <span className={`badge shrink-0 ${statusStyle[po.status]}`}>{po.status}</span>
              </div>
              <p className="mt-3 text-sm text-ink font-medium">{po.item_description} × {Number(po.quantity)}</p>
              <p className="text-xs text-ink-faint mt-1">Expected: {formatDate(po.expected_date)}</p>
              {po.notes && <p className="text-xs text-ink-soft mt-2 bg-cream rounded-md px-2.5 py-1.5">{po.notes}</p>}
              <div className="mt-auto pt-3 flex items-center justify-between">
                <select
                  className="text-xs rounded-md border border-ink/15 bg-white px-2 py-1.5 text-ink"
                  value={po.status}
                  onChange={async (e) => {
                    await supabase.from('pre_orders').update({ status: e.target.value, updated_at: new Date().toISOString() }).eq('id', po.id);
                    void fetchAll();
                  }}
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <div className="flex gap-1">
                  <button onClick={() => openEdit(po)} className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={() => void remove(po)} className="p-1.5 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <Modal title={editing ? 'Edit pre-order' : 'Book pre-order'} onClose={() => setModalOpen(false)}>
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
                <label className="label">Phone</label>
                <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Item description *</label>
                <input className="input" required value={form.item_description} onChange={(e) => setForm({ ...form, item_description: e.target.value })} placeholder="e.g. 2 kg Garam Masala, extra spicy" />
              </div>
              <div>
                <label className="label">Quantity</label>
                <input className="input" type="number" min="0.01" step="0.01" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
              </div>
              <div>
                <label className="label">Expected by</label>
                <input className="input" type="date" value={form.expected_date} onChange={(e) => setForm({ ...form, expected_date: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Status</label>
                <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as PreOrder['status'] })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="label">Notes</label>
                <textarea className="input min-h-[64px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editing ? 'Save changes' : 'Book pre-order'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
