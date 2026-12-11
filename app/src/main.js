import { createIcons, LayoutDashboard, List, Plus, Settings, TrendingUp, Package, Banknote, Wallet, Factory, ShoppingCart, Receipt, X, RefreshCw, ChevronLeft, ChevronRight, LogOut, Eye, EyeOff, Calculator, User, BrickWall, Mountain, HandCoins, ChartColumn, SlidersHorizontal, Boxes, TriangleAlert, CircleCheck, CircleAlert, Trash2, Pencil, Share2, Copy } from 'lucide';
import { App as CapApp } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { estado, alCambiar, restaurarSesion, entrar, salir, leerTodo, guardarRegistro, sincronizar, iniciarSincronizacionAutomatica } from './sync.js';

const D = { precio: 1500, cemento: 35000, viaje: 100000, latasViaje: 100, latasBulto: 18, bloquesBulto: 60, mo: 0, en: 0, curado: 7, minCem: 10, minAre: 100 };
let cfg = { ...D }, movs = [], todos = [], mes = '', filtro = '';
const TIPO = { venta: { n: 'Venta', ic: 'banknote' }, prod: { n: 'Producción', ic: 'factory' }, compra: { n: 'Compra', ic: 'shopping-cart' }, gasto: { n: 'Gasto', ic: 'receipt' } };
const TITULO = { inicio: 'Inicio', historial: 'Historial', ajustes: 'Ajustes' };

// ---------- utilidades ----------
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ICONOS = { LayoutDashboard, List, Plus, Settings, TrendingUp, Package, Banknote, Wallet, Factory, ShoppingCart, Receipt, X, RefreshCw, ChevronLeft, ChevronRight, LogOut, Eye, EyeOff, Calculator, User, BrickWall, Mountain, HandCoins, ChartColumn, SlidersHorizontal, Boxes, TriangleAlert, CircleCheck, CircleAlert, Trash2, Pencil, Share2, Copy };
const icons = () => createIcons({ icons: ICONOS });
const I = n => `<i data-lucide="${n}"></i>`;
// Números: miles con punto y decimales con coma (1.234.567,5)
const grp = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const N = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v ?? '').trim();
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Number(s) || 0;
};
const fn = n => (n < 0 ? '-' : '') + grp(Math.abs(Math.round(n)));
const fm = n => (n < 0 ? '-$' : '$') + grp(Math.abs(Math.round(n)));
const fd = n => { const r = Math.round(n * 10) / 10; return (r < 0 ? '-' : '') + grp(Math.trunc(Math.abs(r))) + (Number.isInteger(r) ? '' : ',' + String(Math.abs(r)).split('.')[1]); };
const num = n => (n === '' || n == null ? '' : Number.isInteger(+n) ? grp(+n) : String(+n).replace('.', ','));
const setN = (el, n) => { el.value = num(n); };
// máscara de miles mientras se escribe
function mascara(el) {
  const dec = 'dec' in el.dataset;
  const pos = el.selectionStart ?? el.value.length;
  const antes = el.value.slice(0, pos).replace(dec ? /[^\d,.]/g : /[^\d]/g, '').length;
  let v = el.value.replace(dec ? /[^\d,.]/g : /[^\d]/g, '');
  if (dec) {
    v = v.replace('.', ',');
    const i = v.indexOf(',');
    if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, '').slice(0, 2);
    v = v.replace(/^0+(?=\d)/, '');
  } else {
    v = grp(v.replace(/^0+(?=\d)/, ''));
  }
  el.value = v;
  let c = 0, k = 0;
  for (; k < v.length && c < antes; k++) if (/[\d,]/.test(v[k])) c++;
  try { el.setSelectionRange(k, k); } catch { /* algunos tipos no lo permiten */ }
}
document.addEventListener('input', e => { if (e.target.matches('input[inputmode=numeric],input[inputmode=decimal]')) mascara(e.target); }, true); // en captura: se formatea antes de que otros manejadores lean el valor
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const hoy = () => ymd(new Date());
const addD = (f, n) => { const [y, m, d] = f.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const addM = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
const mesNom = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }).replace(' de ', ' ').replace(/^./, c => c.toUpperCase()); };
const mesCorto = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('es-CO', { month: 'short' }).replace('.', ''); };
const fechaL = f => { const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }); };
const fecha = f => { const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }); };
const hace = t => { if (!t) return 'nunca'; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'hace un momento'; if (m < 60) return `hace ${m} min`; const h = Math.round(m / 60); if (h < 24) return `hace ${h} h`; return new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }); };
mes = hoy().slice(0, 7);
const cfgId = () => 'config:' + estado.usuario;

