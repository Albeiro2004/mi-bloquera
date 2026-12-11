import { neon } from '@neondatabase/serverless';

let runner = null;

/** Ejecuta una consulta SQL con parámetros ($1, $2…) y devuelve las filas. */
export async function query(text, params = []) {
  if (!runner) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Falta la variable DATABASE_URL');
    const sql = neon(url);
    runner = (t, p) => sql.query(t, p);
  }
  return runner(text, params);
}

/** Solo para pruebas locales: reemplaza la conexión. */
export function setRunner(fn) { runner = fn; }
