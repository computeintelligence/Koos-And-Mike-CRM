-- Lead emails are checked every 15 seconds so enquiries reach the CRM almost
-- immediately.
--
-- pg_cron on this project cannot run sub-minute schedules (it has no background
-- workers, and that setting is postmaster-level), so a per-minute job fires the
-- importer four times: immediately, then 15, 30 and 45 seconds later. Each fire
-- commits in its own transaction, which is what makes pg_net send it at that
-- moment instead of batching all four together.
--
-- Two small tables keep a pass cheap:
--   lead_import_seen  — every email the importer has already dealt with, so a
--                       pass looks them up in one query instead of re-reading
--                       and re-parsing the same newsletters every 15 seconds.
--   lead_import_state — a claim, so overlapping fires never import the same
--                       enquiry twice.

create table if not exists public.lead_import_seen (
  email_id text primary key,
  processed_at timestamptz not null default now()
);

alter table public.lead_import_seen enable row level security;

-- Seed with the emails imported before this table existed (their IMAP id is in
-- the lead notes).
insert into public.lead_import_seen (email_id)
select distinct (regexp_match(notes, 'EmailID:\s*(\d+)'))[1]
from public.leads
where notes like '%EmailID:%'
on conflict (email_id) do nothing;

create table if not exists public.lead_import_state (
  id text primary key,
  locked_until timestamptz
);

alter table public.lead_import_state enable row level security;

insert into public.lead_import_state (id)
values ('fetchLeadEmails')
on conflict (id) do nothing;

create or replace function internal.run_lead_import_after(delay_seconds int)
returns void
language plpgsql
security definer
set search_path to 'internal', 'public'
as $function$
begin
  if delay_seconds > 0 then
    perform pg_sleep(delay_seconds);
  end if;
  perform internal.invoke_edge('fetchLeadEmails', '{}'::jsonb);
end;
$function$;

-- Retire the earlier schedules: every 3 minutes (job 1), the sub-minute job
-- that never fires (job 5) and the single-transaction burst (job 6).
do $$
declare
  j record;
begin
  for j in select jobid from cron.job where command like '%fetchLeadEmails%' or command like '%run_lead_import%' loop
    perform cron.unschedule(j.jobid);
  end loop;
exception
  when others then null;
end $$;

select cron.schedule('fetch-lead-emails-00', '* * * * *', $cron$select internal.run_lead_import_after(0)$cron$);
select cron.schedule('fetch-lead-emails-15', '* * * * *', $cron$select internal.run_lead_import_after(15)$cron$);
select cron.schedule('fetch-lead-emails-30', '* * * * *', $cron$select internal.run_lead_import_after(30)$cron$);
select cron.schedule('fetch-lead-emails-45', '* * * * *', $cron$select internal.run_lead_import_after(45)$cron$);
