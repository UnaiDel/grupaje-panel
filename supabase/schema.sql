-- Ejecuta esto una vez en Supabase (SQL Editor).

create sequence if not exists pedidos_seq;

create table if not exists pedidos (
  id text primary key,
  creado_en timestamptz not null default now(),
  email_de text not null default '',
  email_asunto text not null default '',
  email_texto text not null default '',
  datos jsonb,
  faltan text[] not null default '{}',
  estado text not null check (estado in ('sin_leer', 'pendiente', 'faltan_datos', 'enviado', 'error', 'descartado')),
  colaboradora integer not null default 0,
  orden_asunto text not null default '',
  orden_texto text not null default '',
  enviado_en timestamptz,
  enviado_a text,
  error text,
  peticion_enviada_en timestamptz,
  gmail_id text
);

-- Emails borrados en el panel que el script de Gmail tiene que mandar a la papelera.
create table if not exists papelera_gmail (
  gmail_id text primary key,
  creado_en timestamptz not null default now()
);
alter table papelera_gmail enable row level security;

create index if not exists pedidos_creado_en on pedidos (creado_en desc);

-- La web entra con la service role key desde el servidor; nadie más debe leer la tabla.
alter table pedidos enable row level security;

create or replace function siguiente_id_pedido() returns text
language sql as $$
  select 'P-' || lpad(nextval('pedidos_seq')::text, 4, '0');
$$;

-- Permisos para la clave secreta (service_role) que usa la web.
grant select, insert, update, delete on public.pedidos to service_role;
grant select, insert, update, delete on public.papelera_gmail to service_role;
grant usage, select on sequence public.pedidos_seq to service_role;
grant execute on function public.siguiente_id_pedido() to service_role;

-- Facturas: ver supabase/migraciones/007_facturas.sql (ejecútalo también en una base nueva).
-- Adjuntos de los emails: ver supabase/migraciones/008_adjuntos.sql (ejecútalo también en una base nueva).
