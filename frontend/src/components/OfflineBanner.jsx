import { useState, useEffect, useCallback } from 'react';
import { WifiOff, RefreshCw, CheckCircle } from 'lucide-react';
import { getOfflineAccount, getQueueCount, getRejected, removeFromQueue } from '../utils/offlineQueue';
import { syncOfflineQueue, initOfflineSync } from '../utils/offlineSync';

let syncInitialized = false;

// « production · 10L-XC5SS · 2026-12-27 — valeurs invalides »
const describe = ({ url, data, rejected }) => [
  url.split('/')[1], data?.peg_id || data?.title || data?.equipment_id || data?.material, data?.date || data?.report_date || data?.reported_date,
].filter(Boolean).join(' · ') + ` — ${rejected}`;

export default function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [justSynced, setJustSynced] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [rejected, setRejected] = useState([]);

  const refreshCount = useCallback(() => {
    getQueueCount().then(setPending).catch(() => {});
    getRejected(getOfflineAccount()).then(setRejected).catch(() => {});
  }, []);

  const dismissRejected = async () => {
    for (const entry of rejected) await removeFromQueue(entry.id);
    refreshCount();
  };

  useEffect(() => {
    if (!syncInitialized) {
      initOfflineSync();
      syncInitialized = true;
    }
    refreshCount();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleQueued = () => refreshCount();
    let successTimeout;
    const handleSynced = ({ detail }) => {
      refreshCount();
      clearTimeout(successTimeout);
      setJustSynced(detail.failed === 0);
      if (detail.failed === 0) {
        successTimeout = setTimeout(() => setJustSynced(false), 4000);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('minetrack:offline-queued', handleQueued);
    window.addEventListener('minetrack:offline-synced', handleSynced);
    const poll = setInterval(refreshCount, 5000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('minetrack:offline-queued', handleQueued);
      window.removeEventListener('minetrack:offline-synced', handleSynced);
      clearInterval(poll);
      clearTimeout(successTimeout);
    };
  }, [refreshCount]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await syncOfflineQueue();
      refreshCount();
    } finally {
      setSyncing(false);
    }
  };

  const showSuccess = justSynced && pending === 0;
  if (rejected.length > 0 && isOnline && pending === 0) {
    return (
      <div role="alert" style={{
        position: 'sticky', top: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: '0.6rem', padding: '0.5rem 1rem', fontSize: '0.8rem', fontWeight: 600,
        background: 'color-mix(in srgb, var(--color-ruby) 15%, var(--color-rock-2))', borderBottom: '1px solid rgba(239,68,68,0.4)', color: 'var(--color-err-text)',
      }}>
        <div>
          {rejected.length} saisie(s) hors ligne refusée(s) par le serveur, à ressaisir :
          <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.1rem', fontWeight: 400, overflowWrap: 'anywhere' }}>
            {rejected.map((entry) => <li key={entry.id}>{describe(entry)}</li>)}
          </ul>
        </div>
        <button onClick={dismissRejected} style={{ background: 'rgba(17,18,20,0.15)', border: 'none', borderRadius: '4px', padding: '0.15rem 0.6rem', color: 'inherit', cursor: 'pointer', fontWeight: 700, fontSize: '0.75rem' }}>
          OK
        </button>
      </div>
    );
  }
  if (isOnline && pending === 0 && !justSynced) return null;

  return (
    <div style={{
      position: 'sticky', top: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center',
      gap: '0.6rem', padding: '0.5rem 1rem', fontSize: '0.8rem', fontWeight: 600,
      background: `color-mix(in srgb, var(${!isOnline ? '--color-ruby' : showSuccess ? '--color-emerald' : '--color-gold'}) 15%, var(--color-rock-2))`,
      borderBottom: `1px solid ${!isOnline ? 'rgba(239,68,68,0.4)' : showSuccess ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.4)'}`,
      color: !isOnline ? 'var(--color-err-text)' : showSuccess ? 'var(--color-ok-text)' : 'var(--color-white)',
    }}>
      {!isOnline ? (
        <>
          <WifiOff size={14} />
          <span>Hors ligne — {pending > 0 ? `${pending} donnée(s) en attente de synchronisation` : 'les nouvelles saisies seront synchronisées au retour du réseau'}</span>
        </>
      ) : showSuccess ? (
        <>
          <CheckCircle size={14} />
          <span>Synchronisation terminée</span>
        </>
      ) : (
        <>
          <RefreshCw size={14} className={syncing ? 'spin' : ''} />
          <span>{pending} donnée(s) en attente de synchronisation</span>
          <button onClick={handleManualSync} disabled={syncing} style={{ marginLeft: '0.5rem', background: 'rgba(17,18,20,0.15)', border: 'none', borderRadius: '4px', padding: '0.15rem 0.6rem', color: 'inherit', cursor: 'pointer', fontWeight: 700, fontSize: '0.75rem' }}>
            {syncing ? '...' : 'Synchroniser'}
          </button>
        </>
      )}
    </div>
  );
}