// ---------- datos ----------
async function recargar() {
  todos = await leerTodo();
  const c = todos.find(r => r.id === cfgId() && !r.borrado);
  cfg = { ...D, ...(c ? c.datos : {}) };
  movs = todos.filter(r => r.tipo !== 'config' && !r.borrado && r.fecha).map(r => ({ ...r.datos, id: r.id, t: r.tipo, f: r.fecha, s: r.sucio }));
  fillCfg(); render();
  congelarCostos().catch(() => {});
}
// Las ventas viejas (sin costo guardado) se fijan con el costo actual, para que cambiar precios no altere meses pasados
let congelando = false;
async function congelarCostos(forzar = false) {
  if (congelando || (!forzar && !todos.some(r => r.id === cfgId() && !r.borrado))) return;
  const pend = todos.filter(r => r.tipo === 'venta' && !r.borrado && r.datos.cu == null);
  if (!pend.length) return;
  congelando = true;
  try { const cu = costos().bloque; for (const r of pend) await guardarRegistro({ ...r, datos: { ...r.datos, cu } }); await recargar(); }
  finally { congelando = false; }
}
async function guardar(m) {
  const { id, t, f, s, ...datos } = m;
  await guardarRegistro({ id, tipo: t, fecha: f, datos });
  await recargar();
}

// ---------- cobros (fiados con abonos) ----------
const totalV = x => N(x.b) * N(x.p);
const cobrado = x => (x.pagado ? totalV(x) : Math.min(totalV(x), (x.abonos || []).reduce((a, b) => a + N(b.v), 0)));
const saldo = x => Math.max(0, totalV(x) - cobrado(x));

// ---------- cálculos ----------
function costos(c = cfg) {
  const lata = N(c.viaje) / (N(c.latasViaje) || 1);
  const bulto = N(c.cemento) + N(c.latasBulto) * lata + N(c.mo) + N(c.en);
  return { lata, bulto, bloque: bulto / (N(c.bloquesBulto) || 1) };
}
function stats(ym) {
  const cuAct = costos().bloque; let vend = 0, val = 0, cob = 0, gas = 0, com = 0, mo = 0, costo = 0;
  for (const x of movs) {
    if (!x.f.startsWith(ym)) continue;
    // cada venta usa el costo por bloque que tenía el día que se hizo (si no lo tiene, el actual)
    if (x.t === 'venta') { vend += N(x.b); val += N(x.b) * N(x.p); costo += N(x.b) * (x.cu != null ? N(x.cu) : cuAct); cob += cobrado(x); }
    else if (x.t === 'gasto') gas += N(x.v);
    else if (x.t === 'compra') com += N(x.v);
    else if (x.t === 'prod') mo += N(x.mo);
  }
  return { vend, val, gan: val - costo - gas, caja: cob - com - gas - mo };
}
function inv(excluir = null) {
  let cem = 0, are = 0, prod = 0, listos = 0, vend = 0; const lim = addD(hoy(), -N(cfg.curado));
  for (const x of movs) {
    if (x.id === excluir) continue;
    if (x.t === 'compra') { if (x.k === 'cemento') cem += N(x.q); else are += N(x.q) * N(x.l); }
    else if (x.t === 'prod') { cem -= N(x.bu); are -= N(x.bu) * N(cfg.latasBulto); const b = N(x.bl) - N(x.ma); prod += b; if (x.f <= lim) listos += b; }
    else if (x.t === 'venta') vend += N(x.b);
  }
  const stock = prod - vend, l = Math.max(0, Math.min(stock, listos - vend));
  return { cem, are, stock, listos: l, curando: Math.max(0, stock - l) };
}

