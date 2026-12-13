import { useEffect, useState, type FormEvent } from 'react';
import { IdCard, Pencil, KeyRound, UserPlus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatDate, logActivity } from '@/lib/utils';
import Modal from '@/components/Modal';
import EmptyState from '@/components/EmptyState';
import { useLiveSync } from '@/hooks/useLiveSync';
import { roleLabel } from '@/components/Layout';
import type { AppUser, Role } from '@/lib/types';

interface TeamRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  phone: string | null;
  employee_role: string | null;
  join_date: string | null;
  salary: number | null;
}

const emptyDetails = { full_name: '', employee_role: '', phone: '', join_date: '', salary: '' };
const emptyLogin = { user_id: '', email: '', full_name: '', password: '', role: 'office_manager' as Role };

export default function Employees() {
  const { user: me, isSuperAdmin } = useAuth();
  const [team, setTeam] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<TeamRow | null>(null);
  const [form, setForm] = useState(emptyDetails);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loginModal, setLoginModal] = useState(false);
  const [loginForm, setLoginForm] = useState(emptyLogin);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<TeamRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchTeam = async () => {
    setLoading(true);
    const { data } = await supabase.from('app_users').select('*').order('created_at');
    setTeam((data ?? []) as unknown as TeamRow[]);
    setLoading(false);
  };

  useEffect(() => {
    void fetchTeam();
  }, []);
  useLiveSync(['app_users'], () => void fetchTeam());

  const saveDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    const payload = {
      full_name: form.full_name.trim(),
      employee_role: form.employee_role.trim() || null,
      phone: form.phone.trim() || null,
      join_date: form.join_date || null,
      salary: form.salary === '' ? null : Number(form.salary),
      updated_at: new Date().toISOString(),
    };
    const { error: err } = await supabase.from('app_users').update(payload).eq('id', editing.id);
    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }
    setEditing(null);
    void fetchTeam();
    setSaving(false);
  };

  const openEdit = (m: TeamRow) => {
    setEditing(m);
    setForm({
      full_name: m.full_name,
      employee_role: m.employee_role ?? '',
      phone: m.phone ?? '',
      join_date: m.join_date ?? '',
      salary: m.salary === null ? '' : String(m.salary),
    });
    setError(null);
  };

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setLoginError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token ?? ''}`,
        },
        body: JSON.stringify({
          action: 'create',
          requestorId: me?.id,
          userId: loginForm.user_id.trim(),
          email: loginForm.email.trim(),
          password: loginForm.password,
          fullName: loginForm.full_name.trim(),
          role: loginForm.role,
        }),
      });
      const body = await res.json();
      if (!res.ok || body.error) throw new Error(body.error ?? `Request failed (${res.status})`);
      if (me) logActivity('User created', `${loginForm.user_id.trim()} (${loginForm.role})`, me.user_id, me.id);
      setNotice(`Login "${loginForm.user_id.trim()}" created. Share the password with them securely.`);
      setLoginModal(false);
      setLoginForm(emptyLogin);
      void fetchTeam();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Could not create the user.');
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetFor) return;
    setSaving(true);
    setResetError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token ?? ''}`,
        },
        body: JSON.stringify({ action: 'reset_password', requestorId: me?.id, targetId: resetFor.id, password: newPassword }),
      });
      const body = await res.json();
      if (!res.ok || body.error) throw new Error(body.error ?? `Request failed (${res.status})`);
      if (me) logActivity('Password reset', `For ${resetFor.user_id}`, me.user_id, me.id);
      setNotice(`Password updated for "${resetFor.user_id}".`);
      setResetFor(null);
      setNewPassword('');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not reset the password.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (m: TeamRow) => {
    if (m.id === me?.id) return;
    await supabase.from('app_users').update({ is_active: !m.is_active, updated_at: new Date().toISOString() }).eq('id', m.id);
    void fetchTeam();
  };

  const deleteUser = async (m: TeamRow) => {
    if (m.id === me?.id) return;
    if (!window.confirm(`Delete login "${m.user_id}" (${m.email})? They will no longer be able to sign in.`)) return;
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token ?? ''}`,
        },
        body: JSON.stringify({ action: 'delete', requestorId: me?.id, targetId: m.id }),
      });
      const body = await res.json();
      if (!res.ok || body.error) throw new Error(body.error ?? `Request failed (${res.status})`);
      if (me) logActivity('User deleted', m.user_id, me.user_id, me.id);
      void fetchTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the user.');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Team &amp; Access</h1>
          <p className="text-ink-soft text-sm mt-1">
            Every member of the team in one list — their login and their job details together.
          </p>
        </div>
        {isSuperAdmin && (
          <button onClick={() => { setLoginForm(emptyLogin); setLoginError(null); setLoginModal(true); }} className="btn-primary">
            <UserPlus className="w-4 h-4" /> Add team member
          </button>
        )}
      </div>

      {notice && (
        <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">{notice}</div>
      )}
      {error && <div className="mt-4 rounded-xl bg-brand-pale/60 border border-brand-pale px-4 py-3 text-sm text-brand font-medium">{error}</div>}

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Loading team…</p>
      ) : team.length === 0 ? (
        <div className="card mt-4">
          <EmptyState icon={<IdCard className="w-6 h-6" />} title="No team members yet" />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
          {team.map((m) => (
            <div key={m.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink truncate">{m.full_name}</p>
                  <p className="text-xs text-ink-faint mt-0.5">{m.employee_role ?? roleLabel(m.role as Role)}</p>
                </div>
                <div className="flex gap-1 shrink-0">
                  {isSuperAdmin && (
                    <button onClick={() => openEdit(m)} className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Edit details">
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                  {isSuperAdmin && m.id !== me?.id && (
                    <>
                      <button onClick={() => { setResetFor(m); setNewPassword(''); setResetError(null); }} className="p-1.5 rounded-lg hover:bg-gold-pale text-ink-soft" aria-label="Reset password" title="Reset password">
                        <KeyRound className="w-4 h-4" />
                      </button>
                      <button onClick={() => void deleteUser(m)} className="p-1.5 rounded-lg hover:bg-brand-pale text-brand" aria-label="Delete login" title="Delete login">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-3 space-y-1 text-sm text-ink-soft">
                <p className="font-medium text-ink">{m.user_id}</p>
                <p className="truncate">{m.email}</p>
                {m.phone && <p>{m.phone}</p>}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                <span className="text-ink-faint">{m.join_date ? `Joined ${formatDate(m.join_date)}` : 'Join date not set'}</span>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {m.salary !== null && <span className="font-semibold text-ink">{formatCurrency(m.salary)}/mo</span>}
                  <span className={`badge ${m.role === 'super_admin' ? 'bg-brand text-white' : 'bg-gold-pale text-gold-dark'}`}>
                    {roleLabel(m.role as Role)}
                  </span>
                  {isSuperAdmin && m.id !== me?.id ? (
                    <button
                      onClick={() => void toggleActive(m)}
                      className={`badge ${m.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-ink/10 text-ink-soft'}`}
                      title="Click to enable/disable"
                    >
                      {m.is_active ? 'Active' : 'Disabled'}
                    </button>
                  ) : (
                    <span className={`badge ${m.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-ink/10 text-ink-soft'}`}>
                      {m.is_active ? 'Active' : 'Disabled'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <Modal title={`Edit details — ${editing.full_name}`} onClose={() => setEditing(null)}>
          <form onSubmit={saveDetails} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Full name *</label>
                <input className="input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Job title</label>
                <input className="input" value={form.employee_role} onChange={(e) => setForm({ ...form, employee_role: e.target.value })} placeholder="Packing assistant" />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label className="label">Join date</label>
                <input className="input" type="date" value={form.join_date} onChange={(e) => setForm({ ...form, join_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Monthly salary (₹)</label>
                <input className="input" type="number" min="0" step="0.01" value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save details'}</button>
            </div>
          </form>
        </Modal>
      )}

      {loginModal && (
        <Modal title="Add team member (login)" onClose={() => setLoginModal(false)}>
          <form onSubmit={createUser} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">User ID *</label>
                <input className="input" required value={loginForm.user_id} onChange={(e) => setLoginForm({ ...loginForm, user_id: e.target.value })} placeholder="e.g. priyas" />
              </div>
              <div>
                <label className="label">Access level *</label>
                <select className="input" value={loginForm.role} onChange={(e) => setLoginForm({ ...loginForm, role: e.target.value as Role })}>
                  <option value="posc">POS Cashier (POSC)</option>
                  <option value="prorc">Pre-order Clerk (PrOrC)</option>
                  <option value="office_manager">Office Manager</option>
                </select>
              </div>
              <div>
                <label className="label">Full name *</label>
                <input className="input" required value={loginForm.full_name} onChange={(e) => setLoginForm({ ...loginForm, full_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Email *</label>
                <input className="input" type="email" required value={loginForm.email} onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Password *</label>
                <input className="input" type="text" required minLength={6} value={loginForm.password} onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })} placeholder="Minimum 6 characters" />
              </div>
            </div>
            <p className="text-xs text-ink-faint">
              POS Cashiers and Pre-order Clerks are junior roles with limited access. Office Managers get products, billing, customers, pre-orders, stalls, sourcing and tracking. Only super administrators can create any of these IDs.
            </p>
            {loginError && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{loginError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLoginModal(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Creating…' : 'Create login'}</button>
            </div>
          </form>
        </Modal>
      )}

      {resetFor && (
        <Modal title={`Reset password — ${resetFor.user_id}`} onClose={() => { setResetFor(null); setNewPassword(''); }}>
          <form onSubmit={resetPassword} className="space-y-4">
            <div>
              <label className="label">New password *</label>
              <input className="input" type="text" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimum 6 characters" />
            </div>
            {resetError && <p className="text-sm text-brand bg-brand-pale/50 rounded-lg px-3 py-2">{resetError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetFor(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Updating…' : 'Set new password'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
