-- Ejecuta esto una vez en Supabase (SQL Editor): guarda cuándo se pidieron al cliente los datos que faltaban.
alter table pedidos add column if not exists peticion_enviada_en timestamptz;
