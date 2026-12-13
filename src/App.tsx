import { useState } from 'react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import Layout, { type PageKey } from '@/components/Layout';
import Login from '@/pages/Login';
import Dashboard from '@/pages/Dashboard';
import Inventory from '@/pages/Inventory';
import ProductScan from '@/pages/ProductScan';
import Invoicing from '@/pages/Invoicing';
import Customers from '@/pages/Customers';
import PreOrders from '@/pages/PreOrders';
import Tracking from '@/pages/Tracking';
import Company from '@/pages/Company';
import Employees from '@/pages/Employees';
import Stalls from '@/pages/Stalls';
import Sourcing from '@/pages/Sourcing';
import Accounts from '@/pages/Accounts';
import Scans from '@/pages/Scans';

const PAGE_ROLES: Partial<Record<PageKey, string[]>> = {
  invoices: ['super_admin', 'business_founder', 'office_manager', 'posc'],
  inventory: ['super_admin', 'business_founder', 'office_manager', 'posc', 'prorc'],
  customers: ['super_admin', 'business_founder', 'office_manager', 'posc', 'prorc'],
  preorders: ['super_admin', 'business_founder', 'office_manager', 'prorc'],
  stalls: ['super_admin', 'business_founder', 'office_manager'],
  tracking: ['super_admin', 'business_founder', 'office_manager'],
  sourcing: ['super_admin', 'business_founder', 'office_manager'],
  scans: ['super_admin', 'business_founder', 'office_manager'],
  accounts: ['super_admin', 'business_founder', 'office_manager'],
  company: ['super_admin', 'business_founder'],
  employees: ['super_admin', 'business_founder'],
};

function Shell() {
  const { user, loading, role } = useAuth();
  const [page, setPage] = useState<PageKey>('dashboard');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <p className="text-ink-soft text-sm">Loading…</p>
      </div>
    );
  }

  if (!user) return <Login />;

  const allowed = (p: PageKey) => {
    const list = PAGE_ROLES[p];
    if (!list) return true;
    return !!role && list.includes(role);
  };
  const current: PageKey = allowed(page) ? page : 'dashboard';

  return (
    <Layout page={current} onNavigate={setPage}>
      {current === 'dashboard' && <Dashboard onNavigate={setPage} />}
      {current === 'inventory' && <Inventory onNavigate={setPage} />}
      {current === 'productscan' && <ProductScan />}
      {current === 'invoices' && <Invoicing />}
      {current === 'customers' && <Customers />}
      {current === 'preorders' && <PreOrders />}
      {current === 'tracking' && <Tracking />}
      {current === 'stalls' && <Stalls />}
      {current === 'sourcing' && <Sourcing />}
      {current === 'scans' && <Scans />}
      {current === 'accounts' && <Accounts />}
      {current === 'company' && <Company />}
      {current === 'employees' && <Employees />}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
