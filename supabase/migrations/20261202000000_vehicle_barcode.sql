-- Barcode field for inventory vehicles (shown/edited on the Inventory detail page).
alter table public.vehicles add column if not exists barcode text;
