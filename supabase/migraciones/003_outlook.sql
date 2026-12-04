-- Ejecuta esto una vez en Supabase (SQL Editor) para conectar el buzón de Outlook.

-- Ajustes de la web (aquí se guarda la conexión con Outlook). Solo la lee el servidor.
create table if not exists ajustes (
  clave text primary key,
  valor jsonb not null,
  actualizado_en timestamptz not null default now()
);
alter table ajustes enable row level security;

-- Emails del buzón ya procesados, para no crear el mismo pedido dos veces.
create table if not exists emails_procesados (
  id text primary key,
  procesado_en timestamptz not null default now()
);
alter table emails_procesados enable row level security;

grant select, insert, update, delete on public.ajustes to service_role;
grant select, insert, update, delete on public.emails_procesados to service_role;
