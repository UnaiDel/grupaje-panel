-- Ejecutar una vez en Supabase (SQL Editor) para activar las facturas.
create table if not exists facturas (
  id text primary key,
  creada_en timestamptz not null default now(),
  estado text not null check (estado in ('borrador', 'emitida')),
  serie text not null default 'F',
  numero text unique,
  fecha date,
  fecha_operacion date,
  destinatario jsonb not null default '{}',
  lineas jsonb not null default '[]',
  tipo_iva numeric(5,2) not null default 21,
  tipo_retencion numeric(5,2) not null default 0,
  base numeric(12,2) not null default 0,
  cuota_iva numeric(12,2) not null default 0,
  retencion numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  notas text not null default '',
  pedido_id text,
  rectifica_a text,
  motivo_rectificacion text,
  cobrada_en date
);
create index if not exists facturas_pedido on facturas (pedido_id);
alter table facturas enable row level security;

-- Contador por serie y año: numeración correlativa sin huecos ni repetidos.
create table if not exists contadores_factura (
  serie text not null,
  anio integer not null,
  ultimo integer not null default 0,
  primary key (serie, anio)
);
alter table contadores_factura enable row level security;

create or replace function siguiente_numero_factura(p_serie text, p_anio integer) returns integer
language sql as $$
  insert into contadores_factura (serie, anio, ultimo) values (p_serie, p_anio, 1)
  on conflict (serie, anio) do update set ultimo = contadores_factura.ultimo + 1
  returning ultimo;
$$;

-- Una factura emitida no se puede borrar ni cambiar (solo marcarla como cobrada).
create or replace function proteger_factura_emitida() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.estado = 'emitida' then raise exception 'Una factura emitida no se puede borrar: haz una rectificativa.'; end if;
    return old;
  end if;
  if old.estado = 'emitida' and (to_jsonb(new) - 'cobrada_en') is distinct from (to_jsonb(old) - 'cobrada_en') then
    raise exception 'Una factura emitida no se puede cambiar: haz una rectificativa.';
  end if;
  return new;
end;
$$;
drop trigger if exists proteger_factura_emitida on facturas;
create trigger proteger_factura_emitida before update or delete on facturas
for each row execute function proteger_factura_emitida();

grant select, insert, update, delete on public.facturas to service_role;
grant select, insert, update on public.contadores_factura to service_role;
grant execute on function public.siguiente_numero_factura(text, integer) to service_role;
