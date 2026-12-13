import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Handshake, Pencil, Trash2, TruckIcon, Upload, Factory, BadgeCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useDebounced, formatCurrency, formatDate } from '@/lib/utils';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import CsvImport from '@/components/CsvImport';
import { useLiveSync } from '@/hooks/useLiveSync';
import type { CsvField } from '@/lib/csv';
import type { Product, RawImport, Vendor } from '@/lib/types';

interface VendorPriceQuote {
  id: string;
  vendor_id: string | null;
  vendor_name: string | null;
  material_name: string;
  unit: string;
  unit_price: number;
  location: string | null;
  quoted_on: string | null;
}

interface ManufacturingBatch {
  id: string;
  product_name: string;
  quantity: number;
  unit: string;
  materials_summary: string | null;
  status: 'planned' | 'in_progress' | 'completed';
  started_on: string | null;
  expected_date: string | null;
  notes: string | null;
}

const UNITS = ['kg', 'g', 'litre', 'ml', 'bag', 'piece'];

const emptyVendor = { name: '', contact_person: '', phone: '', email: '', address: '', category: '', notes: '', is_active: true };
const emptyImport = { vendor_id: '', material_name: '', quantity: '', unit: 'kg', unit_cost: '', bill_reference: '', import_date: new Date().toISOString().slice(0, 10), notes: '' };

const emptyQuote = { vendor_id: '', material_name: '', unit: 'kg', unit_price: '', location: '', quoted_on: new Date().toISOString().slice(0, 10), notes: '' };
const emptyBatch = { product_name: '', quantity: '', unit: 'kg', materials_summary: '', status: 'planned' as ManufacturingBatch['status'], started_on: '', expected_date: '', notes: '' };

