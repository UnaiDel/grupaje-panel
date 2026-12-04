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
  estado text not null check (estado in ('pendiente', 'faltan_datos', 'enviado', 'error', 'descartado')),
  colaboradora integer not null default 0,
  orden_asunto text not null default '',
  orden_texto text not null default '',
  enviado_en timestamptz,
  enviado_a text,
  error text
);

create index if not exists pedidos_creado_en on pedidos (creado_en desc);

-- La web entra con la service role key desde el servidor; nadie más debe leer la tabla.
alter table pedidos enable row level security;

create or replace function siguiente_id_pedido() returns text
language sql as $$
  select 'P-' || lpad(nextval('pedidos_seq')::text, 4, '0');
$$;

-- Ajustes (conexión con Outlook) y emails del buzón ya procesados.
create table if not exists ajustes (
  clave text primary key,
  valor jsonb not null,
  actualizado_en timestamptz not null default now()
);
alter table ajustes enable row level security;

create table if not exists emails_procesados (
  id text primary key,
  procesado_en timestamptz not null default now()
);
alter table emails_procesados enable row level security;

-- Permisos para la clave secreta (service_role) que usa la web.
grant select, insert, update, delete on public.pedidos to service_role;
grant usage, select on sequence public.pedidos_seq to service_role;
grant execute on function public.siguiente_id_pedido() to service_role;
grant select, insert, update, delete on public.ajustes to service_role;
grant select, insert, update, delete on public.emails_procesados to service_role;
