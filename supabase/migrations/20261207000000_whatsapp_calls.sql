-- WhatsApp Business Calling API call log.
-- One row per business-initiated call. The webhook writes the SDP answer and the
-- call status here, and the browser reads them to finish the WebRTC handshake.

create table if not exists public.whatsapp_calls (
  id uuid primary key default gen_random_uuid(),
  call_id text unique,
  phone text not null,
  lead_id text references public.leads(id) on delete set null,
  direction text not null default 'business_initiated',
  status text not null default 'connecting',
  sdp_answer text,
  error text,
  created_by uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_calls_phone_idx on public.whatsapp_calls (phone);
create index if not exists whatsapp_calls_created_idx on public.whatsapp_calls (created_at desc);

alter table public.whatsapp_calls enable row level security;

drop policy if exists "authenticated full access" on public.whatsapp_calls;
create policy "authenticated full access" on public.whatsapp_calls
  for all to authenticated using (true) with check (true);
