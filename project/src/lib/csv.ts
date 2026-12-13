export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cur.push(field);
      field = '';
    } else if (ch === '\n') {
      cur.push(field);
      field = '';
      rows.push(cur);
      cur = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || cur.length > 0) {
    cur.push(field);
    rows.push(cur);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export interface CsvField {
  key: string;
  label: string;
  aliases: string[];
}

export function mapRows(rows: string[][], fields: CsvField[]): Record<string, string>[] {
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s_]+/g, ' '));
  const colToKey: (string | null)[] = headers.map((h) => {
    const f = fields.find((fd) => fd.key === h || fd.aliases.includes(h));
    return f ? f.key : null;
  });

  return rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    r.forEach((val, idx) => {
      const key = colToKey[idx];
      if (key && !(key in obj && obj[key])) obj[key] = val.trim();
    });
    return obj;
  }).filter((o) => Object.values(o).some((v) => v !== ''));
}
