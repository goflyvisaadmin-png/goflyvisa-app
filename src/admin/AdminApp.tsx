import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LayoutDashboard, Inbox, Plane, Wallet, Users, LogOut, ExternalLink, TrendingUp, TrendingDown, Clock } from 'lucide-react';
import { supabase, supabaseReady, STAFF_DOMAIN, StaffUser, StudentQuery, Application, FinEntry, formatPKR, fmtDate, STAGES, QUERY_STATUS } from '../lib/supabase';
import { input, Badge } from './ui';
import { QueriesTab } from './QueriesTab';
import { ApplicationsTab } from './ApplicationsTab';
import { AccountsTab } from './AccountsTab';
import { StaffTab } from './StaffTab';

type Tab = 'dashboard' | 'queries' | 'applications' | 'accounts' | 'staff';

export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<StaffUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    document.title = 'GoFlyVisa Admin';
    if (!supabaseReady) return setChecking(false);
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setChecking(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setMe(null);
      return;
    }
    setChecking(true);
    supabase
      .from('staff_users')
      .select('*')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        setMe(data && data.active ? (data as StaffUser) : null);
        setChecking(false);
      });
  }, [session]);

  if (!supabaseReady) return <Shell><Box>The database is not connected yet (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).</Box></Shell>;
  if (recovery && session) return <Shell><SetPassword onDone={() => setRecovery(false)} /></Shell>;
  if (checking) return <Shell><Box>Loading…</Box></Shell>;
  if (!session) return <Shell><Login /></Shell>;
  if (!me)
    return (
      <Shell>
        <Box>
          This account has no access to the GoFlyVisa office portal.{' '}
          <button className="text-emerald-400 underline" onClick={() => supabase.auth.signOut()}>
            Sign out
          </button>
        </Box>
      </Shell>
    );
  return <Portal me={me} />;
}

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-[#070B18] text-slate-100 flex items-center justify-center p-4">{children}</div>
);
const Box: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="w-full max-w-sm p-6 rounded-2xl bg-slate-900 border border-slate-800 text-sm text-slate-300">{children}</div>
);

