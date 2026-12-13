import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Search, Package, Pencil, Trash2, AlertTriangle, Upload, ScanLine, Minus, PlusCircle, Download, Tags } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useDebounced, formatCurrency } from '@/lib/utils';
import { exportXlsx } from '@/lib/excel';
import { useAuth } from '@/context/AuthContext';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import CsvImport from '@/components/CsvImport';
import { useLiveSync } from '@/hooks/useLiveSync';
import type { CsvField } from '@/lib/csv';
import type { PageKey } from '@/components/Layout';
import type { Product } from '@/lib/types';

const UNITS = ['100g', '200g', '250g', '500g', '1kg'];
const DEFAULT_CATEGORIES = ['Ground Spices', 'Blended Masala', 'Whole Spices', 'Other'];

const emptyForm = {
  sku: '', name: '', category: 'Ground Spices', unit: '100g',
  price: '', cost_price: '', stock: '', low_stock_threshold: '10', is_active: true,
};

const productFields: CsvField[] = [
  { key: 'name', label: 'Product name', aliases: ['name', 'product', 'product name', 'item', 'title'] },
  { key: 'sku', label: 'SKU', aliases: ['sku', 'code', 'product code'] },
  { key: 'category', label: 'Category', aliases: ['category', 'type'] },
  { key: 'unit', label: 'Pack size / unit', aliases: ['unit', 'pack', 'pack size', 'size'] },
  { key: 'price', label: 'Selling price', aliases: ['price', 'selling price', 'mrp', 'rate'] },
  { key: 'cost_price', label: 'Cost price', aliases: ['cost price', 'cost', 'purchase price'] },
  { key: 'stock', label: 'Stock quantity', aliases: ['stock', 'quantity', 'qty', 'stock quantity'] },
  { key: 'low_stock_threshold', label: 'Low stock alert at', aliases: ['low stock alert at', 'threshold', 'low stock', 'reorder level'] },
];

