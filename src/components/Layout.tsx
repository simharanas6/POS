import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard, Package, Receipt, Users, ClipboardList, Truck,
  Building2, LogOut, Menu, X, Store, Landmark, Handshake, IdCard, ScanLine,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { Role } from '@/lib/types';

export type PageKey =
  | 'dashboard' | 'inventory' | 'productscan' | 'invoices' | 'customers'
  | 'preorders' | 'tracking' | 'stalls' | 'sourcing' | 'accounts'
  | 'scans' | 'company' | 'employees';

interface NavItem {
  key: PageKey;
  label: string;
  icon: typeof LayoutDashboard;
  superOnly?: boolean;
  roles?: Role[];
}

const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'invoices', label: 'Invoicing', icon: Receipt, roles: ['super_admin', 'business_founder', 'office_manager', 'posc'] },
  { key: 'inventory', label: 'Products', icon: Package, roles: ['super_admin', 'business_founder', 'office_manager', 'posc', 'prorc'] },
  { key: 'stalls', label: 'Stalls', icon: Store, roles: ['super_admin', 'business_founder', 'office_manager'] },
  { key: 'customers', label: 'Customers', icon: Users, roles: ['super_admin', 'business_founder', 'office_manager', 'posc', 'prorc'] },
  { key: 'preorders', label: 'Pre-orders', icon: ClipboardList, roles: ['super_admin', 'business_founder', 'office_manager', 'prorc'] },
  { key: 'tracking', label: 'Order Tracking', icon: Truck, roles: ['super_admin', 'business_founder', 'office_manager'] },
  { key: 'sourcing', label: 'Sourcing & Manufacturing', icon: Handshake, roles: ['super_admin', 'business_founder', 'office_manager'] },
  { key: 'scans', label: 'Scan Bills', icon: ScanLine, roles: ['super_admin', 'business_founder', 'office_manager'] },
  { key: 'accounts', label: 'Accounts', icon: Landmark, roles: ['super_admin', 'business_founder', 'office_manager'] },
  { key: 'company', label: 'Company', icon: Building2, roles: ['super_admin', 'business_founder'] },
  { key: 'employees', label: 'Team & Access', icon: IdCard, roles: ['super_admin', 'business_founder'] },
];

const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Administrator',
  business_founder: 'Business Founder',
  office_manager: 'Office Manager',
  posc: 'POS Cashier',
  prorc: 'Pre-order Clerk',
};

export const roleLabel = (r: Role | null | undefined): string =>
  r ? (ROLE_LABELS[r] ?? r) : '';

interface LayoutProps {
  page: PageKey;
  onNavigate: (p: PageKey) => void;
  children: ReactNode;
}

export default function Layout({ page, onNavigate, children }: LayoutProps) {
  const { user, signOut, isSuperAdmin, role } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const items = NAV.filter(
    (i) =>
      (!i.superOnly || isSuperAdmin) &&
      (!i.roles || (role && i.roles.includes(role)))
  );
  const activeLabel = NAV.find((i) => i.key === page)?.label ?? '';

  const go = (p: PageKey) => {
    onNavigate(p);
    setMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col bg-brand text-white sticky top-0 h-screen">
        <div className="px-5 py-6 flex items-center gap-3 border-b border-white/10">
          <img
            src="/assets/aistudio/KK_Web_Logo_3d7ef3fe.png"
            alt="Kashyap's Kairuchi"
            className="w-11 h-11 rounded-xl object-contain bg-cream p-0.5 shrink-0"
          />
          <div className="leading-tight">
            <p className="font-display font-bold text-[15px]">Kashyap's Kairuchi</p>
            <p className="text-gold/90 text-[11px] tracking-wide">KK Food Commerce</p>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {items.map((item) => {
            const Icon = item.icon;
            const active = page === item.key;
            return (
              <button
                key={item.key}
                onClick={() => go(item.key)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  active ? 'bg-gold text-brand shadow' : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="px-4 py-4 border-t border-white/10">
          <p className="text-sm font-semibold truncate">{user?.full_name}</p>
          <p className="text-xs text-gold/90 mb-3">{roleLabel(role)}</p>
          <button
            onClick={() => void signOut()}
            className="flex items-center gap-2 text-sm text-white/70 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="md:hidden sticky top-0 z-30 bg-brand text-white shadow">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/KK_Web_Logo_3d7ef3fe.png"
              alt="Kashyap's Kairuchi"
              className="w-9 h-9 rounded-lg object-contain bg-cream p-0.5 shrink-0"
            />
            <div className="leading-tight">
              <p className="font-display font-bold text-sm">KK POS</p>
              <p className="text-gold/90 text-[10px]">{activeLabel}</p>
            </div>
          </div>
          <button onClick={() => setMenuOpen(!menuOpen)} className="p-2" aria-label="Menu">
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
        {menuOpen && (
          <div className="absolute inset-x-0 top-full bg-brand shadow-lift border-t border-white/10 pb-3">
            <nav className="px-3 pt-2 space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                const active = page === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => go(item.key)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? 'bg-gold text-brand' : 'text-white/85 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                    {item.label}
                  </button>
                );
              })}
              <button
                onClick={() => void signOut()}
                className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/85 hover:bg-white/10"
              >
                <LogOut className="w-[18px] h-[18px]" />
                Sign out ({user?.user_id})
              </button>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1 min-w-0 px-4 py-6 md:px-8 md:py-8 max-w-6xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
