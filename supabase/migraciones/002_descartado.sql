-- Ejecuta esto una vez en Supabase (SQL Editor) antes de usar el filtro de emails.
-- Añade el estado "descartado" (emails que el filtro dice que no son pedidos).

alter table pedidos drop constraint if exists pedidos_estado_check;
alter table pedidos add constraint pedidos_estado_check
  check (estado in ('pendiente', 'faltan_datos', 'enviado', 'error', 'descartado'));