export default function Inventory({ onNavigate }: { onNavigate?: (p: PageKey) => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [catModal, setCatModal] = useState(false);
  const [newCat, setNewCat] = useState('');
  const [catError, setCatError] = useState<string | null>(null);
  const { isSuperAdmin } = useAuth();

  useEffect(() => {
    void supabase.from('product_categories').select('name').order('name').then(({ data }) => {
      const names = (data ?? []).map((r: { name: string }) => r.name);
      if (names.length > 0) setCategories(names);
    });
  }, []);

  const addCategory = async (e: FormEvent) => {
    e.preventDefault();
    const name = newCat.trim();
    if (!name) return;
    setCatError(null);
    const { error: err } = await supabase.from('product_categories').insert({ name });
    if (err) {
      setCatError(err.code === '23505' ? 'That category already exists.' : err.message);
      return;
    }
    setCategories((cs) => (cs.includes(name) ? cs : [...cs, name].sort()));
    setNewCat('');
    setCatModal(false);
  };

  useEffect(() => {
    void fetchProducts();
  }, [q]);
  useLiveSync(['products', 'product_categories'], () => void fetchProducts());

  const fetchProducts = async () => {
    setLoading(true);
    let query = supabase.from('products').select('*').order('name');
    if (q.trim()) query = query.ilike('name', `%${q.trim()}%`);
    const { data } = await query;
    setProducts((data ?? []) as Product[]);
    setLoading(false);
  };

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      sku: p.sku ?? '', name: p.name, category: p.category, unit: p.unit,
      price: String(p.price), cost_price: String(p.cost_price), stock: String(p.stock),
      low_stock_threshold: String(p.low_stock_threshold), is_active: p.is_active,
    });
    setError(null);
    setModalOpen(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      sku: form.sku.trim() || null,
      name: form.name.trim(),
      category: form.category,
      unit: form.unit,
      price: Number(form.price) || 0,
      cost_price: Number(form.cost_price) || 0,
      stock: Number(form.stock) || 0,
      low_stock_threshold: Number(form.low_stock_threshold) || 0,
      is_active: form.is_active,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = editing
      ? await supabase.from('products').update(payload).eq('id', editing.id)
      : await supabase.from('products').insert(payload);
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setModalOpen(false);
    void fetchProducts();
    setSaving(false);
  };

  const remove = async (p: Product) => {
    if (!window.confirm(`Delete "${p.name}" (${p.unit})? This cannot be undone.`)) return;
    await supabase.from('products').delete().eq('id', p.id);
    void fetchProducts();
  };

  const lowStock = (p: Product) => Number(p.stock) <= Number(p.low_stock_threshold);

  const adjustStock = async (p: Product, delta: number) => {
    const next = Math.max(0, Number(p.stock) + delta);
    await supabase.from('products').update({ stock: next, updated_at: new Date().toISOString() }).eq('id', p.id);
    setProducts((ps) => ps.map((x) => (x.id === p.id ? { ...x, stock: next } : x)));
  };

  const setStockExact = async (p: Product, value: string) => {
    const next = Math.max(0, Number(value) || 0);
    await supabase.from('products').update({ stock: next, updated_at: new Date().toISOString() }).eq('id', p.id);
    setProducts((ps) => ps.map((x) => (x.id === p.id ? { ...x, stock: next } : x)));
  };

  const importProducts = async (rows: Record<string, string>[]): Promise<{ count: number; error?: string }> => {
    const payload = rows
      .filter((r) => (r.name ?? '').trim() !== '')
      .map((r) => ({
        name: r.name.trim(),
        sku: r.sku?.trim() || null,
        category: r.category?.trim() || 'Other',
        unit: r.unit?.trim() || '100g',
        price: Number(r.price) || 0,
        cost_price: Number(r.cost_price) || 0,
        stock: Number(r.stock) || 0,
        low_stock_threshold: r.low_stock_threshold === undefined || r.low_stock_threshold === '' ? 10 : Number(r.low_stock_threshold) || 0,
        is_active: true,
      }));
    if (payload.length === 0) return { count: 0, error: 'No usable rows — each row needs at least a product name.' };
    const { error: err } = await supabase.from('products').insert(payload);
    if (err) return { count: 0, error: err.message };
    void fetchProducts();
    return { count: payload.length };
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Products</h1>
          <p className="text-ink-soft text-sm mt-1">Your spice products, stock levels and pricing.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportXlsx(
                'Products',
                'products.xlsx',
                products.map((p) => ({
                  Name: p.name,
                  SKU: p.sku ?? '',
                  Category: p.category,
                  Unit: p.unit,
                  Price: p.price,
                  'Cost price': p.cost_price,
                  Stock: p.stock,
                  'Low-stock alert at': p.low_stock_threshold,
                  Active: p.is_active ? 'Yes' : 'No',
                }))
              )
            }
            className="btn-secondary"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button onClick={() => onNavigate?.('productscan')} className="btn-secondary">
            <ScanLine className="w-4 h-4" /> Scan list
          </button>
          <button onClick={() => setCsvOpen(true)} className="btn-secondary">
            <Upload className="w-4 h-4" /> Import CSV
          </button>
          {isSuperAdmin && (
            <button onClick={() => { setNewCat(''); setCatError(null); setCatModal(true); }} className="btn-secondary">
              <Tags className="w-4 h-4" /> Categories
            </button>
          )}
          <button onClick={openNew} className="btn-primary">
            <Plus className="w-4 h-4" /> Add product
          </button>
        </div>
      </div>

      <div className="relative mt-5 max-w-sm">
        <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          className="input pl-9"
          placeholder="Search products…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="card mt-4 overflow-hidden">
        {loading ? (
          <p className="px-5 py-10 text-sm text-ink-faint">Loading products…</p>
        ) : products.length === 0 ? (
          <EmptyState icon={<Package className="w-6 h-6" />} title="No products found" hint="Add your first spice product to get started." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10 bg-cream/50">
                  <th className="px-5 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Unit</th>
                  <th className="px-4 py-3 font-semibold text-right">Price</th>
                  <th className="px-4 py-3 font-semibold text-right">Stock</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-cream/40 transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-ink">{p.name}</p>
                      <p className="text-xs text-ink-faint">{p.sku ?? 'No SKU'} · {p.category}</p>
                    </td>
                    <td className="px-4 py-3.5 text-ink-soft">{p.unit}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-ink">{formatCurrency(p.price)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => void adjustStock(p, -1)} className="p-1 rounded-md hover:bg-gold-pale text-ink-soft" aria-label="Decrease stock by 1">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number" min="0" step="1"
                          className={`w-16 rounded-md border px-2 py-1 text-right text-sm ${lowStock(p) ? 'border-brand font-bold text-brand' : 'border-ink/15'}`}
                          defaultValue={Number(p.stock)}
                          key={`${p.id}-${p.stock}`}
                          onChange={(e) => void setStockExact(p, e.target.value)}
                        />
                        <button onClick={() => void adjustStock(p, 1)} className="p-1 rounded-md hover:bg-gold-pale text-ink-soft" aria-label="Increase stock by 1">
                          <PlusCircle className="w-3.5 h-3.5" />
                        </button>
                        {lowStock(p) && <AlertTriangle className="w-3.5 h-3.5 text-gold-dark shrink-0" />}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`badge ${p.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-ink/10 text-ink-soft'}`}>
                        {p.is_active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => openEdit(p)} className="p-2 rounded-lg hover:bg-gold-pale text-ink-soft hover:text-gold-dark" aria-label="Edit">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button onClick={() => void remove(p)} className="p-2 rounded-lg hover:bg-brand-pale text-ink-soft hover:text-brand" aria-label="Delete">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <Modal title={editing ? 'Edit product' : 'Add product'} onClose={() => setModalOpen(false)}>
          <form onSubmit={save} className="space-y-4">
            <div>
              <label className="label">Product name *</label>
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Chilli Powder (Byadgi)" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">SKU</label>
                <input className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="KK-XXX-100" />
              </div>
              <div>
                <label className="label">Category</label>
                <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {categories.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Pack size</label>
                <select className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                  {UNITS.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Selling price (₹) *</label>
                <input className="input" type="number" min="0" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </div>
              <div>
                <label className="label">Cost price (₹)</label>
                <input className="input" type="number" min="0" step="0.01" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
              </div>
              <div>
                <label className="label">Stock qty</label>
                <input className="input" type="number" min="0" step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
              </div>
              <div>
                <label className="label">Low-stock alert at</label>
                <input className="input" type="number" min="0" step="1" value={form.low_stock_threshold} onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })} />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                  <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="w-4 h-4 accent-[#8C271C]" />
                  Available for sale
                </label>
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add product'}</button>
            </div>
          </form>
        </Modal>
      )}

      {catModal && (
        <Modal title="Product categories" onClose={() => setCatModal(false)}>
          <form onSubmit={addCategory} className="space-y-4">
            <div>
              <label className="label">New category name *</label>
              <input className="input" required value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="e.g. Pickles" autoFocus />
            </div>
            {catError && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{catError}</p>}
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => <span key={c} className="badge bg-gold-pale text-gold-dark">{c}</span>)}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCatModal(false)} className="btn-secondary">Close</button>
              <button type="submit" className="btn-primary">Add category</button>
            </div>
          </form>
        </Modal>
      )}

      {csvOpen && (
        <CsvImport
          title="Import products"
          fields={productFields}
          onImport={importProducts}
          onClose={() => setCsvOpen(false)}
          onDone={() => setCsvOpen(false)}
        />
      )}
    </div>
  );
}
