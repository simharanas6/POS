import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseMock = !supabaseUrl || !supabaseAnonKey;

type Row = Record<string, unknown>;

interface QueryResult<T = unknown> {
  data: T;
  error: { message: string } | null;
}

type AuthListener = (event: string, session: MockSession | null) => void;

interface MockSession {
  access_token: string;
  refresh_token: string;
  user: { id: string; email: string };
}

const STORAGE_KEY = 'kk_pos_mock_db_v1';
const SESSION_KEY = 'kk_pos_mock_session_v1';
const SESSION_INIT_KEY = 'kk_pos_mock_initialized_v1';

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface MockState {
  tables: Record<string, Row[]>;
  passwords: Record<string, string>;
}

function createInitialState(): MockState {
  const ts = nowIso();
  const today = todayIso();
  const adminId = '00000000-0000-4000-8000-000000000001';
  const founderId = '00000000-0000-4000-8000-000000000005';
  const managerId = '00000000-0000-4000-8000-000000000002';
  const cashierId = '00000000-0000-4000-8000-000000000003';
  const prorcId = '00000000-0000-4000-8000-000000000004';

  const prod1 = '10000000-0000-4000-8000-000000000001';
  const prod2 = '10000000-0000-4000-8000-000000000002';
  const prod3 = '10000000-0000-4000-8000-000000000003';
  const prod4 = '10000000-0000-4000-8000-000000000004';

  const cust1 = '20000000-0000-4000-8000-000000000001';
  const cust2 = '20000000-0000-4000-8000-000000000002';

  const vendor1 = '30000000-0000-4000-8000-000000000001';
  const stall1 = '40000000-0000-4000-8000-000000000001';
  const inv1 = '50000000-0000-4000-8000-000000000001';

  return {
    passwords: {
      [adminId]: 'password123',
      [founderId]: 'password123',
      [managerId]: 'password123',
      [cashierId]: 'password123',
      [prorcId]: 'password123',
    },
    tables: {
      app_users: [
        {
          id: adminId,
          user_id: 'simharana',
          email: 'simharana@kkfood.in',
          full_name: 'Simha Rana',
          role: 'super_admin',
          is_active: true,
          phone: '+91 98450 11223',
          employee_role: 'Founder & Super Admin',
          join_date: '2024-01-15',
          salary: 0,
          created_at: ts,
          updated_at: ts,
        },
        {
          id: founderId,
          user_id: 'founder',
          email: 'founder@kkfood.in',
          full_name: 'Kavya Kashyap',
          role: 'business_founder',
          is_active: true,
          phone: '+91 98450 11224',
          employee_role: 'Business Founder',
          join_date: '2024-01-15',
          salary: 0,
          created_at: ts,
          updated_at: ts,
        },
        {
          id: managerId,
          user_id: 'manager',
          email: 'manager@kkfood.in',
          full_name: 'Meera Nair',
          role: 'office_manager',
          is_active: true,
          phone: '+91 98450 22334',
          employee_role: 'Office Manager',
          join_date: '2024-06-01',
          salary: 28000,
          created_at: ts,
          updated_at: ts,
        },
        {
          id: cashierId,
          user_id: 'cashier',
          email: 'cashier@kkfood.in',
          full_name: 'Priya Sharma',
          role: 'posc',
          is_active: true,
          phone: '+91 98450 33445',
          employee_role: 'Counter Cashier',
          join_date: '2025-02-10',
          salary: 18000,
          created_at: ts,
          updated_at: ts,
        },
        {
          id: prorcId,
          user_id: 'preorder',
          email: 'preorder@kkfood.in',
          full_name: 'Arjun Rao',
          role: 'prorc',
          is_active: true,
          phone: '+91 98450 44556',
          employee_role: 'Pre-order Coordinator',
          join_date: '2025-04-01',
          salary: 18000,
          created_at: ts,
          updated_at: ts,
        },
      ],
      product_categories: [
        { id: uuid(), name: 'Ground Spices', created_at: ts },
        { id: uuid(), name: 'Blended Masala', created_at: ts },
        { id: uuid(), name: 'Whole Spices', created_at: ts },
        { id: uuid(), name: 'Other', created_at: ts },
      ],
      products: [
        {
          id: prod1,
          sku: 'KK-TUR-100',
          name: 'Salem Turmeric Powder',
          category: 'Ground Spices',
          unit: '100g',
          price: 85,
          cost_price: 48,
          stock: 42,
          low_stock_threshold: 10,
          is_active: true,
          created_at: ts,
          updated_at: ts,
        },
        {
          id: prod2,
          sku: 'KK-SAM-200',
          name: 'Udupi Sambar Powder',
          category: 'Blended Masala',
          unit: '200g',
          price: 165,
          cost_price: 92,
          stock: 28,
          low_stock_threshold: 10,
          is_active: true,
          created_at: ts,
          updated_at: ts,
        },
        {
          id: prod3,
          sku: 'KK-RAS-100',
          name: 'Mysore Rasam Powder',
          category: 'Blended Masala',
          unit: '100g',
          price: 95,
          cost_price: 54,
          stock: 6,
          low_stock_threshold: 10,
          is_active: true,
          created_at: ts,
          updated_at: ts,
        },
        {
          id: prod4,
          sku: 'KK-CHL-250',
          name: 'Byadagi Chilli Powder',
          category: 'Ground Spices',
          unit: '250g',
          price: 190,
          cost_price: 115,
          stock: 35,
          low_stock_threshold: 10,
          is_active: true,
          created_at: ts,
          updated_at: ts,
        },
      ],
      customers: [
        {
          id: cust1,
          name: 'Ananya Deshpande',
          phone: '9880123456',
          email: 'ananya@example.com',
          address: '42, 4th Cross, Jayanagar',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560011',
          notes: 'Prefers Byadagi mild spice packs',
          created_at: ts,
          updated_at: ts,
        },
        {
          id: cust2,
          name: 'Raghavendra Kulkarni',
          phone: '9900112233',
          email: null,
          address: '18 MG Road',
          city: 'Mysuru',
          state: 'Karnataka',
          pincode: '570001',
          notes: 'Monthly bulk buyer',
          created_at: ts,
          updated_at: ts,
        },
      ],
      invoices: [
        {
          id: inv1,
          invoice_no: 'KK-INV-DEMO-1001',
          customer_id: cust1,
          customer_name: 'Ananya Deshpande',
          customer_phone: '9880123456',
          customer_address: '42, 4th Cross, Jayanagar, Bengaluru, Karnataka 560011',
          subtotal: 335,
          discount: 0,
          tax: 0,
          tax_rate: 0,
          delivery_charge: 0,
          total: 335,
          payment_method: 'upi',
          payment_status: 'paid',
          channel: 'counter',
          stall_id: null,
          invoice_date: today,
          due_date: today,
          notes: 'Paid via UPI at counter.',
          created_by: adminId,
          created_at: ts,
        },
        {
          id: '50000000-0000-4000-8000-000000000002',
          invoice_no: 'KK-INV-DEMO-1002',
          customer_id: cust2,
          customer_name: 'Raghavendra Kulkarni',
          customer_phone: '9900112233',
          customer_address: '18 MG Road, Mysuru, Karnataka 570001',
          subtotal: 1900,
          discount: 100,
          tax: 90,
          tax_rate: 5,
          delivery_charge: 80,
          total: 1970,
          payment_method: 'bank_transfer',
          payment_status: 'pending',
          channel: 'online',
          stall_id: null,
          invoice_date: today,
          due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          notes: 'Net 7 days. Dispatch via India Post.',
          created_by: adminId,
          created_at: ts,
        },
      ],
      invoice_items: [
        {
          id: uuid(),
          invoice_id: inv1,
          product_id: prod1,
          product_name: 'Salem Turmeric Powder (100g)',
          quantity: 2,
          unit_price: 85,
          line_total: 170,
        },
        {
          id: uuid(),
          invoice_id: inv1,
          product_id: prod2,
          product_name: 'Udupi Sambar Powder (200g)',
          quantity: 1,
          unit_price: 165,
          line_total: 165,
        },
        {
          id: uuid(),
          invoice_id: '50000000-0000-4000-8000-000000000002',
          product_id: prod4,
          product_name: 'Byadagi Chilli Powder (250g)',
          quantity: 10,
          unit_price: 190,
          line_total: 1900,
        },
      ],
      vendors: [
        {
          id: vendor1,
          name: 'Haveri Spice Growers Co-op',
          contact_person: 'Basavaraj Patil',
          phone: '9448123456',
          email: 'haverispices@example.com',
          address: 'APMC Yard, Haveri',
          category: 'Whole Chillies & Turmeric',
          notes: 'Primary supplier for Byadagi chillies',
          is_active: true,
          created_at: ts,
          updated_at: ts,
        },
      ],
      raw_imports: [
        {
          id: uuid(),
          vendor_id: vendor1,
          vendor_name: 'Haveri Spice Growers Co-op',
          material_name: 'Byadagi Stemless Chilli',
          quantity: 25,
          unit: 'kg',
          unit_cost: 340,
          total_cost: 8500,
          bill_reference: 'HAV-884',
          import_date: today,
          notes: 'Sun-dried grade A',
          created_by: adminId,
          created_at: ts,
        },
      ],
      vendor_price_quotes: [
        {
          id: uuid(),
          vendor_id: vendor1,
          vendor_name: 'Haveri Spice Growers Co-op',
          material_name: 'Byadagi Stemless Chilli',
          unit: 'kg',
          unit_price: 340,
          location: 'Haveri APMC',
          quoted_on: today,
          notes: null,
          created_at: ts,
          updated_at: ts,
        },
      ],
      manufacturing_batches: [
        {
          id: uuid(),
          product_name: 'Udupi Sambar Powder',
          quantity: 15,
          unit: 'kg',
          materials_summary: 'Byadagi chilli, coriander seeds, fenugreek, curry leaves',
          status: 'in_progress',
          started_on: today,
          expected_date: today,
          notes: 'Roasting batch #14',
          created_by: adminId,
          created_at: ts,
          updated_at: ts,
        },
      ],
      stalls: [
        {
          id: stall1,
          name: 'Malleshwaram Sunday Santhe',
          location: '8th Cross, Malleshwaram, Bengaluru',
          start_date: today,
          end_date: today,
          status: 'active',
          notes: 'Weekend pop-up stall',
          created_at: ts,
          updated_at: ts,
        },
      ],
      stall_stock: [
        {
          id: uuid(),
          stall_id: stall1,
          product_id: prod1,
          opening_quantity: 20,
          closing_quantity: null,
        },
      ],
      stall_sales: [],
      transactions: [
        {
          id: uuid(),
          type: 'income',
          category: 'sales',
          amount: 345,
          description: 'KK-INV-DEMO-1001 · Ananya Deshpande',
          reference: 'KK-INV-DEMO-1001',
          transaction_date: today,
          created_by: adminId,
          created_at: ts,
        },
        {
          id: uuid(),
          type: 'expense',
          category: 'raw_materials',
          amount: 8500,
          description: 'Byadagi Stemless Chilli (25 kg)',
          reference: 'HAV-884',
          transaction_date: today,
          created_by: adminId,
          created_at: ts,
        },
      ],
      pre_orders: [
        {
          id: uuid(),
          customer_id: cust2,
          customer_name: 'Raghavendra Kulkarni',
          phone: '9900112233',
          item_description: 'Udupi Sambar Powder 500g',
          quantity: 4,
          expected_date: today,
          status: 'confirmed',
          notes: 'Weekend pickup',
          created_by: adminId,
          created_at: ts,
          updated_at: ts,
        },
      ],
      orders: [
        {
          id: uuid(),
          order_no: 'KK-ORD-DEMO-01',
          customer_id: cust1,
          customer_name: 'Ananya Deshpande',
          items_summary: 'Salem Turmeric Powder × 2, Udupi Sambar Powder × 1',
          total: 345,
          courier_name: 'India Post',
          tracking_number: 'KA991234560IN',
          status: 'packed',
          dispatch_date: today,
          delivered_at: null,
          notes: null,
          created_at: ts,
          updated_at: ts,
        },
      ],
      company_info: [
        {
          id: 1,
          legal_name: 'KK Food Commerce Pvt. Ltd.',
          brand_name: "Kashyap's Kairuchi",
          registration_number: 'U15400KA2024PTC000001',
          registration_status: 'registered',
          incorporation_date: '2024-01-15',
          fssai_licence_no: '11224333000101',
          fssai_status: 'active',
          fssai_expiry: '2027-01-14',
          gst_number: '29AAACK1234F1Z5',
          gst_status: 'registered',
          registered_address: 'Jayanagar 4th Block, Bengaluru, Karnataka 560011',
          contact_phone: '+91 80 4123 4567',
          contact_email: 'hello@kkfood.in',
          logo_url: null,
          updated_at: ts,
        },
      ],
      employees: [],
      activity_log: [
        {
          id: uuid(),
          user_id: adminId,
          user_label: 'simharana',
          action: 'System initialized',
          details: 'Local demo store ready',
          created_at: ts,
        },
      ],
    },
  };
}

