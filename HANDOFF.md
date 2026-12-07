# HANDOFF — GoFlyVisa

_Last updated: 2026-12-07 ~06:15 PKT (Claude Code)_

---

## 0. Session 2026-12-07 (Claude Code) — Admin portal, assessment report, domain

**Editor lock:** Claude Code (released at end of session). Committed + pushed as `c9bcf44` on main.

### Built (in `Code/GoFlyvisa-Code/`)
- `supabase/admin.sql` — NEW. Tables `staff_users` (super_admin / staff), `student_queries`, `applications`, `fin_entries` + RLS + `is_staff()` / `is_super_admin()`. Bootstrap SQL for first super admin at bottom.
- `src/server/office.ts` — NEW. `POST /api/assessment` (Claude report via `@anthropic-ai/sdk`, saves to `student_queries`, honeypot + 5/hr IP limit), `GET/POST/PATCH /api/admin/staff` (super admin creates staff logins via service role; usernames become `<name>@goflyvisa.com`).
- `src/admin/*` — NEW admin at `/admin` (Plot & Key pattern): Dashboard, Student queries (view form + report, status, assign, notes, WhatsApp, "Start application"), Applications (10-stage pipeline, fees, follow-ups), Accounts (income/expenses, monthly P&L, category breakdown, owner "checked" lock), Staff accounts (super admin only).
- `src/components/assessment/*` — NEW public 4-step form at `/assessment` + printable report. "Free Assessment" added to navbar.
- `src/App.tsx` routes `/admin` (lazy chunk) and `/assessment`; `package.json` build externals; `.env.example` new vars.
- Verified: `tsc --noEmit` clean, `npm run build` OK, local API smoke test (missing-env paths return clean 4xx/503).

### Domain (done)
- Hostinger DNS for goflyvisa.com changed (Hostinger account is in browser profile **pro**, not core): A `@` 2.57.91.91 → **76.76.21.21**, CNAME `www` goflyvisa.com → **cname.vercel-dns.com** (TTL 300).

### Vercel (done)
- NEW project `goflyvisa-app` in Vercel account `goflyvisaadmin-3352` (team go-fly-visa, team_c9tA…, project prj_bdd8scv9COuvuZlRlNROT7LtZfIk), Git-connected to GitHub (Vercel GitHub app installed on goflyvisa-app only). Every push to main auto-deploys.
- Domains goflyvisa.com (primary) + www (308 → apex) verified. Live: https://goflyvisa.com, /admin, /assessment return 200.
- Local `.vercel/project.json` relinked to the new project.
- OLD project goflyvisa-app (team pmpproaces-projects, the eStudyGate Vercel account) DELETED 2026-12-07 on owner request. estudygate + pmproace projects untouched.

### Pending
1. Vercel env vars: `GEMINI_API_KEY` (IELTS/SOP — currently missing on new project!), `ANTHROPIC_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; redeploy after adding.
2. Supabase DONE (2026-12-07): org GoFlyVisa (free), project `goflyvisa` ref `ooqjcqepbxrgqtdzdksf`, Mumbai. `admin.sql` applied (4 tables, RLS on). `schema.sql` NOT applied on purpose (credits not wired; `deduct_evaluation_credit` is SECURITY DEFINER callable for any user id — revoke from anon/authenticated + set search_path before applying). Vercel has VITE_SUPABASE_URL + SUPABASE_URL. Still needed: owner pastes VITE_SUPABASE_ANON_KEY + SUPABASE_SERVICE_ROLE_KEY; owner creates own auth user; run bootstrap insert (bottom of admin.sql).

---

## 1. Active Code Editor Lock

- **Current Active Editor:** none (Claude Code session ended 2026-12-07; previously Antigravity).
- **Status:** Expanded statutory visa auditor from 4 to 9 countries (added Australia, China, Italy, France, Malaysia).
- **Rule:** Only one editor (Antigravity or Claude Code) may modify code at a time. The other remains read-only.

---

## 2. Infrastructure & Target Architecture

| Component | Architecture | Live Status |
|---|---|---|
| **Production Frontend** | React 19 + TypeScript + Tailwind CSS | Live at **https://goflyvisa-app.vercel.app** |
| **Serverless API** | Express bundled to `api/index.js` | Live at **https://goflyvisa-app.vercel.app/api/** |
| **Supported Destinations** | 9 Countries: Germany, UK, Canada, USA, Australia, China, Italy, France, Malaysia | Fully calibrated statutory rules & samples |
| **AI Engine** | Google GenAI SDK (`@google/genai`) | Configured with Gemini 2.5 Flash / Pro fallback |
| **GitHub Repo** | `https://github.com/goflyvisaadmin-png/goflyvisa-app` | Synced & active on `main` branch |
| **Database & Auth** | Supabase PostgreSQL | DDL ready at `supabase/schema.sql` |
| **Domain** | `goflyvisa.com` (Hostinger DNS → Vercel) | DNS pointed 2026-12-07; add domain in Vercel |

