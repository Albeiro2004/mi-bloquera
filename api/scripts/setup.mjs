// Crea las tablas en Neon y crea (o cambia la contraseña de) tu usuario.
// Uso:  node scripts/setup.mjs <usuario> <contraseña>
// Necesita la variable DATABASE_URL (en un archivo .env o en la terminal).
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import bcrypt from 'bcryptjs';
import { neon } from '@neondatabase/serverless';

const aqui = dirname(fileURLToPath(import.meta.url));
const envFile = join(aqui, '..', '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const [usuario, clave] = process.argv.slice(2);
if (!process.env.DATABASE_URL) { console.error('Falta DATABASE_URL (cópiala del panel de Neon al archivo api/.env)'); process.exit(1); }
if (!usuario || !clave) { console.error('Uso: node scripts/setup.mjs <usuario> <contraseña>'); process.exit(1); }
if (clave.length < 6) { console.error('La contraseña debe tener al menos 6 caracteres'); process.exit(1); }

const sql = neon(process.env.DATABASE_URL);
const schema = readFileSync(join(aqui, '..', 'db', 'schema.sql'), 'utf8');

// Ejecuta el esquema sentencia por sentencia
const sentencias = schema.split(/;\s*(?:\r?\n|$)/).map(s => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);
for (const s of sentencias) await sql.query(s);
console.log('✓ Tablas listas');

const hash = await bcrypt.hash(clave, 10);
await sql.query(
  `insert into usuarios (usuario, clave_hash) values ($1, $2)
   on conflict (usuario) do update set clave_hash = excluded.clave_hash`,
  [usuario.trim().toLowerCase(), hash]
);
console.log(`✓ Usuario "${usuario.trim().toLowerCase()}" listo`);
