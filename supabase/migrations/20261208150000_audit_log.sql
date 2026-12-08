-- Audit log: one row for every insert, update and delete on the CRM tables.
-- Rows are written by a database trigger, so the log also covers changes made
-- by the edge functions and not only the admin screens.

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  table_name text not null,
  record_id text,
  record_label text,
  changes jsonb not null default '{}'::jsonb
);

create index if not exists audit_log_created_idx on public.audit_log (created_at desc);
create index if not exists audit_log_table_idx on public.audit_log (table_name, created_at desc);
create index if not exists audit_log_actor_idx on public.audit_log (actor_id, created_at desc);
create index if not exists audit_log_action_idx on public.audit_log (action, created_at desc);

-- Same rule the sidebar uses (src/lib/admin.js): a profile role of admin, or
-- one of the accounts the dashboard has always treated as administrators.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid()
       and (
         p.role = 'admin'
         or lower(coalesce(p.email, '')) like '%deon%'
         or lower(coalesce(p.email, '')) like '%heino%'
         or lower(coalesce(p.email, '')) like '%blaqtelecoms@gmail.com%'
       )
  );
$$;

alter table public.audit_log enable row level security;

-- Only administrators read or clear the log. The trigger below runs as the
-- table owner, so it can still write rows.
drop policy if exists "admins read audit log" on public.audit_log;
create policy "admins read audit log" on public.audit_log
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admins delete audit log" on public.audit_log;
create policy "admins delete audit log" on public.audit_log
  for delete to authenticated
  using (public.is_admin());

grant select, delete on public.audit_log to authenticated;
revoke all on public.audit_log from anon;

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  row_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  row_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  diff jsonb;
  label text;
  label_key text;
  actor_email text;
begin
  select u.email into actor_email from auth.users u where u.id = auth.uid();

  if tg_op = 'UPDATE' then
    -- Store only the fields that actually changed.
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('old', row_old -> n.key, 'new', n.value)), '{}'::jsonb)
      into diff
      from jsonb_each(row_new) n
     where row_old -> n.key is distinct from n.value;
    -- An update that changed nothing is not an action.
    if diff = '{}'::jsonb then
      return new;
    end if;
  else
    diff := case when tg_op = 'DELETE' then row_old else row_new end;
  end if;

  -- A readable label for the row, so the log shows what was touched.
  foreach label_key in array array[
    'lead_name', 'vehicle_name', 'title', 'name', 'owner_name', 'requester_name',
    'full_name', 'stock_no', 'registration', 'email', 'description', 'subject', 'body'
  ] loop
    label := coalesce(label, nullif(btrim(coalesce(row_new ->> label_key, row_old ->> label_key)), ''));
    exit when label is not null;
  end loop;

  insert into public.audit_log (actor_id, actor_email, action, table_name, record_id, record_label, changes)
  values (
    auth.uid(),
    actor_email,
    tg_op,
    tg_table_name,
    coalesce(row_new ->> 'id', row_old ->> 'id'),
    left(label, 120),
    diff
  );

  return coalesce(new, old);
end;
$$;

-- Trigger functions are called by the database, not by app users.
revoke all on function public.audit_row_change() from public;

-- Attach the trigger to every CRM table. The audit log itself and the lead
-- import bookkeeping tables are left out: the first would recurse, the second
-- is rewritten by the import job every few seconds and would drown the log.
do $$
declare
  t record;
begin
  for t in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'r'
       and c.relname not in ('audit_log', 'lead_import_seen', 'lead_import_state')
  loop
    execute format('drop trigger if exists audit_row_change on public.%I', t.relname);
    execute format(
      'create trigger audit_row_change after insert or update or delete on public.%I for each row execute function public.audit_row_change()',
      t.relname
    );
  end loop;
end $$;

-- New entries appear on the Audit Log page without a reload.
do $$
begin
  alter publication supabase_realtime add table public.audit_log;
exception
  when duplicate_object then null;
end $$;
