export interface BillScan {
  vendorGuess: string | null;
  phoneGuess: string | null;
  gstinGuess: string | null;
  dateGuess: string | null;
  billNoGuess: string | null;
  totalGuess: number | null;
  lines: string[];
}

const clean = (s: string) => s.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim();

const findLabeled = (text: string, patterns: RegExp[]): string | null => {
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) return clean(m[1]);
  }
  return null;
};

// A "vendor" line is the company-looking text near the top: mostly letters,
// ampersands or dots, not a phone number, price or address fragment.
const looksLikeBusinessName = (line: string): boolean => {
  const l = clean(line);
  if (l.length < 3 || l.length > 60) return false;
  if (/\d{4,}/.test(l)) return false;
  if (/₹|rs\.?\b|total|amount|invoice|bill\s*no|gst\s*no|date|phone|mobile|address|pin/i.test(l)) return false;
  const letters = l.replace(/[^a-zA-Z&.\s]/g, '').length;
  return letters >= Math.max(4, l.length * 0.6);
};

const phoneLike = (line: string): string | null => {
  const m = line.replace(/[^\d+]/g, ' ').split(' ').filter(Boolean).find((t) => t.replace(/\D/g, '').length >= 10);
  return m ? m.replace(/\D/g, '').slice(-10) : null;
};

const gstinLike = (line: string): string | null => {
  const m = line.toUpperCase().match(/\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3})\b/);
  return m?.[1] ?? null;
};

const dateLike = (line: string): string | null => {
  const iso = line.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) {
    const [, y, mo, d] = iso;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const dmy = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (dmy) {
    let [, d, mo, y] = dmy;
    if (y.length === 2) y = `20${y}`;
    if (Number(mo) > 12 && Number(d) <= 12) [d, mo] = [mo, d];
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return null;
};

const money = (s: string): number | null => {
  const m = s.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  return m ? Number(m[1]) : null;
};

const totalFromLines = (lines: string[]): number | null => {
  const candidates: { idx: number; val: number }[] = [];
  lines.forEach((l, idx) => {
    const lower = l.toLowerCase();
    if (/grand\s*total|net\s*(payable|amount)|amount\s*(payable|due)/.test(lower)) {
      const v = money(l);
      if (v !== null) candidates.push({ idx, val: v });
    }
  });
  if (candidates.length > 0) return candidates[candidates.length - 1].val;
  lines.forEach((l, idx) => {
    if (/\btotal\b/i.test(l) && !/subtotal|sub\s*total/i.test(l)) {
      const v = money(l);
      if (v !== null) candidates.push({ idx, val: v });
    }
  });
  if (candidates.length > 0) return candidates[candidates.length - 1].val;
  return null;
};

export const parseBillText = (rawText: string): BillScan => {
  const lines = rawText.split('\n').map(clean).filter((l) => l.length > 0);
  const text = lines.join('\n');

  const vendorGuess =
    findLabeled(text, [
      /(?:vendor|supplier|sold\s*by|from|M\/s\.?)\s*[:\-]?\s*([A-Za-z0-9&.,'\-\s]{3,60})/i,
    ]) ??
    lines.slice(0, 6).find((l) => looksLikeBusinessName(l)) ??
    null;

  const phoneGuess = lines.map(phoneLike).find(Boolean) ?? null;
  const gstinGuess = lines.map(gstinLike).find(Boolean) ?? null;
  const dateGuess = lines.map(dateLike).find(Boolean) ?? null;
  const billNoGuess = findLabeled(text, [
    /(?:bill|invoice|receipt|ref)\s*(?:no\.?|number|#)?\s*[:\-]?\s*([A-Za-z0-9\-/]{3,20})/i,
  ]);
  const totalGuess = totalFromLines(lines);

  return { vendorGuess, phoneGuess, gstinGuess, dateGuess, billNoGuess, totalGuess, lines };
};
