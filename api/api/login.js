import bcrypt from 'bcryptjs';
import { query } from '../lib/db.js';
import { body, cors, crearToken, send } from '../lib/http.js';
import { ipDe, limpiar, minutosBloqueado, registrarFallo } from '../lib/limite.js';

// Si el límite de intentos falla (por ejemplo, la base no responde), el login sigue funcionando
const seguro = async (f, defecto) => { try { return await f(); } catch (e) { console.error('limite:', e); return defecto; } };

// POST /api/login  { usuario, clave }  ->  { token, usuario }
export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const { usuario, clave } = await body(req);
    const u = String(usuario || '').trim().toLowerCase();
    if (!u || typeof clave !== 'string' || !clave) return send(res, 400, { error: 'Escribe usuario y contraseña' });

    const ip = ipDe(req);
    const espera = await seguro(() => minutosBloqueado(ip, u), 0);
    if (espera) {
      res.setHeader('Retry-After', String(espera * 60));
      return send(res, 429, { error: `Demasiados intentos. Espera ${espera} minuto${espera === 1 ? '' : 's'} e inténtalo de nuevo.` });
    }

    const rows = await query('select id, usuario, clave_hash from usuarios where usuario = $1', [u]);
    const user = rows[0];
    // Se compara igual aunque el usuario no exista, para no revelar cuáles existen
    const ok = await bcrypt.compare(clave, user ? user.clave_hash : '$2b$10$QAR7XUtK6EwhbP97qoPq.e5J5QrKKcjvsZr6xeGG4GijtPKudb1Ve');
    if (!user || !ok) {
      await seguro(() => registrarFallo(ip, u));
      return send(res, 401, { error: 'Usuario o contraseña incorrectos' });
    }
    await seguro(() => limpiar(ip, u));

    send(res, 200, { token: await crearToken(user), usuario: user.usuario });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Error del servidor' });
  }
}
