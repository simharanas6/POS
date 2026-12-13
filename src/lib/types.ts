export type Role = 'super_admin' | 'business_founder' | 'office_manager' | 'posc' | 'prorc';

export interface AppUser {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  phone: string | null;
  employee_role: string | null;
  join_date: string | null;
  salary: number | null;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  sku: string | null;
  name: string;
  category: string;
  unit: string;
  price: number;
  cost_price: number;
  stock: number;
  low_stock_threshold: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id?: string;
  invoice_id?: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Invoice {
  id: string;
  invoice_no: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone?: string | null;
  customer_address?: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  tax_rate?: number | null;
  delivery_charge: number;
  total: number;
  payment_method: 'cash' | 'upi' | 'card' | 'bank_transfer';
  payment_status: 'paid' | 'pending' | 'refunded';
  channel: 'counter' | 'online';
  stall_id: string | null;
  invoice_date: string;
  due_date?: string | null;
  notes?: string | null;
  created_by: string | null;
  created_at: string;
  items?: InvoiceItem[];
}

export interface Vendor {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  category: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RawImport {
  id: string;
  vendor_id: string | null;
  vendor_name: string | null;
  material_name: string;
  quantity: number;
  unit: string;
  unit_cost: number;
  total_cost: number;
  bill_reference: string | null;
  import_date: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Stall {
  id: string;
  name: string;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  status: 'planned' | 'active' | 'closed';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface StallStock {
  id: string;
  stall_id: string;
  product_id: string | null;
  opening_quantity: number;
  closing_quantity: number | null;
}

export interface StallSale {
  id: string;
  stall_id: string;
  product_id: string | null;
  customer_id: string | null;
  customer_name: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  sold_by: string | null;
  sold_at: string;
}

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  description: string | null;
  reference: string | null;
  transaction_date: string;
  created_by: string | null;
  created_at: string;
}

export interface PreOrder {
  id: string;
  customer_id: string | null;
  customer_name: string;
  phone: string | null;
  item_description: string;
  quantity: number;
  expected_date: string | null;
  status: 'pending' | 'confirmed' | 'ready' | 'fulfilled' | 'cancelled';
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  order_no: string;
  customer_id: string | null;
  customer_name: string;
  items_summary: string | null;
  total: number;
  courier_name: string | null;
  tracking_number: string | null;
  status: 'pending' | 'packed' | 'dispatched' | 'in_transit' | 'delivered' | 'cancelled';
  dispatch_date: string | null;
  delivered_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyInfo {
  id: number;
  legal_name: string | null;
  brand_name: string | null;
  registration_number: string | null;
  registration_status: string | null;
  incorporation_date: string | null;
  fssai_licence_no: string | null;
  fssai_status: string | null;
  fssai_expiry: string | null;
  gst_number: string | null;
  gst_status: string | null;
  registered_address: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  logo_url: string | null;
  updated_at: string;
}

export interface Employee {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  role: string | null;
  join_date: string | null;
  salary: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActivityEntry {
  id: string;
  user_id: string | null;
  user_label: string | null;
  action: string;
  details: string | null;
  created_at: string;
}
