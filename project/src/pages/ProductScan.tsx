import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ScanLine, Upload, Loader2, CheckCircle2, AlertCircle, Package } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { parseProductLines, type ParsedProduct } from '@/lib/productScan';
import { ocrFiles } from '@/lib/ocr';
import EmptyState from '@/components/EmptyState';

interface ScanRow extends ParsedProduct {
  fileName: string;
  status: 'ocr' | 'done' | 'error' | 'saved';
  error?: string;
}

const UNITS = ['100g', '200g', '250g', '500g', '1kg'];
const CATEGORIES = ['Ground Spices', 'Blended Masala', 'Whole Spices', 'Other'];

export default function ProductScan() {
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [pageError, setPageError] = useState<string | null>(null);
  const [imported, setImported] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const patch = (idx: number, upd: Partial<ScanRow>) =>
    setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...upd } : r)));

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setPageError(null);
    setImported(null);
    const list = Array.from(files);
    const startIdx = rows.length;
    setRows((rs) => [
      ...rs,
      ...list.map((f) => ({
        name: f.name.replace(/\.[^.]+$/, ''), unit: '100g', price: null, cost_price: null, raw: f.name, fileName: f.name, status: 'ocr' as const,
      })),
    ]);
    try {
      const texts = await ocrFiles(list);
      list.forEach((f, i) => {
        const idx = startIdx + i;
        const text = texts[i];
        if (!text) {
          patch(idx, { status: 'error', error: 'Could not read this image.' });
          return;
        }
        const parsed = parseProductLines(text);
        if (parsed.length === 0) {
          patch(idx, { status: 'error', error: 'No product lines found — try a clearer screenshot.' });
        } else {
          setRows((rs) => {
            const copy = [...rs];
            copy.splice(idx, 1, ...parsed.map((p) => ({ ...p, fileName: f.name, status: 'done' as const })));
            return copy;
          });
        }
      });
    } catch {
      setPageError('The text reader could not start. Check your internet connection and try again.');
      for (let i = 0; i < list.length; i++) patch(startIdx + i, { status: 'error', error: 'Reader failed' });
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
    e.target.value = '';
  };

  const validRows = rows.filter((r) => r.status === 'done' || r.status === 'saved');

  const saveAll = async () => {
    setPageError(null);
    const payload = validRows
      .filter((r) => r.status === 'done')
      .map((r) => ({
        name: r.name,
        sku: null,
        category: CATEGORIES[0],
        unit: UNITS.includes(r.unit) ? r.unit : (r.unit || '100g'),
        price: r.price ?? 0,
        cost_price: r.cost_price ?? 0,
        stock: 0,
        low_stock_threshold: 10,
        is_active: true,
      }));
    if (payload.length === 0) return;
    const { error } = await supabase.from('products').insert(payload);
    if (error) {
      setPageError(error.message);
      return;
    }
    const savedNames = new Set(payload.map((p) => p.name));
    setRows((rs) => rs.map((r) => (savedNames.has(r.name) && r.status === 'done' ? { ...r, status: 'saved' } : r)));
    setImported(payload.length);
  };

  const busy = rows.filter((r) => r.status === 'ocr').length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Scan Product List</h1>
          <p className="text-ink-soft text-sm mt-1">
            Screenshot a price list or product sheet — each line becomes a product with its pack size and price.
          </p>
        </div>
        <button onClick={() => inputRef.current?.click()} className="btn-primary">
          <Upload className="w-4 h-4" /> Upload screenshots
        </button>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={onPick} />
      </div>

      {pageError && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-brand-pale/60 border border-brand-pale px-4 py-3 text-sm text-brand">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {pageError}
        </div>
      )}
      {imported !== null && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          <CheckCircle2 className="w-4 h-4" /> Added {imported} product{imported === 1 ? '' : 's'} to Products. Set their stock counts there or below.
        </div>
      )}

      {rows.length === 0 ? (
        <div className="card mt-5">
          <EmptyState
            icon={<ScanLine className="w-6 h-6" />}
            title="No screenshots yet"
            hint="Upload a photo of a price list, menu or product sheet. Product name, pack size and price are read from each line — correct anything before saving."
          />
        </div>
      ) : (
        <>
          <div className="mt-5 space-y-3">
            {rows.map((r, idx) => (
              <div key={`${r.fileName}-${idx}`} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ScanLine className="w-4 h-4 text-brand shrink-0" />
                    <p className="font-semibold text-ink truncate">{r.fileName}</p>
                  </div>
                  {r.status === 'ocr' && (
                    <span className="badge bg-gold-pale text-gold-dark flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" /> Reading…
                    </span>
                  )}
                  {r.status === 'error' && <span className="badge bg-brand-pale/70 text-brand">{r.error}</span>}
                  {r.status === 'saved' && (
                    <span className="badge bg-emerald-100 text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3" /> Added
                    </span>
                  )}
                </div>
                {(r.status === 'done' || r.status === 'saved') && (
                  <div className="grid sm:grid-cols-3 gap-3 mt-3">
                    <div>
                      <label className="label">Product name</label>
                      <input className="input" value={r.name} onChange={(e) => patch(idx, { name: e.target.value })} />
                    </div>
                    <div>
                      <label className="label">Pack size</label>
                      <input className="input" value={r.unit} onChange={(e) => patch(idx, { unit: e.target.value })} />
                    </div>
                    <div>
                      <label className="label">Price (₹)</label>
                      <input
                        className="input"
                        type="number" min="0" step="0.01"
                        value={r.price ?? ''}
                        onChange={(e) => patch(idx, { price: e.target.value === '' ? null : Number(e.target.value) })}
                      />
                    </div>
                  </div>
                )}
                {r.status === 'done' && r.raw !== r.name && (
                  <details className="mt-2">
                    <summary className="text-xs text-ink-faint cursor-pointer select-none">Line read from screenshot</summary>
                    <pre className="mt-1.5 rounded-lg bg-cream p-2.5 text-xs text-ink-soft whitespace-pre-wrap">{r.raw}</pre>
                  </details>
                )}
              </div>
            ))}
          </div>

          {validRows.some((r) => r.status === 'done') && (
            <div className="sticky bottom-4 mt-4 flex justify-end">
              <button onClick={() => void saveAll()} className="btn-primary shadow-lift">
                <Package className="w-4 h-4" /> Add {rows.filter((r) => r.status === 'done').length} product{rows.filter((r) => r.status === 'done').length === 1 ? '' : 's'} to Products
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
