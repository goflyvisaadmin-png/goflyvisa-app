-- ============================================================================
-- GoFlyVisa — Admin portal schema (run once in Supabase SQL editor)
-- Office staff, student queries (from the public assessment form),
-- application tracking and accounts (income / expenditures).
-- Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Staff accounts and roles
-- ---------------------------------------------------------------------------
create table if not exists public.staff_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  username text,
  role text not null default 'staff' check (role in ('super_admin', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_users where user_id = auth.uid() and active);
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_users where user_id = auth.uid() and active and role = 'super_admin');
$$;

grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_super_admin() to authenticated;

alter table public.staff_users enable row level security;
drop policy if exists staff_read on public.staff_users;
create policy staff_read on public.staff_users for select using (public.is_staff());
drop policy if exists staff_super_write on public.staff_users;
create policy staff_super_write on public.staff_users for update using (public.is_super_admin()) with check (public.is_super_admin());
-- New staff are inserted only by the server (service role) via /api/admin/staff.

-- ---------------------------------------------------------------------------
-- 2. Student queries (public assessment form + Claude report)
-- ---------------------------------------------------------------------------
create table if not exists public.student_queries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  phone text,
  email text,
  city text,
  target_country text,
  degree_level text,
  form jsonb not null default '{}'::jsonb,     -- every answer from the form
  report jsonb,                                -- generated report (Claude)
  status text not null default 'new' check (status in ('new', 'contacted', 'counselling', 'converted', 'not_interested')),
  assigned_to uuid references auth.users (id) on delete set null,
  notes text,
  updated_at timestamptz not null default now()
);
create index if not exists student_queries_created_idx on public.student_queries (created_at desc);

alter table public.student_queries enable row level security;
drop policy if exists sq_staff_read on public.student_queries;
create policy sq_staff_read on public.student_queries for select using (public.is_staff());
drop policy if exists sq_staff_update on public.student_queries;
create policy sq_staff_update on public.student_queries for update using (public.is_staff()) with check (public.is_staff());
drop policy if exists sq_super_delete on public.student_queries;
create policy sq_super_delete on public.student_queries for delete using (public.is_super_admin());
-- Public inserts go through the server (service role), never straight from the browser.

-- ---------------------------------------------------------------------------
-- 3. Applications (what is going on with each student's case)
-- ---------------------------------------------------------------------------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  query_id uuid references public.student_queries (id) on delete set null,
  student_name text not null,
  phone text,
  email text,
  country text not null,
  university text,
  program text,
  intake text,
  stage text not null default 'documents' check (stage in (
    'documents', 'applied', 'offer_received', 'fee_paid', 'visa_filed', 'biometrics',
    'visa_approved', 'visa_refused', 'travelled', 'withdrawn')),
  fee_agreed_pkr bigint,
  fee_received_pkr bigint not null default 0,
  next_action text,
  next_action_date date,
  assigned_to uuid references auth.users (id) on delete set null,
  notes text
);
create index if not exists applications_stage_idx on public.applications (stage);

alter table public.applications enable row level security;
drop policy if exists app_staff_read on public.applications;
create policy app_staff_read on public.applications for select using (public.is_staff());
drop policy if exists app_staff_insert on public.applications;
create policy app_staff_insert on public.applications for insert with check (public.is_staff());
drop policy if exists app_staff_update on public.applications;
create policy app_staff_update on public.applications for update using (public.is_staff()) with check (public.is_staff());
drop policy if exists app_super_delete on public.applications;
create policy app_super_delete on public.applications for delete using (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- 4. Accounts: income and expenditures
--    Staff can add entries and see their own. Super admin sees and edits all.
-- ---------------------------------------------------------------------------
create table if not exists public.fin_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null default current_date,
  kind text not null check (kind in ('income', 'expense', 'capital_in', 'capital_out')),
  category text not null,
  details text not null,
  amount_pkr bigint not null check (amount_pkr > 0),
  method text not null default 'cash' check (method in ('cash', 'bank', 'online')),
  remarks text,
  checked boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists fin_entries_date_idx on public.fin_entries (entry_date desc);

-- Who entered it is set by the database, never by the form.
create or replace function public.fin_set_creator() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_by := auth.uid();
  new.created_by_name := (select name from public.staff_users where user_id = auth.uid());
  if not public.is_super_admin() then new.checked := false; end if;
  return new;
end $$;
drop trigger if exists fin_set_creator on public.fin_entries;
create trigger fin_set_creator before insert on public.fin_entries for each row execute function public.fin_set_creator();

alter table public.fin_entries enable row level security;
drop policy if exists fin_read on public.fin_entries;
create policy fin_read on public.fin_entries for select using (public.is_super_admin() or (public.is_staff() and created_by = auth.uid()));
drop policy if exists fin_insert on public.fin_entries;
create policy fin_insert on public.fin_entries for insert with check (public.is_staff());
drop policy if exists fin_update on public.fin_entries;
create policy fin_update on public.fin_entries for update
  using (public.is_super_admin() or (public.is_staff() and created_by = auth.uid() and not checked))
  with check (public.is_super_admin() or (public.is_staff() and created_by = auth.uid() and not checked));
drop policy if exists fin_delete on public.fin_entries;
create policy fin_delete on public.fin_entries for delete
  using (public.is_super_admin() or (public.is_staff() and created_by = auth.uid() and not checked));

-- ---------------------------------------------------------------------------
-- 5. updated_at upkeep
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists sq_touch on public.student_queries;
create trigger sq_touch before update on public.student_queries for each row execute function public.touch_updated_at();
drop trigger if exists app_touch on public.applications;
create trigger app_touch before update on public.applications for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 6. FIRST SUPER ADMIN (run once, after creating the user in
--    Authentication > Users > Add user, with "Auto confirm" ticked):
--
--   insert into public.staff_users (user_id, name, username, role)
--   select id, 'Owner', 'admin', 'super_admin' from auth.users
--   where email = 'YOUR-OWNER-EMAIL' on conflict (user_id) do update set role = 'super_admin', active = true;
-- ---------------------------------------------------------------------------

-- Table grants (new Supabase projects do not grant API roles on tables created via SQL).
-- RLS above still limits what each signed-in user can see/do; anon gets nothing.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on public.staff_users, public.student_queries, public.applications, public.fin_entries to service_role, authenticated;
revoke all on public.staff_users, public.student_queries, public.applications, public.fin_entries from anon;
revoke truncate, trigger, references on public.staff_users, public.student_queries, public.applications, public.fin_entries from authenticated;
