-- Auto Trader uploads get a manual workflow status shown on the list, and a
-- detailing photo section that sits under the edited photos.

alter table public.autotrader_uploads
  add column if not exists status text not null default 'In progress',
  add column if not exists detailing jsonb not null default '[]'::jsonb;