// ---------- filas (historial y fiados) ----------
function desc(x) {
  if (x.t === 'venta') return [`Venta · ${fn(x.b)} bloques`, `${x.c ? esc(x.c) + ' · ' : ''}${fm(x.p)} c/u`, N(x.b) * N(x.p)];
  if (x.t === 'prod') return [`Producción · ${fn(N(x.bl) - N(x.ma))} bloques`, `${fd(N(x.bu))} bultos${N(x.ma) ? ' · ' + fn(x.ma) + ' partidos' : ''}${N(x.mo) ? ' · mano de obra ' + fm(x.mo) : ''}`, -N(x.mo)];
  if (x.t === 'compra') return [x.k === 'cemento' ? `Compra · ${fd(N(x.q))} bultos de cemento` : `Compra · ${fd(N(x.q))} viaje(s) de arena`, x.k === 'arena' ? fn(N(x.q) * N(x.l)) + ' latas' : '', -N(x.v)];
  return [`Gasto · ${esc(x.c)}`, '', -N(x.v)];
}
function fila(x, pagar = false) {
  const [t, d, v] = desc(x);
  const est = x.t === 'venta' ? (saldo(x) > 0 ? `<span class="tag f">Debe ${fm(saldo(x))}</span>` : '<span class="tag ok">Pagado</span>') : '';
  const sin = x.s ? '<span class="tag p">Sin subir</span>' : '';
  const btn = pagar ? `<button class="sm" data-pay="${esc(x.id)}">${I('hand-coins')}Cobrar</button>` : '';
  return `<li class="h-${x.t}" data-id="${esc(x.id)}" tabindex="0"><span class="ic2">${I(TIPO[x.t].ic)}</span><div class="m"><b>${t}</b><small>${fecha(x.f)}${d ? ' · ' + d : ''}</small></div><span class="v num ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${v ? (v > 0 ? '+' : '') + fm(v) : ''}</span><span class="e">${btn}${est}${sin}</span></li>`;
}

// ---------- pintar ----------
function render() {
  $('#mLbl').textContent = mesNom(mes);
  const s = stats(mes);
  $('#hGan').textContent = fm(s.gan); $('#hGan').classList.toggle('neg', s.gan < 0);
  $('#hVend').textContent = fn(s.vend); $('#hVal').textContent = fm(s.val); $('#hCaja').textContent = fm(s.caja);
  $('#hCaja').classList.toggle('neg', s.caja < 0);

  const i = inv();
  $('#iListos').textContent = fn(i.listos);
  $('#iCur').textContent = i.curando ? fn(i.curando) + ' en curado' : (i.stock < 0 ? 'Vendiste más de lo producido' : '');
  $('#iCur').classList.toggle('warnTxt', i.stock < 0);
  $('#iCem').textContent = fd(i.cem); $('#iCem').classList.toggle('warnTxt', i.cem < 0);
  $('#iCemB').textContent = i.cem > 0 ? '≈ ' + fn(i.cem * N(cfg.bloquesBulto)) + ' bloques' : '';
  $('#iAre').textContent = fn(i.are); $('#iAre').classList.toggle('warnTxt', i.are < 0);
  const bajoC = i.cem >= 0 && i.cem <= N(cfg.minCem), bajoA = i.are >= 0 && i.are <= N(cfg.minAre);
  $('#iCem').classList.toggle('bajoTxt', bajoC); $('#iAre').classList.toggle('bajoTxt', bajoA);
  const al = [];
  if (i.stock < 0) al.push(['mal', 'Vendiste más bloques de los que tienes registrados como producidos. Revisa tus producciones.']);
  if (i.cem < 0) al.push(['mal', `El cemento está en negativo (${fd(i.cem)} bultos). Falta registrar una compra.`]);
  else if (bajoC) al.push(['aviso', `Queda poco cemento: ${fd(i.cem)} bultos.`]);
  if (i.are < 0) al.push(['mal', `La arena está en negativo (${fn(i.are)} latas). Falta registrar una compra.`]);
  else if (bajoA) al.push(['aviso', `Queda poca arena: ${fn(i.are)} latas.`]);
  $('#alertas').hidden = !al.length;
  $('#alertas').innerHTML = al.map(([n, t]) => `<div class="alerta ${n}">${I('triangle-alert')}<span>${t}</span></div>`).join('');
  $('#iAreB').textContent = i.are > 0 ? '≈ ' + fd(i.are / (N(cfg.latasBulto) || 1)) + ' bultos' : '';

  const fi = movs.filter(x => x.t === 'venta' && saldo(x) > 0).sort((a, b) => (a.f < b.f ? -1 : 1));
  const tf = fi.reduce((a, x) => a + saldo(x), 0);
  $('#fiados').innerHTML = fi.length
    ? '<ul class="hl">' + fi.map(x => fila(x, true)).join('') + `</ul><div class="kv"><span>Total por cobrar</span><b class="num tot">${fm(tf)}</b></div>`
    : `<p class="empty">${I('circle-check')}Nadie te debe. Las ventas sin pagar aparecen aquí.</p>`;

  const ms = [...Array(6)].map((_, k) => addM(mes, k - 5)), gs = ms.map(m => stats(m).gan), mx = Math.max(1, ...gs.map(Math.abs));
  $('#bars').innerHTML = ms.map((m, k) => `<div class="brow${m === mes ? ' cur' : ''}"><span>${mesCorto(m)}</span><i class="${gs[k] < 0 ? 'neg' : ''}" style="width:${Math.max(gs[k] ? 2 : 0, Math.abs(gs[k]) / mx * 100)}%"></i><em class="num">${fm(gs[k])}</em></div>`).join('');

  calc(); renderHist(); cfgOut(); renderSync(); icons();
}
function calc() {
  const c = costos(), p = N($('#cPre').value), bm = N($('#cMes').value), g = p - c.bloque, bb = N(cfg.bloquesBulto);
  $('#cOut').innerHTML = `<span>Costo por bloque</span><b class="num">${fm(c.bloque)}</b><span>Ganancia por bloque</span><b class="num${g < 0 ? ' warnTxt' : ''}">${fm(g)}</b><span>Ganancia por bulto (${fn(bb)} bloques)</span><b class="num">${fm(g * bb)}</b><span>Margen</span><b class="num">${p ? Math.round(g / p * 100) : 0}%</b><span>Precio mínimo sin perder</span><b class="num">${fm(c.bloque)}</b><span>Ganancia al mes</span><b class="num tot">${fm(g * bm)}</b>`;
}
function cfgOut() {
  const c = costos();
  $('#cfgOut').innerHTML = `<span>Lata de arena</span><b class="num">${fm(c.lata)}</b><span>Costo por bulto (todo incluido)</span><b class="num">${fm(c.bulto)}</b><span>Costo por bloque</span><b class="num tot">${fm(c.bloque)}</b>`;
}
function renderHist() {
  const l = movs.filter(x => x.f.startsWith(mes) && (!filtro || x.t === filtro)).sort((a, b) => (a.f === b.f ? 0 : a.f < b.f ? 1 : -1));
  $('#hist').innerHTML = l.length ? l.map(x => fila(x)).join('') : `<li class="empty">${I('circle-alert')}No hay registros en ${mesNom(mes)}.</li>`;
  icons();
}
function renderSync() {
  const chip = $('#chip'), t = $('#chipTxt');
  chip.className = 'chip';
  if (estado.sincronizando) { chip.classList.add('run'); t.textContent = 'Sincronizando…'; }
  else if (!navigator.onLine) { chip.classList.add('warn'); t.textContent = estado.pendientes ? `Sin internet · ${estado.pendientes} por subir` : 'Sin internet'; }
  else if (estado.error) { chip.classList.add('bad'); t.textContent = 'Error al sincronizar'; }
  else if (estado.pendientes) { chip.classList.add('warn'); t.textContent = `${estado.pendientes} por subir`; }
  else t.textContent = 'Sincronizado';
  $('#cuenta').innerHTML = `<span>Usuario</span><b>${esc(estado.usuario || '')}</b><span>Última sincronización</span><b>${hace(estado.ultima)}</b><span>Cambios sin subir</span><b class="num">${fn(estado.pendientes)}</b><span>Conexión</span><b>${navigator.onLine ? 'Con internet' : 'Sin internet'}</b>`;
  $('#syncErr').textContent = estado.error || '';
}

