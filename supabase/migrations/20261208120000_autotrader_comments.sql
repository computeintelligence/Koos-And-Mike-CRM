-- Comments on an Auto Trader upload, so the team can discuss a vehicle's
-- paperwork next to its files. One row per comment, newest shown last.

create table if not exists public.autotrader_comments (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references public.autotrader_uploads(id) on delete cascade,
  body text not null,
  author_id uuid,
  author_name text,
  created_date timestamptz not null default now()
);

create index if not exists autotrader_comments_upload_idx
  on public.autotrader_comments (upload_id, created_date);

alter table public.autotrader_comments enable row level security;

drop policy if exists "authenticated full access" on public.autotrader_comments;
create policy "authenticated full access" on public.autotrader_comments
  for all to authenticated using (true) with check (true);