const vendorFields: CsvField[] = [
  { key: 'name', label: 'Vendor name', aliases: ['name', 'vendor', 'vendor name', 'supplier', 'supplier name'] },
  { key: 'contact_person', label: 'Contact person', aliases: ['contact person', 'contact', 'person'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'phone number'] },
  { key: 'email', label: 'Email', aliases: ['email', 'e-mail'] },
  { key: 'address', label: 'Address', aliases: ['address'] },
  { key: 'category', label: 'Category', aliases: ['category', 'type', 'supplies'] },
  { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks'] },
];

const importFields: CsvField[] = [
  { key: 'vendor', label: 'Vendor name', aliases: ['vendor', 'vendor name', 'supplier'] },
  { key: 'material_name', label: 'Material name', aliases: ['material', 'material name', 'item', 'raw material'] },
  { key: 'quantity', label: 'Quantity', aliases: ['quantity', 'qty'] },
  { key: 'unit', label: 'Unit', aliases: ['unit', 'units'] },
  { key: 'unit_cost', label: 'Unit cost', aliases: ['unit cost', 'rate', 'price', 'cost per unit'] },
  { key: 'bill_reference', label: 'Bill reference', aliases: ['bill reference', 'bill no', 'invoice no', 'reference', 'ref'] },
  { key: 'import_date', label: 'Date', aliases: ['date', 'import date', 'purchase date'] },
];

const quoteFields: CsvField[] = [
  { key: 'vendor', label: 'Vendor name', aliases: ['vendor', 'vendor name', 'supplier'] },
  { key: 'material_name', label: 'Material name', aliases: ['material', 'material name', 'item'] },
  { key: 'unit_price', label: 'Unit price', aliases: ['unit price', 'price', 'rate', 'cost'] },
  { key: 'unit', label: 'Unit', aliases: ['unit'] },
  { key: 'location', label: 'Location', aliases: ['location', 'market', 'city', 'place'] },
  { key: 'quoted_on', label: 'Quoted on', aliases: ['quoted on', 'date', 'quote date'] },
];

export default function Sourcing() {
  const { user } = useAuth();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [imports, setImports] = useState<RawImport[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const q = useDebounced(search);

  const [vendorModal, setVendorModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vForm, setVForm] = useState(emptyVendor);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [importModal, setImportModal] = useState(false);
  const [editingImport, setEditingImport] = useState<RawImport | null>(null);
  const [iForm, setIForm] = useState(emptyImport);
  const [csvOpen, setCsvOpen] = useState(false);
  const [tab, setTab] = useState<'vendors' | 'imports' | 'prices' | 'manufacturing'>('vendors');
  const [quotes, setQuotes] = useState<VendorPriceQuote[]>([]);
  const [batches, setBatches] = useState<ManufacturingBatch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [quoteModal, setQuoteModal] = useState(false);
  const [editingQuote, setEditingQuote] = useState<VendorPriceQuote | null>(null);
  const [qForm, setQForm] = useState(emptyQuote);
  const [batchModal, setBatchModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState<ManufacturingBatch | null>(null);
  const [bForm, setBForm] = useState(emptyBatch);

  const fetchAll = async () => {
    setLoading(true);
    const [venRes, impRes, qRes, bRes, pRes] = await Promise.all([
      supabase.from('vendors').select('*').order('name'),
      supabase.from('raw_imports').select('*').order('import_date', { ascending: false }),
      supabase.from('vendor_price_quotes').select('*').order('quoted_on', { ascending: false }),
      supabase.from('manufacturing_batches').select('*').order('created_at', { ascending: false }),
      supabase.from('products').select('id, name, stock, unit').eq('is_active', true).order('name'),
    ]);
    setVendors((venRes.data ?? []) as Vendor[]);
    setImports((impRes.data ?? []) as RawImport[]);
    setQuotes((qRes.data ?? []) as VendorPriceQuote[]);
    setBatches((bRes.data ?? []) as ManufacturingBatch[]);
    setProducts((pRes.data ?? []) as Product[]);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, []);
  useLiveSync(['vendors', 'raw_imports', 'vendor_price_quotes', 'manufacturing_batches', 'products'], () => void fetchAll());

  const saveVendor = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      name: vForm.name.trim(),
      contact_person: vForm.contact_person.trim() || null,
      phone: vForm.phone.trim() || null,
      email: vForm.email.trim() || null,
      address: vForm.address.trim() || null,
      category: vForm.category.trim() || null,
      notes: vForm.notes.trim() || null,
      is_active: vForm.is_active,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editingVendor
      ? await supabase.from('vendors').update(payload).eq('id', editingVendor.id)
      : await supabase.from('vendors').insert(payload);
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setVendorModal(false);
    void fetchAll();
    setSaving(false);
  };

  const removeVendor = async (v: Vendor) => {
    if (!window.confirm(`Delete vendor "${v.name}"? Past import records keep the vendor name but lose the link.`)) return;
    await supabase.from('vendors').delete().eq('id', v.id);
    void fetchAll();
  };

  const saveImport = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const vendor = vendors.find((v) => v.id === iForm.vendor_id);
    const qty = Number(iForm.quantity) || 0;
    const unitCost = Number(iForm.unit_cost) || 0;
    const payload = {
      vendor_id: iForm.vendor_id || null,
      vendor_name: vendor?.name ?? null,
      material_name: iForm.material_name.trim(),
      quantity: qty,
      unit: iForm.unit,
      unit_cost: unitCost,
      total_cost: qty * unitCost,
      bill_reference: iForm.bill_reference.trim() || null,
      import_date: iForm.import_date || new Date().toISOString().slice(0, 10),
      notes: iForm.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editingImport
      ? await supabase.from('raw_imports').update(payload).eq('id', editingImport.id)
      : await supabase.from('raw_imports').insert({ ...payload, created_by: user?.id });
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    if (!editingImport) {
      await supabase.from('transactions').insert({
        type: 'expense',
        category: 'raw materials',
        amount: payload.total_cost,
        description: `${payload.material_name} × ${qty} ${payload.unit} · ${vendor?.name ?? 'Unknown vendor'}`,
        reference: iForm.bill_reference.trim() || null,
        transaction_date: payload.import_date,
        created_by: user?.id,
      });
    }
    setImportModal(false);
    void fetchAll();
    setSaving(false);
  };

  const removeImport = async (r: RawImport) => {
    if (!window.confirm(`Delete import record for "${r.material_name}"? The matching expense entry in Accounts stays — remove it there if needed.`)) return;
    await supabase.from('raw_imports').delete().eq('id', r.id);
    void fetchAll();
  };

  const filteredVendors = vendors.filter((v) => v.name.toLowerCase().includes(q.toLowerCase()));
  const filteredImports = imports.filter((r) => r.material_name.toLowerCase().includes(q.toLowerCase()));

  const saveQuote = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const vendor = vendors.find((v) => v.id === qForm.vendor_id);
    const payload = {
      vendor_id: qForm.vendor_id || null,
      vendor_name: vendor?.name ?? null,
      material_name: qForm.material_name.trim(),
      unit: qForm.unit,
      unit_price: Number(qForm.unit_price) || 0,
      location: qForm.location.trim() || null,
      quoted_on: qForm.quoted_on || null,
      notes: qForm.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editingQuote
      ? await supabase.from('vendor_price_quotes').update(payload).eq('id', editingQuote.id)
      : await supabase.from('vendor_price_quotes').insert(payload);
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setQuoteModal(false);
    void fetchAll();
    setSaving(false);
  };

  const removeQuote = async (qt: VendorPriceQuote) => {
    if (!window.confirm(`Delete this price entry for "${qt.material_name}" from ${qt.vendor_name ?? 'unknown vendor'}?`)) return;
    await supabase.from('vendor_price_quotes').delete().eq('id', qt.id);
    void fetchAll();
  };

  const saveBatch = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      product_name: bForm.product_name.trim(),
      quantity: Number(bForm.quantity) || 0,
      unit: bForm.unit,
      materials_summary: bForm.materials_summary.trim() || null,
      status: bForm.status,
      started_on: bForm.started_on || null,
      expected_date: bForm.expected_date || null,
      notes: bForm.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editingBatch
      ? await supabase.from('manufacturing_batches').update(payload).eq('id', editingBatch.id)
      : await supabase.from('manufacturing_batches').insert({ ...payload, created_by: user?.id });
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setBatchModal(false);
    void fetchAll();
    setSaving(false);
  };

  const removeBatch = async (b: ManufacturingBatch) => {
    if (!window.confirm(`Delete the "${b.product_name}" batch?`)) return;
    await supabase.from('manufacturing_batches').delete().eq('id', b.id);
    void fetchAll();
  };

  const advanceBatch = async (b: ManufacturingBatch) => {
    const next = b.status === 'planned' ? 'in_progress' : 'completed';
    await supabase.from('manufacturing_batches').update({ status: next, updated_at: new Date().toISOString() }).eq('id', b.id);
    void fetchAll();
  };

  // Best price per material + which materials are running low in Products.
  const bestByMaterial = (() => {
    const map = new Map<string, VendorPriceQuote[]>();
    for (const qt of quotes) {
      const key = qt.material_name.trim().toLowerCase();
      map.set(key, [...(map.get(key) ?? []), qt]);
    }
    return Array.from(map.entries())
      .map(([key, list]) => ({
        key,
        material: list[0].material_name,
        unit: list[0].unit,
        best: list.reduce((a, b) => (Number(b.unit_price) < Number(a.unit_price) ? b : a)),
        worst: list.reduce((a, b) => (Number(b.unit_price) > Number(a.unit_price) ? b : a)),
        options: list.length,
      }))
      .sort((a, b) => a.material.localeCompare(b.material));
  })();

  const lowStockNeeds = products.filter((p) => Number(p.stock) <= 10);
  const recommendations = lowStockNeeds.map((p) => {
    const match = bestByMaterial.find((b) => p.name.toLowerCase().includes(b.key) || b.key.includes(p.name.toLowerCase()));
    return { product: p, match };
  });

  const importVendors = async (rows: Record<string, string>[]): Promise<{ count: number; error?: string }> => {
    const payload = rows
      .filter((r) => (r.name ?? '').trim() !== '')
      .map((r) => ({
        name: r.name.trim(),
        contact_person: r.contact_person?.trim() || null,
        phone: r.phone?.trim() || null,
        email: r.email?.trim() || null,
        address: r.address?.trim() || null,
        category: r.category?.trim() || null,
        notes: r.notes?.trim() || null,
        is_active: true,
      }));
    if (payload.length === 0) return { count: 0, error: 'No usable rows — each row needs at least a vendor name.' };
    const { error: err } = await supabase.from('vendors').insert(payload);
    if (err) return { count: 0, error: err.message };
    void fetchAll();
    return { count: payload.length };
  };

  const importRawImports = async (rows: Record<string, string>[]): Promise<{ count: number; error?: string }> => {
    const payload = rows
      .filter((r) => (r.material_name ?? '').trim() !== '' && (Number(r.quantity) || 0) > 0)
      .map((r) => {
        const vendor = vendors.find((v) => v.name.toLowerCase() === (r.vendor ?? '').trim().toLowerCase());
        const qty = Number(r.quantity) || 0;
        const unitCost = Number(r.unit_cost) || 0;
        return {
          vendor_id: vendor?.id ?? null,
          vendor_name: vendor?.name ?? (r.vendor?.trim() || null),
          material_name: r.material_name.trim(),
          quantity: qty,
          unit: r.unit?.trim() || 'kg',
          unit_cost: unitCost,
          total_cost: qty * unitCost,
          bill_reference: r.bill_reference?.trim() || null,
          import_date: r.import_date?.trim() || new Date().toISOString().slice(0, 10),
          notes: null as string | null,
          created_by: user?.id ?? null,
        };
      });
    if (payload.length === 0) return { count: 0, error: 'No usable rows — each row needs a material name and a quantity.' };
    const { error: err } = await supabase.from('raw_imports').insert(payload);
    if (err) return { count: 0, error: err.message };
    const total = payload.reduce((s, r) => s + r.total_cost, 0);
    await supabase.from('transactions').insert({
      type: 'expense',
      category: 'raw materials',
      amount: total,
      description: `CSV import — ${payload.length} material purchase${payload.length === 1 ? '' : 's'}`,
      transaction_date: new Date().toISOString().slice(0, 10),
      created_by: user?.id ?? null,
    });
    void fetchAll();
    return { count: payload.length };
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Sourcing &amp; Manufacturing</h1>
          <p className="text-ink-soft text-sm mt-1">Vendors, prices, purchases and what's being made.</p>
        </div>
        {tab === 'prices' ? (
          <div className="flex gap-2">
            <button onClick={() => { setEditingQuote(null); setQForm(emptyQuote); setError(null); setQuoteModal(true); }} className="btn-primary">
              <Plus className="w-4 h-4" /> Record price
            </button>
          </div>
        ) : tab === 'manufacturing' ? (
        <div className="flex gap-2">
          <button onClick={() => { setEditingBatch(null); setBForm(emptyBatch); setError(null); setBatchModal(true); }} className="btn-primary">
            <Plus className="w-4 h-4" /> Start batch
          </button>
        </div>
      ) : tab === 'vendors' ? (
          <div className="flex gap-2">
            <button onClick={() => setCsvOpen(true)} className="btn-secondary">
              <Upload className="w-4 h-4" /> Import CSV
            </button>
            <button onClick={() => { setEditingVendor(null); setVForm(emptyVendor); setError(null); setVendorModal(true); }} className="btn-primary">
              <Plus className="w-4 h-4" /> Add vendor
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button onClick={() => setCsvOpen(true)} className="btn-secondary">
              <Upload className="w-4 h-4" /> Import CSV
            </button>
            <button onClick={() => { setEditingImport(null); setIForm({ ...emptyImport, vendor_id: vendors[0]?.id ?? '' }); setError(null); setImportModal(true); }} className="btn-primary">
              <Plus className="w-4 h-4" /> Record import
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mt-5">
        <button onClick={() => setTab('vendors')} className={`badge border px-4 py-2 transition-colors ${tab === 'vendors' ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10'}`}>
          Vendors ({vendors.length})
        </button>
        <button onClick={() => setTab('imports')} className={`badge border px-4 py-2 transition-colors ${tab === 'imports' ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10'}`}>
          Raw material imports ({imports.length})
        </button>
        <button onClick={() => setTab('prices')} className={`badge border px-4 py-2 transition-colors ${tab === 'prices' ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10'}`}>
          Price comparison
        </button>
        <button onClick={() => setTab('manufacturing')} className={`badge border px-4 py-2 transition-colors ${tab === 'manufacturing' ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-ink/10'}`}>
          Manufacturing ({batches.filter((b) => b.status !== 'completed').length} active)
        </button>
      </div>

      <div className="relative mt-4 max-w-sm">
        <input className="input" placeholder={tab === 'vendors' ? 'Search vendors…' : 'Search materials…'} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Loading…</p>
      ) : tab === 'vendors' ? (
        filteredVendors.length === 0 ? (
          <div className="card mt-4">
            <EmptyState icon={<Handshake className="w-6 h-6" />} title="No vendors yet" hint="Add the suppliers you buy chilli, turmeric and packaging from." />
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
            {filteredVendors.map((v) => (
              <div key={v.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink truncate">{v.name}</p>
                    <p className="text-xs text-ink-faint mt-0.5">{v.category ?? 'Supplier'}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button onClick={() => { setEditingVendor(v); setVForm({ name: v.name, contact_person: v.contact_person ?? '', phone: v.phone ?? '', email: v.email ?? '', address: v.address ?? '', category: v.category ?? '', notes: v.notes ?? '', is_active: v.is_active }); setVendorModal(true); }} className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => void removeVendor(v)} className="p-1.5 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 space-y-1 text-sm text-ink-soft">
                  {v.contact_person && <p>{v.contact_person}</p>}
                  {v.phone && <p>{v.phone}</p>}
                  {v.email && <p className="truncate">{v.email}</p>}
                </div>
                {!v.is_active && <span className="badge bg-ink/10 text-ink-soft mt-3">Inactive</span>}
              </div>
            ))}
          </div>
        )
      ) : tab === 'imports' ? (
        filteredImports.length === 0 ? (
          <div className="card mt-4">
            <EmptyState icon={<TruckIcon className="w-6 h-6" />} title="No imports recorded" hint="Record a raw material purchase — it lands in Accounts as an expense automatically." />
          </div>
        ) : (
        <div className="card mt-4 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10 bg-cream/50">
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Material</th>
                  <th className="px-4 py-3 font-semibold">Vendor</th>
                  <th className="px-4 py-3 font-semibold text-right">Qty</th>
                  <th className="px-4 py-3 font-semibold text-right">Unit cost</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {filteredImports.map((r) => (
                  <tr key={r.id} className="hover:bg-cream/40 transition-colors">
                    <td className="px-5 py-3.5 text-ink-soft">{formatDate(r.import_date)}</td>
                    <td className="px-4 py-3.5 font-medium text-ink">{r.material_name}</td>
                    <td className="px-4 py-3.5 text-ink-soft">{r.vendor_name ?? '—'}</td>
                    <td className="px-4 py-3.5 text-right text-ink">{Number(r.quantity)} {r.unit}</td>
                    <td className="px-4 py-3.5 text-right text-ink-soft">{formatCurrency(r.unit_cost)}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-ink">{formatCurrency(r.total_cost)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => { setEditingImport(r); setIForm({ vendor_id: r.vendor_id ?? '', material_name: r.material_name, quantity: String(r.quantity), unit: r.unit, unit_cost: String(r.unit_cost), bill_reference: r.bill_reference ?? '', import_date: r.import_date, notes: r.notes ?? '' }); setImportModal(true); }} className="p-2 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button onClick={() => void removeImport(r)} className="p-2 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )
      ) : tab === 'prices' ? (
        bestByMaterial.length === 0 ? (
          <div className="card mt-4">
            <EmptyState icon={<BadgeCheck className="w-6 h-6" />} title="No prices recorded yet" hint="Log what each vendor charges for the same material and the best source is highlighted here." />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="card p-5">
              <h3 className="font-display font-bold text-ink">Price comparison by material</h3>
              <p className="text-xs text-ink-faint mt-0.5 mb-3">Same material, different vendors and markets — cheapest highlighted.</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[680px]">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10">
                      <th className="py-2 font-semibold">Material</th>
                      <th className="py-2 font-semibold">Best vendor</th>
                      <th className="py-2 font-semibold">Where</th>
                      <th className="py-2 font-semibold text-right">Best price</th>
                      <th className="py-2 font-semibold text-right">Highest quoted</th>
                      <th className="py-2 font-semibold text-right">Saving</th>
                      <th className="py-2 font-semibold text-right">Quotes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {bestByMaterial.map((b) => (
                      <tr key={b.key}>
                        <td className="py-2.5 font-medium text-ink">{b.material}</td>
                        <td className="py-2.5">
                          <span className="badge bg-emerald-100 text-emerald-800">{b.best.vendor_name ?? 'Unknown'}</span>
                        </td>
                        <td className="py-2.5 text-ink-soft">{b.best.location ?? '—'}</td>
                        <td className="py-2.5 text-right font-bold text-emerald-700">{formatCurrency(b.best.unit_price)}/{b.unit}</td>
                        <td className="py-2.5 text-right text-ink-faint">{formatCurrency(b.worst.unit_price)}</td>
                        <td className="py-2.5 text-right font-semibold text-ink">{formatCurrency(Number(b.worst.unit_price) - Number(b.best.unit_price))}</td>
                        <td className="py-2.5 text-right text-ink-soft">{b.options}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="font-display font-bold text-ink flex items-center gap-2"><Factory className="w-5 h-5 text-brand" /> Sourcing recommendations</h3>
              <p className="text-xs text-ink-faint mt-0.5 mb-3">Products running low (10 or fewer in stock) and the vendor to buy from.</p>
              {recommendations.length === 0 ? (
                <p className="text-sm text-emerald-700">All products are comfortably stocked — nothing to source right now.</p>
              ) : (
                <ul className="divide-y divide-ink/5">
                  {recommendations.map(({ product, match }) => (
                    <li key={product.id} className="py-3">
                      <p className="font-medium text-ink">{product.name} <span className="text-xs text-brand font-semibold">· {Number(product.stock)} {product.unit} left</span></p>
                      {match ? (
                        <p className="text-xs text-ink-soft mt-0.5">
                          Buy <span className="font-semibold">{match.material}</span> from <span className="font-semibold text-emerald-700">{match.best.vendor_name ?? 'Unknown'}</span>
                          {match.best.location ? ` (${match.best.location})` : ''} at {formatCurrency(match.best.unit_price)}/{match.unit}
                        </p>
                      ) : (
                        <p className="text-xs text-ink-faint mt-0.5">No price quotes for a matching material yet — record prices above.</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )
      ) : tab === 'manufacturing' ? (
        batches.length === 0 ? (
          <div className="card mt-4">
            <EmptyState icon={<Factory className="w-6 h-6" />} title="No batches yet" hint="Start a batch when you begin grinding or blending a product." />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="grid sm:grid-cols-3 gap-3">
              {(['planned', 'in_progress', 'completed'] as const).map((st) => (
                <div key={st} className="card p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{st.replace('_', ' ')}</p>
                  <p className="font-display text-xl font-bold text-ink mt-1">{batches.filter((b) => b.status === st).length}</p>
                </div>
              ))}
            </div>
            {batches.map((b) => (
              <div key={b.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{b.product_name} <span className="text-ink-soft font-normal">· {Number(b.quantity)} {b.unit}</span></p>
                    {b.materials_summary && <p className="text-xs text-ink-soft mt-0.5">{b.materials_summary}</p>}
                    <p className="text-xs text-ink-faint mt-1">
                      {b.started_on ? `Started ${formatDate(b.started_on)}` : 'Not started'}
                      {b.expected_date ? ` · expected ${formatDate(b.expected_date)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`badge ${b.status === 'planned' ? 'bg-blue-100 text-blue-800' : b.status === 'in_progress' ? 'bg-gold-pale text-gold-dark' : 'bg-emerald-100 text-emerald-800'}`}>
                      {b.status.replace('_', ' ')}
                    </span>
                    {b.status !== 'completed' && (
                      <button onClick={() => void advanceBatch(b)} className="btn-secondary text-xs px-3 py-1.5">
                        {b.status === 'planned' ? 'Begin' : 'Mark finished'}
                      </button>
                    )}
                    <button onClick={() => { setEditingBatch(b); setBForm({ product_name: b.product_name, quantity: String(b.quantity), unit: b.unit, materials_summary: b.materials_summary ?? '', status: b.status, started_on: b.started_on ?? '', expected_date: b.expected_date ?? '', notes: b.notes ?? '' }); setBatchModal(true); }} className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => void removeBatch(b)} className="p-1.5 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="card mt-4">
          <EmptyState icon={<Handshake className="w-6 h-6" />} title="Nothing here yet" />
        </div>
      )}

      {vendorModal && (
        <Modal title={editingVendor ? 'Edit vendor' : 'Add vendor'} onClose={() => setVendorModal(false)}>
          <form onSubmit={saveVendor} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Vendor name *</label>
                <input className="input" required value={vForm.name} onChange={(e) => setVForm({ ...vForm, name: e.target.value })} />
              </div>
              <div>
                <label className="label">Contact person</label>
                <input className="input" value={vForm.contact_person} onChange={(e) => setVForm({ ...vForm, contact_person: e.target.value })} />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" value={vForm.phone} onChange={(e) => setVForm({ ...vForm, phone: e.target.value })} />
              </div>
              <div>
                <label className="label">Email</label>
                <input className="input" type="email" value={vForm.email} onChange={(e) => setVForm({ ...vForm, email: e.target.value })} />
              </div>
              <div>
                <label className="label">Category</label>
                <input className="input" value={vForm.category} onChange={(e) => setVForm({ ...vForm, category: e.target.value })} placeholder="Chilli, packaging…" />
              </div>
              <div className="col-span-2">
                <label className="label">Address</label>
                <input className="input" value={vForm.address} onChange={(e) => setVForm({ ...vForm, address: e.target.value })} />
              </div>
              <div className="col-span-2 flex items-center">
                <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                  <input type="checkbox" checked={vForm.is_active} onChange={(e) => setVForm({ ...vForm, is_active: e.target.checked })} className="w-4 h-4 accent-[#8C271C]" />
                  Active supplier
                </label>
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVendorModal(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editingVendor ? 'Save changes' : 'Add vendor'}</button>
            </div>
          </form>
        </Modal>
      )}

      {importModal && (
        <Modal title={editingImport ? 'Edit import' : 'Record raw material import'} onClose={() => setImportModal(false)}>
          <form onSubmit={saveImport} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Vendor</label>
                <select className="input" value={iForm.vendor_id} onChange={(e) => setIForm({ ...iForm, vendor_id: e.target.value })}>
                  <option value="">— Unknown —</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="label">Material name *</label>
                <input className="input" required value={iForm.material_name} onChange={(e) => setIForm({ ...iForm, material_name: e.target.value })} placeholder="e.g. Dried Byadgi chilli" />
              </div>
              <div>
                <label className="label">Quantity *</label>
                <input className="input" type="number" min="0" step="0.001" required value={iForm.quantity} onChange={(e) => setIForm({ ...iForm, quantity: e.target.value })} />
              </div>
              <div>
                <label className="label">Unit</label>
                <select className="input" value={iForm.unit} onChange={(e) => setIForm({ ...iForm, unit: e.target.value })}>
                  {UNITS.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Unit cost (₹) *</label>
                <input className="input" type="number" min="0" step="0.01" required value={iForm.unit_cost} onChange={(e) => setIForm({ ...iForm, unit_cost: e.target.value })} />
              </div>
              <div>
                <label className="label">Bill reference</label>
                <input className="input" value={iForm.bill_reference} onChange={(e) => setIForm({ ...iForm, bill_reference: e.target.value })} />
              </div>
              <div>
                <label className="label">Import date</label>
                <input className="input" type="date" value={iForm.import_date} onChange={(e) => setIForm({ ...iForm, import_date: e.target.value })} />
              </div>
              <div className="col-span-2 text-sm bg-cream rounded-lg px-4 py-3 flex justify-between font-semibold text-ink">
                <span>Total cost</span>
                <span>{formatCurrency((Number(iForm.quantity) || 0) * (Number(iForm.unit_cost) || 0))}</span>
              </div>
              <div className="col-span-2">
                <label className="label">Notes</label>
                <textarea className="input min-h-[60px]" value={iForm.notes} onChange={(e) => setIForm({ ...iForm, notes: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setImportModal(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editingImport ? 'Save changes' : 'Record import'}</button>
            </div>
          </form>
        </Modal>
      )}

      {quoteModal && (
        <Modal title={editingQuote ? 'Edit price entry' : 'Record vendor price'} onClose={() => setQuoteModal(false)}>
          <form onSubmit={saveQuote} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Vendor</label>
                <select className="input" value={qForm.vendor_id} onChange={(e) => setQForm({ ...qForm, vendor_id: e.target.value })}>
                  <option value="">— Not listed —</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="label">Material name *</label>
                <input className="input" required value={qForm.material_name} onChange={(e) => setQForm({ ...qForm, material_name: e.target.value })} placeholder="e.g. Dried Byadgi chilli" />
              </div>
              <div>
                <label className="label">Unit price (₹) *</label>
                <input className="input" type="number" min="0" step="0.01" required value={qForm.unit_price} onChange={(e) => setQForm({ ...qForm, unit_price: e.target.value })} />
              </div>
              <div>
                <label className="label">Unit</label>
                <select className="input" value={qForm.unit} onChange={(e) => setQForm({ ...qForm, unit: e.target.value })}>
                  {UNITS.filter((u) => !u.includes('g') || u === 'kg').map((u) => <option key={u}>{u}</option>) || <option>kg</option>}
                </select>
              </div>
              <div>
                <label className="label">Location / market</label>
                <input className="input" value={qForm.location} onChange={(e) => setQForm({ ...qForm, location: e.target.value })} placeholder="e.g. Bangalore APMC" />
              </div>
              <div>
                <label className="label">Quoted on</label>
                <input className="input" type="date" value={qForm.quoted_on} onChange={(e) => setQForm({ ...qForm, quoted_on: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setQuoteModal(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save price'}</button>
            </div>
          </form>
        </Modal>
      )}

      {batchModal && (
        <Modal title={editingBatch ? 'Edit batch' : 'Start manufacturing batch'} onClose={() => setBatchModal(false)}>
          <form onSubmit={saveBatch} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Product being made *</label>
                <input className="input" required value={bForm.product_name} onChange={(e) => setBForm({ ...bForm, product_name: e.target.value })} placeholder="e.g. Garam Masala" />
              </div>
              <div>
                <label className="label">Quantity *</label>
                <input className="input" type="number" min="0" step="0.001" required value={bForm.quantity} onChange={(e) => setBForm({ ...bForm, quantity: e.target.value })} />
              </div>
              <div>
                <label className="label">Unit</label>
                <select className="input" value={bForm.unit} onChange={(e) => setBForm({ ...bForm, unit: e.target.value })}>
                  {UNITS.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="label">Raw materials used</label>
                <textarea className="input min-h-[60px]" value={bForm.materials_summary} onChange={(e) => setBForm({ ...bForm, materials_summary: e.target.value })} placeholder="e.g. 5kg chilli, 2kg coriander, 1kg cumin" />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={bForm.status} onChange={(e) => setBForm({ ...bForm, status: e.target.value as ManufacturingBatch['status'] })}>
                  <option value="planned">Planned</option>
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="label">Expected finish</label>
                <input className="input" type="date" value={bForm.expected_date} onChange={(e) => setBForm({ ...bForm, expected_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Started on</label>
                <input className="input" type="date" value={bForm.started_on} onChange={(e) => setBForm({ ...bForm, started_on: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBatchModal(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editingBatch ? 'Save changes' : 'Start batch'}</button>
            </div>
          </form>
        </Modal>
      )}

      {csvOpen && (
        <CsvImport
          title={tab === 'vendors' ? 'Import vendors' : 'Import raw material purchases'}
          fields={tab === 'vendors' ? vendorFields : importFields}
          onImport={tab === 'vendors' ? importVendors : importRawImports}
          onClose={() => setCsvOpen(false)}
          onDone={() => setCsvOpen(false)}
        />
      )}
    </div>
  );
}
