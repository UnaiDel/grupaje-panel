-- Ejecutar una vez en Supabase (SQL Editor) ANTES de fusionar.
-- Añade el estado "sin_leer": emails que han entrado pero aún no se han leído con IA.
alter table pedidos drop constraint if exists pedidos_estado_check;
alter table pedidos add constraint pedidos_estado_check
  check (estado in ('sin_leer', 'pendiente', 'faltan_datos', 'enviado', 'error', 'descartado'));
