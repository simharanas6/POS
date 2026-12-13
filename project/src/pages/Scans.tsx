import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ScanLine, Upload, Loader2, CheckCircle2, AlertCircle, Handshake, Landmark } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency } from '@/lib/utils';
import { parseBillText, type BillScan } from '@/lib/billScan';
import { ocrFiles } from '@/lib/ocr';
import EmptyState from '@/components/EmptyState';

interface ScanResult {
  fileName: string;
  status: 'reading' | 'ocr' | 'done' | 'error';
  scan: BillScan | null;
  error?: string;
  savedAs: string | null;
}

export default function Scans() {
  const { user } = useAuth();
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([]);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void supabase.from('vendors').select('id, name').order('name').then(({ data }) => {
      setVendors((data ?? []) as { id: string; name: string }[]);
      setDownloading(false);
    });
  }, []);

  const patch = (idx: number, upd: Partial<ScanResult>) =>
    setResults((rs) => rs.map((r, i) => (i === idx ? { ...r, ...upd } : r)));

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setOcrError(null);
    const list = Array.from(files);
    const startIdx = results.length;
    setResults((rs) => [
      ...rs,
      ...list.map((f) => ({ fileName: f.name, status: 'reading' as const, scan: null, savedAs: null })),
    ]);
    try {
      const texts = await ocrFiles(list, (i) => patch(startIdx + i, { status: 'ocr' }));
      texts.forEach((text, i) => {
        if (!text) {
          patch(startIdx + i, { status: 'error', error: 'Could not read this image.' });
        } else {
          patch(startIdx + i, { status: 'done', scan: parseBillText(text) });
        }
      });
    } catch {
      setOcrError('The text reader could not start. Check your internet connection and try again.');
      for (let i = 0; i < list.length; i++) patch(startIdx + i, { status: 'error', error: 'Reader failed' });
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
    e.target.value = '';
  };

  const guessVendorId = (scan: BillScan | null): string => {
    if (!scan?.vendorGuess) return '';
    const g = scan.vendorGuess.trim().toLowerCase();
    const hit = vendors.find((v) => {
      const n = v.name.toLowerCase();
      return n.includes(g) || g.includes(n.split(' ')[0]);
    });
    return hit?.id ?? '';
  };

  const saveAsImport = async (idx: number) => {
    const r = results[idx];
    if (!r.scan) return;
    const vendorId = guessVendorId(r.scan);
    const vendor = vendors.find((v) => v.id === vendorId);
    const qty = 1;
    const cost = r.scan.totalGuess ?? 0;
    const { error } = await supabase.from('raw_imports').insert({
      vendor_id: vendorId || null,
      vendor_name: vendor?.name ?? r.scan.vendorGuess ?? null,
      material_name: r.scan.vendorGuess ?? 'Scanned bill',
      quantity: qty,
      unit: 'lot',
      unit_cost: cost,
      total_cost: cost,
      bill_reference: r.scan.billNoGuess,
      import_date: r.scan.dateGuess ?? new Date().toISOString().slice(0, 10),
      notes: `Scanned from ${r.fileName}${r.scan.gstinGuess ? ` · GSTIN ${r.scan.gstinGuess}` : ''}${r.scan.phoneGuess ? ` · ${r.scan.phoneGuess}` : ''}`,
      created_by: user?.id ?? null,
    });
    if (error) {
      setOcrError(error.message);
      return;
    }
    await supabase.from('transactions').insert({
      type: 'expense',
      category: 'raw materials',
      amount: cost,
      description: `${r.scan.vendorGuess ?? 'Scanned bill'} — bill ${r.scan.billNoGuess ?? ''}`.trim(),
      reference: r.scan.billNoGuess,
      transaction_date: r.scan.dateGuess ?? new Date().toISOString().slice(0, 10),
      created_by: user?.id ?? null,
    });
    patch(idx, { savedAs: vendor?.name ?? r.scan.vendorGuess ?? 'saved' });
  };

  const saveAsTransaction = async (idx: number) => {
    const r = results[idx];
    if (!r.scan) return;
    const { error } = await supabase.from('transactions').insert({
      type: 'expense',
      category: 'misc',
      amount: r.scan.totalGuess ?? 0,
      description: `${r.scan.vendorGuess ?? 'Scanned bill'} — bill ${r.scan.billNoGuess ?? ''}`.trim(),
      reference: r.scan.billNoGuess,
      transaction_date: r.scan.dateGuess ?? new Date().toISOString().slice(0, 10),
      created_by: user?.id ?? null,
    });
    if (error) {
      setOcrError(error.message);
      return;
    }
    patch(idx, { savedAs: r.scan.vendorGuess ?? 'saved' });
  };

  const busyCount = results.filter((r) => r.status === 'reading' || r.status === 'ocr').length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Scan Bills</h1>
          <p className="text-ink-soft text-sm mt-1">
            Photograph or scan a supplier bill, upload it here, and the details are picked out for you.
          </p>
        </div>
        <button onClick={() => inputRef.current?.click()} className="btn-primary">
          <Upload className="w-4 h-4" /> Upload scans
        </button>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={onPick} />
      </div>

      {ocrError && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-brand-pale/60 border border-brand-pale px-4 py-3 text-sm text-brand">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {ocrError}
        </div>
      )}

      {results.length === 0 ? (
        <div className="card mt-5">
          <EmptyState
            icon={<ScanLine className="w-6 h-6" />}
            title="No scans yet"
            hint="Upload one or more photos of bills — vendor name, date, bill number and total are read automatically."
          />
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {downloading && <p className="text-sm text-ink-faint">Loading vendors…</p>}
          {results.map((r, idx) => (
            <div key={`${r.fileName}-${idx}`} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ScanLine className="w-5 h-5 text-brand shrink-0" />
                  <p className="font-semibold text-ink truncate">{r.fileName}</p>
                </div>
                {r.status === 'reading' && (
                  <span className="badge bg-blue-100 text-blue-800 flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" /> Preparing…
                  </span>
                )}
                {r.status === 'ocr' && (
                  <span className="badge bg-gold-pale text-gold-dark flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" /> Reading bill…
                  </span>
                )}
                {r.status === 'error' && (
                  <span className="badge bg-brand-pale/70 text-brand">{r.error ?? 'Error'}</span>
                )}
                {r.savedAs && (
                  <span className="badge bg-emerald-100 text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3 h-3" /> Saved to Accounts
                  </span>
                )}
              </div>

              {r.status === 'done' && r.scan && (
                <>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
                    <div>
                      <label className="label">Vendor (recognised)</label>
                      <input
                        className="input"
                        value={r.scan.vendorGuess ?? ''}
                        onChange={(e) => patch(idx, { scan: { ...r.scan!, vendorGuess: e.target.value || null } })}
                        placeholder="Not found — type it"
                      />
                    </div>
                    <div>
                      <label className="label">Date</label>
                      <input
                        className="input"
                        type="date"
                        value={r.scan.dateGuess ?? ''}
                        onChange={(e) => patch(idx, { scan: { ...r.scan!, dateGuess: e.target.value || null } })}
                      />
                    </div>
                    <div>
                      <label className="label">Bill number</label>
                      <input
                        className="input"
                        value={r.scan.billNoGuess ?? ''}
                        onChange={(e) => patch(idx, { scan: { ...r.scan!, billNoGuess: e.target.value || null } })}
                      />
                    </div>
                    <div>
                      <label className="label">Total (₹)</label>
                      <input
                        className="input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={r.scan.totalGuess ?? ''}
                        onChange={(e) => patch(idx, { scan: { ...r.scan!, totalGuess: e.target.value === '' ? null : Number(e.target.value) } })}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-faint">
                    {r.scan.gstinGuess && <span>GSTIN: {r.scan.gstinGuess}</span>}
                    {r.scan.phoneGuess && <span>Phone: {r.scan.phoneGuess}</span>}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button onClick={() => void saveAsImport(idx)} disabled={r.savedAs !== null} className="btn-primary">
                      <Handshake className="w-4 h-4" /> Save as purchase
                    </button>
                    <button onClick={() => void saveAsTransaction(idx)} disabled={r.savedAs !== null} className="btn-secondary">
                      <Landmark className="w-4 h-4" /> Save as Accounts entry only
                    </button>
                    {r.savedAs && <span className="text-sm text-emerald-700 font-medium">Recorded — {formatCurrency(r.scan.totalGuess ?? 0)}</span>}
                  </div>

                  <details className="mt-4">
                    <summary className="text-xs text-ink-faint cursor-pointer select-none">Text read from this bill</summary>
                    <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-cream p-3 text-xs text-ink-soft whitespace-pre-wrap">{r.scan.lines.join('\n')}</pre>
                  </details>
                </>
              )}
            </div>
          ))}
          {busyCount > 0 && <p className="text-sm text-ink-faint">Reading {busyCount} scan{busyCount === 1 ? '' : 's'}…</p>}
        </div>
      )}
    </div>
  );
}
