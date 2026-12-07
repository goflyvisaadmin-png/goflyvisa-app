import React, { useEffect, useState } from 'react';
import { UserPlus, KeyRound, ShieldCheck, User } from 'lucide-react';
import { adminApi, StaffUser, STAFF_DOMAIN, fmtDate } from '../lib/supabase';
import { Badge, Th, Td, TableWrap, ErrorNote, input, btnGhost, btnPrimary } from './ui';

export function StaffTab({ me, reload }: { me: StaffUser; reload: () => void }) {
  const [staff, setStaff] = useState<StaffUser[] | null>(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [form, setForm] = useState({ name: '', login: '', password: '', role: 'staff' });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const r = await adminApi<{ staff: StaffUser[] }>('/api/admin/staff');
      setStaff(r.staff);
    } catch (e: any) {
      setErr(e.message);
      setStaff([]);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const r = await adminApi<{ email: string }>('/api/admin/staff', 'POST', form);
      setOk(`Login created. ${form.name} signs in at goflyvisa.com/admin with "${form.login.includes('@') ? r.email : form.login}" and the password you set.`);
      setForm({ name: '', login: '', password: '', role: 'staff' });
      load();
      reload();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function patch(s: StaffUser, body: Record<string, unknown>, done?: string) {
    setErr('');
    setOk('');
    try {
      await adminApi(`/api/admin/staff/${s.user_id}`, 'PATCH', body);
      if (done) setOk(done);
      load();
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  return (
    <div className="space-y-5 max-w-5xl">
      <form onSubmit={create} className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
        <div className="flex items-center gap-2 text-white font-bold">
          <UserPlus className="w-5 h-5 text-emerald-400" /> Create a staff login
        </div>
        <p className="text-xs text-slate-400">
          Give a short username (e.g. <b>ali</b>) — staff sign in with just that, no email inbox needed. Or enter their real email so they can reset the password themselves.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input className={input} placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input className={input} placeholder="Username or email" autoCapitalize="none" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} required />
          <input className={input} type="text" placeholder="Password (8+ chars)" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="staff">Staff (counsellor)</option>
            <option value="super_admin">Super admin</option>
          </select>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Staff can: see and update student queries and applications, and add expenses / income (their own only). Only super admins see full accounts and manage logins.
          </div>
          <button disabled={busy} className={`${btnPrimary} disabled:opacity-50`}>
            {busy ? 'Creating…' : 'Create login'}
          </button>
        </div>
      </form>

      {ok && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300">{ok}</div>}
      <ErrorNote error={err} />

      <TableWrap>
        <thead className="border-b border-slate-800">
          <tr>
            <Th>Name</Th>
            <Th>Sign-in</Th>
            <Th>Role</Th>
            <Th>Status</Th>
            <Th>Since</Th>
            <Th right>Actions</Th>
          </tr>
        </thead>
        <tbody>
          {staff === null && (
            <tr>
              <Td>Loading…</Td>
            </tr>
          )}
          {(staff ?? []).map((s) => {
            const self = s.user_id === me.user_id;
            const signIn = s.username ?? (s.email?.endsWith(`@${STAFF_DOMAIN}`) ? s.email.split('@')[0] : s.email);
            return (
              <tr key={s.user_id} className="border-b border-slate-800/60">
                <Td>
                  <div className="text-white font-semibold">
                    {s.name} {self && <span className="text-xs text-slate-500">(you)</span>}
                  </div>
                </Td>
                <Td className="font-mono text-xs">{signIn}</Td>
                <Td>
                  {s.role === 'super_admin' ? (
                    <Badge cls="bg-amber-500/15 text-amber-300">
                      <ShieldCheck className="w-3 h-3 inline -mt-0.5" /> Super admin
                    </Badge>
                  ) : (
                    <Badge cls="bg-sky-500/15 text-sky-300">
                      <User className="w-3 h-3 inline -mt-0.5" /> Staff
                    </Badge>
                  )}
                </Td>
                <Td>{s.active ? <Badge cls="bg-emerald-500/15 text-emerald-300">Active</Badge> : <Badge cls="bg-slate-600/20 text-slate-400">Disabled</Badge>}</Td>
                <Td className="text-xs">{fmtDate(s.created_at)}</Td>
                <Td right>
                  {!self && (
                    <div className="flex justify-end gap-1.5 flex-wrap">
                      <button
                        className={`${btnGhost} text-xs py-1`}
                        onClick={() => {
                          const pw = window.prompt(`New password for ${s.name} (8+ characters):`);
                          if (pw) patch(s, { password: pw }, `Password changed for ${s.name}.`);
                        }}
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Password
                      </button>
                      <button className={`${btnGhost} text-xs py-1`} onClick={() => patch(s, { role: s.role === 'super_admin' ? 'staff' : 'super_admin' })}>
                        Make {s.role === 'super_admin' ? 'staff' : 'super admin'}
                      </button>
                      <button className={`${btnGhost} text-xs py-1 ${s.active ? 'text-red-300' : 'text-emerald-300'}`} onClick={() => patch(s, { active: !s.active })}>
                        {s.active ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  )}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </TableWrap>
    </div>
  );
}
