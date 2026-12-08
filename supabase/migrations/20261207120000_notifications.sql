-- In-app notification centre.
-- Rows are written by triggers for real app events (new lead, inbound
-- WhatsApp reply, client trade-in / car request) and by the Auto Trader
-- reminder sweep for uploads that are still missing paperwork.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'system',
  title text not null,
  body text,
  link text,
  dedupe_key text unique,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_created_idx on public.notifications (created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "authenticated full access" on public.notifications;
create policy "authenticated full access" on public.notifications
  for all to authenticated using (true) with check (true);

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
end $$;

-- One notification per real event, never duplicated.
create or replace function public.push_notification(p_type text, p_title text, p_body text, p_link text, p_key text)
returns void language sql security definer as $$
  insert into public.notifications (type, title, body, link, dedupe_key)
  values (p_type, p_title, p_body, p_link, p_key)
  on conflict (dedupe_key) do nothing;
$$;

-- New lead ---------------------------------------------------------------
create or replace function public.notify_new_lead() returns trigger
language plpgsql security definer as $$
begin
  perform public.push_notification(
    'lead',
    'New lead: ' || coalesce(nullif(btrim(new.lead_name), ''), 'Unknown'),
    coalesce(nullif(btrim(new.car_interested), ''), 'No vehicle specified')
      || coalesce(' · ' || nullif(btrim(new.source), ''), ''),
    '/Leads',
    'lead:' || new.id
  );
  return new;
end $$;

drop trigger if exists notify_new_lead on public.leads;
create trigger notify_new_lead after insert on public.leads
for each row execute function public.notify_new_lead();

-- Inbound WhatsApp reply ------------------------------------------------
create or replace function public.notify_whatsapp_in() returns trigger
language plpgsql security definer as $$
begin
  if new.direction = 'in' then
    perform public.push_notification(
      'whatsapp',
      'New WhatsApp message',
      coalesce(nullif(btrim(new.body), ''), 'Media message') || ' — ' || new.phone,
      '/WhatsApp',
      'wa:' || new.id
    );
  end if;
  return new;
end $$;

drop trigger if exists notify_whatsapp_in on public.whatsapp_messages;
create trigger notify_whatsapp_in after insert on public.whatsapp_messages
for each row execute function public.notify_whatsapp_in();

-- Client trade-in submission -------------------------------------------
create or replace function public.notify_trade_in() returns trigger
language plpgsql security definer as $$
begin
  perform public.push_notification(
    'trade_in',
    'New trade-in from ' || coalesce(nullif(btrim(new.owner_name), ''), 'a client'),
    coalesce(nullif(btrim(concat_ws(' ', new.car_year, new.car_make, new.car_model)), ''), 'No vehicle details'),
    '/TradeIns',
    'trade:' || new.id
  );
  return new;
end $$;

drop trigger if exists notify_trade_in on public.trade_ins;
create trigger notify_trade_in after insert on public.trade_ins
for each row execute function public.notify_trade_in();

-- Client car request ----------------------------------------------------
create or replace function public.notify_car_request() returns trigger
language plpgsql security definer as $$
begin
  perform public.push_notification(
    'car_request',
    'New car request from ' || coalesce(nullif(btrim(new.requester_name), ''), 'a client'),
    coalesce(nullif(btrim(concat_ws(' ', new.make, new.model)), ''), 'No vehicle specified'),
    '/CarRequests',
    'request:' || new.id
  );
  return new;
end $$;

drop trigger if exists notify_car_request on public.car_requests;
create trigger notify_car_request after insert on public.car_requests
for each row execute function public.notify_car_request();

-- Auto Trader uploads are now typed in by hand, so a record is keyed by its
-- vehicle name instead of an inventory id.
alter table public.autotrader_uploads add column if not exists vehicle_name text;
alter table public.autotrader_uploads alter column vehicle_id drop not null;
create index if not exists autotrader_uploads_name_idx on public.autotrader_uploads (lower(vehicle_name));

-- Reminders for uploads with missing information.
-- Creates one notification per missing section and clears the ones that have
-- since been filled in. Safe to call repeatedly.
create or replace function public.sync_autotrader_reminders()
returns void language plpgsql security definer as $$
declare
  r record;
  missing text[] := '{}';
  label text;
begin
  -- Reminders for uploads that no longer exist are stale.
  delete from public.notifications n
   where n.type = 'autotrader'
     and not exists (
       select 1 from public.autotrader_uploads u
        where n.dedupe_key like 'at:' || u.id || ':%'
     );

  for r in select * from public.autotrader_uploads loop
    missing := '{}';
    if coalesce(jsonb_array_length(r.photos), 0) = 0 then missing := array_append(missing, 'edited photos'); end if;
    if coalesce(jsonb_array_length(r.invoices), 0) = 0 then missing := array_append(missing, 'invoices'); end if;
    if coalesce(jsonb_array_length(r.reports), 0) = 0 then missing := array_append(missing, 'inspection reports'); end if;
    if coalesce(btrim(r.specs), '') = '' then missing := array_append(missing, 'specs'); end if;

    label := coalesce(
      nullif(btrim(r.vehicle_name), ''),
      (select nullif(btrim(v.title), '') from public.vehicles v where v.id::text = r.vehicle_id limit 1),
      'Vehicle ' || left(r.id::text, 8)
    );

    delete from public.notifications
     where type = 'autotrader'
       and dedupe_key like 'at:' || r.id || ':%'
       and dedupe_key not in (select 'at:' || r.id || ':' || m from unnest(missing) as m);

    if array_length(missing, 1) is not null then
      insert into public.notifications (type, title, body, link, dedupe_key)
      select 'autotrader',
             label || ' is missing ' || m,
             'Auto Trader upload still needs ' || m || '.',
             '/AutoTrader',
             'at:' || r.id || ':' || m
        from unnest(missing) as m
      on conflict (dedupe_key) do update
         set title = excluded.title,
             body = excluded.body
       where notifications.title is distinct from excluded.title;
    end if;
  end loop;
end $$;

revoke all on function public.sync_autotrader_reminders() from public, anon;
grant execute on function public.sync_autotrader_reminders() to authenticated;

-- Only the triggers use this helper; keep it off the public API.
revoke all on function public.push_notification(text, text, text, text, text) from public, anon, authenticated;
