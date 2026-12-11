import { query } from '../lib/db.js';
import { body, cors, send, usuarioDelToken } from '../lib/http.js';

const TIPOS = new Set(['venta', 'prod', 'compra', 'gasto', 'config']);
const LOTE = 500;

function limpiar(c) {
  if (!c || typeof c !== 'object') return null;
  const id = String(c.id || '');
  if (!id || id.length > 80 || !TIPOS.has(c.tipo)) return null;
  const fecha = typeof c.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.fecha) ? c.fecha : null;
  const actualizado = Number(c.actualizado);
  if (!Number.isFinite(actualizado) || actualizado <= 0) return null;
  const datos = c.datos && typeof c.datos === 'object' && !Array.isArray(c.datos) ? c.datos : {};
  if (JSON.stringify(datos).length > 10000) return null;
  return { id, tipo: c.tipo, fecha, datos, borrado: !!c.borrado, actualizado: Math.trunc(actualizado) };
}

// POST /api/sync  { since, cambios: [...] }  ->  { cursor, mas, cambios: [...] }
// Sube los cambios hechos en el celular y baja lo que haya cambiado en el servidor desde "since".
// Si dos ediciones chocan, gana la más reciente (campo "actualizado").
export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const user = await usuarioDelToken(req);
    if (!user) return send(res, 401, { error: 'Sesión vencida. Inicia sesión de nuevo.' });

    const b = await body(req);
    const since = Math.max(0, Math.trunc(Number(b.since) || 0));
    const entrada = Array.isArray(b.cambios) ? b.cambios : [];
    if (entrada.length > 2000) return send(res, 413, { error: 'Demasiados cambios en un solo envío' });
    const cambios = entrada.map(limpiar).filter(Boolean);

    if (cambios.length) {
      await query(
        `insert into registros (id, usuario_id, tipo, fecha, datos, borrado, actualizado)
         select r.id, $1, r.tipo, r.fecha, r.datos, r.borrado, r.actualizado
         from jsonb_to_recordset($2::jsonb) as r(id text, tipo text, fecha date, datos jsonb, borrado boolean, actualizado bigint)
         on conflict (id) do update set
           tipo = excluded.tipo, fecha = excluded.fecha, datos = excluded.datos,
           borrado = excluded.borrado, actualizado = excluded.actualizado,
           seq = nextval('registros_seq'), recibido = now()
         where registros.usuario_id = excluded.usuario_id
           and registros.actualizado < excluded.actualizado`,
        [user.id, JSON.stringify(cambios)]
      );
    }

    const filas = await query(
      `select r.id, r.tipo, to_char(r.fecha, 'YYYY-MM-DD') as fecha, r.datos, r.borrado,
              r.actualizado::text as actualizado, r.seq::text as cursor
       from registros r where r.usuario_id = $1 and r.seq > $2 order by r.seq limit $3`,
      [user.id, since, LOTE]
    );
    const salida = filas.map(f => ({ id: f.id, tipo: f.tipo, fecha: f.fecha, datos: f.datos, borrado: f.borrado, actualizado: Number(f.actualizado) }));
    const cursor = filas.length ? Number(filas[filas.length - 1].cursor) : since;

    send(res, 200, { cursor, mas: filas.length === LOTE, cambios: salida, recibidos: cambios.length });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Error del servidor' });
  }
}
