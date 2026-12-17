-- Ejecutar una vez en Supabase (SQL Editor) ANTES de fusionar.
-- Adjuntos de los emails (PDF, fotos...). El archivo se guarda en base64 dentro de la
-- fila; si era demasiado grande para mandarlo, "datos" queda vacío y se abre en Gmail.
create table if not exists adjuntos (
  id uuid primary key default gen_random_uuid(),
  pedido_id text not null references pedidos(id) on delete cascade,
  nombre text not null,
  tipo text not null,
  tamano integer not null default 0,
  datos text,
  guardado boolean generated always as (datos is not null) stored,
  creado_en timestamptz not null default now()
);
create index if not exists adjuntos_pedido on adjuntos (pedido_id);
alter table adjuntos enable row level security;
grant select, insert, update, delete on public.adjuntos to service_role;