// ---------- avisos y modales ----------
function toast(t, mal = false) {
  const o = $('#toast'); o.textContent = t; o.className = 'toast on' + (mal ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => (o.className = 'toast'), 2800);
}
// Modal genérico: devuelve el valor del botón que se toque, o null si se cierra
function modal({ titulo, html, botones }) {
  return new Promise(res => {
    const d = $('#dGen'); let r = null;
    $('#gT').textContent = titulo; $('#gB').innerHTML = html;
    $('#gPie').innerHTML = botones.map((b, k) => `<button class="btn ${b.cls || ''}" data-r="${k}">${b.ic ? I(b.ic) : ''}${b.txt}</button>`).join('');
    icons();
    d.onclick = e => {
      const b = e.target.closest('[data-r]');
      if (b) { r = botones[b.dataset.r].val; d.close(); }
      else if (e.target.closest('[data-close]') || e.target === d) d.close();
    };
    d.onclose = () => res(r);
    d.showModal();
  });
}
const confirmar = (titulo, texto, ok, peligro = false) => modal({ titulo, html: `<p class="conf">${texto}</p>`, botones: [{ txt: 'Cancelar', val: false }, { txt: ok, val: true, cls: peligro ? 'bad' : 'pri' }] });

function detalle(x) {
  const kv = (...p) => '<div class="kv">' + p.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('') + '</div>';
  const f = ['Fecha', fechaL(x.f)];
  if (x.t === 'venta') return kv(f, ['Cliente', esc(x.c) || '—'], ['Bloques', fn(x.b)], ['Precio c/u', fm(x.p)], ['Total', `<span class="tot">${fm(N(x.b) * N(x.p))}</span>`], ['Estado', saldo(x) <= 0 ? 'Pagado' + (x.fPago ? ' el ' + fecha(x.fPago) : '') : `Debe <span class="neg">${fm(saldo(x))}</span>`], ...(x.abonos || []).map(a => ['Abono ' + fecha(a.f), fm(a.v)]));
  if (x.t === 'prod') return kv(f, ['Bultos usados', fd(N(x.bu))], ['Bloques que salieron', fn(x.bl)], ['Partidos / malos', fn(x.ma)], ['Bloques buenos', fn(N(x.bl) - N(x.ma))], ['Mano de obra', fm(x.mo)]);
  if (x.t === 'compra') return kv(f, ['Producto', x.k === 'cemento' ? 'Cemento' : 'Arena'], [x.k === 'cemento' ? 'Bultos' : 'Viajes', fd(N(x.q))], ...(x.k === 'arena' ? [['Latas por viaje', fn(x.l)]] : []), ['Total pagado', `<span class="tot">${fm(x.v)}</span>`]);
  return kv(f, ['Concepto', esc(x.c)], ['Valor', `<span class="tot">${fm(x.v)}</span>`]);
}
async function verMov(id) {
  const x = movs.find(m => m.id === id); if (!x) return;
  const botones = [{ txt: 'Borrar', val: 'del', cls: 'danger', ic: 'trash-2' }, { txt: 'Editar', val: 'edit', ic: 'pencil' }];
  if (x.t === 'venta' && saldo(x) > 0) botones.push({ txt: 'Cobrar', val: 'pay', cls: 'pri', ic: 'hand-coins' });
  botones.push({ txt: 'Cerrar', val: null });
  const r = await modal({ titulo: TIPO[x.t].n, html: detalle(x), botones });
  if (r === 'edit') abrirReg(x.t, x);
  if (r === 'pay') await pagar(id);
  if (r === 'del') await borrar(id);
}
async function pagar(id) {
  const m = movs.find(x => x.id === id); if (!m) return;
  const debe = saldo(m);
  const r = await modal({
    titulo: 'Cobrar venta',
    html: `<p class="conf"><b>${esc(m.c || 'El cliente')}</b> debe <b>${fm(debe)}</b>${cobrado(m) ? ` (ya pagó ${fm(cobrado(m))} de ${fm(totalV(m))})` : ''}.</p><label class="money">¿Cuánto paga ahora?<input type="text" id="aMonto" inputmode="numeric" value="${num(debe)}"></label>`,
    botones: [{ txt: 'Cancelar', val: false }, { txt: 'Pagó todo', val: 'todo', ic: 'circle-check' }, { txt: 'Registrar abono', val: 'abono', cls: 'pri' }],
  });
  if (!r) return;
  const v = r === 'todo' ? debe : Math.min(debe, N($('#aMonto').value));
  if (!(v > 0)) return toast('Escribe cuánto pagó', true);
  const pagado = cobrado(m) + v >= totalV(m);
  await guardar({ ...m, abonos: [...(m.abonos || []), { f: hoy(), v }], pagado, ...(pagado ? { fPago: hoy() } : {}) });
  toast(pagado ? 'Venta pagada completa' : `Abono de ${fm(v)} registrado`);
}
async function borrar(id) {
  const ok = await confirmar('Borrar registro', 'Este registro se eliminará y los totales se recalcularán. No se puede deshacer.', 'Sí, borrar', true);
  if (!ok) return;
  const r = todos.find(x => x.id === id);
  if (r) { await guardarRegistro({ ...r, borrado: true }); await recargar(); toast('Registro borrado'); }
}

