import { useEffect, useState } from 'react';
import { Package, Receipt, ClipboardList, Truck, TrendingUp, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import EmptyState from '@/components/EmptyState';
import type { Invoice, Order, PreOrder, Product } from '@/lib/types';
import type { PageKey } from '@/components/Layout';

interface Stats {
  products: number;
  lowStock: number;
  todaySales: number;
  todayCount: number;
  openPreOrders: number;
  inTransit: number;
}

export default function Dashboard({ onNavigate }: { onNavigate: (p: PageKey) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [prodRes, invRes, poRes, ordRes] = await Promise.all([
        supabase.from('products').select('id, stock, low_stock_threshold, is_active'),
        supabase.from('invoices').select('*').gte('created_at', startOfDay.toISOString()),
        supabase.from('pre_orders').select('status'),
        supabase.from('orders').select('status'),
      ]);

      const products = (prodRes.data ?? []) as Array<Pick<Product, 'stock' | 'low_stock_threshold' | 'is_active'>>;
      const invoices = (invRes.data ?? []) as Invoice[];
      const preOrders = (poRes.data ?? []) as Array<Pick<PreOrder, 'status'>>;
      const orders = (ordRes.data ?? []) as Array<Pick<Order, 'status'>>;

      setStats({
        products: products.filter((p) => p.is_active).length,
        lowStock: products.filter((p) => p.is_active && Number(p.stock) <= Number(p.low_stock_threshold)).length,
        todaySales: invoices.filter((i) => i.payment_status !== 'refunded').reduce((s, i) => s + Number(i.total), 0),
        todayCount: invoices.length,
        openPreOrders: preOrders.filter((p) => p.status !== 'fulfilled' && p.status !== 'cancelled').length,
        inTransit: orders.filter((o) => o.status === 'dispatched' || o.status === 'in_transit').length,
      });
      setRecent(invoices.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6));
      setLoading(false);
    })();
  }, []);

  const cards: {
    key: PageKey;
    label: string;
    value: string;
    sub: string;
    icon: typeof TrendingUp;
    tone: string;
  }[] = [
    { key: 'inventory', label: "Today's Sales", value: stats ? formatCurrency(stats.todaySales) : '…', sub: stats ? `${stats.todayCount} bill${stats.todayCount === 1 ? '' : 's'} today` : '', icon: TrendingUp, tone: 'bg-gold/20 text-gold-dark' },
    { key: 'inventory', label: 'Active Products', value: stats ? String(stats.products) : '…', sub: stats && stats.lowStock > 0 ? `${stats.lowStock} running low` : 'Stock healthy', icon: Package, tone: 'bg-brand-pale text-brand' },
    { key: 'preorders', label: 'Open Pre-orders', value: stats ? String(stats.openPreOrders) : '…', sub: 'Awaiting fulfilment', icon: ClipboardList, tone: 'bg-gold/20 text-gold-dark' },
    { key: 'tracking', label: 'In Transit', value: stats ? String(stats.inTransit) : '…', sub: 'Dispatched orders', icon: Truck, tone: 'bg-brand-pale text-brand' },
  ];

  return (
    <div>
      <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Dashboard</h1>
      <p className="text-ink-soft text-sm mt-1">A quick view of the shop today.</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mt-6">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              onClick={() => onNavigate(c.key)}
              className="card p-4 md:p-5 text-left hover:shadow-lift hover:-translate-y-0.5 transition-all duration-150"
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${c.tone}`}>
                <Icon className="w-[18px] h-[18px]" />
              </div>
              <p className="text-xs font-semibold text-ink-faint uppercase tracking-wide">{c.label}</p>
              <p className="font-display text-xl md:text-2xl font-bold text-ink mt-0.5">{c.value}</p>
              <p className="text-xs text-ink-soft mt-1">{c.sub}</p>
            </button>
          );
        })}
      </div>

      {stats && stats.lowStock > 0 && (
        <div className="mt-5 flex items-start gap-3 rounded-xl bg-gold-pale/60 border border-gold px-4 py-3.5">
          <AlertTriangle className="w-5 h-5 text-gold-dark shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-ink">{stats.lowStock} product{stats.lowStock === 1 ? '' : 's'} need restocking</p>
            <button onClick={() => onNavigate('inventory')} className="text-sm text-brand font-semibold hover:underline">
              Go to inventory →
            </button>
          </div>
        </div>
      )}

      <div className="card mt-6 overflow-hidden">
        <div className="px-5 py-4 border-b border-ink/10 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg">Recent bills</h2>
          <button onClick={() => onNavigate('invoices')} className="text-sm font-semibold text-brand hover:underline">
            View all
          </button>
        </div>
        {loading ? (
          <p className="px-5 py-8 text-sm text-ink-faint">Loading…</p>
        ) : recent.length === 0 ? (
          <EmptyState icon={<Receipt className="w-6 h-6" />} title="No bills yet today" hint="Create your first bill from the Invoicing tab." />
        ) : (
          <ul className="divide-y divide-ink/5">
            {recent.map((inv) => (
              <li key={inv.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-ink truncate">{inv.customer_name}</p>
                  <p className="text-xs text-ink-faint">{inv.invoice_no} · {formatDateTime(inv.created_at)}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-sm text-ink">{formatCurrency(inv.total)}</p>
                  <span className={`badge ${inv.payment_status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-gold-pale text-gold-dark'}`}>
                    {inv.payment_status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
