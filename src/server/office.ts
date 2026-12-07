// Office routes: public assessment (Claude report) and super-admin staff management.
import type { Express, Request, Response } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || '';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const STAFF_DOMAIN = 'goflyvisa.com';

const db: SupabaseClient | null =
  SUPABASE_URL && SERVICE_KEY ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } }) : null;
const claude = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;

// --------------------------------------------------------------------------
// Assessment
// --------------------------------------------------------------------------
export interface AssessmentReport {
  summary: string;
  eligibility: 'strong' | 'moderate' | 'weak';
  eligibility_reason: string;
  recommended_route: string;
  timeline: { step: string; duration: string }[];
  total_time: string;
  costs: { item: string; amount_pkr: string }[];
  total_cost_pkr: string;
  funds_to_show: string;
  documents: string[];
  english_test: string;
  risks: string[];
  next_steps: string[];
  alternatives: string[];
}

const SYSTEM_PROMPT = `You are a senior study-abroad and student-visa counsellor at GoFlyVisa, an advisory office in Islamabad, Pakistan.
A Pakistani student has filled an initial assessment form. Write their personalised pre-assessment report.

Rules:
- Base every figure on current official requirements for the destination you know of (university tuition ranges, visa fees, proof-of-funds benchmarks, health cover, English test minimums). Give ranges where the exact amount depends on the university.
- Show money in Pakistani Rupees (PKR) with the foreign-currency amount in brackets, e.g. "PKR 3.4m – 4.2m (€11,208 blocked account)". Use a realistic current exchange rate.
- The timeline starts from today and runs to the flight. Be realistic about intakes, embassy appointment waits in Pakistan (e.g. German embassy appointment waits, UKVI in Islamabad), APS for Germany, CAS/LOA, biometrics.
- Be honest: if the profile is weak (gap years, low grades, low funds, no English test, past refusal), say so and say how to fix it.
- Documents are those a Pakistani applicant needs (HEC attestation, IBCC equivalence, MOFA attestation, bank statements, FRC, police certificate etc.) where relevant.
- Plain, friendly English a student and their parents can follow. No markdown inside strings.
- This is guidance, not a guarantee; never promise a visa.

Return ONLY a JSON object with exactly these keys:
{"summary": string (3-4 sentences),
 "eligibility": "strong"|"moderate"|"weak",
 "eligibility_reason": string,
 "recommended_route": string (visa type + intake + kind of program),
 "timeline": [{"step": string, "duration": string}],
 "total_time": string,
 "costs": [{"item": string, "amount_pkr": string}],
 "total_cost_pkr": string (first-year total),
 "funds_to_show": string (what must be in the bank, how long held),
 "documents": [string],
 "english_test": string,
 "risks": [string],
 "next_steps": [string],
 "alternatives": [string] (other countries or routes that could suit this profile)}`;

const clip = (v: unknown, n = 600) => String(v ?? '').slice(0, n).trim();

function parseJson(text: string): AssessmentReport {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return JSON.parse(text.slice(start, end + 1));
}

async function generateReport(form: Record<string, unknown>): Promise<AssessmentReport> {
  if (!claude) throw new Error('ANTHROPIC_API_KEY is not set');
  const today = new Date().toISOString().slice(0, 10);
  const answers = Object.entries(form)
    .map(([k, v]) => `${k}: ${clip(v)}`)
    .join('\n');
  const msg = await claude.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: `Today is ${today}.\n\nStudent's answers:\n${answers}` }],
  });
  const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return parseJson(text);
}

// Simple per-IP rate limit (per warm instance) to protect the Claude budget.
const hits = new Map<string, number[]>();
function limited(ip: string, max = 5, windowMs = 60 * 60 * 1000) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
}

// --------------------------------------------------------------------------
// Auth helper: is the caller an active super admin?
// --------------------------------------------------------------------------
async function requireRole(req: Request, res: Response, superOnly: boolean): Promise<string | null> {
  if (!db) {
    res.status(503).json({ error: 'Database is not connected (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing).' });
    return null;
  }
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) {
    res.status(401).json({ error: 'Not signed in.' });
    return null;
  }
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: 'Session expired. Sign in again.' });
    return null;
  }
  const { data: me } = await db.from('staff_users').select('role, active').eq('user_id', data.user.id).maybeSingle();
  if (!me?.active || (superOnly && me.role !== 'super_admin')) {
    res.status(403).json({ error: superOnly ? 'Only the super admin can do this.' : 'Staff only.' });
    return null;
  }
  return data.user.id;
}
const requireSuperAdmin = (req: Request, res: Response) => requireRole(req, res, true);
const requireStaff = (req: Request, res: Response) => requireRole(req, res, false);