// ---------- compartir resumen ----------
function resumen() {
  const s = stats(mes), i = inv();
  const por = new Map();
  for (const x of movs) if (x.t === 'venta' && saldo(x) > 0) { const k = (x.c || 'Sin nombre').trim(); por.set(k, (por.get(k) || 0) + saldo(x)); }
  const deudas = [...por].sort((a, b) => b[1] - a[1]);
  const total = deudas.reduce((a, d) => a + d[1], 0);
  const L = [`*Mi Bloquera · ${mesNom(mes)}*`, '',
    `💰 Ganancia del mes: *${fm(s.gan)}*`,
    `🧱 Bloques vendidos: ${fn(s.vend)}`,
    `🧾 Total vendido: ${fm(s.val)}`,
    `💵 Dinero en caja: ${fm(s.caja)}`, '',
    '*Lo que tengo*',
    `• Bloques listos: ${fn(i.listos)}${i.curando ? ` (+${fn(i.curando)} en curado)` : ''}`,
    `• Cemento: ${fd(i.cem)} bultos`,
    `• Arena: ${fn(i.are)} latas`];
  if (deudas.length) {
    L.push('', `*Me deben ${fm(total)}*`);
    deudas.slice(0, 10).forEach(([c, v]) => L.push(`• ${c}: ${fm(v)}`));
    if (deudas.length > 10) L.push(`• y ${deudas.length - 10} más`);
  }
  return L.join('\n');
}
async function compartir() {
  const txt = resumen();
  const r = await modal({ titulo: 'Compartir resumen', html: `<pre class="share">${esc(txt)}</pre>`, botones: [{ txt: 'Cerrar', val: null }, { txt: 'Copiar', val: 'copy', ic: 'copy' }, { txt: 'Compartir', val: 'share', cls: 'pri', ic: 'share-2' }] });
  if (r === 'copy') { try { await navigator.clipboard.writeText(txt); toast('Resumen copiado'); } catch { toast('No se pudo copiar', true); } }
  if (r === 'share') {
    try { await Share.share({ title: 'Resumen Mi Bloquera', text: txt, dialogTitle: 'Compartir resumen' }); }
    catch (e) { if (!/cancel/i.test(String(e?.message))) window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); }
  }
}
$('#bShare').onclick = compartir;

