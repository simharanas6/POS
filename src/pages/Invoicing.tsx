import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Receipt,
  Download,
  History,
  CalendarDays,
  X,
  Eye,
  CheckCircle2,
  Copy,
  Printer,
  Search,
  FileText,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatDate, generateNumber, logActivity } from '@/lib/utils';
import { downloadInvoicePdf } from '@/lib/invoicePdf';
import { useLiveSync } from '@/hooks/useLiveSync';
import EmptyState from '@/components/EmptyState';
import type { CompanyInfo, Customer, Invoice, InvoiceItem, Product, Stall } from '@/lib/types';

interface DraftLine {
  key: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  stock?: number;
}

interface HistoryLine extends Invoice {
  items?: InvoiceItem[];
}

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (base: string, days: number) => {
  const dt = new Date(`${base}T12:00:00`);
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
};

const makeLineKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function formatCustomerAddress(c: Customer): string {
  return [c.address, c.city, c.state, c.pincode].filter(Boolean).join(', ');
}

function statusBadgeClass(status: Invoice['payment_status']): string {
  if (status === 'paid') return 'bg-emerald-100 text-emerald-800';
  if (status === 'pending') return 'bg-gold-pale text-gold-dark';
  return 'bg-brand-pale text-brand';
}

export default function Invoicing() {
  const { user } = useAuth();
  const [view, setView] = useState<'create' | 'history'>('create');
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [company, setCompany] = useState<CompanyInfo | null>(null);

  // Invoice builder state
  const [invoiceNo, setInvoiceNo] = useState(() => generateNumber('KK-INV'));
  const [billDate, setBillDate] = useState(today());
  const [dueDate, setDueDate] = useState(today());
  const [paymentStatus, setPaymentStatus] = useState<Invoice['payment_status']>('paid');
  const [paymentMethod, setPaymentMethod] = useState<Invoice['payment_method']>('upi');
  const [channel, setChannel] = useState<Invoice['channel']>('counter');
  const [stallId, setStallId] = useState('');

  // Customer / Bill To
  const [customerId, setCustomerId] = useState('');
  const [custSearch, setCustSearch] = useState('');
  const [custOpen, setCustOpen] = useState(false);
  const [billToName, setBillToName] = useState('');
  const [billToPhone, setBillToPhone] = useState('');
  const [billToAddress, setBillToAddress] = useState('');

  // Line items & product picker
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [productQuery, setProductQuery] = useState('');
  const [productPickerOpen, setProductPickerOpen] = useState(false);

  // Charges & notes
  const [discountMode, setDiscountMode] = useState<'flat' | 'percent'>('flat');
  const [discountVal, setDiscountVal] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [deliveryCharge, setDeliveryCharge] = useState('0');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewDraft, setPreviewDraft] = useState(false);

  // Invoice register state
  const [history, setHistory] = useState<HistoryLine[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Invoice['payment_status']>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | Invoice['channel']>('all');
  const [detail, setDetail] = useState<HistoryLine | null>(null);

  const loadMasterData = async () => {
    const [prodRes, custRes, stallRes, compRes] = await Promise.all([
      supabase.from('products').select('*').eq('is_active', true).order('name'),
      supabase.from('customers').select('*').order('name'),
      supabase.from('stalls').select('*').neq('status', 'closed').order('name'),
      supabase.from('company_info').select('*').eq('id', 1).maybeSingle(),
    ]);
    setProducts((prodRes.data ?? []) as Product[]);
    setCustomers((custRes.data ?? []) as Customer[]);
    setStalls((stallRes.data ?? []) as Stall[]);
    setCompany((compRes.data as CompanyInfo | null) ?? null);
  };

  const fetchHistory = async () => {
    setHistoryLoading(true);
    const [invRes, itemRes] = await Promise.all([
      supabase.from('invoices').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('invoice_items').select('*').limit(5000),
    ]);
    const items = (itemRes.data ?? []) as InvoiceItem[];
    const rows = ((invRes.data ?? []) as Invoice[]).map((inv) => ({
      ...inv,
      items: items.filter((it) => it.invoice_id === inv.id),
    }));
    setHistory(rows);
    setHistoryLoading(false);
  };

  useEffect(() => {
    void loadMasterData();
    void fetchHistory();
  }, []);

  useLiveSync(['invoices', 'invoice_items', 'products', 'customers'], () => {
    void fetchHistory();
  });

  const filteredProducts = useMemo(() => {
    const t = productQuery.trim().toLowerCase();
    if (!t) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(t) ||
        (p.sku ?? '').toLowerCase().includes(t) ||
        p.category.toLowerCase().includes(t)
    );
  }, [products, productQuery]);

  const customerMatches = useMemo(() => {
    const t = custSearch.trim().toLowerCase();
    if (!t) return customers.slice(0, 6);
    return customers
      .filter((c) => c.name.toLowerCase().includes(t) || (c.phone ?? '').includes(t))
      .slice(0, 8);
  }, [customers, custSearch]);

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const selectCustomer = (c: Customer) => {
    setCustomerId(c.id);
    setBillToName(c.name);
    setBillToPhone(c.phone ?? '');
    setBillToAddress(formatCustomerAddress(c));
    setCustSearch('');
    setCustOpen(false);
  };

  const clearCustomer = () => {
    setCustomerId('');
    setBillToName('');
    setBillToPhone('');
    setBillToAddress('');
    setCustSearch('');
  };

  const addCatalogItem = (p: Product) => {
    setMessage(null);
    setError(null);
    setLines((prev) => {
      const existing = prev.find((l) => l.product_id === p.id);
      if (existing) {
        return prev.map((l) => (l.product_id === p.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          key: makeLineKey(),
          product_id: p.id,
          product_name: `${p.name} (${p.unit})`,
          quantity: 1,
          unit_price: Number(p.price) || 0,
          stock: Number(p.stock) || 0,
        },
      ];
    });
    setProductQuery('');
    setProductPickerOpen(false);
  };

  const addCustomItem = () => {
    setMessage(null);
    setError(null);
    setLines((prev) => [
      ...prev,
      {
        key: makeLineKey(),
        product_id: null,
        product_name: '',
        quantity: 1,
        unit_price: 0,
      },
    ]);
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const removeLine = (key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const subtotal = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unit_price) || 0), 0);
  const rawDiscount = Math.max(0, Number(discountVal) || 0);
  const discountAmount =
    discountMode === 'percent' ? Math.min(subtotal, (subtotal * Math.min(100, rawDiscount)) / 100) : Math.min(subtotal, rawDiscount);
  const taxRateNum = Math.max(0, Number(taxRate) || 0);
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxAmount = (taxableBase * taxRateNum) / 100;
  const deliveryNum = Math.max(0, Number(deliveryCharge) || 0);
  const total = Math.max(0, taxableBase + taxAmount + deliveryNum);

  const resetDraft = () => {
    setInvoiceNo(generateNumber('KK-INV'));
    setBillDate(today());
    setDueDate(today());
    setPaymentStatus('paid');
    setPaymentMethod('upi');
    setChannel('counter');
    setStallId('');
    clearCustomer();
    setLines([]);
    setDiscountMode('flat');
    setDiscountVal('0');
    setTaxRate('0');
    setDeliveryCharge('0');
    setNotes('');
  };

  const saveInvoice = async (downloadPdfAfter: boolean) => {
    setError(null);
    setMessage(null);

    const validLines = lines.filter((l) => l.product_name.trim() && Number(l.quantity) > 0);
    if (validLines.length === 0) {
      setError('Add at least one line item with a name and quantity greater than 0.');
      return;
    }

    const cleanInvoiceNo = invoiceNo.trim() || generateNumber('KK-INV');
    const resolvedName = selectedCustomer ? selectedCustomer.name : billToName.trim() || 'Walk-in Customer';
    if (!selectedCustomer && !billToName.trim() && (channel === 'online' || paymentStatus === 'pending')) {
      setError('Customer name is required for online or pending invoices.');
      return;
    }
    if (billDate > today()) {
      setError('Invoice date cannot be in the future.');
      return;
    }

    setSaving(true);
    try {
      let finalCustomerId: string | null = customerId || null;
      if (!finalCustomerId && billToName.trim()) {
        const { data: newCust, error: custErr } = await supabase
          .from('customers')
          .insert({
            name: billToName.trim(),
            phone: billToPhone.trim() || null,
            address: billToAddress.trim() || null,
          })
          .select('*')
          .single();
        if (custErr) throw custErr;
        finalCustomerId = (newCust as Customer).id;
        setCustomers((cs) => [...cs, newCust as Customer]);
      }

      const { data: inv, error: invErr } = await supabase
        .from('invoices')
        .insert({
          invoice_no: cleanInvoiceNo,
          customer_id: finalCustomerId,
          customer_name: resolvedName,
          customer_phone: (selectedCustomer?.phone ?? billToPhone.trim()) || null,
          customer_address: (billToAddress.trim() || (selectedCustomer ? formatCustomerAddress(selectedCustomer) : '')) || null,
          subtotal,
          discount: discountAmount,
          tax: taxAmount,
          tax_rate: taxRateNum,
          delivery_charge: deliveryNum,
          total,
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          channel,
          stall_id: stallId || null,
          invoice_date: billDate,
          due_date: dueDate || null,
          notes: notes.trim() || null,
          created_by: user?.id ?? null,
        })
        .select('id, invoice_no')
        .single();
      if (invErr) throw invErr;

      const invoiceId = (inv as { id: string }).id;
      const itemsToSave: Omit<InvoiceItem, 'id' | 'invoice_id'>[] = validLines.map((l) => ({
        product_id: l.product_id,
        product_name: l.product_name.trim(),
        quantity: Number(l.quantity),
        unit_price: Number(l.unit_price) || 0,
        line_total: (Number(l.quantity) || 0) * (Number(l.unit_price) || 0),
      }));

      const { error: itemsErr } = await supabase.from('invoice_items').insert(
        itemsToSave.map((it) => ({ ...it, invoice_id: invoiceId }))
      );
      if (itemsErr) throw itemsErr;

      // Deduct stock for catalog items on current-dated non-refunded invoices
      if (billDate === today() && paymentStatus !== 'refunded') {
        for (const l of validLines) {
          if (!l.product_id) continue;
          const prod = products.find((p) => p.id === l.product_id);
          if (!prod) continue;
          const nextStock = Math.max(0, Number(prod.stock) - Number(l.quantity));
          await supabase
            .from('products')
            .update({ stock: nextStock, updated_at: new Date().toISOString() })
            .eq('id', prod.id);
        }
      }

      if (user) {
        logActivity(
          'Invoice created',
          `${cleanInvoiceNo} · ${resolvedName} · ${formatCurrency(total)} (${paymentStatus})`,
          user.user_id,
          user.id
        );
      }

      if (channel === 'online' && billDate === today() && paymentStatus !== 'refunded') {
        await supabase.from('orders').insert({
          order_no: generateNumber('KK-ORD'),
          customer_id: finalCustomerId,
          customer_name: resolvedName,
          items_summary: itemsToSave.map((i) => `${i.product_name} × ${i.quantity}`).join(', '),
          total,
          status: 'pending',
          notes: `From invoice ${cleanInvoiceNo}${deliveryNum > 0 ? ` · delivery ${formatCurrency(deliveryNum)}` : ''}`,
        });
      } else if (stallId && billDate === today() && paymentStatus !== 'refunded') {
        await supabase.from('stall_sales').insert(
          validLines
            .filter((l) => l.product_id)
            .map((l) => ({
              stall_id: stallId,
              product_id: l.product_id,
              customer_id: finalCustomerId,
              customer_name: resolvedName === 'Walk-in Customer' ? null : resolvedName,
              quantity: Number(l.quantity),
              unit_price: Number(l.unit_price) || 0,
              line_total: (Number(l.quantity) || 0) * (Number(l.unit_price) || 0),
              sold_by: user?.id ?? null,
            }))
        );
      }

      // Only log income in Accounts once the invoice is actually paid
      if (paymentStatus === 'paid') {
        await supabase.from('transactions').insert({
          type: 'income',
          category: 'sales',
          amount: total,
          description: `${cleanInvoiceNo} · ${resolvedName}`,
          reference: cleanInvoiceNo,
          transaction_date: billDate,
          created_by: user?.id ?? null,
        });
      }

      if (downloadPdfAfter) {
        try {
          await downloadInvoicePdf({
            invoiceNo: cleanInvoiceNo,
            customerName: resolvedName,
            customerPhone: (selectedCustomer?.phone ?? billToPhone.trim()) || null,
            customerAddress: (billToAddress.trim() || (selectedCustomer ? formatCustomerAddress(selectedCustomer) : '')) || null,
            items: itemsToSave,
            subtotal,
            discount: discountAmount,
            tax: taxAmount,
            taxRate: taxRateNum,
            delivery: deliveryNum,
            total,
            paymentMethod,
            paymentStatus,
            channel,
            date: `${billDate}T12:00:00`,
            dueDate: dueDate || null,
            notes: notes.trim() || null,
          });
        } catch {
          // Saved cleanly even if PDF fails
        }
      }

      setMessage(`Invoice ${cleanInvoiceNo} saved (${paymentStatus}) · ${formatCurrency(total)}`);
      resetDraft();
      await Promise.all([loadMasterData(), fetchHistory()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the invoice.');
    } finally {
      setSaving(false);
    }
  };

  const markAsPaid = async (inv: HistoryLine) => {
    if (inv.payment_status === 'paid') return;
    await supabase.from('invoices').update({ payment_status: 'paid' }).eq('id', inv.id);
    await supabase.from('transactions').insert({
      type: 'income',
      category: 'sales',
      amount: Number(inv.total),
      description: `${inv.invoice_no} · ${inv.customer_name}`,
      reference: inv.invoice_no,
      transaction_date: today(),
      created_by: user?.id ?? null,
    });
    if (user) {
      logActivity('Invoice paid', `${inv.invoice_no} · ${formatCurrency(Number(inv.total))}`, user.user_id, user.id);
    }
    setMessage(`Invoice ${inv.invoice_no} marked as Paid.`);
    if (detail?.id === inv.id) {
      setDetail({ ...inv, payment_status: 'paid' });
    }
    void fetchHistory();
  };

  const duplicateInvoice = (inv: HistoryLine) => {
    setInvoiceNo(generateNumber('KK-INV'));
    setBillDate(today());
    setDueDate(today());
    setPaymentStatus('pending');
    setPaymentMethod(inv.payment_method);
    setChannel(inv.channel);
    setStallId(inv.stall_id ?? '');
    if (inv.customer_id) {
      const found = customers.find((c) => c.id === inv.customer_id);
      if (found) selectCustomer(found);
      else {
        setCustomerId('');
        setBillToName(inv.customer_name);
        setBillToPhone(inv.customer_phone ?? '');
        setBillToAddress(inv.customer_address ?? '');
      }
    } else {
      setCustomerId('');
      setBillToName(inv.customer_name === 'Walk-in Customer' ? '' : inv.customer_name);
      setBillToPhone(inv.customer_phone ?? '');
      setBillToAddress(inv.customer_address ?? '');
    }
    setLines(
      (inv.items ?? []).map((it) => ({
        key: makeLineKey(),
        product_id: it.product_id,
        product_name: it.product_name,
        quantity: Number(it.quantity),
        unit_price: Number(it.unit_price),
      }))
    );
    setDiscountMode('flat');
    setDiscountVal(String(Number(inv.discount) || 0));
    setTaxRate(String(Number(inv.tax_rate) || 0));
    setDeliveryCharge(String(Number(inv.delivery_charge) || 0));
    setNotes(inv.notes ?? '');
    setDetail(null);
    setView('create');
    setMessage(`Duplicated items from ${inv.invoice_no} into a new draft.`);
  };

  const deleteInvoice = async (inv: HistoryLine) => {
    if (!window.confirm(`Delete invoice ${inv.invoice_no} for ${inv.customer_name}?`)) return;
    await supabase.from('invoice_items').delete().eq('invoice_id', inv.id);
    await supabase.from('invoices').delete().eq('id', inv.id);
    if (detail?.id === inv.id) setDetail(null);
    void fetchHistory();
  };

  const reDownload = async (h: HistoryLine) => {
    try {
      const cust = h.customer_id ? customers.find((c) => c.id === h.customer_id) : undefined;
      await downloadInvoicePdf({
        invoiceNo: h.invoice_no,
        customerName: h.customer_name,
        customerPhone: h.customer_phone ?? cust?.phone ?? null,
        customerAddress: h.customer_address ?? (cust ? formatCustomerAddress(cust) : null),
        items: h.items ?? [],
        subtotal: Number(h.subtotal),
        discount: Number(h.discount),
        tax: Number(h.tax),
        taxRate: h.tax_rate ?? null,
        delivery: Number(h.delivery_charge),
        total: Number(h.total),
        paymentMethod: h.payment_method,
        paymentStatus: h.payment_status,
        channel: h.channel,
        date: `${h.invoice_date}T12:00:00`,
        dueDate: h.due_date ?? null,
        notes: h.notes ?? null,
      });
    } catch {
      setError('Could not generate the PDF. Try again.');
    }
  };

  const registerStats = useMemo(() => {
    const paid = history.filter((h) => h.payment_status === 'paid').reduce((s, h) => s + Number(h.total), 0);
    const pendingList = history.filter((h) => h.payment_status === 'pending');
    const pending = pendingList.reduce((s, h) => s + Number(h.total), 0);
    const refunded = history.filter((h) => h.payment_status === 'refunded').reduce((s, h) => s + Number(h.total), 0);
    const billed = history.filter((h) => h.payment_status !== 'refunded').reduce((s, h) => s + Number(h.total), 0);
    return { paid, pending, pendingCount: pendingList.length, refunded, billed };
  }, [history]);

  const filteredHistory = useMemo(() => {
    const t = historySearch.trim().toLowerCase();
    return history.filter((h) => {
      if (statusFilter !== 'all' && h.payment_status !== statusFilter) return false;
      if (channelFilter !== 'all' && h.channel !== channelFilter) return false;
      if (!t) return true;
      return (
        h.invoice_no.toLowerCase().includes(t) ||
        h.customer_name.toLowerCase().includes(t) ||
        (h.notes ?? '').toLowerCase().includes(t)
      );
    });
  }, [history, historySearch, statusFilter, channelFilter]);

  const previewInvoiceData: HistoryLine | null = previewDraft
    ? {
        id: 'draft',
        invoice_no: invoiceNo.trim() || 'DRAFT',
        customer_id: customerId || null,
        customer_name: selectedCustomer ? selectedCustomer.name : billToName.trim() || 'Walk-in Customer',
        customer_phone: (selectedCustomer?.phone ?? billToPhone.trim()) || null,
        customer_address: (billToAddress.trim() || (selectedCustomer ? formatCustomerAddress(selectedCustomer) : '')) || null,
        subtotal,
        discount: discountAmount,
        tax: taxAmount,
        tax_rate: taxRateNum,
        delivery_charge: deliveryNum,
        total,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        channel,
        stall_id: stallId || null,
        invoice_date: billDate,
        due_date: dueDate || null,
        notes: notes.trim() || null,
        created_by: user?.id ?? null,
        created_at: new Date().toISOString(),
        items: lines.map((l) => ({
          id: l.key,
          product_id: l.product_id,
          product_name: l.product_name.trim() || 'Item',
          quantity: Number(l.quantity) || 0,
          unit_price: Number(l.unit_price) || 0,
          line_total: (Number(l.quantity) || 0) * (Number(l.unit_price) || 0),
        })),
      }
    : detail;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Invoicing</h1>
          <p className="text-ink-soft text-sm mt-1">
            Create, preview, issue, and track customer invoices and payments.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setView('create')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              view === 'create' ? 'bg-brand text-white' : 'bg-white text-ink-soft border border-ink/10 hover:bg-cream'
            }`}
          >
            <FileText className="w-4 h-4" /> New Invoice
          </button>
          <button
            onClick={() => setView('history')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              view === 'history' ? 'bg-brand text-white' : 'bg-white text-ink-soft border border-ink/10 hover:bg-cream'
            }`}
          >
            <History className="w-4 h-4" />
            All Invoices
            {registerStats.pendingCount > 0 && (
              <span
                className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  view === 'history' ? 'bg-gold text-brand' : 'bg-gold-pale text-gold-dark'
                }`}
              >
                {registerStats.pendingCount} due
              </span>
            )}
          </button>
        </div>
      </div>

      {message && (
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          <span className="flex items-center gap-2">
            <Receipt className="w-4 h-4 shrink-0" /> {message}
          </span>
          <button onClick={() => setMessage(null)} className="text-emerald-700 hover:text-emerald-900" aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-xl bg-brand-pale/60 border border-brand-pale px-4 py-3 text-sm text-brand font-medium">
          {error}
        </div>
      )}

      {view === 'create' ? (
        <div className="mt-5 space-y-5">
          {/* Top two cards: Invoice Details & Bill To */}
          <div className="grid lg:grid-cols-2 gap-5">
            {/* Invoice Metadata */}
            <div className="card p-4 md:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-ink">Invoice Details</h2>
                <button
                  type="button"
                  onClick={() => setInvoiceNo(generateNumber('KK-INV'))}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Regenerate #
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Invoice #</label>
                  <input
                    className="input font-semibold"
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    placeholder="KK-INV-20261213-1001"
                  />
                </div>
                <div>
                  <label className="label">Payment Status</label>
                  <select
                    className="input"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as Invoice['payment_status'])}
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending (Due)</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
                <div>
                  <label className="label">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" /> Invoice Date
                    </span>
                  </label>
                  <input
                    className="input"
                    type="date"
                    max={today()}
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value || today())}
                  />
                  {billDate !== today() && (
                    <p className="text-xs text-gold-dark mt-1 font-medium">Historic invoice — current stock won't change.</p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="label mb-0">Due Date</label>
                    <div className="flex gap-1.5 text-[11px] font-semibold">
                      {[
                        ['Today', 0],
                        ['+7d', 7],
                        ['+15d', 15],
                        ['+30d', 30],
                      ].map(([lbl, d]) => (
                        <button
                          key={lbl as string}
                          type="button"
                          onClick={() => setDueDate(addDays(billDate, d as number))}
                          className="text-brand hover:underline"
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    className="input"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Payment Method</label>
                  <select
                    className="input"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as Invoice['payment_method'])}
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="label">Channel</label>
                  <select
                    className="input"
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as Invoice['channel'])}
                  >
                    <option value="counter">Counter / Retail</option>
                    <option value="online">Online / Dispatch</option>
                  </select>
                </div>
              </div>
              {stalls.length > 0 && channel === 'counter' && (
                <div>
                  <label className="label">Stall / Event (Optional)</label>
                  <select className="input" value={stallId} onChange={(e) => setStallId(e.target.value)}>
                    <option value="">— Main Shop / Office —</option>
                    {stalls.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.location ? ` · ${s.location}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Bill To / Customer */}
            <div className="card p-4 md:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-ink">Bill To</h2>
                {selectedCustomer && (
                  <button type="button" onClick={clearCustomer} className="text-xs font-semibold text-brand hover:underline">
                    Clear customer
                  </button>
                )}
              </div>

              <div className="relative">
                <label className="label">Select Existing Customer</label>
                {selectedCustomer ? (
                  <div className="rounded-lg border border-gold bg-gold-pale/30 px-3 py-2.5">
                    <p className="text-sm font-semibold text-ink">{selectedCustomer.name}</p>
                    <p className="text-xs text-ink-soft mt-0.5">
                      {[selectedCustomer.phone, selectedCustomer.email].filter(Boolean).join(' · ') || 'No contact info'}
                    </p>
                  </div>
                ) : (
                  <div className="relative">
                    <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      className="input pl-9"
                      placeholder="Search saved customer by name or phone…"
                      value={custSearch}
                      onChange={(e) => {
                        setCustSearch(e.target.value);
                        setCustOpen(true);
                      }}
                      onFocus={() => setCustOpen(true)}
                      onBlur={() => setTimeout(() => setCustOpen(false), 160)}
                    />
                  </div>
                )}
                {custOpen && !selectedCustomer && customerMatches.length > 0 && (
                  <ul className="absolute z-20 mt-1 w-full rounded-lg border border-ink/10 bg-white shadow-lift max-h-56 overflow-y-auto">
                    {customerMatches.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => selectCustomer(c)}
                          className="w-full text-left px-3 py-2 hover:bg-cream transition-colors"
                        >
                          <p className="text-sm font-semibold text-ink">{c.name}</p>
                          <p className="text-xs text-ink-faint">
                            {c.phone ?? 'No phone'}
                            {c.city ? ` · ${c.city}` : ''}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">{selectedCustomer ? 'Billed Name' : 'Customer Name (or Walk-in)'}</label>
                  <input
                    className="input"
                    value={billToName}
                    disabled={Boolean(selectedCustomer)}
                    onChange={(e) => setBillToName(e.target.value)}
                    placeholder="Walk-in Customer"
                  />
                </div>
                <div>
                  <label className="label">Phone</label>
                  <input
                    className="input"
                    value={billToPhone}
                    onChange={(e) => setBillToPhone(e.target.value)}
                    placeholder="Phone number"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Billing Address</label>
                  <input
                    className="input"
                    value={billToAddress}
                    onChange={(e) => setBillToAddress(e.target.value)}
                    placeholder="Street, city, state, pincode"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Line Items Card */}
          <div className="card p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display font-bold text-lg text-ink">Line Items</h2>
                <p className="text-xs text-ink-faint">Add products from your catalog or insert custom line items with editable rates.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className="input pl-9 py-2"
                    placeholder="Add product by name or SKU…"
                    value={productQuery}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setProductPickerOpen(true);
                    }}
                    onFocus={() => setProductPickerOpen(true)}
                    onBlur={() => setTimeout(() => setProductPickerOpen(false), 180)}
                  />
                  {productPickerOpen && (
                    <ul className="absolute z-20 right-0 mt-1 w-80 rounded-lg border border-ink/10 bg-white shadow-lift max-h-64 overflow-y-auto">
                      {filteredProducts.length === 0 ? (
                        <li className="px-3 py-2.5 text-xs text-ink-faint">No matching active products.</li>
                      ) : (
                        filteredProducts.map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              onClick={() => addCatalogItem(p)}
                              className="w-full text-left px-3 py-2 hover:bg-cream transition-colors flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-ink truncate">{p.name}</p>
                                <p className="text-xs text-ink-faint">
                                  {p.unit}
                                  {p.sku ? ` · ${p.sku}` : ''} · Stock: {p.stock}
                                </p>
                              </div>
                              <span className="text-xs font-bold text-brand shrink-0">{formatCurrency(p.price)}</span>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
                <button type="button" onClick={addCustomItem} className="btn-secondary py-2">
                  <Plus className="w-4 h-4" /> Add Custom Item
                </button>
              </div>
            </div>

            {lines.length === 0 ? (
              <div className="rounded-xl border border-dashed border-ink/15 bg-cream/30 py-8 text-center">
                <p className="text-sm font-semibold text-ink">No items on this invoice yet</p>
                <p className="text-xs text-ink-faint mt-1">Search your product catalog above or click a quick-add product below.</p>
                {products.length > 0 && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2 px-4">
                    {products.slice(0, 6).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addCatalogItem(p)}
                        className="rounded-lg border border-ink/10 bg-white hover:border-gold hover:bg-gold-pale/40 px-3 py-1.5 text-xs font-medium text-ink transition-colors"
                      >
                        + {p.name} ({p.unit}) · {formatCurrency(p.price)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10">
                      <th className="py-2.5 pr-3 font-semibold">Item / Description</th>
                      <th className="py-2.5 px-2 font-semibold w-28">Qty</th>
                      <th className="py-2.5 px-2 font-semibold w-32">Rate (₹)</th>
                      <th className="py-2.5 px-2 font-semibold text-right w-32">Amount</th>
                      <th className="py-2.5 pl-2 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {lines.map((l) => {
                      const lineAmount = (Number(l.quantity) || 0) * (Number(l.unit_price) || 0);
                      return (
                        <tr key={l.key}>
                          <td className="py-2.5 pr-3">
                            <input
                              className="input py-1.5"
                              value={l.product_name}
                              onChange={(e) => updateLine(l.key, { product_name: e.target.value })}
                              placeholder="Item or service description"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              className="input py-1.5 text-right"
                              type="number"
                              min="0.01"
                              step="any"
                              value={l.quantity}
                              onChange={(e) => updateLine(l.key, { quantity: Number(e.target.value) })}
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              className="input py-1.5 text-right"
                              type="number"
                              min="0"
                              step="0.01"
                              value={l.unit_price}
                              onChange={(e) => updateLine(l.key, { unit_price: Number(e.target.value) })}
                            />
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-ink whitespace-nowrap">
                            {formatCurrency(lineAmount)}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeLine(l.key)}
                              className="p-1.5 rounded-lg hover:bg-brand-pale text-brand"
                              aria-label="Remove line"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bottom two cards: Notes / Terms & Totals / Actions */}
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="card p-4 md:p-5 space-y-3">
              <h2 className="font-display font-bold text-lg text-ink">Notes &amp; Payment Terms</h2>
              <textarea
                className="input min-h-[124px]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Payment due within 7 days via UPI or NEFT. Freshly ground spices — store in an airtight container."
              />
              {channel === 'online' && billDate === today() && paymentStatus !== 'refunded' && (
                <p className="text-xs text-ink-soft">
                  Online invoices automatically create a dispatch entry in <strong>Order Tracking</strong>.
                </p>
              )}
            </div>

            <div className="card p-4 md:p-5 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="label mb-0">Discount</label>
                    <button
                      type="button"
                      onClick={() => setDiscountMode((m) => (m === 'flat' ? 'percent' : 'flat'))}
                      className="text-[11px] font-bold text-brand hover:underline"
                    >
                      {discountMode === 'flat' ? '₹ Fixed' : '% Pct'}
                    </button>
                  </div>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountVal}
                    onChange={(e) => setDiscountVal(e.target.value)}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="label mb-0">GST %</label>
                    <div className="flex gap-1 text-[11px] font-semibold">
                      {[0, 5, 12, 18].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTaxRate(String(r))}
                          className={`hover:underline ${Number(taxRate) === r ? 'text-brand font-bold' : 'text-ink-faint'}`}
                        >
                          {r}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Shipping ₹</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={deliveryCharge}
                    onChange={(e) => setDeliveryCharge(e.target.value)}
                  />
                </div>
              </div>

              <div className="bg-cream rounded-lg px-4 py-3 space-y-1 text-sm">
                <div className="flex justify-between text-ink-soft">
                  <span>Subtotal</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-ink-soft">
                    <span>Discount{discountMode === 'percent' ? ` (${rawDiscount}%)` : ''}</span>
                    <span>− {formatCurrency(discountAmount)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between text-ink-soft">
                    <span>Tax / GST ({taxRateNum}%)</span>
                    <span>{formatCurrency(taxAmount)}</span>
                  </div>
                )}
                {deliveryNum > 0 && (
                  <div className="flex justify-between text-ink-soft">
                    <span>Shipping / Delivery</span>
                    <span>{formatCurrency(deliveryNum)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-ink text-base pt-1.5 border-t border-ink/10">
                  <span>Invoice Total</span>
                  <span>{formatCurrency(total)}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={lines.length === 0}
                  onClick={() => setPreviewDraft(true)}
                  className="btn-secondary flex-1"
                >
                  <Eye className="w-4 h-4" /> Preview
                </button>
                <button
                  type="button"
                  disabled={saving || lines.length === 0}
                  onClick={() => void saveInvoice(false)}
                  className="btn-secondary flex-1"
                >
                  {saving ? 'Saving…' : 'Save Invoice'}
                </button>
                <button
                  type="button"
                  disabled={saving || lines.length === 0}
                  onClick={() => void saveInvoice(true)}
                  className="btn-primary flex-1 min-w-[190px]"
                >
                  <Download className="w-4 h-4" /> {saving ? 'Saving…' : 'Save & Download PDF'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Invoice Register / History */
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Total Billed</p>
              <p className="font-display text-xl font-bold text-ink mt-1">{formatCurrency(registerStats.billed)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Collected (Paid)</p>
              <p className="font-display text-xl font-bold text-emerald-700 mt-1">{formatCurrency(registerStats.paid)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Outstanding Due</p>
              <p className="font-display text-xl font-bold text-gold-dark mt-1">{formatCurrency(registerStats.pending)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Refunded</p>
              <p className="font-display text-xl font-bold text-brand mt-1">{formatCurrency(registerStats.refunded)}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className="input pl-9"
                placeholder="Search invoice #, customer, or notes…"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
              />
            </div>
            <select
              className="input w-auto"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending (Due)</option>
              <option value="refunded">Refunded</option>
            </select>
            <select
              className="input w-auto"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as typeof channelFilter)}
            >
              <option value="all">All Channels</option>
              <option value="counter">Counter</option>
              <option value="online">Online</option>
            </select>
          </div>

          {historyLoading ? (
            <p className="mt-6 text-sm text-ink-faint">Loading invoices…</p>
          ) : filteredHistory.length === 0 ? (
            <div className="card pb-8">
              <EmptyState
                icon={<History className="w-6 h-6" />}
                title="No invoices match"
                hint="Create a new invoice or clear the search filters."
              />
              <div className="flex justify-center">
                <button onClick={() => setView('create')} className="btn-primary">
                  <Plus className="w-4 h-4" /> New Invoice
                </button>
              </div>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[820px]">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10 bg-cream/50">
                      <th className="px-5 py-3 font-semibold">Invoice #</th>
                      <th className="px-4 py-3 font-semibold">Issue / Due</th>
                      <th className="px-4 py-3 font-semibold">Customer</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Channel</th>
                      <th className="px-4 py-3 font-semibold">Method</th>
                      <th className="px-4 py-3 font-semibold text-right">Total</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {filteredHistory.map((h) => (
                      <tr key={h.id} className="hover:bg-cream/40 transition-colors">
                        <td className="px-5 py-3.5 font-semibold text-ink whitespace-nowrap">{h.invoice_no}</td>
                        <td className="px-4 py-3.5 text-ink-soft whitespace-nowrap">
                          <div>{formatDate(h.invoice_date)}</div>
                          {h.due_date && h.payment_status === 'pending' && (
                            <div className="text-[11px] text-gold-dark font-medium">Due {formatDate(h.due_date)}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-ink">
                          <div className="font-medium">{h.customer_name}</div>
                          {h.customer_phone && <div className="text-xs text-ink-faint">{h.customer_phone}</div>}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`badge capitalize ${statusBadgeClass(h.payment_status)}`}>{h.payment_status}</span>
                        </td>
                        <td className="px-4 py-3.5 text-ink-soft capitalize">{h.channel}</td>
                        <td className="px-4 py-3.5 text-ink-soft uppercase text-xs font-medium">
                          {h.payment_method.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-ink whitespace-nowrap">
                          {formatCurrency(h.total)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex justify-end items-center gap-1">
                            {h.payment_status === 'pending' && (
                              <button
                                onClick={() => void markAsPaid(h)}
                                className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-700"
                                title="Mark as Paid"
                                aria-label="Mark as Paid"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => setDetail(h)}
                              className="p-1.5 rounded-lg hover:bg-cream text-ink-soft hover:text-ink"
                              title="View / Print Preview"
                              aria-label="Preview"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => void reDownload(h)}
                              className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft hover:text-gold-dark"
                              title="Download PDF"
                              aria-label="Download PDF"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => duplicateInvoice(h)}
                              className="p-1.5 rounded-lg hover:bg-cream text-ink-soft hover:text-ink"
                              title="Duplicate Invoice"
                              aria-label="Duplicate"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => void deleteInvoice(h)}
                              className="p-1.5 rounded-lg hover:bg-brand-pale text-brand"
                              title="Delete Invoice"
                              aria-label="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Formatted Tax Invoice Preview Modal */}
      {previewInvoiceData && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-6"
          onClick={() => {
            setPreviewDraft(false);
            setDetail(null);
          }}
        >
          <div
            className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-lift max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-ink/10 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <p className="font-display font-bold text-ink">
                  {previewDraft ? 'Invoice Preview (Unsaved Draft)' : previewInvoiceData.invoice_no}
                </p>
                <span className={`badge capitalize ${statusBadgeClass(previewInvoiceData.payment_status)}`}>
                  {previewInvoiceData.payment_status}
                </span>
              </div>
              <button
                onClick={() => {
                  setPreviewDraft(false);
                  setDetail(null);
                }}
                className="p-2 rounded-lg hover:bg-cream text-ink-soft"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Seller & Invoice Header */}
              <div className="flex flex-wrap justify-between gap-4 border-b-2 border-brand pb-5">
                <div className="flex items-start gap-3">
                  {company?.logo_url && (
                    <img src={company.logo_url} alt="Company logo" className="w-14 h-14 object-contain rounded-lg border border-ink/10" />
                  )}
                  <div>
                    <p className="font-display font-bold text-xl text-brand">
                      {company?.brand_name || "Kashyap's Kairuchi"}
                    </p>
                    <p className="text-xs font-semibold text-ink">{company?.legal_name || 'KK Food Commerce'}</p>
                    {company?.registered_address && (
                      <p className="text-xs text-ink-soft mt-1 max-w-xs">{company.registered_address}</p>
                    )}
                    <p className="text-xs text-ink-faint mt-1">
                      {[
                        company?.gst_number ? `GSTIN: ${company.gst_number}` : '',
                        company?.fssai_licence_no ? `FSSAI: ${company.fssai_licence_no}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-display text-lg font-bold tracking-wide text-ink">TAX INVOICE</p>
                  <p className="text-sm font-semibold text-ink mt-1">{previewInvoiceData.invoice_no}</p>
                  <p className="text-xs text-ink-soft mt-1">Issued: {formatDate(previewInvoiceData.invoice_date)}</p>
                  {previewInvoiceData.due_date && (
                    <p className="text-xs text-ink-soft">Due: {formatDate(previewInvoiceData.due_date)}</p>
                  )}
                </div>
              </div>

              {/* Bill To */}
              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Bill To</p>
                  <p className="font-semibold text-ink mt-1">{previewInvoiceData.customer_name}</p>
                  {previewInvoiceData.customer_phone && (
                    <p className="text-xs text-ink-soft mt-0.5">{previewInvoiceData.customer_phone}</p>
                  )}
                  {previewInvoiceData.customer_address && (
                    <p className="text-xs text-ink-soft mt-0.5">{previewInvoiceData.customer_address}</p>
                  )}
                </div>
                <div className="sm:text-right">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Billing Info</p>
                  <p className="text-xs text-ink-soft mt-1 capitalize">Channel: {previewInvoiceData.channel}</p>
                  <p className="text-xs text-ink-soft mt-0.5 uppercase">
                    Method: {previewInvoiceData.payment_method.replace('_', ' ')}
                  </p>
                </div>
              </div>

              {/* Items Table */}
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-y border-ink/10 bg-cream/60">
                    <th className="py-2.5 px-3 font-semibold">Item / Description</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Rate</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {(previewInvoiceData.items ?? []).map((it, idx) => (
                    <tr key={it.id ?? idx}>
                      <td className="py-2.5 px-3 text-ink">{it.product_name}</td>
                      <td className="py-2.5 px-3 text-right text-ink-soft">{it.quantity}</td>
                      <td className="py-2.5 px-3 text-right text-ink-soft">{formatCurrency(it.unit_price)}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-ink">{formatCurrency(it.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-full sm:w-72 bg-cream rounded-lg px-4 py-3 space-y-1 text-sm">
                  <div className="flex justify-between text-ink-soft">
                    <span>Subtotal</span>
                    <span>{formatCurrency(Number(previewInvoiceData.subtotal))}</span>
                  </div>
                  {Number(previewInvoiceData.discount) > 0 && (
                    <div className="flex justify-between text-ink-soft">
                      <span>Discount</span>
                      <span>− {formatCurrency(Number(previewInvoiceData.discount))}</span>
                    </div>
                  )}
                  {Number(previewInvoiceData.tax) > 0 && (
                    <div className="flex justify-between text-ink-soft">
                      <span>
                        Tax / GST{previewInvoiceData.tax_rate ? ` (${previewInvoiceData.tax_rate}%)` : ''}
                      </span>
                      <span>{formatCurrency(Number(previewInvoiceData.tax))}</span>
                    </div>
                  )}
                  {Number(previewInvoiceData.delivery_charge) > 0 && (
                    <div className="flex justify-between text-ink-soft">
                      <span>Shipping / Delivery</span>
                      <span>{formatCurrency(Number(previewInvoiceData.delivery_charge))}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-ink text-base pt-1.5 border-t border-ink/10">
                    <span>Total</span>
                    <span>{formatCurrency(Number(previewInvoiceData.total))}</span>
                  </div>
                </div>
              </div>

              {previewInvoiceData.notes && (
                <div className="rounded-lg border border-ink/10 bg-cream/30 px-4 py-3 text-xs text-ink-soft">
                  <p className="font-semibold text-ink mb-1">Notes &amp; Payment Terms</p>
                  <p className="whitespace-pre-line">{previewInvoiceData.notes}</p>
                </div>
              )}

              {/* Preview Footer Actions */}
              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-ink/10">
                {!previewDraft && previewInvoiceData.payment_status === 'pending' && (
                  <button onClick={() => void markAsPaid(previewInvoiceData)} className="btn-primary">
                    <CheckCircle2 className="w-4 h-4" /> Mark as Paid
                  </button>
                )}
                <button type="button" onClick={() => window.print()} className="btn-secondary">
                  <Printer className="w-4 h-4" /> Print
                </button>
                {previewDraft ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDraft(false);
                      void saveInvoice(true);
                    }}
                    className="btn-primary"
                  >
                    <Download className="w-4 h-4" /> Save &amp; Download PDF
                  </button>
                ) : (
                  <button onClick={() => void reDownload(previewInvoiceData)} className="btn-primary">
                    <Download className="w-4 h-4" /> Download PDF
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