export function registerOfficeRoutes(app: Express) {
  // Public: submit assessment form. Saved for a counsellor; NO AI call here (no token spend per student).
  app.post('/api/assessment', async (req: Request, res: Response) => {
    const form = (req.body?.form ?? {}) as Record<string, unknown>;
    const full_name = clip(form.full_name, 120);
    const phone = clip(form.phone, 40);
    if (!full_name || !phone) return res.status(400).json({ error: 'Name and phone number are required.' });
    if (clip(form.website)) return res.status(400).json({ error: 'Rejected.' }); // honeypot
    if (!db) return res.status(503).json({ error: 'We could not save your details right now. Please try again shortly.' });

    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (limited(ip)) return res.status(429).json({ error: 'Too many submissions from this connection. Please try again in an hour.' });

    const cleanForm: Record<string, string> = {};
    for (const [k, v] of Object.entries(form)) if (k !== 'website') cleanForm[k] = clip(v, 1000);

    const { data, error } = await db
      .from('student_queries')
      .insert({
        full_name,
        phone,
        email: clip(form.email, 160) || null,
        city: clip(form.city, 80) || null,
        target_country: clip(form.target_country, 60) || null,
        degree_level: clip(form.degree_level, 60) || null,
        form: cleanForm,
      })
      .select('id')
      .single();
    if (error) {
      console.error('Saving student query failed:', error.message);
      return res.status(500).json({ error: 'We could not save your details right now. Please try again shortly.' });
    }
    res.json({ ok: true, id: data.id });
  });

  // Staff: generate (or regenerate) the Claude report for one query
  app.post('/api/admin/report/:id', async (req: Request, res: Response) => {
    if (!(await requireStaff(req, res))) return;
    const { data: q, error } = await db!.from('student_queries').select('id, form').eq('id', req.params.id).maybeSingle();
    if (error || !q) return res.status(404).json({ error: 'Query not found.' });
    try {
      const report = await generateReport(q.form ?? {});
      const { error: e2 } = await db!.from('student_queries').update({ report }).eq('id', q.id);
      if (e2) return res.status(500).json({ error: e2.message });
      res.json({ report });
    } catch (e: any) {
      console.error('Report generation failed:', e?.message);
      res.status(503).json({ error: claude ? 'Claude could not write the report right now. Try again in a minute.' : 'ANTHROPIC_API_KEY is not set in Vercel.' });
    }
  });

  // Super admin: list staff with emails
  app.get('/api/admin/staff', async (req, res) => {
    if (!(await requireSuperAdmin(req, res))) return;
    const { data: staff, error } = await db!.from('staff_users').select('*').order('created_at');
    if (error) return res.status(500).json({ error: error.message });
    const { data: users } = await db!.auth.admin.listUsers({ perPage: 1000 });
    const emails = new Map((users?.users ?? []).map((u) => [u.id, u.email]));
    res.json({ staff: (staff ?? []).map((s) => ({ ...s, email: emails.get(s.user_id) ?? '' })) });
  });

  // Super admin: create a staff login (username or email + password)
  app.post('/api/admin/staff', async (req, res) => {
    if (!(await requireSuperAdmin(req, res))) return;
    const name = clip(req.body?.name, 80);
    const login = clip(req.body?.login, 120).toLowerCase();
    const password = String(req.body?.password ?? '');
    const role = req.body?.role === 'super_admin' ? 'super_admin' : 'staff';
    if (!name || !login) return res.status(400).json({ error: 'Name and username are required.' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    if (!login.includes('@') && !/^[a-z0-9._-]{3,30}$/.test(login))
      return res.status(400).json({ error: 'Username: 3–30 letters, numbers, dot, dash or underscore.' });
    const email = login.includes('@') ? login : `${login}@${STAFF_DOMAIN}`;

    const { data, error } = await db!.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
    if (error || !data.user) return res.status(400).json({ error: error?.message || 'Could not create login.' });
    const { error: e2 } = await db!
      .from('staff_users')
      .insert({ user_id: data.user.id, name, username: login.includes('@') ? null : login, role, active: true });
    if (e2) {
      await db!.auth.admin.deleteUser(data.user.id);
      return res.status(500).json({ error: e2.message });
    }
    res.json({ ok: true, email });
  });

  // Super admin: change role / active / reset password
  app.patch('/api/admin/staff/:id', async (req, res) => {
    const me = await requireSuperAdmin(req, res);
    if (!me) return;
    const id = req.params.id;
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.active === 'boolean') patch.active = req.body.active;
    if (req.body?.role === 'staff' || req.body?.role === 'super_admin') patch.role = req.body.role;
    if (typeof req.body?.name === 'string' && req.body.name.trim()) patch.name = clip(req.body.name, 80);
    if (id === me && (patch.active === false || patch.role === 'staff'))
      return res.status(400).json({ error: 'You cannot remove your own super admin access.' });
    if (Object.keys(patch).length) {
      const { error } = await db!.from('staff_users').update(patch).eq('user_id', id);
      if (error) return res.status(500).json({ error: error.message });
    }
    if (typeof req.body?.password === 'string' && req.body.password) {
      if (req.body.password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
      const { error } = await db!.auth.admin.updateUserById(id, { password: req.body.password });
      if (error) return res.status(400).json({ error: error.message });
    }
    res.json({ ok: true });
  });
}
