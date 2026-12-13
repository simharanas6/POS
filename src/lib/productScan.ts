export interface ParsedProduct {
  name: string;
  unit: string;
  price: number | null;
  cost_price: number | null;
  raw: string;
}

const UNIT_RE = /\b(\d+(?:\.\d+)?)\s*(kg|g|gram|grams|ml|litre|l|ltr|pcs?|pieces?|pack|bags?)\b/i;

const normUnit = (u: string): string => {
  const s = u.toLowerCase();
  if (s === 'gram' || s === 'grams') return 'g';
  if (s === 'litre' || s === 'ltr' || s === 'l') return 'litre';
  if (s === 'pcs' || s === 'pc' || s === 'piece' || s === 'pieces') return 'piece';
  if (s === 'bag' || s === 'bags') return 'bag';
  if (s === 'pack') return 'pack';
  return s;
};

const money = (s: string): number | null => {
  const m = s.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  return m ? Number(m[1]) : null;
};

// One screenshot line becomes one product row. Name is the leading text;
// variant is a pack-size token (100g, 500g, 1kg); price is a ₹ number.
export const parseProductLines = (rawText: string): ParsedProduct[] => {
  const out: ParsedProduct[] = [];
  for (const rawLine of rawText.split('\n')) {
    const line = rawLine.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim();
    if (line.length < 3) continue;
    if (/^(total|subtotal|grand|amount|date|bill|invoice|gst|customer|thank you)/i.test(line)) continue;

    const unitM = line.match(UNIT_RE);
    const unit = unitM ? `${unitM[1]}${normUnit(unitM[2])}`.replace(/^1(?=kg|litre)/, '') : '';

    // Price: prefer ₹-prefixed numbers, else the last standalone number not part of the pack size.
    let price: number | null = null;
    const rupeeM = [...line.matchAll(/[₹]s?\.?\s*(\d+(?:\.\d{1,2})?)/gi)];
    if (rupeeM.length > 0) price = money(rupeeM[rupeeM.length - 1][1]);
    if (price === null) {
      const rest = unitM ? line.replace(unitM[0], ' ') : line;
      const nums = [...rest.matchAll(/(?:^|\s)[₹]?(?:mrp|rs\.?|price)?\s*[:=]?\s*(\d{2,6}(?:\.\d{1,2})?)(?=\s|$)/gi)];
      if (nums.length > 0) price = money(nums[nums.length - 1][1]);
    }

    let name = line
      .replace(/[₹]\s?\d+(?:\.\d{1,2})?/gi, ' ')
      .replace(UNIT_RE, ' ')
      .replace(/\b(mrp|rs\.?|price|each|only)\b/gi, ' ')
      .replace(/\d+(?:\.\d{1,2})?/g, ' ')
      .replace(/[^a-zA-Z&.'\-\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (name.length < 2) continue;
    name = name.replace(/^(and|for|of)\s+/i, '');
    if (!/[a-zA-Z]{2,}/.test(name)) continue;

    out.push({ name, unit: unit || '100g', price, cost_price: null, raw: line });
  }
  return out;
};
