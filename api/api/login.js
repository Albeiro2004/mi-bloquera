import bcrypt from 'bcryptjs';
import { query } from '../lib/db.js';
import { body, cors, crearToken, send } from '../lib/http.js';

// POST /api/login  { usuario, clave }  ->  { token, usuario }
export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const { usuario, clave } = await body(req);
    const u = String(usuario || '').trim().toLowerCase();
    if (!u || typeof clave !== 'string' || !clave) return send(res, 400, { error: 'Escribe usuario y contraseña' });

    const rows = await query('select id, usuario, clave_hash from usuarios where usuario = $1', [u]);
    const user = rows[0];
    // Se compara igual aunque el usuario no exista, para no revelar cuáles existen
    const ok = await bcrypt.compare(clave, user ? user.clave_hash : '$2b$10$QAR7XUtK6EwhbP97qoPq.e5J5QrKKcjvsZr6xeGG4GijtPKudb1Ve');
    if (!user || !ok) return send(res, 401, { error: 'Usuario o contraseña incorrectos' });

    send(res, 200, { token: await crearToken(user), usuario: user.usuario });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Error del servidor' });
  }
}