// ---------- formularios ----------
function resetF() {
  $$('.fecha').forEach(i => (i.value = hoy()));
  setN($('#vP'), cfg.precio); $('#vB').value = ''; $('#vC').value = ''; $('#vPag').checked = true;
  $('#pBu').value = ''; $('#pBl').value = ''; $('#pMa').value = 0; $('#pMo').value = 0;
  $('#kQ').value = ''; $('#kV').value = ''; setN($('#kL'), cfg.latasViaje); $('#gC').value = ''; $('#gV').value = '';
  vTot(); pHint(); kTipo();
}
const vTot = () => { const t = N($('#vB').value) * N($('#vP').value); $('#vTot').textContent = t ? 'Total: ' + fm(t) : ''; };
const pHint = () => { const b = N($('#pBu').value); $('#pHint').textContent = b ? `Usa ${fn(b * N(cfg.latasBulto))} latas de arena. Costo estimado: ${fm(b * costos().bulto)}.` : ''; };
const kTipo = () => { const ar = $('#kT').value === 'arena'; $('#kLl').hidden = !ar; $('#kQl').textContent = ar ? 'Viajes' : 'Bultos'; };
const kAuto = () => { const q = N($('#kQ').value); setN($('#kV'), q ? Math.round(q * ($('#kT').value === 'arena' ? N(cfg.viaje) : N(cfg.cemento))) : ''); };
let editId = null;
async function enviar(m, msg) {
  try {
    if (editId) {
      const o = movs.find(x => x.id === editId);
      if (!o) throw new Error('el registro ya no existe');
      m = { ...o, ...m, id: editId };
      if (m.t === 'venta') { if (m.pagado && !o.pagado) m.fPago = hoy(); if (!m.pagado) { delete m.fPago; if (o.pagado) m.abonos = []; } }
      msg = 'Cambios guardados';
    } else if (m.t === 'venta') m.cu = costos().bloque;
    await guardar(m); $('#dReg').close(); toast(msg);
  } catch (e) { toast('No se pudo guardar: ' + e.message, true); }
}
function llenar(x) {
  if (x.t === 'venta') { setN($('#vB'), x.b); setN($('#vP'), x.p); $('#vC').value = x.c || ''; $('#vPag').checked = !!x.pagado; $('#vF').value = x.f; vTot(); }
  else if (x.t === 'prod') { setN($('#pBu'), x.bu); setN($('#pBl'), x.bl); setN($('#pMa'), x.ma); setN($('#pMo'), x.mo); $('#pF').value = x.f; pHint(); }
  else if (x.t === 'compra') { $('#kT').value = x.k; kTipo(); setN($('#kQ'), x.q); setN($('#kV'), x.v); setN($('#kL'), x.l || cfg.latasViaje); $('#kF').value = x.f; }
  else { $('#gC').value = x.c || ''; setN($('#gV'), x.v); $('#gF').value = x.f; }
}
const falta = t => { toast(t, true); return false; };

