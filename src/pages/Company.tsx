import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Building2, Save, ShieldCheck, ImagePlus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatDate } from '@/lib/utils';
import type { CompanyInfo } from '@/lib/types';

const REG_STATUSES = ['not_started', 'pending', 'in_progress', 'registered', 'suspended'];
const LIC_STATUSES = ['not_applied', 'applied', 'active', 'expiring_soon', 'expired', 'renewal_due'];

export default function Company() {
  const { isSuperAdmin } = useAuth();
  const readOnly = !isSuperAdmin;
  const [info, setInfo] = useState<CompanyInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const pickLogo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (PNG or JPG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Fit the logo into a 320×320 box and export as PNG data URL so it can
        // be saved as text and drawn straight into the PDF invoice header.
        const scale = Math.min(1, 320 / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { setError('Could not read the image. Try a different file.'); return; }
        ctx.drawImage(img, 0, 0, w, h);
        set('logo_url', canvas.toDataURL('image/png'));
        setError(null);
      };
      img.onerror = () => setError('Could not read the image. Try a different file.');
      img.src = String(reader.result);
    };
    reader.onerror = () => setError('Could not read the file.');
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('company_info').select('*').eq('id', 1).maybeSingle();
      setInfo(data as CompanyInfo | null);
      setLoading(false);
    })();
  }, []);

  const set = (k: keyof CompanyInfo, v: string) => {
    setInfo((prev) => (prev ? { ...prev, [k]: v } : prev));
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!info || readOnly) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    const payload = {
      legal_name: info.legal_name,
      brand_name: info.brand_name,
      registration_number: info.registration_number,
      registration_status: info.registration_status,
      incorporation_date: info.incorporation_date || null,
      fssai_licence_no: info.fssai_licence_no,
      fssai_status: info.fssai_status,
      fssai_expiry: info.fssai_expiry || null,
      gst_number: info.gst_number,
      gst_status: info.gst_status,
      registered_address: info.registered_address,
      contact_phone: info.contact_phone,
      contact_email: info.contact_email,
      logo_url: info.logo_url ?? null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = await supabase.from('company_info').upsert({ id: 1, ...payload });
    if (err) setError(err.message);
    else setMessage('Company details saved.');
    setSaving(false);
  };

  if (loading) return <p className="text-sm text-ink-faint">Loading company details…</p>;

  const select = (label: string, k: keyof CompanyInfo, options: string[]) => (
    <div>
      <label className="label">{label}</label>
      <select className="input capitalize" disabled={readOnly} value={(info?.[k] as string) ?? ''} onChange={(e) => set(k, e.target.value)}>
        <option value="">— Select —</option>
        {options.map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
      </select>
    </div>
  );

  const text = (label: string, k: keyof CompanyInfo, placeholder?: string, type = 'text') => (
    <div>
      <label className="label">{label}</label>
      <input className="input" type={type} disabled={readOnly} value={(info?.[k] as string) ?? ''} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} />
    </div>
  );

  return (
    <div>
      <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Company Details</h1>
      <p className="text-ink-soft text-sm mt-1">Registration, licences and official contact information for KK Food Commerce.</p>

      {readOnly && (
        <div className="mt-4 rounded-xl bg-gold-pale/60 border border-gold-pale px-4 py-3 text-sm text-gold-dark font-medium">
          View only — only Super Administrators can edit company registration or licence details.
        </div>
      )}

      {message && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          <ShieldCheck className="w-4 h-4" /> {message}
        </div>
      )}
      {error && <div className="mt-4 rounded-xl bg-brand-pale/60 border border-brand-pale px-4 py-3 text-sm text-brand font-medium">{error}</div>}

      <form onSubmit={save} className="mt-5 space-y-5">
        <section className="card p-5">
          <h2 className="font-display font-bold text-lg flex items-center gap-2 mb-4">
            <Building2 className="w-5 h-5 text-brand" /> Business identity
          </h2>
          <div className="flex items-center gap-4 mb-4">
            {info?.logo_url ? (
              <img src={info.logo_url} alt="Company logo" className="w-20 h-20 rounded-xl border border-gold-pale object-contain bg-white p-1" />
            ) : (
              <div className="w-20 h-20 rounded-xl border-2 border-dashed border-gold-pale flex items-center justify-center text-ink-faint">
                <ImagePlus className="w-6 h-6" />
              </div>
            )}
            {!readOnly && (
              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary !py-1.5 text-sm">
                    <ImagePlus className="w-4 h-4" /> {info?.logo_url ? 'Change logo' : 'Upload logo'}
                  </button>
                  {info?.logo_url && (
                    <button type="button" onClick={() => set('logo_url', '')} className="btn-secondary !py-1.5 text-sm text-brand">
                      <Trash2 className="w-4 h-4" /> Remove
                    </button>
                  )}
                </div>
                <p className="text-xs text-ink-faint">Shown on your invoices. A square logo looks best.</p>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickLogo} />
              </div>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {text('Legal / trade name', 'legal_name', 'KK Food Commerce')}
            {text('Brand name', 'brand_name', "Kashyap's Kairuchi")}
            {text('Company registration number', 'registration_number', 'CIN / Udyam number')}
            {select('Registration status', 'registration_status', REG_STATUSES)}
            <div>
              <label className="label">Date of incorporation</label>
              <input className="input" type="date" disabled={readOnly} value={info?.incorporation_date ?? ''} onChange={(e) => set('incorporation_date', e.target.value)} />
              {info?.incorporation_date && <p className="text-xs text-ink-faint mt-1">Incorporated {formatDate(info.incorporation_date)}</p>}
            </div>
            {text('GST number', 'gst_number', '29ABCDE1234F1Z5')}
            {select('GST status', 'gst_status', LIC_STATUSES)}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-display font-bold text-lg mb-4">Food safety licence (FSSAI)</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {text('FSSAI licence number', 'fssai_licence_no', '12345678901234')}
            {select('FSSAI status', 'fssai_status', LIC_STATUSES)}
            <div>
              <label className="label">Licence expiry</label>
              <input className="input" type="date" disabled={readOnly} value={info?.fssai_expiry ?? ''} onChange={(e) => set('fssai_expiry', e.target.value)} />
              {info?.fssai_expiry && <p className="text-xs text-ink-faint mt-1">Valid till {formatDate(info.fssai_expiry)}</p>}
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-display font-bold text-lg mb-4">Registered address & contact</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label">Registered address</label>
              <textarea className="input min-h-[72px]" disabled={readOnly} value={info?.registered_address ?? ''} onChange={(e) => set('registered_address', e.target.value)} />
            </div>
            {text('Contact phone', 'contact_phone')}
            {text('Contact email', 'contact_email', undefined, 'email')}
          </div>
        </section>

        <div className="flex items-center justify-between">
          <p className="text-xs text-ink-faint">
            {info?.updated_at ? `Last updated ${formatDate(info.updated_at)}` : 'Not saved yet'}
          </p>
          {!readOnly && (
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save company details'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
