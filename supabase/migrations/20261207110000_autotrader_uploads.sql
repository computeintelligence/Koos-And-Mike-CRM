-- Auto Trader uploads: per-vehicle edited photos, invoices, reports and specs.
-- One row per vehicle; the files themselves live in the private
-- "autotrader-files" bucket and the row keeps their storage paths.

create table if not exists public.autotrader_uploads (
  id uuid primary key default gen_random_uuid(),
  vehicle_id text not null unique,
  photos jsonb not null default '[]'::jsonb,
  invoices jsonb not null default '[]'::jsonb,
  reports jsonb not null default '[]'::jsonb,
  specs text,
  created_by uuid,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

alter table public.autotrader_uploads enable row level security;

drop policy if exists "authenticated full access" on public.autotrader_uploads;
create policy "authenticated full access" on public.autotrader_uploads
  for all to authenticated using (true) with check (true);

-- Invoices and reports are internal documents, so the bucket stays private and
-- the app reads files back through short-lived signed URLs.
insert into storage.buckets (id, name, public)
values ('autotrader-files', 'autotrader-files', false)
on conflict (id) do nothing;

drop policy if exists "auth read autotrader files" on storage.objects;
create policy "auth read autotrader files" on storage.objects
  for select to authenticated using (bucket_id = 'autotrader-files');

drop policy if exists "auth write autotrader files" on storage.objects;
create policy "auth write autotrader files" on storage.objects
  for insert to authenticated with check (bucket_id = 'autotrader-files');

drop policy if exists "auth update autotrader files" on storage.objects;
create policy "auth update autotrader files" on storage.objects
  for update to authenticated using (bucket_id = 'autotrader-files');

drop policy if exists "auth delete autotrader files" on storage.objects;
create policy "auth delete autotrader files" on storage.objects
  for delete to authenticated using (bucket_id = 'autotrader-files');