function loadState(): MockState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockState;
      if (parsed && parsed.tables && parsed.passwords) {
        const users = parsed.tables.app_users ?? [];
        if (!users.some((u) => u.role === 'business_founder')) {
          const ts = nowIso();
          const founderId = '00000000-0000-4000-8000-000000000005';
          users.push({
            id: founderId,
            user_id: 'founder',
            email: 'founder@kkfood.in',
            full_name: 'Kavya Kashyap',
            role: 'business_founder',
            is_active: true,
            phone: '+91 98450 11224',
            employee_role: 'Business Founder',
            join_date: '2024-01-15',
            salary: 0,
            created_at: ts,
            updated_at: ts,
          });
          parsed.tables.app_users = users;
          parsed.passwords[founderId] = 'password123';
          saveState(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors and fall back to memory.
  }
  return createInitialState();
}

function saveState(state: MockState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors.
  }
}

function loadSession(): MockSession | null {
  try {
    const initialized = localStorage.getItem(SESSION_INIT_KEY);
    if (!initialized) {
      const masterSession: MockSession = {
        access_token: 'mock-token-00000000-0000-4000-8000-000000000001',
        refresh_token: 'mock-refresh-00000000-0000-4000-8000-000000000001',
        user: {
          id: '00000000-0000-4000-8000-000000000001',
          email: 'simharana@kkfood.in',
        },
      };
      localStorage.setItem(SESSION_INIT_KEY, '1');
      localStorage.setItem(SESSION_KEY, JSON.stringify(masterSession));
      return masterSession;
    }
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as MockSession) : null;
  } catch {
    return null;
  }
}

