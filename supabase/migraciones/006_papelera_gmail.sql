-- Ejecutar una vez en Supabase (SQL Editor) ANTES de fusionar.
-- Guarda el id de Gmail de cada email y una cola de emails que el script de Gmail
-- tiene que mandar a la papelera cuando se borran en el panel.
alter table pedidos add column if not exists gmail_id text;

create table if not exists papelera_gmail (
  gmail_id text primary key,
  creado_en timestamptz not null default now()
);
alter table papelera_gmail enable row level security;
grant select, insert, update, delete on public.papelera_gmail to service_role;
