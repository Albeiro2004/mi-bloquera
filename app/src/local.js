// Almacenamiento local en el teléfono (IndexedDB). Todo funciona sin internet.
const NOMBRE = 'mibloquera', VERSION = 1;
let abierta;

function abrir() {
  return abierta ??= new Promise((ok, mal) => {
    const r = indexedDB.open(NOMBRE, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('registros')) d.createObjectStore('registros', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}

function tx(almacen, modo, fn) {
  return abrir().then(d => new Promise((ok, mal) => {
    const t = d.transaction(almacen, modo);
    const req = fn(t.objectStore(almacen));
    t.oncomplete = () => ok(req && 'result' in req ? req.result : undefined);
    t.onerror = () => mal(t.error);
    t.onabort = () => mal(t.error);
  }));
}

export const registros = {
  todos: () => tx('registros', 'readonly', s => s.getAll()),
  uno: id => tx('registros', 'readonly', s => s.get(id)),
  guardar: r => tx('registros', 'readwrite', s => { s.put(r); }),
  guardarVarios: lista => tx('registros', 'readwrite', s => { for (const r of lista) s.put(r); }),
  vaciar: () => tx('registros', 'readwrite', s => { s.clear(); }),
};

export const meta = {
  leer: k => tx('meta', 'readonly', s => s.get(k)),
  poner: (k, v) => tx('meta', 'readwrite', s => { s.put(v, k); }),
  quitar: k => tx('meta', 'readwrite', s => { s.delete(k); }),
};
