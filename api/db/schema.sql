-- Mi Bloquera · esquema de base de datos (Neon Postgres)
-- Se puede ejecutar varias veces sin problema.

create table if not exists usuarios (
  id          serial primary key,
  usuario     text unique not null,
  clave_hash  text not null,
  creado      timestamptz not null default now()
);

create sequence if not exists registros_seq;

-- Todos los registros de la app: ventas, producción, compras, gastos y la configuración de precios.
-- "datos" guarda los campos de cada tipo; "seq" sirve para que cada celular sepa qué le falta bajar.
create table if not exists registros (
  id           text primary key,                 -- id generado en el celular
  usuario_id   int  not null references usuarios(id) on delete cascade,
  tipo         text not null check (tipo in ('venta','prod','compra','gasto','config')),
  fecha        date,
  datos        jsonb not null default '{}'::jsonb,
  borrado      boolean not null default false,
  actualizado  bigint not null,                  -- hora de la última edición (ms, reloj del celular)
  seq          bigint not null default nextval('registros_seq'),
  recibido     timestamptz not null default now()
);

create index if not exists registros_usuario_seq on registros (usuario_id, seq);
create index if not exists registros_usuario_fecha on registros (usuario_id, tipo, fecha);

-- Vistas para consultar fácil desde el panel de Neon (SQL Editor)
create or replace view v_ventas as
  select r.usuario_id, r.id, r.fecha,
         (r.datos->>'b')::numeric as bloques,
         (r.datos->>'p')::numeric as precio,
         (r.datos->>'b')::numeric * (r.datos->>'p')::numeric as total,
         r.datos->>'c' as cliente,
         coalesce((r.datos->>'pagado')::boolean, false) as pagado
  from registros r where r.tipo = 'venta' and not r.borrado;

create or replace view v_produccion as
  select r.usuario_id, r.id, r.fecha,
         (r.datos->>'bu')::numeric as bultos,
         (r.datos->>'bl')::numeric as bloques,
         coalesce((r.datos->>'ma')::numeric, 0) as partidos,
         coalesce((r.datos->>'mo')::numeric, 0) as mano_obra
  from registros r where r.tipo = 'prod' and not r.borrado;

create or replace view v_compras as
  select r.usuario_id, r.id, r.fecha, r.datos->>'k' as material,
         (r.datos->>'q')::numeric as cantidad,
         (r.datos->>'v')::numeric as total,
         coalesce((r.datos->>'l')::numeric, 0) as latas_por_viaje
  from registros r where r.tipo = 'compra' and not r.borrado;

create or replace view v_gastos as
  select r.usuario_id, r.id, r.fecha, r.datos->>'c' as concepto, (r.datos->>'v')::numeric as valor
  from registros r where r.tipo = 'gasto' and not r.borrado;

-- Intentos fallidos de login (límite contra adivinar contraseñas). La API también la crea sola si falta.
create table if not exists login_intentos (
  clave           text primary key,        -- 'ip:1.2.3.4' o 'u:usuario'
  fallos          int  not null default 0,
  desde           bigint not null,         -- inicio de la ventana de conteo (ms)
  bloqueado_hasta bigint not null default 0
);
