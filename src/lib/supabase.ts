import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseReady = Boolean(url && anon);
export const supabase = createClient(url || 'https://placeholder.supabase.co', anon || 'placeholder');

export const STAFF_DOMAIN = 'goflyvisa.com';

export type Role = 'super_admin' | 'staff';

export interface StaffUser {
  user_id: string;
  name: string;
  username: string | null;
  role: Role;
  active: boolean;
  created_at: string;
  email?: string;
}

export interface StudentQuery {
  id: string;
  created_at: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  target_country: string | null;
  degree_level: string | null;
  form: Record<string, string>;
  report: any;
  status: 'new' | 'contacted' | 'counselling' | 'converted' | 'not_interested';
  assigned_to: string | null;
  notes: string | null;
}

export interface Application {
  id: string;
  created_at: string;
  updated_at: string;
  query_id: string | null;
  student_name: string;
  phone: string | null;
  email: string | null;
  country: string;
  university: string | null;
  program: string | null;
  intake: string | null;
  stage: string;
  fee_agreed_pkr: number | null;
  fee_received_pkr: number;
  next_action: string | null;
  next_action_date: string | null;
  assigned_to: string | null;
  notes: string | null;
}

export interface FinEntry {
  id: string;
  entry_date: string;
  kind: 'income' | 'expense' | 'capital_in' | 'capital_out';
  category: string;
  details: string;
  amount_pkr: number;
  method: 'cash' | 'bank' | 'online';
  remarks: string | null;
  checked: boolean;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
}

export const QUERY_STATUS: { value: StudentQuery['status']; label: string; color: string }[] = [
  { value: 'new', label: 'New', color: 'bg-sky-500/15 text-sky-300' },
  { value: 'contacted', label: 'Contacted', color: 'bg-amber-500/15 text-amber-300' },
  { value: 'counselling', label: 'Counselling', color: 'bg-violet-500/15 text-violet-300' },
  { value: 'converted', label: 'Converted', color: 'bg-emerald-500/15 text-emerald-300' },
  { value: 'not_interested', label: 'Not interested', color: 'bg-slate-500/15 text-slate-400' },
];

export const STAGES: { value: string; label: string; color: string }[] = [
  { value: 'documents', label: 'Collecting documents', color: 'bg-slate-500/15 text-slate-300' },
  { value: 'applied', label: 'Applied to university', color: 'bg-sky-500/15 text-sky-300' },
  { value: 'offer_received', label: 'Offer received', color: 'bg-indigo-500/15 text-indigo-300' },
  { value: 'fee_paid', label: 'Deposit / fee paid', color: 'bg-violet-500/15 text-violet-300' },
  { value: 'visa_filed', label: 'Visa filed', color: 'bg-amber-500/15 text-amber-300' },
  { value: 'biometrics', label: 'Biometrics / interview', color: 'bg-orange-500/15 text-orange-300' },
  { value: 'visa_approved', label: 'Visa approved', color: 'bg-emerald-500/15 text-emerald-300' },
  { value: 'visa_refused', label: 'Visa refused', color: 'bg-red-500/15 text-red-300' },
  { value: 'travelled', label: 'Travelled', color: 'bg-teal-500/15 text-teal-300' },
  { value: 'withdrawn', label: 'Withdrawn', color: 'bg-slate-600/20 text-slate-500' },
];

export const COUNTRIES = ['Germany', 'UK', 'Canada', 'USA', 'Australia', 'China', 'Italy', 'France', 'Malaysia', 'Other'];

export const EXPENSE_CATEGORIES = [
  'Office rent', 'Salaries', 'Electricity / gas / water', 'Internet & phone', 'Marketing & ads',
  'Furniture & equipment', 'Stationery & printing', 'Kitchen & refreshments', 'Transport / fuel',
  'Software & subscriptions', 'University / embassy fees (on behalf)', 'Maintenance & repairs', 'Other',
];
export const INCOME_CATEGORIES = ['Counselling fee', 'Application processing fee', 'Visa filing fee', 'University commission', 'IELTS / prep classes', 'Other'];

export const formatPKR = (n: number | null | undefined) =>
  n == null ? '—' : 'PKR ' + Math.round(n).toLocaleString('en-PK');

export const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export function downloadCSV(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = name;
  a.click();
}

/** Call a server admin route with the signed-in user's token. */
export async function adminApi<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as T;
}
