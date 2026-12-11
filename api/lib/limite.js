// Límite de intentos fallidos de login (contra adivinar contraseñas).
// Se cuenta por IP (8 fallos) y por usuario (20 fallos) en una ventana de 15 minutos; al pasarse, se bloquea 15 minutos.
// El tope por usuario es más alto para que alguien externo no pueda dejarte fuera de tu propia cuenta con facilidad.
import { query } from './db.js';

export const VENTANA = 15 * 60 * 1000;
export const BLOQUEO = 15 * 60 * 1000;
export const MAXIMO = { ip: 8, u: 20 };

let lista = null;
function asegurar() {
  return (lista ??= query(
    `create table if not exists login_intentos (
       clave text primary key, fallos int not null default 0,
       desde bigint not null, bloqueado_hasta bigint not null default 0)`
  ).catch(e => { lista = null; throw e; }));
}

export const ipDe = req => String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || '?').split(',')[0].trim().slice(0, 64);
const claves = (ip, usuario) => [`ip:${ip}`, `u:${usuario}`];

/** Minutos que faltan para poder intentar de nuevo (0 si no está bloqueado). */
export async function minutosBloqueado(ip, usuario, ahora = Date.now()) {
  await asegurar();
  const filas = await query('select clave, bloqueado_hasta from login_intentos where clave = any($1)', [claves(ip, usuario)]);
  const hasta = Math.max(0, ...filas.map(f => Number(f.bloqueado_hasta) || 0));
  return hasta > ahora ? Math.ceil((hasta - ahora) / 60000) : 0;
}

export async function registrarFallo(ip, usuario, ahora = Date.now()) {
  await asegurar();
  const ks = claves(ip, usuario);
  const filas = await query('select clave, fallos, desde, bloqueado_hasta from login_intentos where clave = any($1)', [ks]);
  for (const k of ks) {
    const f = filas.find(x => x.clave === k);
    const vigente = f && ahora - Number(f.desde) < VENTANA;
    const fallos = (vigente ? Number(f.fallos) : 0) + 1;
    const desde = vigente ? Number(f.desde) : ahora;
    const bloqueado = fallos >= MAXIMO[k.split(':')[0]] ? ahora + BLOQUEO : (f ? Number(f.bloqueado_hasta) || 0 : 0);
    await query(
      `insert into login_intentos (clave, fallos, desde, bloqueado_hasta) values ($1, $2, $3, $4)
       on conflict (clave) do update set fallos = excluded.fallos, desde = excluded.desde, bloqueado_hasta = excluded.bloqueado_hasta`,
      [k, fallos, desde, bloqueado]
    );
  }
}

export async function limpiar(ip, usuario) {
  await asegurar();
  await query('delete from login_intentos where clave = any($1)', [claves(ip, usuario)]);
}
