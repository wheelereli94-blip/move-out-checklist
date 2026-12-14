// Browser-only: keep photos on this device in IndexedDB so they survive
// closing the app. If IndexedDB is missing or blocked, every call fails
// quietly and photos live in memory for this visit only.
const DB_NAME = 'move-out-checklist';
const STORE = 'photos';

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in globalThis)) { reject(new Error('no indexedDB')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('indexedDB blocked'));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

async function run(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const result = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('aborted'));
  });
}

/** True if the photo was saved on the device. */
export async function savePhoto(photo) {
  try { await run('readwrite', (s) => s.put(photo)); return true; } catch { return false; }
}

export async function deletePhoto(id) {
  try { await run('readwrite', (s) => s.delete(id)); } catch { /* ignore */ }
}

export async function loadPhotos() {
  try { return (await run('readonly', (s) => s.getAll())) || []; } catch { return []; }
}

export async function clearPhotos() {
  try { await run('readwrite', (s) => s.clear()); } catch { /* ignore */ }
}

/** Ask the browser not to clear our storage when space is low. */
export async function askPersistentStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* ignore */ }
}
