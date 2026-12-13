import * as XLSX from 'xlsx';

export const exportXlsx = (sheetName: string, fileName: string, rows: Record<string, unknown>[]) => {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
};

export const readXlsx = async (file: File): Promise<Record<string, string>[]> => {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const first = wb.SheetNames[0];
  if (!first) return [];
  const ws = wb.Sheets[first];
  return XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: '', raw: false });
};

export const isXlsxFile = (f: File): boolean =>
  /\.(xlsx|xls|xlsm)$/i.test(f.name) || f.type.includes('spreadsheet') || f.type.includes('excel');
