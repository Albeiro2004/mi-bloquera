import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

process.env.JWT_SECRET = 'x'.repeat(40);
const { setRunner } = await import('../lib/db.js');
const login = (await import('../api/login.js')).default;

// Base de datos simulada: solo entiende las consultas que usa el login y el límite
const intentos = new Map();
const hash = bcrypt.hashSync('correcta', 4);
setRunner(async (sql, p) => {
  if (/create table if not exists login_intentos/.test(sql)) return [];
  if (/from usuarios/.test(sql)) return p[0] === 'dueño@x.com' ? [{ id: 1, usuario: 'dueño@x.com', clave_hash: hash }] : [];
  if (/^select clave.* from login_intentos/.test(sql.trim())) return p[0].map(k => intentos.has(k) ? { clave: k, ...intentos.get(k) } : null).filter(Boolean);
  if (/^insert into login_intentos/.test(sql.trim())) { intentos.set(p[0], { fallos: p[1], desde: p[2], bloqueado_hasta: p[3] }); return []; }
  if (/^delete from login_intentos/.test(sql.trim())) { p[0].forEach(k => intentos.delete(k)); return []; }
  throw new Error('consulta no esperada: ' + sql);
});

async function intentar(usuario, clave, ip = '1.1.1.1') {
  const req = { method: 'POST', headers: { 'x-forwarded-for': ip }, body: { usuario, clave } };
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b ? JSON.parse(b) : null; } };
  await login(req, res);
  return res;
}

test('login correcto funciona', async () => {
  intentos.clear();
  const r = await intentar('dueño@x.com', 'correcta');
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.token);
});

test('tras 8 fallos desde la misma IP se bloquea, incluso con la clave correcta', async () => {
  intentos.clear();
  for (let i = 0; i < 8; i++) assert.equal((await intentar('dueño@x.com', 'mala')).statusCode, 401);
  const r = await intentar('dueño@x.com', 'correcta');
  assert.equal(r.statusCode, 429);
  assert.match(r.body.error, /Espera 15 minutos/);
  assert.equal(r.headers['Retry-After'], '900');
});

test('otra IP no queda bloqueada por los fallos de la primera', async () => {
  intentos.clear();
  for (let i = 0; i < 8; i++) await intentar('dueño@x.com', 'mala', '9.9.9.9');
  assert.equal((await intentar('dueño@x.com', 'correcta', '2.2.2.2')).statusCode, 200);
});

test('un login correcto reinicia el contador', async () => {
  intentos.clear();
  for (let i = 0; i < 5; i++) await intentar('dueño@x.com', 'mala');
  assert.equal((await intentar('dueño@x.com', 'correcta')).statusCode, 200);
  for (let i = 0; i < 7; i++) assert.equal((await intentar('dueño@x.com', 'mala')).statusCode, 401);
});

test('con muchas IPs distintas, el usuario se bloquea a los 20 fallos', async () => {
  intentos.clear();
  for (let i = 0; i < 20; i++) await intentar('dueño@x.com', 'mala', `10.0.0.${i}`);
  assert.equal((await intentar('dueño@x.com', 'correcta', '10.0.1.1')).statusCode, 429);
});

test('el bloqueo expira pasados 15 minutos', async () => {
  intentos.clear();
  for (let i = 0; i < 8; i++) await intentar('dueño@x.com', 'mala');
  const k = [...intentos.keys()];
  for (const key of k) { const v = intentos.get(key); intentos.set(key, { ...v, desde: v.desde - 16 * 60000, bloqueado_hasta: v.bloqueado_hasta - 16 * 60000 }); }
  assert.equal((await intentar('dueño@x.com', 'correcta')).statusCode, 200);
});
