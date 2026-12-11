// Sesión y sincronización con la API (Vercel → Neon).
// Los cambios se guardan primero en el teléfono marcados como "sucio" y se suben cuando hay internet.
import { registros, meta } from './local.js';

const API = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export const estado = {
  usuario: null, token: null,
  online: navigator.onLine,
  sincronizando: false, pendientes: 0, ultima: null, error: '',
};

let avisar = () => {};
export function alCambiar(fn) { avisar = fn; }

let credencialesEnMemoria = null; // solo si entró sin internet: para iniciar sesión en el servidor cuando vuelva la señal

// ---------- red ----------
async function post(ruta, cuerpo, token) {
  if (!API) throw Object.assign(new Error('Falta configurar la dirección de la API (VITE_API_URL)'), { status: 0 });
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(API + ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(cuerpo),
      signal: ctl.signal,
    });
    let j = {};
    try { j = await r.json(); } catch {}
    if (!r.ok) throw Object.assign(new Error(j.error || 'Error ' + r.status), { status: r.status });
    return j;
  } finally { clearTimeout(t); }
}
const esErrorDeRed = e => !e.status;

// ---------- contraseña para entrar sin internet ----------
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function derivar(clave, sal) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 150000 }, k, 256));
}
async function guardarClaveLocal(usuario, clave) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  await meta.poner('offline', { usuario, sal: b64(sal), hash: await derivar(clave, sal) });
}
async function claveLocalValida(usuario, clave) {
  const h = await meta.leer('offline');
  if (!h || h.usuario !== usuario) return null;
  return (await derivar(clave, deB64(h.sal))) === h.hash;
}

// ---------- sesión ----------
export async function restaurarSesion() {
  const [token, usuario, ultima] = await Promise.all([meta.leer('token'), meta.leer('usuario'), meta.leer('ultima')]);
  estado.ultima = ultima || null;
  if (token && usuario) { estado.token = token; estado.usuario = usuario; return true; }
  return false;
}

export async function entrar(usuarioEscrito, clave) {
  const usuario = String(usuarioEscrito || '').trim().toLowerCase();
  if (!usuario || !clave) throw new Error('Escribe usuario y contraseña');
  const anterior = await meta.leer('usuario');

  if (navigator.onLine) {
    try {
      const j = await post('/api/login', { usuario, clave });
      if (anterior && anterior !== j.usuario) { // otro usuario en este teléfono: se empieza de cero
        await registros.vaciar(); await meta.quitar('cursor'); await meta.quitar('ultima'); estado.ultima = null;
      }
      await Promise.all([meta.poner('token', j.token), meta.poner('usuario', j.usuario), guardarClaveLocal(j.usuario, clave)]);
      Object.assign(estado, { token: j.token, usuario: j.usuario, error: '' });
      credencialesEnMemoria = null;
      return;
    } catch (e) {
      if (!esErrorDeRed(e)) throw e; // usuario o contraseña incorrectos, etc.
    }
  }
  // Sin internet: se valida contra la contraseña guardada en el teléfono
  const ok = await claveLocalValida(usuario, clave);
  if (ok === null) throw new Error('Sin internet. La primera vez que entras en este teléfono necesitas conexión.');
  if (!ok) throw new Error('Usuario o contraseña incorrectos');
  await meta.poner('usuario', usuario);
  Object.assign(estado, { usuario, token: null, error: '' });
  credencialesEnMemoria = { usuario, clave };
}

export async function salir() {
  await meta.quitar('token');
  credencialesEnMemoria = null;
  Object.assign(estado, { token: null, usuario: null, error: '' });
}

// ---------- datos ----------
const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export async function leerTodo() {
  const todos = await registros.todos();
  estado.pendientes = todos.filter(r => r.sucio).length;
  return todos;
}

export async function guardarRegistro({ id, tipo, fecha, datos, borrado = false }) {
  const previo = id ? await registros.uno(id) : null;
  const r = {
    id: id || nuevoId(), tipo, fecha: fecha || null, datos: datos || {}, borrado: !!borrado,
    actualizado: Math.max(Date.now(), (previo?.actualizado || 0) + 1), sucio: 1,
  };
  await registros.guardar(r);
  programar();
  return r;
}

// ---------- sincronización ----------
let temporizador;
export function programar(ms = 1500) { clearTimeout(temporizador); temporizador = setTimeout(sincronizar, ms); }

export async function sincronizar() {
  if (estado.sincronizando || !estado.usuario) return;
  estado.online = navigator.onLine;
  if (!estado.online) { avisar(false); return; }
  if (!estado.token) {
    if (!credencialesEnMemoria) return;
    try { await entrar(credencialesEnMemoria.usuario, credencialesEnMemoria.clave); }
    catch (e) { estado.error = esErrorDeRed(e) ? '' : e.message; avisar(false); return; }
  }

  estado.sincronizando = true; estado.error = ''; avisar(false);
  let cambiosBajados = false;
  try {
    let since = (await meta.leer('cursor')) || 0;
    const porSubir = (await registros.todos()).filter(r => r.sucio).map(({ sucio, ...r }) => r);
    for (;;) {
      const lote = porSubir.splice(0, 500);
      const j = await post('/api/sync', { since, cambios: lote }, estado.token);
      const locales = new Map((await registros.todos()).map(r => [r.id, r]));
      const escribir = [];
      for (const s of lote) { // lo subido queda limpio si no se editó mientras tanto
        const l = locales.get(s.id);
        if (l && l.sucio && l.actualizado === s.actualizado) { const limpio = { ...l, sucio: 0 }; locales.set(s.id, limpio); escribir.push(limpio); }
      }
      for (const s of j.cambios) { // lo bajado se aplica si es igual o más nuevo que lo local
        const l = locales.get(s.id);
        if (!l || s.actualizado >= l.actualizado) {
          const r = { ...s, sucio: 0 }; locales.set(s.id, r); escribir.push(r);
          if (!l || l.actualizado !== s.actualizado) cambiosBajados = true;
        }
      }
      if (escribir.length) await registros.guardarVarios(escribir);
      since = j.cursor; await meta.poner('cursor', since);
      if (!porSubir.length && !j.mas) break;
    }
    estado.ultima = Date.now(); await meta.poner('ultima', estado.ultima);
  } catch (e) {
    if (e.status === 401) {
      await meta.quitar('token'); estado.token = null;
      estado.error = 'Tu sesión venció. Cierra sesión y entra de nuevo para sincronizar.';
    } else {
      estado.error = esErrorDeRed(e) ? 'No hay conexión con el servidor' : e.message;
    }
  } finally {
    estado.sincronizando = false;
    await leerTodo();
    avisar(true, cambiosBajados);
  }
}

export function iniciarSincronizacionAutomatica() {
  window.addEventListener('online', () => { estado.online = true; sincronizar(); });
  window.addEventListener('offline', () => { estado.online = false; avisar(false); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
  setInterval(() => { if (estado.pendientes || Date.now() - (estado.ultima || 0) > 5 * 60000) sincronizar(); }, 60000);
}
