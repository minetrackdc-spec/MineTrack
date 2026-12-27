import api from '../api';
import { getOfflineAccount, getQueue, markRejected, removeFromQueue } from './offlineQueue';

let syncing = false;
const PERMANENT_REJECTIONS = new Set([400, 403, 404, 409, 413, 422]);
const OTHER_ACCOUNT = 'La saisie appartient à un autre compte'; // 409 passager (auth_utils.py)

export async function syncOfflineQueue() {
  if (navigator.locks) {
    try {
      return await navigator.locks.request('minetrack-offline-sync', { ifAvailable: true }, (lock) =>
        lock ? replayOfflineQueue() : { synced: 0, failed: 0, rejected: 0 }
      );
    } catch {
      return { synced: 0, failed: 1, rejected: 0 };
    }
  }
  return replayOfflineQueue();
}

async function replayOfflineQueue() {
  const account = getOfflineAccount();
  if (!account || syncing || !navigator.onLine) return { synced: 0, failed: 0, rejected: 0 };
  syncing = true;
  let synced = 0;
  let failed = 0;
  let rejected = 0;
  try {
    const queue = await getQueue(account);
    for (const item of queue) {
      if (getOfflineAccount() !== account) break;
      try {
        await api.request({
          method: item.method,
          url: item.url,
          data: item.data,
          headers: { 'X-MineTrack-Account': account, ...(item.key && { 'Idempotency-Key': item.key }) },
          offlineReplay: true,
          timeout: 180000, // photos sur un réseau lent
        });
        await removeFromQueue(item.id);
        synced++;
      } catch (error) {
        // Refus définitif (données invalides, droits insuffisants, ressource absente) :
        // la rejouer toutes les 30 s ne la ferait jamais passer, on la met de côté et on le signale.
        // 401, 429, 5xx et coupure réseau : la saisie reste en file pour un prochain essai.
        const detail = error.response?.data?.detail;
        if (PERMANENT_REJECTIONS.has(error.response?.status) && detail !== OTHER_ACCOUNT) {
          await markRejected(item, typeof detail === 'string' ? detail : 'valeurs invalides');
          rejected++;
        } else {
          failed++;
        }
      }
    }
  } catch {
    failed++;
  } finally {
    syncing = false;
  }
  if (synced > 0 || rejected > 0) {
    window.dispatchEvent(new CustomEvent('minetrack:offline-synced', { detail: { synced, failed, rejected } }));
  }
  return { synced, failed, rejected };
}

export function initOfflineSync() {
  window.addEventListener('online', () => { syncOfflineQueue(); });
  // Tentative périodique (utile si l'event 'online' du navigateur est peu fiable sur le site)
  setInterval(() => {
    if (navigator.onLine) syncOfflineQueue();
  }, 30000);
  // Tentative immédiate au chargement si déjà en ligne
  if (navigator.onLine) syncOfflineQueue();
}
