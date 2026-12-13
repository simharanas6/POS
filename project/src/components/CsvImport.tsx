import { useState, type FormEvent } from 'react';
import { Upload, FileUp, CheckCircle2, AlertCircle } from 'lucide-react';
import Modal from '@/components/Modal';
import { parseCsv, mapRows, type CsvField } from '@/lib/csv';
import { readXlsx, isXlsxFile } from '@/lib/excel';

interface CsvImportProps {
  title: string;
  fields: CsvField[];
  onImport: (rows: Record<string, string>[]) => Promise<{ count: number; error?: string }>;
  onClose: () => void;
  onDone: () => void;
}

export default function CsvImport({ title, fields, onImport, onClose, onDone }: CsvImportProps) {
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const applyText = (text: string, name?: string) => {
    setRaw(text);
    setFileName(name ?? null);
    setDone(null);
    setError(null);
    if (!text.trim()) {
      setParsed(null);
      return;
    }
    try {
      const rows = parseCsv(text);
      const mapped = mapRows(rows, fields);
      setParsed(mapped);
    } catch {
      setError('Could not read that file.');
      setParsed(null);
    }
  };

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (isXlsxFile(f)) {
        const rows = await readXlsx(f);
        setRaw('');
        setFileName(f.name);
        setDone(null);
        setError(null);
        const mapped = rows.map((r) => {
          const obj: Record<string, string> = {};
          for (const [k, v] of Object.entries(r)) {
            const key = fields.find((fd) => fd.key === k.trim().toLowerCase() || fd.aliases.includes(k.trim().toLowerCase()))?.key;
            if (key && !(key in obj && obj[key])) obj[key] = String(v ?? '').trim();
          }
          return obj;
        }).filter((o) => Object.values(o).some((v) => v !== ''));
        setParsed(mapped);
      } else {
        const reader = new FileReader();
        reader.onload = () => applyText(String(reader.result ?? ''), f.name);
        reader.readAsText(f);
      }
    } catch {
      setError('Could not read that file.');
      setParsed(null);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsed || parsed.length === 0) return;
    setBusy(true);
    setError(null);
    const res = await onImport(parsed);
    if (res.error) {
      setError(res.error);
      setBusy(false);
      return;
    }
    setDone(res.count);
    setBusy(false);
    setParsed(null);
    setRaw('');
    setFileName(null);
    onDone();
  };

  const matched = parsed ? parsed.filter((r) => Object.keys(r).length > 0).length : 0;

  return (
    <Modal title={title} wide onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label flex items-center gap-2"><FileUp className="w-4 h-4 text-brand" /> Upload an Excel or CSV file</label>
          <input
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={(e) => void handleFile(e.target.files?.[0])}
            className="block w-full text-sm text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-brand-dark file:cursor-pointer"
          />
          {fileName && <p className="text-xs text-ink-faint mt-1.5">Loaded: {fileName}</p>}
        </div>

        <div>
          <label className="label">…or paste CSV text</label>
          <textarea
            className="input min-h-[110px] font-mono text-xs"
            placeholder={`name,phone,email\nRavi,9876543210,ravi@example.com`}
            value={raw}
            onChange={(e) => applyText(e.target.value)}
          />
        </div>

        <div className="rounded-lg bg-cream px-4 py-3 text-xs text-ink-soft">
          <p className="font-semibold text-ink mb-1">Recognised column headers (first row of the file):</p>
          <p>{fields.map((f) => f.label).join(' · ')}</p>
        </div>

        {parsed && !done && (
          <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${matched > 0 ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-gold-pale border border-gold text-gold-dark'}`}>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {matched > 0 ? `${matched} row${matched === 1 ? '' : 's'} ready to import.` : 'No rows matched the expected columns — check the header row.'}
          </div>
        )}

        {done !== null && (
          <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800 font-medium">
            <CheckCircle2 className="w-4 h-4" /> Imported {done} row{done === 1 ? '' : 's'}. You can upload another file or close.
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg bg-brand-pale/60 border border-brand-pale px-3 py-2 text-sm text-brand">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">Close</button>
          <button type="submit" disabled={busy || !parsed || matched === 0} className="btn-primary">
            <Upload className="w-4 h-4" /> {busy ? 'Importing…' : `Import ${matched > 0 ? matched : ''} row${matched === 1 ? '' : 's'}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
