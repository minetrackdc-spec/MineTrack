// Mode offline réel : file d'attente IndexedDB pour les écritures (POST/PUT/DELETE)
// effectuées sans connexion. Remplace la fausse mention "Mode hors-ligne synchronisé"
// qui existait sur la page de login sans aucune implémentation derrière.

const DB_NAME = 'minetrack_offline';
const DB_VERSION = 1;
const STORE_NAME = 'pending_requests';
let activeAccount = null;

export function setOfflineAccount(account) {
  activeAccount = account || null;
}

export function getOfflineAccount() {
  return activeAccount;
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function runRequest(mode, operation) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = operation(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || new Error('Transaction hors ligne interrompue'));
    });
  } finally {
    db.close();
  }
}

export async function enqueueRequest({ account, method, url, data, key }) {
  const entry = { account, method, url, data, key, created_at: new Date().toISOString() };
  const id = await runRequest('readwrite', (store) => store.add(entry));
  return { ...entry, id };
}

async function getEntries(account) {
  if (!account) return [];
  const entries = await runRequest('readonly', (store) => store.getAll());
  return entries.filter((entry) => entry.account === account);
}

export async function getQueue(account) {
  return (await getEntries(account)).filter((entry) => !entry.rejected);
}

// Saisies refusées par le serveur : gardées sur l'appareil jusqu'à ce que leur auteur les ait vues.
export async function getRejected(account) {
  return (await getEntries(account)).filter((entry) => entry.rejected);
}

export async function markRejected(entry, reason) {
  await runRequest('readwrite', (store) => store.put({ ...entry, rejected: reason }));
}

export async function removeFromQueue(id) {
  await runRequest('readwrite', (store) => store.delete(id));
}

export async function getQueueCount() {
  const items = await getQueue(getOfflineAccount());
  return items.length;
}