$('#vB').oninput = vTot; $('#vP').oninput = vTot;
$('#pBu').oninput = () => { setN($('#pBl'), Math.round(N($('#pBu').value) * N(cfg.bloquesBulto)) || ''); pHint(); };
$('#kT').onchange = () => { kTipo(); kAuto(); };
$('#kQ').oninput = kAuto;
$('#f-venta').onsubmit = async e => {
  e.preventDefault();
  const b = N($('#vB').value);
  if (b <= 0) return falta('Escribe cuántos bloques vendiste');
  const i = inv(editId);
  if (b > i.listos && !(await confirmar('No alcanzan los bloques', `Solo tienes <b>${fn(i.listos)}</b> bloques listos para vender${i.curando ? ` (y ${fn(i.curando)} todavía en curado)` : ''}. Quieres vender <b>${fn(b)}</b>.<br>¿Registrar la venta de todos modos?`, 'Sí, registrar'))) return;
  enviar({ t: 'venta', b: N($('#vB').value), p: N($('#vP').value), c: $('#vC').value.trim(), pagado: $('#vPag').checked, f: $('#vF').value || hoy() }, 'Venta guardada');
};
$('#f-prod').onsubmit = async e => {
  e.preventDefault();
  const bu = N($('#pBu').value);
  if (bu <= 0) return falta('Escribe cuántos bultos usaste');
  const i = inv(editId), falt = [], latas = bu * N(cfg.latasBulto);
  if (bu > i.cem) falt.push(`• Cemento: tienes ${fd(i.cem)} y usarás ${fd(bu)} bultos`);
  if (latas > i.are) falt.push(`• Arena: tienes ${fn(i.are)} y usarás ${fn(latas)} latas`);
  if (falt.length && !(await confirmar('Faltan materiales', `Según tus registros no alcanza:<br>${falt.join('<br>')}<br>¿Guardar la producción de todos modos?`, 'Sí, guardar'))) return;
  enviar({ t: 'prod', bu: N($('#pBu').value), bl: N($('#pBl').value), ma: N($('#pMa').value), mo: N($('#pMo').value), f: $('#pF').value || hoy() }, 'Producción guardada');
};
$('#f-compra').onsubmit = e => { e.preventDefault(); if (N($('#kQ').value) <= 0) return falta('Escribe la cantidad comprada'); const ar = $('#kT').value === 'arena'; enviar({ t: 'compra', k: $('#kT').value, q: N($('#kQ').value), v: N($('#kV').value), l: ar ? N($('#kL').value) : 0, f: $('#kF').value || hoy() }, 'Compra guardada'); };
$('#f-gasto').onsubmit = e => { e.preventDefault(); if (N($('#gV').value) <= 0) return falta('Escribe el valor del gasto'); enviar({ t: 'gasto', c: $('#gC').value.trim(), v: N($('#gV').value), f: $('#gF').value || hoy() }, 'Gasto guardado'); };

function fillCfg() {
  $$('[data-c]').forEach(i => { if (document.activeElement !== i) setN(i, cfg[i.dataset.c]); });
  if (document.activeElement !== $('#cPre')) setN($('#cPre'), cfg.precio);
  if (!$('#vB').value && document.activeElement !== $('#vP')) setN($('#vP'), cfg.precio);
}
$('#f-cfg').onsubmit = async e => {
  e.preventDefault();
  await congelarCostos(true); // antes de cambiar precios, fija el costo de las ventas anteriores
  const c = { ...cfg }; $$('[data-c]').forEach(i => (c[i.dataset.c] = N(i.value)));
  await guardarRegistro({ id: cfgId(), tipo: 'config', fecha: null, datos: c });
  await recargar();
  toast('Precios guardados');
};
$('#cPre').oninput = calc; $('#cMes').oninput = calc;