function saveSession(session: MockSession | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function createMockSupabaseClient(): SupabaseClient {
  const state = loadState();
  let session: MockSession | null = loadSession();
  const authListeners = new Set<AuthListener>();
  const channelListeners = new Map<string, Set<() => void>>();

  const notifyTable = (table: string) => {
    for (const listeners of channelListeners.values()) {
      for (const fn of listeners) {
        try {
          fn();
        } catch {
          // Ignore listener errors.
        }
      }
    }
    void table;
  };

  const setSessionState = (event: string, next: MockSession | null) => {
    session = next;
    saveSession(next);
    for (const cb of authListeners) {
      try {
        cb(event, next);
      } catch {
        // Ignore listener errors.
      }
    }
  };

  const getTable = (name: string): Row[] => {
    if (!state.tables[name]) state.tables[name] = [];
    return state.tables[name];
  };

  const ilikeMatch = (val: unknown, pattern: string): boolean => {
    if (val === null || val === undefined) return false;
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
    return new RegExp(`^${escaped}$`, 'i').test(String(val));
  };

  type Predicate = (row: Row) => boolean;

  const parseOrExpr = (expr: string): Predicate => {
    const parts = expr.split(',').map((p) => p.trim()).filter(Boolean);
    return (row: Row) =>
      parts.some((part) => {
        const firstDot = part.indexOf('.');
        const secondDot = firstDot >= 0 ? part.indexOf('.', firstDot + 1) : -1;
        if (firstDot < 0 || secondDot < 0) return false;
        const col = part.slice(0, firstDot);
        const op = part.slice(firstDot + 1, secondDot);
        const val = part.slice(secondDot + 1);
        const cell = row[col];
        if (op === 'ilike') return ilikeMatch(cell, val);
        if (op === 'like') return ilikeMatch(cell, val);
        if (op === 'eq') return String(cell ?? '') === val;
        if (op === 'neq') return String(cell ?? '') !== val;
        return false;
      });
  };

  class QueryBuilder implements PromiseLike<QueryResult<unknown>> {
    private table: string;
    private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    private payload: Row | Row[] | null = null;
    private filters: Predicate[] = [];
    private orders: { col: string; ascending: boolean; nullsFirst: boolean }[] = [];
    private limitCount: number | null = null;
    private returnRows = false;
    private singleMode: 'none' | 'single' | 'maybeSingle' = 'none';

    constructor(table: string) {
      this.table = table;
    }

    select() {
      this.returnRows = true;
      return this;
    }

    insert(data: Row | Row[]) {
      this.op = 'insert';
      this.payload = data;
      return this;
    }

    update(data: Row) {
      this.op = 'update';
      this.payload = data;
      return this;
    }

    upsert(data: Row | Row[]) {
      this.op = 'upsert';
      this.payload = data;
      return this;
    }

    delete() {
      this.op = 'delete';
      return this;
    }

    eq(col: string, val: unknown) {
      this.filters.push((r) => r[col] === val);
      return this;
    }

    neq(col: string, val: unknown) {
      this.filters.push((r) => r[col] !== val);
      return this;
    }

    ilike(col: string, pattern: string) {
      this.filters.push((r) => ilikeMatch(r[col], pattern));
      return this;
    }

    like(col: string, pattern: string) {
      this.filters.push((r) => ilikeMatch(r[col], pattern));
      return this;
    }

    gt(col: string, val: unknown) {
      this.filters.push((r) => String(r[col] ?? '') > String(val));
      return this;
    }

    gte(col: string, val: unknown) {
      this.filters.push((r) => String(r[col] ?? '') >= String(val));
      return this;
    }

    lt(col: string, val: unknown) {
      this.filters.push((r) => String(r[col] ?? '') < String(val));
      return this;
    }

    lte(col: string, val: unknown) {
      this.filters.push((r) => String(r[col] ?? '') <= String(val));
      return this;
    }

    in(col: string, vals: unknown[]) {
      this.filters.push((r) => vals.includes(r[col]));
      return this;
    }

    is(col: string, val: unknown) {
      this.filters.push((r) => (val === null ? r[col] == null : r[col] === val));
      return this;
    }

    or(expr: string) {
      this.filters.push(parseOrExpr(expr));
      return this;
    }

    order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
      this.orders.push({
        col,
        ascending: opts?.ascending ?? true,
        nullsFirst: opts?.nullsFirst ?? true,
      });
      return this;
    }

    limit(n: number) {
      this.limitCount = n;
      return this;
    }

    single() {
      this.singleMode = 'single';
      return this;
    }

    maybeSingle() {
      this.singleMode = 'maybeSingle';
      return this;
    }

    private execute(): QueryResult<unknown> {
      const tableRows = getTable(this.table);
      const matches = (r: Row) => this.filters.every((fn) => fn(r));
      const ts = nowIso();
      let affected: Row[] = [];

      if (this.op === 'select') {
        affected = tableRows.filter(matches).map((r) => ({ ...r }));
      } else if (this.op === 'insert') {
        const items = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
        const inserted: Row[] = items.map((item) => {
          const row: Row = {
            id: item.id ?? uuid(),
            created_at: item.created_at ?? ts,
            updated_at: item.updated_at ?? ts,
            ...item,
          };
          if (this.table === 'products' && row.is_active === undefined) row.is_active = true;
          if (this.table === 'vendors' && row.is_active === undefined) row.is_active = true;
          if (this.table === 'app_users' && row.is_active === undefined) row.is_active = true;
          if (this.table === 'invoices' && !row.invoice_date) row.invoice_date = todayIso();
          if (this.table === 'raw_imports' && !row.import_date) row.import_date = todayIso();
          if (this.table === 'transactions' && !row.transaction_date) row.transaction_date = todayIso();
          return row;
        });
        tableRows.push(...inserted);
        saveState(state);
        notifyTable(this.table);
        affected = inserted.map((r) => ({ ...r }));
      } else if (this.op === 'update') {
        const patch = (this.payload as Row) ?? {};
        for (let i = 0; i < tableRows.length; i++) {
          if (matches(tableRows[i])) {
            tableRows[i] = { ...tableRows[i], ...patch };
            affected.push({ ...tableRows[i] });
          }
        }
        saveState(state);
        notifyTable(this.table);
      } else if (this.op === 'upsert') {
        const items = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
        for (const item of items) {
          const id = item.id ?? uuid();
          const idx = tableRows.findIndex((r) => r.id === id);
          if (idx >= 0) {
            tableRows[idx] = { ...tableRows[idx], ...item, id };
            affected.push({ ...tableRows[idx] });
          } else {
            const row = { id, created_at: ts, updated_at: ts, ...item };
            tableRows.push(row);
            affected.push({ ...row });
          }
        }
        saveState(state);
        notifyTable(this.table);
      } else if (this.op === 'delete') {
        const remaining: Row[] = [];
        for (const r of tableRows) {
          if (matches(r)) affected.push({ ...r });
          else remaining.push(r);
        }
        state.tables[this.table] = remaining;
        saveState(state);
        notifyTable(this.table);
      }

      if (this.orders.length > 0) {
        affected.sort((a, b) => {
          for (const ord of this.orders) {
            const av = a[ord.col];
            const bv = b[ord.col];
            if (av == null && bv == null) continue;
            if (av == null) return ord.nullsFirst ? -1 : 1;
            if (bv == null) return ord.nullsFirst ? 1 : -1;
            const cmp =
              typeof av === 'number' && typeof bv === 'number'
                ? av - bv
                : String(av).localeCompare(String(bv));
            if (cmp !== 0) return ord.ascending ? cmp : -cmp;
          }
          return 0;
        });
      }

      if (this.limitCount !== null) {
        affected = affected.slice(0, this.limitCount);
      }

      if (this.op !== 'select' && !this.returnRows && this.singleMode === 'none') {
        return { data: null, error: null };
      }

      if (this.singleMode === 'single') {
        if (affected.length === 0) {
          return { data: null, error: { message: 'Row not found' } };
        }
        return { data: affected[0], error: null };
      }

      if (this.singleMode === 'maybeSingle') {
        return { data: affected[0] ?? null, error: null };
      }

      return { data: affected, error: null };
    }

    then<TResult1 = QueryResult<unknown>, TResult2 = never>(
      onfulfilled?: ((value: QueryResult<unknown>) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ): PromiseLike<TResult1 | TResult2> {
      const result = this.execute();
      return Promise.resolve(result).then(onfulfilled, onrejected);
    }
  }

  const client = {
    from(table: string) {
      return new QueryBuilder(table);
    },
    async rpc(fn: string, args: Record<string, unknown>) {
      if (fn === 'lookup_login') {
        const id = String(args?.identifier ?? '').trim().toLowerCase();
        const found = getTable('app_users').find(
          (u) =>
            u.is_active &&
            (String(u.user_id ?? '').toLowerCase() === id || String(u.email ?? '').toLowerCase() === id),
        );
        return { data: found ? String(found.email) : null, error: null };
      }
      return { data: null, error: { message: `RPC ${fn} not implemented in local mode` } };
    },
    channel(name: string) {
      if (!channelListeners.has(name)) channelListeners.set(name, new Set());
      const ch = {
        _name: name,
        on(_type: string, _filter: unknown, cb: () => void) {
          channelListeners.get(name)?.add(cb);
          return ch;
        },
        subscribe() {
          return ch;
        },
      };
      return ch;
    },
    async removeChannel(ch: { _name?: string }) {
      if (ch?._name) channelListeners.delete(ch._name);
      return 'ok';
    },
    auth: {
      async getSession() {
        return { data: { session }, error: null };
      },
      onAuthStateChange(cb: AuthListener) {
        authListeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(cb);
              },
            },
          },
        };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const target = email.trim().toLowerCase();
        const userRow = getTable('app_users').find(
          (u) =>
            String(u.email ?? '').toLowerCase() === target ||
            String(u.user_id ?? '').toLowerCase() === target,
        );
        if (!userRow) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        const expectedPw = state.passwords[String(userRow.id)] ?? 'password123';
        if (password !== expectedPw) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        if (!userRow.is_active) {
          return { data: { user: null, session: null }, error: { message: 'This staff account is disabled.' } };
        }
        const nextSession: MockSession = {
          access_token: `mock-token-${userRow.id}`,
          refresh_token: `mock-refresh-${userRow.id}`,
          user: { id: String(userRow.id), email: String(userRow.email) },
        };
        setSessionState('SIGNED_IN', nextSession);
        return { data: { user: nextSession.user, session: nextSession }, error: null };
      },
      async setSession({ access_token }: { access_token: string; refresh_token: string }) {
        const id = access_token.replace(/^mock-token-/, '');
        const userRow = getTable('app_users').find((u) => String(u.id) === id);
        if (!userRow) {
          return { data: { user: null, session: null }, error: { message: 'Invalid session' } };
        }
        const nextSession: MockSession = {
          access_token,
          refresh_token: `mock-refresh-${id}`,
          user: { id, email: String(userRow.email) },
        };
        setSessionState('SIGNED_IN', nextSession);
        return { data: { user: nextSession.user, session: nextSession }, error: null };
      },
      async signOut() {
        setSessionState('SIGNED_OUT', null);
        return { error: null };
      },
    },
    __mockManageUsers(body: Record<string, unknown>): { ok: boolean; status: number; body: Record<string, unknown> } {
      const action = body.action as string;
      const users = getTable('app_users');

      if (action === 'sign_in') {
        const identifier = String(body.identifier ?? '').trim().toLowerCase();
        const password = String(body.password ?? '');
        const found = users.find(
          (u) =>
            u.is_active &&
            (String(u.user_id ?? '').toLowerCase() === identifier ||
              String(u.email ?? '').toLowerCase() === identifier),
        );
        if (!found || (state.passwords[String(found.id)] ?? 'password123') !== password) {
          return { ok: false, status: 401, body: { error: 'Invalid login credentials' } };
        }
        return {
          ok: true,
          status: 200,
          body: {
            session: {
              access_token: `mock-token-${found.id}`,
              refresh_token: `mock-refresh-${found.id}`,
            },
          },
        };
      }

      if (action === 'create') {
        const userId = String(body.userId ?? '').trim();
        const email = String(body.email ?? '').trim();
        const password = String(body.password ?? '');
        const fullName = String(body.fullName ?? '').trim();
        const role = String(body.role ?? 'office_manager');
        if (!userId || !email || !password || !fullName) {
          return { ok: false, status: 400, body: { error: 'Missing fields for user creation.' } };
        }
        if (password.length < 6) {
          return { ok: false, status: 400, body: { error: 'Password must be at least 6 characters.' } };
        }
        if (users.some((u) => String(u.email ?? '').toLowerCase() === email.toLowerCase())) {
          return { ok: false, status: 400, body: { error: `A login with the email ${email} already exists.` } };
        }
        if (users.some((u) => String(u.user_id ?? '').toLowerCase() === userId.toLowerCase())) {
          return { ok: false, status: 400, body: { error: `The user ID "${userId}" is already taken.` } };
        }
        const id = uuid();
        const ts = nowIso();
        users.push({
          id,
          user_id: userId,
          email,
          full_name: fullName,
          role,
          is_active: true,
          phone: null,
          employee_role: null,
          join_date: null,
          salary: null,
          created_at: ts,
          updated_at: ts,
        });
        state.passwords[id] = password;
        saveState(state);
        notifyTable('app_users');
        return { ok: true, status: 200, body: { ok: true, id } };
      }

      if (action === 'reset_password') {
        const targetId = String(body.targetId ?? '');
        const password = String(body.password ?? '');
        if (!targetId || password.length < 6) {
          return { ok: false, status: 400, body: { error: 'Password must be at least 6 characters.' } };
        }
        state.passwords[targetId] = password;
        saveState(state);
        return { ok: true, status: 200, body: { ok: true } };
      }

      if (action === 'delete') {
        const targetId = String(body.targetId ?? '');
        state.tables.app_users = users.filter((u) => String(u.id) !== targetId);
        delete state.passwords[targetId];
        saveState(state);
        notifyTable('app_users');
        return { ok: true, status: 200, body: { ok: true } };
      }

      return { ok: false, status: 400, body: { error: 'Unknown action.' } };
    },
  };

  return client as unknown as SupabaseClient;
}

export const supabase: SupabaseClient = isSupabaseMock
  ? createMockSupabaseClient()
  : createClient(supabaseUrl, supabaseAnonKey);

export async function invokeManageUsers(
  body: Record<string, unknown>,
  accessToken?: string,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  if (isSupabaseMock) {
    const mockClient = supabase as unknown as {
      __mockManageUsers: (b: Record<string, unknown>) => { ok: boolean; status: number; body: Record<string, unknown> };
    };
    const res = mockClient.__mockManageUsers(body);
    return { ok: res.ok, status: res.status, data: res.body };
  }
  const res = await fetch(`${supabaseUrl}/functions/v1/manage-users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken ?? supabaseAnonKey}`,
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}
