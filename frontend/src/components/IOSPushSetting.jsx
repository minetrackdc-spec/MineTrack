import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { authAPI } from '../api';
import { requestPushToken, savedPushToken, storePushToken } from '../utils/iosPush';

export default function IOSPushSetting({ account }) {
  const bridge = window.webkit?.messageHandlers?.minetrackPush;
  const [available, setAvailable] = useState(false);
  const [token, setToken] = useState(() => savedPushToken(account));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!bridge) return;
    let alive = true;
    authAPI.pushStatus().then(({ data }) => {
      if (alive) setAvailable(data.available === true);
    }).catch(() => {});
    return () => { alive = false; };
  }, [bridge]);

  async function toggle() {
    setBusy(true);
    setError(false);
    try {
      if (token) {
        await authAPI.removePushDevice(token);
        storePushToken(account, null);
        setToken(null);
      } else {
        const next = await requestPushToken(bridge);
        await authAPI.savePushDevice(next);
        storePushToken(account, next);
        setToken(next);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (!bridge || (!available && !token)) return null;
  return (
    <div>
      <button type="button" className="btn btn-secondary" aria-pressed={Boolean(token)} disabled={busy} onClick={toggle}>
        <Bell size={16} aria-hidden="true" /> Notifications iPhone
      </button>
      {error && <p role="alert">Impossible de modifier les notifications. Vérifie les réglages iOS et réessaie.</p>}
    </div>
  );
}