// ---------- navegación y acciones ----------
function irA(v) {
  $('#app').dataset.view = v; $('#vTitulo').textContent = TITULO[v];
  $$('#tabs [data-v]').forEach(x => x.setAttribute('aria-current', x.dataset.v === v));
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  window.scrollTo(0, 0);
}
function elegirForm(f) {
  $$('#seg button').forEach(x => x.setAttribute('aria-pressed', x.dataset.f === f));
  ['venta', 'prod', 'compra', 'gasto'].forEach(k => ($(`#f-${k}`).hidden = k !== f));
  $('#regCard').dataset.f = f;
  $('#dRegT').textContent = { venta: 'Nueva venta', prod: 'Nueva producción', compra: 'Nueva compra', gasto: 'Nuevo gasto' }[f];
}
function abrirReg(f = 'venta', x = null) {
  editId = x ? x.id : null;
  resetF(); elegirForm(f);
  $('#seg').hidden = !!x;
  if (x) { llenar(x); $('#dRegT').textContent = { venta: 'Editar venta', prod: 'Editar producción', compra: 'Editar compra', gasto: 'Editar gasto' }[f]; }
  $$('#dReg form .btn.pri').forEach(b => { b.dataset.txt ??= b.textContent; b.textContent = x ? 'Guardar cambios' : b.dataset.txt; });
  $('#dReg').showModal();
}
$('#dReg').addEventListener('close', () => { editId = null; $('#seg').hidden = false; });

$('#tabs').onclick = e => { const b = e.target.closest('[data-v]'); if (b) irA(b.dataset.v); };
$('#bNuevo').onclick = () => abrirReg('venta');
$('#v-inicio').addEventListener('click', e => { const b = e.target.closest('.quick [data-go]'); if (b) abrirReg(b.dataset.go); });
$('#seg').onclick = e => { const b = e.target.closest('button'); if (b) elegirForm(b.dataset.f); };
$('#dReg').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('#dReg').close(); });
$('#filt').onclick = e => { const b = e.target.closest('button'); if (!b) return; filtro = b.dataset.k; $$('#filt button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderHist(); };
$('#mPrev').onclick = () => { mes = addM(mes, -1); render(); };
$('#mNext').onclick = () => { mes = addM(mes, 1); render(); };
$('#chip').onclick = () => sincronizar();
$('#bSync').onclick = () => sincronizar();
$('#bSalir').onclick = async () => {
  const p = estado.pendientes;
  const ok = await confirmar('Cerrar sesión', p ? `Tienes <b>${fn(p)}</b> cambio(s) sin subir. Quedan guardados en el teléfono y se suben cuando vuelvas a entrar con internet.` : '¿Quieres cerrar la sesión en este teléfono?', 'Cerrar sesión', true);
  if (ok) { await salir(); mostrarLogin(); }
};

document.addEventListener('click', async e => {
  const p = e.target.closest('[data-pay]');
  if (p) { e.stopPropagation(); await pagar(p.dataset.pay); return; }
  const li = e.target.closest('li[data-id]');
  if (li) await verMov(li.dataset.id);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('li[data-id]')) verMov(e.target.dataset.id); });

// ---------- login ----------
function netTxt() { $('#lNet').textContent = navigator.onLine ? '' : 'Sin internet: puedes entrar si ya iniciaste sesión antes en este teléfono.'; }
function mostrarLogin() { $('#app').hidden = true; $('#login').hidden = false; $('#lCla').value = ''; $('#lErr').textContent = ''; netTxt(); icons(); }
async function mostrarApp() { $('#login').hidden = true; $('#app').hidden = false; irA('inicio'); resetF(); await recargar(); sincronizar(); }
$('#verCla').onclick = () => { const i = $('#lCla'); const v = i.type === 'password'; i.type = v ? 'text' : 'password'; $('#verCla').innerHTML = I(v ? 'eye-off' : 'eye'); icons(); };
$('#fLogin').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#lBtn'); btn.disabled = true; btn.textContent = 'Entrando…'; $('#lErr').textContent = '';
  try { await entrar($('#lUsu').value, $('#lCla').value); await mostrarApp(); }
  catch (er) { $('#lErr').textContent = er.message; }
  finally { btn.disabled = false; btn.textContent = 'Entrar'; }
};
window.addEventListener('online', netTxt); window.addEventListener('offline', () => { netTxt(); renderSync(); });

alCambiar(async (terminó, bajóDatos) => { if (bajóDatos || terminó) await recargar(); else renderSync(); });
iniciarSincronizacionAutomatica();
setInterval(() => { if (!$('#app').hidden) renderSync(); }, 30000);

// botón "Atrás" de Android: cierra el modal abierto, vuelve a Inicio o sale
try {
  CapApp.addListener('backButton', () => {
    const abierto = [$('#dGen'), $('#dReg')].find(d => d.open);
    if (abierto) abierto.close();
    else if (!$('#app').hidden && $('#app').dataset.view !== 'inicio') irA('inicio');
    else CapApp.exitApp();
  });
} catch { /* en el navegador no existe */ }

icons();
(async () => {
  if (await restaurarSesion()) await mostrarApp(); else mostrarLogin();
})();
