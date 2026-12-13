import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Search, Users, Pencil, Trash2, Phone, Mail, Upload, Download } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useDebounced } from '@/lib/utils';
import { exportXlsx } from '@/lib/excel';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import CsvImport from '@/components/CsvImport';
import { useLiveSync } from '@/hooks/useLiveSync';
import type { CsvField } from '@/lib/csv';
import type { Customer } from '@/lib/types';

const emptyForm = { name: '', phone: '', email: '', address: '', city: '', state: '', pincode: '', notes: '' };

const customerFields: CsvField[] = [
  { key: 'name', label: 'Name', aliases: ['name', 'customer', 'customer name', 'full name'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'phone number', 'contact'] },
  { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'mail'] },
  { key: 'address', label: 'Address', aliases: ['address', 'street'] },
  { key: 'city', label: 'City', aliases: ['city', 'town'] },
  { key: 'state', label: 'State', aliases: ['state', 'province'] },
  { key: 'pincode', label: 'Pincode', aliases: ['pincode', 'pin code', 'zip', 'zipcode', 'postal code'] },
  { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks', 'comments'] },
];

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);

  useEffect(() => {
    void fetchCustomers();
  }, [q]);
  useLiveSync(['customers'], () => void fetchCustomers());

  const fetchCustomers = async () => {
    setLoading(true);
    let query = supabase.from('customers').select('*').order('name');
    if (q.trim()) query = query.or(`name.ilike.%${q.trim()}%,phone.ilike.%${q.trim()}%`);
    const { data } = await query;
    setCustomers((data ?? []) as Customer[]);
    setLoading(false);
  };

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      name: c.name, phone: c.phone ?? '', email: c.email ?? '', address: c.address ?? '',
      city: c.city ?? '', state: c.state ?? '', pincode: c.pincode ?? '', notes: c.notes ?? '',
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
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      city: form.city.trim() || null,
      state: form.state.trim() || null,
      pincode: form.pincode.trim() || null,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editing
      ? await supabase.from('customers').update(payload).eq('id', editing.id)
      : await supabase.from('customers').insert(payload);
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setModalOpen(false);
    void fetchCustomers();
    setSaving(false);
  };

  const remove = async (c: Customer) => {
    if (!window.confirm(`Delete customer "${c.name}"? Their past bills will keep the name but lose the link.`)) return;
    await supabase.from('customers').delete().eq('id', c.id);
    void fetchCustomers();
  };

  const importCustomers = async (rows: Record<string, string>[]): Promise<{ count: number; error?: string }> => {
    const payload = rows
      .filter((r) => (r.name ?? '').trim() !== '')
      .map((r) => ({
        name: r.name.trim(),
        phone: r.phone?.trim() || null,
        email: r.email?.trim() || null,
        address: r.address?.trim() || null,
        city: r.city?.trim() || null,
        state: r.state?.trim() || null,
        pincode: r.pincode?.trim() || null,
        notes: r.notes?.trim() || null,
      }));
    if (payload.length === 0) return { count: 0, error: 'No usable rows — each row needs at least a name.' };
    const { error: err } = await supabase.from('customers').insert(payload);
    if (err) return { count: 0, error: err.message };
    void fetchCustomers();
    return { count: payload.length };
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Customers</h1>
          <p className="text-ink-soft text-sm mt-1">Everyone who buys from Kashyap's Kairuchi.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportXlsx(
                'Customers',
                'customers.xlsx',
                customers.map((c) => ({
                  Name: c.name,
                  Phone: c.phone ?? '',
                  Email: c.email ?? '',
                  Address: c.address ?? '',
                  City: c.city ?? '',
                  State: c.state ?? '',
                  Pincode: c.pincode ?? '',
                  Notes: c.notes ?? '',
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
          <button onClick={openNew} className="btn-primary">
            <Plus className="w-4 h-4" /> Add customer
          </button>
        </div>
      </div>

      <div className="relative mt-5 max-w-sm">
        <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
        <input className="input pl-9" placeholder="Search name or phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Loading customers…</p>
      ) : customers.length === 0 ? (
        <div className="card mt-4">
          <EmptyState icon={<Users className="w-6 h-6" />} title="No customers found" hint="Add a customer or search for a different name." />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
          {customers.map((c) => (
            <div key={c.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink truncate">{c.name}</p>
                  <p className="text-xs text-ink-faint mt-0.5">{[c.city, c.state].filter(Boolean).join(', ') || '—'}</p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => openEdit(c)} className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={() => void remove(c)} className="p-1.5 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 text-sm text-ink-soft">
                {c.phone && (
                  <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-brand shrink-0" />{c.phone}</p>
                )}
                {c.email && (
                  <p className="flex items-center gap-2 truncate"><Mail className="w-3.5 h-3.5 text-brand shrink-0" />{c.email}</p>
                )}
                {!c.phone && !c.email && <p className="text-xs text-ink-faint">No contact details saved</p>}
              </div>
              {c.pincode && <p className="mt-2 text-xs text-ink-faint">PIN {c.pincode}</p>}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <Modal title={editing ? 'Edit customer' : 'Add customer'} onClose={() => setModalOpen(false)}>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Name *</label>
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label className="label">Email</label>
                <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Address</label>
                <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div>
                <label className="label">City</label>
                <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div>
                <label className="label">State</label>
                <input className="input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              </div>
              <div>
                <label className="label">Pincode</label>
                <input className="input" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Notes</label>
              <textarea className="input min-h-[72px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Preferences, delivery notes…" />
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add customer'}</button>
            </div>
          </form>
        </Modal>
      )}

      {csvOpen && (
        <CsvImport
          title="Import customers"
          fields={customerFields}
          onImport={importCustomers}
          onClose={() => setCsvOpen(false)}
          onDone={() => setCsvOpen(false)}
        />
      )}
    </div>
  );
}
