import { jsPDF } from 'jspdf';
import { supabase } from '@/lib/supabase';

export interface InvoicePdfItem {
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface InvoicePdfData {
  invoiceNo: string;
  customerName: string;
  customerPhone?: string | null;
  customerAddress?: string | null;
  items: InvoicePdfItem[];
  subtotal: number;
  discount: number;
  tax: number;
  taxRate?: number | null;
  delivery: number;
  total: number;
  paymentMethod: string;
  paymentStatus?: 'paid' | 'pending' | 'refunded';
  channel: string;
  date?: string;
  dueDate?: string | null;
  notes?: string | null;
}

const money = (n: number) =>
  `Rs. ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fdate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export async function downloadInvoicePdf(inv: InvoicePdfData): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  const { data: info } = await supabase
    .from('company_info')
    .select('brand_name, legal_name, registered_address, gst_number, fssai_licence_no, contact_phone, contact_email, logo_url')
    .eq('id', 1)
    .maybeSingle();

  const brand = info?.brand_name || "Kashyap's Kairuchi";
  const legal = info?.legal_name || 'KK Food Commerce';
  const addr: string = info?.registered_address || '';

  const logo: string | null = info?.logo_url?.startsWith('data:image') ? info.logo_url : null;
  if (logo) {
    try {
      doc.addImage(logo, logo.includes('image/jpeg') ? 'JPEG' : 'PNG', 14, 10, 24, 24);
    } catch {
      // A broken logo should never block the invoice.
    }
  }
  const leftX = logo ? 44 : 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(brand, leftX, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(legal, leftX, 24);
  let yLeft = 29;
  if (addr.trim()) {
    const lines = doc.splitTextToSize(addr.trim(), 88) as string[];
    doc.text(lines, leftX, yLeft);
    yLeft += 4.3 * lines.length;
  }
  const contactBits = [
    info?.gst_number ? `GSTIN: ${info.gst_number}` : '',
    info?.fssai_licence_no ? `FSSAI: ${info.fssai_licence_no}` : '',
    info?.contact_phone || '',
    info?.contact_email || '',
  ].filter(Boolean);
  if (contactBits.length) {
    doc.setFontSize(8.5);
    const contactLines = doc.splitTextToSize(contactBits.join('  |  '), 90) as string[];
    doc.text(contactLines, leftX, yLeft);
    yLeft += 4 * contactLines.length;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('TAX INVOICE', 196, 18, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Invoice #: ${inv.invoiceNo}`, 196, 24, { align: 'right' });
  doc.text(`Date: ${fdate(inv.date ?? new Date().toISOString())}`, 196, 29, { align: 'right' });
  let yRight = 34;
  if (inv.dueDate) {
    doc.text(`Due Date: ${fdate(`${inv.dueDate}T12:00:00`)}`, 196, yRight, { align: 'right' });
    yRight += 5;
  }
  const statusText = (inv.paymentStatus ?? 'paid').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.text(`Status: ${statusText}`, 196, yRight, { align: 'right' });
  yRight += 5;

  const dividerY = Math.max(42, yLeft + 2, yRight + 2);
  doc.setDrawColor(140, 39, 28);
  doc.setLineWidth(0.6);
  doc.line(14, dividerY, 196, dividerY);

  const billY = dividerY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Bill To', 14, billY);
  doc.setFont('helvetica', 'normal');
  doc.text(inv.customerName, 14, billY + 5.5);
  let yBill = billY + 10.5;
  if (inv.customerPhone) {
    doc.setFontSize(9);
    doc.text(`Phone: ${inv.customerPhone}`, 14, yBill);
    yBill += 4.5;
  }
  if (inv.customerAddress && inv.customerAddress.trim()) {
    doc.setFontSize(9);
    const addrLines = doc.splitTextToSize(inv.customerAddress.trim(), 105) as string[];
    doc.text(addrLines, 14, yBill);
    yBill += 4.3 * addrLines.length;
  }

  const channelLabel = inv.channel === 'online' ? 'Online / Dispatch' : 'Counter / Retail';
  doc.setFontSize(9.5);
  doc.text(`Channel: ${channelLabel}`, 196, billY + 5.5, { align: 'right' });
  doc.text(`Payment: ${inv.paymentMethod.replace('_', ' ').toUpperCase()}`, 196, billY + 10.5, { align: 'right' });

  const tableTop = Math.max(yBill + 4, billY + 18);
  doc.setFillColor(252, 240, 207);
  doc.rect(14, tableTop, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Item / Description', 16, tableTop + 5.3);
  doc.text('Qty', 128, tableTop + 5.3, { align: 'right' });
  doc.text('Rate', 156, tableTop + 5.3, { align: 'right' });
  doc.text('Amount', 194, tableTop + 5.3, { align: 'right' });

  let y = tableTop + 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const it of inv.items) {
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    const nameLines = doc.splitTextToSize(it.product_name, 100) as string[];
    doc.text(nameLines, 16, y);
    doc.text(String(it.quantity), 128, y, { align: 'right' });
    doc.text(money(it.unit_price), 156, y, { align: 'right' });
    doc.text(money(it.line_total), 194, y, { align: 'right' });
    y += 4.5 * nameLines.length + 2.5;
    doc.setDrawColor(230, 225, 210);
    doc.setLineWidth(0.2);
    doc.line(14, y - 3.5, 196, y - 3.5);
  }

  y += 4;
  if (y > 235) {
    doc.addPage();
    y = 20;
  }

  const row = (label: string, value: string, bold = false, size = 9.5) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.text(label, 156, y, { align: 'right' });
    doc.text(value, 194, y, { align: 'right' });
    y += bold ? 8 : 6;
  };
  row('Subtotal', money(inv.subtotal));
  if (inv.discount > 0) row('Discount', `- ${money(inv.discount)}`);
  if (inv.tax > 0) row(inv.taxRate ? `Tax / GST (${inv.taxRate}%)` : 'Tax / GST', money(inv.tax));
  if (inv.delivery > 0) row('Delivery / Shipping', money(inv.delivery));
  doc.setDrawColor(140, 39, 28);
  doc.setLineWidth(0.4);
  doc.line(120, y - 4, 196, y - 4);
  row('TOTAL', money(inv.total), true, 12);

  if (inv.notes && inv.notes.trim()) {
    y += 4;
    if (y > 255) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Notes & Payment Terms', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const noteLines = doc.splitTextToSize(inv.notes.trim(), 182) as string[];
    doc.text(noteLines, 14, y + 4.5);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Thank you for your business!', 105, 284, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${brand} - homemade goodness, ground fresh`, 105, 289, { align: 'center' });

  doc.save(`${inv.invoiceNo}.pdf`);
}