function Login() {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const email = login.includes('@') ? login.trim() : `${login.trim().toLowerCase()}@${STAFF_DOMAIN}`;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setMsg('Wrong username/email or password.');
  }
  async function reset() {
    if (!login.includes('@')) return setMsg('Type your real email first. Staff with a username: ask the super admin to reset your password.');
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin` });
    setMsg('If this email has an account, a reset link has been sent.');
  }
  return (
    <form onSubmit={submit} className="w-full max-w-sm p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
          <Plane className="w-5 h-5 text-emerald-400 -rotate-45" />
        </div>
        <div>
          <div className="text-xl font-extrabold text-white">
            GoFly<span className="text-emerald-400">Visa</span> Admin
          </div>
          <div className="text-xs text-slate-400">Office portal. Staff only.</div>
        </div>
      </div>
      <input className={input} autoCapitalize="none" placeholder="Username or email" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required />
      <input className={input} type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {msg && <div className="text-xs text-amber-300">{msg}</div>}
      <button disabled={busy} className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-sm disabled:opacity-50">
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
      <button type="button" onClick={reset} className="w-full text-xs text-slate-400 hover:text-white">
        Forgot password
      </button>
    </form>
  );
}

function SetPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  return (
    <form
      className="w-full max-w-sm p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await supabase.auth.updateUser({ password: pw });
        if (error) setMsg(error.message);
        else onDone();
      }}
    >
      <div className="text-lg font-bold text-white">Set a new password</div>
      <input className={input} type="password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" />
      {msg && <div className="text-xs text-red-400">{msg}</div>}
      <button className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-sm">Save password</button>
    </form>
  );
}

// ---------------------------------------------------------------------------

export function useTable<T>(table: string, order: string, ascending = false) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.from(table).select('*').order(order, { ascending }).limit(5000);
    setError(error ? error.message : '');
    setRows((data as T[]) ?? []);
  }, [table, order, ascending]);
  useEffect(() => {
    load();
  }, [load]);
  return { rows, load, error };
}

function Portal({ me }: { me: StaffUser }) {
  const isSuper = me.role === 'super_admin';
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(window.location.search).get('tab') as Tab) || 'dashboard');
  const queries = useTable<StudentQuery>('student_queries', 'created_at');
  const apps = useTable<Application>('applications', 'updated_at');
  const fin = useTable<FinEntry>('fin_entries', 'entry_date');
  const staff = useTable<StaffUser>('staff_users', 'name', true);

  const go = (t: Tab) => {
    setTab(t);
    window.history.replaceState({}, '', `/admin?tab=${t}`);
  };
  const staffName = useCallback((id: string | null) => (staff.rows ?? []).find((s) => s.user_id === id)?.name ?? '—', [staff.rows]);
  const newQueries = (queries.rows ?? []).filter((q) => q.status === 'new').length;

  const TABS: { id: Tab; label: string; icon: React.ElementType; badge?: number; show: boolean }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { id: 'queries', label: 'Student queries', icon: Inbox, badge: newQueries, show: true },
    { id: 'applications', label: 'Applications', icon: Plane, show: true },
    { id: 'accounts', label: 'Accounts', icon: Wallet, show: true },
    { id: 'staff', label: 'Staff accounts', icon: Users, show: isSuper },
  ];

  return (
    <div className="min-h-screen bg-[#070B18] text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 sticky top-0 z-30 backdrop-blur">
        <div className="max-w-[1500px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-extrabold text-white">
            <Plane className="w-5 h-5 text-emerald-400 -rotate-45" />
            GoFly<span className="text-emerald-400 -ml-2">Visa</span> <span className="text-slate-400 font-semibold">Admin</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <a href="/" target="_blank" className="hidden sm:flex items-center gap-1 hover:text-white">
              <ExternalLink className="w-3.5 h-3.5" /> View site
            </a>
            <span className="px-2 py-1 rounded-md bg-slate-800 text-slate-200 font-semibold whitespace-nowrap">
              {me.name} · <span className="text-emerald-400">{isSuper ? 'Super admin' : 'Staff'}</span>
            </span>
            <button onClick={() => supabase.auth.signOut()} className="flex items-center gap-1 hover:text-white">
              <LogOut className="w-4 h-4" /> Sign out
            </button>
          </div>
        </div>
        <nav className="max-w-[1500px] mx-auto px-4 flex gap-1 overflow-x-auto">
          {TABS.filter((t) => t.show).map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm whitespace-nowrap border-b-2 ${
                tab === t.id ? 'border-emerald-500 text-white font-semibold' : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <t.icon className="w-4 h-4" /> {t.label}
              {!!t.badge && <span className="ml-1 px-1.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold">{t.badge}</span>}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-[1500px] mx-auto px-4 py-6">
        {tab === 'dashboard' && <Dashboard isSuper={isSuper} queries={queries.rows ?? []} apps={apps.rows ?? []} fin={fin.rows ?? []} go={go} />}
        {tab === 'queries' && <QueriesTab rows={queries.rows} error={queries.error} reload={queries.load} staff={staff.rows ?? []} staffName={staffName} isSuper={isSuper} onConverted={apps.load} />}
        {tab === 'applications' && <ApplicationsTab rows={apps.rows} error={apps.error} reload={apps.load} staff={staff.rows ?? []} staffName={staffName} isSuper={isSuper} />}
        {tab === 'accounts' && <AccountsTab rows={fin.rows} error={fin.error} reload={fin.load} me={me} />}
        {tab === 'staff' && isSuper && <StaffTab me={me} reload={staff.load} />}
      </main>
    </div>
  );
}

function Dashboard({ isSuper, queries, apps, fin, go }: { isSuper: boolean; queries: StudentQuery[]; apps: Application[]; fin: FinEntry[]; go: (t: Tab) => void }) {
  const month = new Date().toISOString().slice(0, 7);
  const stats = useMemo(() => {
    const thisMonth = fin.filter((f) => f.entry_date.startsWith(month));
    const inc = thisMonth.filter((f) => f.kind === 'income').reduce((s, f) => s + f.amount_pkr, 0);
    const exp = thisMonth.filter((f) => f.kind === 'expense').reduce((s, f) => s + f.amount_pkr, 0);
    const active = apps.filter((a) => !['visa_refused', 'travelled', 'withdrawn'].includes(a.stage));
    const approved = apps.filter((a) => ['visa_approved', 'travelled'].includes(a.stage)).length;
    const decided = apps.filter((a) => ['visa_approved', 'travelled', 'visa_refused'].includes(a.stage)).length;
    const dueSoon = apps
      .filter((a) => a.next_action_date && a.next_action_date <= new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10))
      .sort((a, b) => (a.next_action_date! < b.next_action_date! ? -1 : 1));
    return { inc, exp, active, approved, decided, dueSoon };
  }, [fin, apps, month]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="New queries" value={queries.filter((q) => q.status === 'new').length} sub={`${queries.length} total`} onClick={() => go('queries')} />
        <Kpi label="Active applications" value={stats.active.length} sub={`${apps.length} total`} onClick={() => go('applications')} />
        <Kpi label="Visa success rate" value={stats.decided ? `${Math.round((stats.approved / stats.decided) * 100)}%` : '—'} sub={`${stats.approved} approved of ${stats.decided} decided`} />
        {isSuper ? (
          <Kpi label="This month (net)" value={formatPKR(stats.inc - stats.exp)} sub={`In ${formatPKR(stats.inc)} · Out ${formatPKR(stats.exp)}`} onClick={() => go('accounts')} tone={stats.inc - stats.exp >= 0 ? 'up' : 'down'} />
        ) : (
          <Kpi label="My entries this month" value={fin.filter((f) => f.entry_date.startsWith(month)).length} onClick={() => go('accounts')} />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel title="Applications by stage">
          <div className="space-y-1.5">
            {STAGES.map((s) => {
              const n = apps.filter((a) => a.stage === s.value).length;
              const pct = apps.length ? (n / apps.length) * 100 : 0;
              return (
                <div key={s.value} className="flex items-center gap-2 text-xs">
                  <span className="w-40 text-slate-400 truncate">{s.label}</span>
                  <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-6 text-right text-slate-300 font-mono">{n}</span>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Follow-ups due (next 7 days)">
          {stats.dueSoon.length === 0 ? (
            <div className="text-sm text-slate-500">Nothing due.</div>
          ) : (
            <ul className="space-y-2">
              {stats.dueSoon.slice(0, 8).map((a) => (
                <li key={a.id} className="flex items-start gap-2 text-sm">
                  <Clock className={`w-4 h-4 mt-0.5 ${a.next_action_date! < new Date().toISOString().slice(0, 10) ? 'text-red-400' : 'text-amber-400'}`} />
                  <div>
                    <div className="text-white">
                      {a.student_name} <span className="text-slate-500">· {a.country}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {a.next_action} — {fmtDate(a.next_action_date)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Latest student queries">
          <ul className="space-y-2">
            {queries.slice(0, 8).map((q) => {
              const st = QUERY_STATUS.find((s) => s.value === q.status)!;
              return (
                <li key={q.id} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <div className="text-white truncate">{q.full_name}</div>
                    <div className="text-xs text-slate-500">
                      {q.target_country ?? '—'} · {q.degree_level ?? '—'} · {fmtDate(q.created_at)}
                    </div>
                  </div>
                  <Badge cls={st.color}>{st.label}</Badge>
                </li>
              );
            })}
            {queries.length === 0 && <li className="text-sm text-slate-500">No queries yet. Share goflyvisa.com/assessment.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, onClick, tone }: { label: string; value: React.ReactNode; sub?: string; onClick?: () => void; tone?: 'up' | 'down' }) {
  return (
    <button onClick={onClick} className="text-left p-4 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-emerald-500/40 transition-colors">
      <div className="text-[11px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-white">
        {tone === 'up' && <TrendingUp className="w-5 h-5 text-emerald-400" />}
        {tone === 'down' && <TrendingDown className="w-5 h-5 text-red-400" />}
        {value}
      </div>
      {sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}
    </button>
  );
}

const Panel: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">{title}</h3>
    {children}
  </section>
);
