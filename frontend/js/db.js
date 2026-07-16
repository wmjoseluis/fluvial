const DB_NAME = 'fluvial_offline';
const DB_VERSION = 2;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('pendientes')) {
        const store = db.createObjectStore('pendientes', { keyPath: 'id', autoIncrement: true });
        store.createIndex('tabla', 'tabla', { unique: false });
        store.createIndex('sincronizado', 'sincronizado', { unique: false });
      }
      if (!db.objectStoreNames.contains('cache_pasajeros')) {
        db.createObjectStore('cache_pasajeros', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('cache_encomiendas')) {
        db.createObjectStore('cache_encomiendas', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('cache_viajes')) {
        db.createObjectStore('cache_viajes', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('cache_personas')) {
        db.createObjectStore('cache_personas', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const OfflineDB = {
  async guardarPendiente(tabla, accion, datos, localId) {
    const db = await openDB();
    const tx = db.transaction('pendientes', 'readwrite');
    tx.objectStore('pendientes').add({
      tabla,
      accion,
      datos,
      local_id: localId,
      sincronizado: 0,
      created_at: new Date().toISOString()
    });
    return new Promise(resolve => {
      tx.oncomplete = () => resolve();
    });
  },

  async getPendientes() {
    const db = await openDB();
    const tx = db.transaction('pendientes', 'readonly');
    const store = tx.objectStore('pendientes').index('sincronizado');
    const range = IDBKeyRange.only(0);
    return new Promise(resolve => {
      const result = [];
      store.openCursor(range).onsuccess = e => {
        const cursor = e.target.result;
        if (cursor) { result.push(cursor.value); cursor.continue(); }
        else resolve(result);
      };
    });
  },

  async marcarSincronizado(id, serverId) {
    const db = await openDB();
    const tx = db.transaction('pendientes', 'readwrite');
    const store = tx.objectStore('pendientes');
    const data = await new Promise(resolve => {
      store.get(id).onsuccess = e => resolve(e.target.result);
    });
    if (data) {
      data.sincronizado = 1;
      data.server_id = serverId;
      store.put(data);
    }
    return new Promise(resolve => { tx.oncomplete = () => resolve(); });
  },

  async cacheViajes(viajes) {
    const db = await openDB();
    const tx = db.transaction('cache_viajes', 'readwrite');
    const store = tx.objectStore('cache_viajes');
    store.clear();
    viajes.forEach(v => store.put(v));
  },

  async getCachedViajes() {
    const db = await openDB();
    const tx = db.transaction('cache_viajes', 'readonly');
    return new Promise(resolve => {
      const result = [];
      tx.objectStore('cache_viajes').openCursor().onsuccess = e => {
        const cursor = e.target.result;
        if (cursor) { result.push(cursor.value); cursor.continue(); }
        else resolve(result);
      };
    });
  },

  async cachePasajeros(viajeId, pasajeros) {
    const db = await openDB();
    const tx = db.transaction('cache_pasajeros', 'readwrite');
    const store = tx.objectStore('cache_pasajeros');
    pasajeros.forEach(p => store.put({ ...p, _viaje_id: viajeId }));
  },

  async getCachedPasajeros(viajeId) {
    const db = await openDB();
    const tx = db.transaction('cache_pasajeros', 'readonly');
    return new Promise(resolve => {
      const result = [];
      tx.objectStore('cache_pasajeros').openCursor().onsuccess = e => {
        const cursor = e.target.result;
        if (cursor) {
          if (cursor.value._viaje_id == viajeId) result.push(cursor.value);
          cursor.continue();
        } else resolve(result);
      };
    });
  },

  async cacheEncomiendas(viajeId, encomiendas) {
    const db = await openDB();
    const tx = db.transaction('cache_encomiendas', 'readwrite');
    const store = tx.objectStore('cache_encomiendas');
    encomiendas.forEach(e => store.put({ ...e, _viaje_id: viajeId }));
  },

  async getCachedEncomiendas(viajeId) {
    const db = await openDB();
    const tx = db.transaction('cache_encomiendas', 'readonly');
    return new Promise(resolve => {
      const result = [];
      tx.objectStore('cache_encomiendas').openCursor().onsuccess = e => {
        const cursor = e.target.result;
        if (cursor) {
          if (cursor.value._viaje_id == viajeId) result.push(cursor.value);
          cursor.continue();
        } else resolve(result);
      };
    });
  },

  async cachePersonas(personas) {
    const db = await openDB();
    const tx = db.transaction('cache_personas', 'readwrite');
    const store = tx.objectStore('cache_personas');
    store.clear();
    personas.forEach(p => store.put(p));
  },

  async getCachedPersonas() {
    const db = await openDB();
    const tx = db.transaction('cache_personas', 'readonly');
    return new Promise(resolve => {
      const result = [];
      tx.objectStore('cache_personas').openCursor().onsuccess = e => {
        const cursor = e.target.result;
        if (cursor) { result.push(cursor.value); cursor.continue(); }
        else resolve(result);
      };
    });
  },

  async limpiarCache() {
    const db = await openDB();
    ['cache_viajes', 'cache_pasajeros', 'cache_encomiendas', 'cache_personas'].forEach(name => {
      const tx = db.transaction(name, 'readwrite');
      tx.objectStore(name).clear();
    });
  }
};