---

## 3. What Was Done (2026-10-04)

- **Expanded Target Study Destinations from 4 to 9 Countries:**
  - Added full statutory guidelines, checklists, risk points, and 3 tiers of sample SOPs (high risk, moderate risk, visa-ready) for:
    1. **Australia (🇦🇺):** Subclass 500 Student Visa, Genuine Student (GS) Direction 106, AUD $29,710/yr financial benchmark, OSHC cover, domestic ROI.
    2. **China (🇨🇳):** X1/X2 Visa, Form JW201 (CSC Scholarship) / JW202 (Self-funded), Foreigner Physical Exam, non-criminal record apostille.
    3. **Italy (🇮🇹):** National Visa Type D (Studio), Universitaly pre-enrollment validation, CIMEA Statement of Comparability / DoV, €6,079/yr liquid funds.
    4. **France (🇫🇷):** Long-Stay Visa (VLS-TS / Études en France - EEF), Campus France interview criteria, €615/mo (€7,380/yr) financial guarantee.
    5. **Malaysia (🇲🇾):** Student Pass (eVAL & EMGS), MQA university accreditation, medical screening, personal bond & financial solvency.
- **Frontend & UI Updates:**
  - Updated `src/types/index.ts`: Expanded `TargetCountry` union type.
  - Updated `src/components/SopAuditor.tsx`: Responsive 9-destination grid (`grid-cols-2 sm:grid-cols-3`) with country flags, visa types, and automatic default university shortlisting.
  - Updated `src/data/prompts.ts`: Comprehensive immigration profiles and realistic sample statements for all 9 countries.
- **Backend & Database Updates:**
  - Updated `src/server/app.ts`: Multi-country statutory checklist and Gemini prompt instructions.
  - Bundled updated `api/index.js` (16.6 KB).
  - Updated `supabase/schema.sql`: Updated `target_country_type` PostgreSQL enum.

---

## 4. Immediate Next Steps

1. Commit and push 9-country support to GitHub.
2. Deploy production release on Vercel.
3. Verify live interaction on `https://goflyvisa-app.vercel.app`.


## 2026-12-07 (later): staff-generated reports
- Public /assessment now only SAVES the enquiry (no Claude call, zero tokens per student); student sees thank-you screen.
- New POST /api/admin/report/:id (any active staff) generates/regenerates the Claude report; admin query drawer has Generate / Regenerate / Download PDF (branded A4 via window.print, CSS in index.css `body.print-report`).
- FIX: new Supabase project had no table grants for API roles -> "permission denied". Granted select/insert/update/delete to service_role + authenticated, revoked all from anon (also appended to supabase/admin.sql).
- Verified live: submission 200 + row saved with report null; report endpoint returns 401 without login.
- Test row "ZZ TEST - delete me" left in Student queries for owner to try Generate, then delete.
- Pending: ANTHROPIC_API_KEY + GEMINI_API_KEY in Vercel (Secret, Production), then redeploy.
