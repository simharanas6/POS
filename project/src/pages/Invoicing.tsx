import { useEffect, useMemo, useState } from 'react';
import { Plus, Minus, Trash2, Receipt, ShoppingCart, Download, History, CalendarDays, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatDate, generateNumber, logActivity } from '@/lib/utils';
import { downloadInvoicePdf } from '@/lib/invoicePdf';
import { useLiveSync } from '@/hooks/useLiveSync';
import EmptyState from '@/components/EmptyState';
import type { Invoice, InvoiceItem, Customer, Product, Stall } from '@/lib/types';

interface CartLine {
  product: Product;
  quantity: number;
}

interface CustomerOption extends Customer {}

interface HistoryLine extends Invoice {
  items?: InvoiceItem[];
}

const today = () => new Date().toISOString().slice(0, 10);

export default function Invoicing() {
  const { user } = useAuth();
  const [view, setView] = useState<'pos' | 'history'>('pos');
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [custSearch, setCustSearch] = useState('');
  const [custOpen, setCustOpen] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState<string>('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [deliveryCharge, setDeliveryCharge] = useState('0');
  const [stallId, setStallId] = useState('');
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank_transfer'>('cash');
  const [channel, setChannel] = useState<'counter' | 'online'>('counter');
  const [billDate, setBillDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryLine[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [detail, setDetail] = useState<HistoryLine | null>(null);

  useEffect(() => {
    (async () => {
      const [prodRes, custRes, stallRes] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true).order('name'),
        supabase.from('customers').select('*').order('name'),
        supabase.from('stalls').select('*').neq('status', 'closed').order('name'),
      ]);
      setProducts((prodRes.data ?? []) as Product[]);
      setCustomers((custRes.data ?? []) as CustomerOption[]);
      setStalls((stallRes.data ?? []) as Stall[]);
    })();
  }, []);

  const fetchHistory = async () => {
    setHistoryLoading(true);
    const [invRes, itemRes] = await Promise.all([
      supabase.from('invoices').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('invoice_items').select('*').limit(5000),
    ]);
    const items = (itemRes.data ?? []) as InvoiceItem[];
    const lines = ((invRes.data ?? []) as Invoice[]).map((inv) => ({
      ...inv,
      items: items.filter((it) => it.invoice_id === inv.id),
    }));
    setHistory(lines);
    setHistoryLoading(false);
  };

  useEffect(() => {
    if (view === 'history') void fetchHistory();
  }, [view]);
  useLiveSync(['invoices', 'invoice_items'], () => {
    if (view === 'history') void fetchHistory();
  });

  const filtered = useMemo(
    () => products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())),
    [products, search]
  );

  const subtotal = cart.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const discountNum = Number(discount) || 0;
  const deliveryNum = Number(deliveryCharge) || 0;
  const tax = ((subtotal - discountNum) * (Number(taxRate) || 0)) / 100;
  const total = Math.max(0, subtotal - discountNum + tax + deliveryNum);

  const addToCart = (p: Product) => {
    setMessage(null);
    setCart((c) => {
      const found = c.find((l) => l.product.id === p.id);
      if (found) {
        return c.map((l) => (l.product.id === p.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...c, { product: p, quantity: 1 }];
    });
  };

  const setQty = (id: string, qty: number) => {
    if (qty <= 0) setCart((c) => c.filter((l) => l.product.id !== id));
    else setCart((c) => c.map((l) => (l.product.id === id ? { ...l, quantity: qty } : l)));
  };

  const checkout = async () => {
    if (cart.length === 0) return;
    const selected = customers.find((c) => c.id === customerId);
    const name = selected
      ? selected.name
      : newCustomerName.trim() || 'Walk-in Customer';
    if (!selected && !newCustomerName.trim() && channel === 'online') {
      setError('Online orders need a customer name.');
      return;
    }
    if (billDate > today()) {
      setError('Bill date cannot be in the future.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let finalCustomerId: string | null = customerId || null;
      if (!finalCustomerId && newCustomerName.trim()) {
        const { data: newCust, error: custErr } = await supabase
          .from('customers')
          .insert({ name: newCustomerName.trim(), phone: newCustomerPhone.trim() || null })
          .select('id')
          .single();
        if (custErr) throw custErr;
        finalCustomerId = (newCust as { id: string }).id;
        setCustomers((cs) => [...cs, newCust as CustomerOption]);
      }

      const invoiceNo = generateNumber('KK-INV');
      const { data: inv, error: invErr } = await supabase
        .from('invoices')
        .insert({
          invoice_no: invoiceNo,
          customer_id: finalCustomerId,
          customer_name: name,
          subtotal,
          discount: discountNum,
          tax,
          delivery_charge: deliveryNum,
          total,
          payment_method: paymentMethod,
          payment_status: 'paid',
          channel,
          stall_id: stallId || null,
          invoice_date: billDate,
          created_by: user?.id,
        })
        .select('id, invoice_no')
        .single();
      if (invErr) throw invErr;
      const invoiceId = (inv as { id: string }).id;

      const items: Omit<InvoiceItem, 'id' | 'invoice_id'>[] = cart.map((l) => ({
        product_id: l.product.id,
        product_name: `${l.product.name} (${l.product.unit})`,
        quantity: l.quantity,
        unit_price: l.product.price,
        line_total: l.product.price * l.quantity,
      }));
      const { error: itemsErr } = await supabase.from('invoice_items').insert(
        items.map((i) => ({ ...i, invoice_id: invoiceId }))
      );
      if (itemsErr) throw itemsErr;

      // Historic bills record the sale without eating current stock — the
      // goods were already sold before today's count existed.
      if (billDate === today()) {
        for (const line of cart) {
          const next = Number(line.product.stock) - line.quantity;
          await supabase
            .from('products')
            .update({ stock: Math.max(0, next), updated_at: new Date().toISOString() })
            .eq('id', line.product.id);
        }
      }

      if (user) {
        logActivity('Invoice created', `${invoiceNo} · ${name} · ${formatCurrency(total)}`, user.user_id, user.id);
      }

      if (channel === 'online' && billDate === today()) {
        await supabase.from('orders').insert({
          order_no: generateNumber('KK-ORD'),
          customer_id: finalCustomerId,
          customer_name: name,
          items_summary: items.map((i) => `${i.product_name} × ${i.quantity}`).join(', '),
          total,
          status: 'pending',
          notes: `From invoice ${invoiceNo}${deliveryNum > 0 ? ` · delivery ${formatCurrency(deliveryNum)}` : ''}`,
        });
      } else if (stallId && billDate === today()) {
        // Counter sale at a stall: record stall sales lines so closing counts reconcile.
        await supabase.from('stall_sales').insert(
          cart.map((l) => ({
            stall_id: stallId,
            product_id: l.product.id,
            customer_id: finalCustomerId,
            customer_name: name === 'Walk-in Customer' ? null : name,
            quantity: l.quantity,
            unit_price: l.product.price,
            line_total: l.product.price * l.quantity,
            sold_by: user?.id,
          }))
        );
      }

      // Accounting: every bill is an income entry, dated as billed.
      await supabase.from('transactions').insert({
        type: 'income',
        category: 'sales',
        amount: total,
        description: `${invoiceNo} · ${name}`,
        reference: invoiceNo,
        transaction_date: billDate,
        created_by: user?.id,
      });

      setMessage(`Bill ${invoiceNo} saved · ${formatCurrency(total)}`);
      try {
        const selectedPhone = selected?.phone ?? newCustomerPhone.trim() ?? null;
        await downloadInvoicePdf({
          invoiceNo,
          customerName: name,
          customerPhone: selectedPhone,
          items,
          subtotal,
          discount: discountNum,
          tax,
          delivery: deliveryNum,
          total,
          paymentMethod,
          channel,
          date: `${billDate}T12:00:00`,
        });
      } catch {
        // The bill is saved; a PDF glitch should not read as a failed sale.
      }
      setCart([]);
      setCustomerId('');
      setCustSearch('');
      setNewCustomerName('');
      setNewCustomerPhone('');
      setDiscount('0');
      setDeliveryCharge('0');
      setBillDate(today());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the bill.');
    } finally {
      setSaving(false);
    }
  };

  const customerMatches = useMemo(() => {
    const t = custSearch.trim().toLowerCase();
    if (!t) return [];
    return customers
      .filter((c) => c.name.toLowerCase().includes(t) || (c.phone ?? '').includes(t))
      .slice(0, 6);
  }, [customers, custSearch]);

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const filteredHistory = useMemo(() => {
    const t = historySearch.trim().toLowerCase();
    if (!t) return history;
    return history.filter(
      (h) =>
        h.invoice_no.toLowerCase().includes(t) ||
        h.customer_name.toLowerCase().includes(t)
    );
  }, [history, historySearch]);

  const reDownload = async (h: HistoryLine) => {
    try {
      await downloadInvoicePdf({
        invoiceNo: h.invoice_no,
        customerName: h.customer_name,
        items: h.items ?? [],
        subtotal: Number(h.subtotal),
        discount: Number(h.discount),
        tax: Number(h.tax),
        delivery: Number(h.delivery_charge),
        total: Number(h.total),
        paymentMethod: h.payment_method,
        channel: h.channel,
        date: `${h.invoice_date}T12:00:00`,
      });
    } catch {
      setError('Could not generate the PDF. Try again.');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Invoicing</h1>
          <p className="text-ink-soft text-sm mt-1">Your point-of-sale counter and every bill you have raised.</p>
        </div>
        <div className="flex gap-2">
          {([['pos', 'POS counter', Receipt], ['history', 'Bill history', History]] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                view === key ? 'bg-brand text-white' : 'bg-white text-ink-soft border border-ink/10 hover:bg-cream'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          <Receipt className="w-4 h-4" /> {message}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-xl bg-brand-pale/60 border border-brand-pale px-4 py-3 text-sm text-brand font-medium">{error}</div>
      )}

      {view === 'pos' ? (
        <div className="grid lg:grid-cols-2 gap-5 mt-5">
          {/* Product picker */}
          <div className="card p-4 md:p-5">
            <h2 className="font-display font-bold text-lg mb-3">Products</h2>
            <input
              className="input mb-3"
              placeholder="Search products…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {products.length === 0 ? (
              <EmptyState icon={<ShoppingCart className="w-6 h-6" />} title="No active products" hint="Add products in the Products tab first." />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[420px] overflow-y-auto">
                {filtered.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    className="text-left rounded-lg border border-ink/10 bg-cream/40 hover:border-gold hover:bg-gold-pale/40 px-3 py-2.5 transition-colors duration-150"
                  >
                    <p className="text-[13px] font-semibold text-ink leading-tight">{p.name}</p>
                    <p className="text-xs text-ink-faint mt-0.5">{p.unit} · {formatCurrency(p.price)}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Bill */}
          <div className="card p-4 md:p-5 flex flex-col">
            <h2 className="font-display font-bold text-lg mb-3">Current bill</h2>
            {cart.length === 0 ? (
              <EmptyState icon={<Receipt className="w-6 h-6" />} title="Bill is empty" hint="Tap a product to add it." />
            ) : (
              <ul className="divide-y divide-ink/5 max-h-56 overflow-y-auto">
                {cart.map((l) => (
                  <li key={l.product.id} className="py-2.5 flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink truncate">{l.product.name}</p>
                      <p className="text-xs text-ink-faint">{l.product.unit} · {formatCurrency(l.product.price)}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={() => setQty(l.product.id, l.quantity - 1)} className="p-1.5 rounded-md bg-cream hover:bg-gold-pale transition-colors" aria-label="Less">
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-bold">{l.quantity}</span>
                      <button onClick={() => setQty(l.product.id, l.quantity + 1)} className="p-1.5 rounded-md bg-cream hover:bg-gold-pale transition-colors" aria-label="More">
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setQty(l.product.id, 0)} className="p-1.5 rounded-md hover:bg-brand-pale text-brand" aria-label="Remove">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 space-y-3 border-t border-ink/10 pt-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="relative">
                  <label className="label">Customer</label>
                  {selectedCustomer ? (
                    <div className="flex items-center justify-between rounded-lg border border-gold bg-gold-pale/40 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{selectedCustomer.name}</p>
                        {selectedCustomer.phone && <p className="text-xs text-ink-faint">{selectedCustomer.phone}</p>}
                      </div>
                      <button
                        onClick={() => { setCustomerId(''); setCustSearch(''); }}
                        className="text-xs font-semibold text-brand hover:underline shrink-0 ml-2"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <input
                      className="input"
                      placeholder="Search name or phone…"
                      value={custSearch}
                      onChange={(e) => { setCustSearch(e.target.value); setCustOpen(true); }}
                      onFocus={() => setCustOpen(true)}
                      onBlur={() => setTimeout(() => setCustOpen(false), 150)}
                    />
                  )}
                  {custOpen && !selectedCustomer && customerMatches.length > 0 && (
                    <ul className="absolute z-20 mt-1 w-full rounded-lg border border-ink/10 bg-white shadow-lift max-h-56 overflow-y-auto">
                      {customerMatches.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => { setCustomerId(c.id); setCustSearch(''); setCustOpen(false); }}
                            className="w-full text-left px-3 py-2 hover:bg-cream transition-colors"
                          >
                            <p className="text-sm font-semibold text-ink">{c.name}</p>
                            <p className="text-xs text-ink-faint">{c.phone ?? 'No phone'}{c.city ? ` · ${c.city}` : ''}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <label className="label">
                    <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> Bill date</span>
                  </label>
                  <input
                    className="input"
                    type="date"
                    max={today()}
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value || today())}
                  />
                  {billDate !== today() && (
                    <p className="text-xs text-gold-dark mt-1 font-medium">Historic bill — stock will not be reduced.</p>
                  )}
                </div>
                <div>
                  <label className="label">Channel</label>
                  <select className="input" value={channel} onChange={(e) => setChannel(e.target.value as 'counter' | 'online')}>
                    <option value="counter">Counter sale</option>
                    <option value="online">Online order</option>
                  </select>
                </div>
                <div>
                  <label className="label">Stall (for counter sales)</label>
                  <select className="input" value={stallId} onChange={(e) => setStallId(e.target.value)}>
                    <option value="">— Shop counter / none —</option>
                    {stalls.filter((s) => s.status !== 'closed').map((s) => (
                      <option key={s.id} value={s.id}>{s.name}{s.location ? ` · ${s.location}` : ''}</option>
                    ))}
                  </select>
                </div>
              </div>
              {!customerId && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">New customer name</label>
                    <input className="input" value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} placeholder="Optional" />
                  </div>
                  <div>
                    <label className="label">Phone</label>
                    <input className="input" value={newCustomerPhone} onChange={(e) => setNewCustomerPhone(e.target.value)} placeholder="Optional" />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Discount ₹</label>
                  <input className="input" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
                </div>
                <div>
                  <label className="label">Tax %</label>
                  <input className="input" type="number" min="0" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
                </div>
                <div>
                  <label className="label">Delivery ₹</label>
                  <input className="input" type="number" min="0" step="0.01" value={deliveryCharge} onChange={(e) => setDeliveryCharge(e.target.value)} />
                </div>
                <div>
                  <label className="label">Payment</label>
                  <select className="input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}>
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank transfer</option>
                  </select>
                </div>
              </div>

              <div className="bg-cream rounded-lg px-4 py-3 space-y-1 text-sm">
                <div className="flex justify-between text-ink-soft"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
                <div className="flex justify-between text-ink-soft"><span>Discount</span><span>− {formatCurrency(discountNum)}</span></div>
                <div className="flex justify-between text-ink-soft"><span>Tax</span><span>{formatCurrency(tax)}</span></div>
                <div className="flex justify-between text-ink-soft"><span>Delivery</span><span>{formatCurrency(deliveryNum)}</span></div>
                <div className="flex justify-between font-bold text-ink text-base pt-1 border-t border-ink/10"><span>Total</span><span>{formatCurrency(total)}</span></div>
              </div>

              <button onClick={() => void checkout()} disabled={saving || cart.length === 0} className="btn-primary w-full py-3">
                {saving ? 'Saving…' : `Complete sale · ${formatCurrency(total)}`}
              </button>
              {channel === 'online' && billDate === today() && cart.length > 0 && (
                <p className="text-xs text-ink-faint text-center">
                  Online orders also create an entry in Order Tracking.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Bill history */
        <div className="mt-5">
          <div className="relative max-w-sm">
            <input
              className="input"
              placeholder="Search bill number or customer…"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
            />
          </div>
          {historyLoading ? (
            <p className="mt-6 text-sm text-ink-faint">Loading bills…</p>
          ) : filteredHistory.length === 0 ? (
            <div className="card mt-4">
              <EmptyState icon={<History className="w-6 h-6" />} title="No bills found" hint="Bills you raise on the POS counter appear here." />
            </div>
          ) : (
            <div className="card mt-4 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[720px]">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10 bg-cream/50">
                      <th className="px-5 py-3 font-semibold">Bill no</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Customer</th>
                      <th className="px-4 py-3 font-semibold">Channel</th>
                      <th className="px-4 py-3 font-semibold">Payment</th>
                      <th className="px-4 py-3 font-semibold text-right">Total</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {filteredHistory.map((h) => (
                      <tr key={h.id} className="hover:bg-cream/40 transition-colors">
                        <td className="px-5 py-3.5 font-semibold text-ink">{h.invoice_no}</td>
                        <td className="px-4 py-3.5 text-ink-soft whitespace-nowrap">{formatDate(h.invoice_date)}</td>
                        <td className="px-4 py-3.5 text-ink-soft">{h.customer_name}</td>
                        <td className="px-4 py-3.5">
                          <span className="badge bg-gold-pale text-gold-dark capitalize">{h.channel === 'online' ? 'Online' : 'Counter'}</span>
                        </td>
                        <td className="px-4 py-3.5 text-ink-soft capitalize">{h.payment_method.replace('_', ' ')}</td>
                        <td className="px-4 py-3.5 text-right font-semibold text-ink">{formatCurrency(h.total)}</td>
                        <td className="px-4 py-3.5">
                          <div className="flex justify-end gap-1">
                            <button onClick={() => setDetail(h)} className="text-xs font-semibold text-brand hover:underline px-2">View items</button>
                            <button onClick={() => void reDownload(h)} className="p-2 rounded-lg hover:bg-gold-pale text-ink-soft hover:text-gold-dark" aria-label="Download PDF" title="Download PDF">
                              <Download className="w-4 h-4" />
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

      {detail && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-6" onClick={() => setDetail(null)}>
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-lift max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-ink/10 sticky top-0 bg-white">
              <div>
                <p className="font-display font-bold text-ink">{detail.invoice_no}</p>
                <p className="text-xs text-ink-faint">{formatDate(detail.invoice_date)} · {detail.customer_name}</p>
              </div>
              <button onClick={() => setDetail(null)} className="p-2 rounded-lg hover:bg-cream text-ink-soft" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-ink-faint border-b border-ink/10">
                    <th className="py-2 font-semibold">Item</th>
                    <th className="py-2 font-semibold text-right">Qty</th>
                    <th className="py-2 font-semibold text-right">Rate</th>
                    <th className="py-2 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {(detail.items ?? []).map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 pr-2 text-ink">{it.product_name}</td>
                      <td className="py-2 text-right text-ink-soft">{it.quantity}</td>
                      <td className="py-2 text-right text-ink-soft">{formatCurrency(it.unit_price)}</td>
                      <td className="py-2 text-right font-semibold text-ink">{formatCurrency(it.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 bg-cream rounded-lg px-4 py-3 space-y-1 text-sm">
                <div className="flex justify-between text-ink-soft"><span>Subtotal</span><span>{formatCurrency(Number(detail.subtotal))}</span></div>
                {Number(detail.discount) > 0 && <div className="flex justify-between text-ink-soft"><span>Discount</span><span>− {formatCurrency(Number(detail.discount))}</span></div>}
                {Number(detail.tax) > 0 && <div className="flex justify-between text-ink-soft"><span>Tax</span><span>{formatCurrency(Number(detail.tax))}</span></div>}
                {Number(detail.delivery_charge) > 0 && <div className="flex justify-between text-ink-soft"><span>Delivery</span><span>{formatCurrency(Number(detail.delivery_charge))}</span></div>}
                <div className="flex justify-between font-bold text-ink text-base pt-1 border-t border-ink/10"><span>Total</span><span>{formatCurrency(Number(detail.total))}</span></div>
              </div>
              <button onClick={() => void reDownload(detail)} className="btn-secondary w-full mt-4">
                <Download className="w-4 h-4" /> Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
