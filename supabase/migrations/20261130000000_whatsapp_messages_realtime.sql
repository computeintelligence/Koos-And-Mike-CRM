-- The WhatsApp inbox subscribes to postgres_changes on whatsapp_messages so new
-- replies and delivery receipts appear without a page refresh. A table only
-- broadcasts changes once it is part of the supabase_realtime publication, which
-- it was not — every message needed a manual refresh to show up.
do $$
begin
  alter publication supabase_realtime add table public.whatsapp_messages;
exception
  when duplicate_object then null;
end $$;
