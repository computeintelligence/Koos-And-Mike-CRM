-- Stock register fields from the dealership stock automation workbook.
alter table public.vehicles
  add column if not exists stock_no text,
  add column if not exists date_in_stock date,
  add column if not exists colour text,
  add column if not exists transmission text,
  add column if not exists fuel text,
  add column if not exists registration text,
  add column if not exists vin text,
  add column if not exists cost_price numeric,
  add column if not exists date_sold date,
  add column if not exists sold_price numeric,
  add column if not exists notes text;

-- The workbook requires one unique stock number per vehicle.
create unique index if not exists vehicles_stock_no_key on public.vehicles (stock_no);
