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
  items: InvoicePdfItem[];
  subtotal: number;
  discount: number;
  tax: number;
  delivery: number;
  total: number;
  paymentMethod: string;
  channel: string;
  date?: string;
}

const money = (n: number) =>
  `Rs. ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fdate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export async function downloadInvoicePdf(inv: InvoicePdfData): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  const { data: info } = await supabase
    .from('company_info')
    .select('brand_name, legal_name, registered_address, gst_number, contact_phone, contact_email, logo_url')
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
    const lines = doc.splitTextToSize(addr.trim(), 92) as string[];
    doc.text(lines, leftX, yLeft);
    yLeft += 4.5 * lines.length;
  }
  const contactBits = [info?.gst_number ? `GSTIN: ${info.gst_number}` : '', info?.contact_phone || '', info?.contact_email || ''].filter(Boolean);
  if (contactBits.length) {
    doc.setFontSize(9);
    doc.text(contactBits, leftX, yLeft);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('INVOICE', 196, 18, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`No: ${inv.invoiceNo}`, 196, 24, { align: 'right' });
  doc.text(`Date: ${fdate(inv.date ?? new Date().toISOString())}`, 196, 29, { align: 'right' });
  doc.text(`Payment: ${inv.paymentMethod.replace('_', ' ').toUpperCase()}`, 196, 34, { align: 'right' });

  doc.setDrawColor(140, 39, 28);
  doc.setLineWidth(0.6);
  doc.line(14, 40, 196, 40);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Billed To', 14, 49);
  doc.setFont('helvetica', 'normal');
  doc.text(inv.customerName, 14, 55);
  if (inv.customerPhone) doc.text(inv.customerPhone, 14, 60);
  const channelLabel = inv.channel === 'online' ? 'Online order' : 'Counter sale';
  doc.text(channelLabel, 196, 55, { align: 'right' });

  // Table header
  doc.setFillColor(252, 240, 207);
  doc.rect(14, 66, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Item', 16, 71.3);
  doc.text('Qty', 128, 71.3, { align: 'right' });
  doc.text('Rate', 156, 71.3, { align: 'right' });
  doc.text('Amount', 194, 71.3, { align: 'right' });

  let y = 78;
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

  y = Math.max(y + 2, 60);
  const row = (label: string, value: string, bold = false, size = 9.5) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.text(label, 156, y, { align: 'right' });
    doc.text(value, 194, y, { align: 'right' });
    y += bold ? 8 : 6;
  };
  row('Subtotal', money(inv.subtotal));
  row('Discount', `- ${money(inv.discount)}`);
  row('Tax', money(inv.tax));
  row('Delivery', money(inv.delivery));
  doc.setDrawColor(140, 39, 28);
  doc.setLineWidth(0.4);
  doc.line(120, y - 4, 196, y - 4);
  row('TOTAL', money(inv.total), true, 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Thank you for shopping with us!', 105, 285, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${brand} - homemade goodness, ground fresh`, 105, 290, { align: 'center' });

  doc.save(`${inv.invoiceNo}.pdf`);
}
