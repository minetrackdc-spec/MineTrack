import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api';

let requesting = false;

function requestIdentity(bridge, nonce) {
  return new Promise((resolve, reject) => {
    const finish = (result) => {
      clearTimeout(timer);
      window.removeEventListener('minetrack:apple-auth', receive);
      const token = typeof result === 'string' ? result : result?.token;
      if (typeof token === 'string') resolve(token);
      else reject(Object.assign(new Error('Apple authorization did not complete'), {
        nativeStatus: result?.error,
        appleCode: /^\d{4}$/.test(result?.code) ? result.code : null,
      }));
    };
    const receive = event => finish(event.detail);
    const timer = setTimeout(() => finish({ error: 'timeout' }), 180_000);
    window.addEventListener('minetrack:apple-auth', receive, { once: true });
    try { bridge.postMessage(nonce); } catch { finish({ error: 'unavailable' }); }
  });
}

export default function AppleAccountButton({ link = false, className }) {
  const bridge = window.webkit?.messageHandlers?.minetrackApple;
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  if (!bridge) return null;

  async function authorize() {
    if (requesting) return;
    requesting = true;
    setBusy(true);
    setStatus(null);
    try {
      const path = `/auth/apple/${link ? 'link' : 'login'}`;
      const { data } = await api.get(`${path}/challenge`);
      const token = await requestIdentity(bridge, data.nonce);
      await api.post(path, { token });
      if (link) setStatus({ key: 'linked' });
      else window.location.assign('/');
    } catch (error) {
      if (!link && error.response?.status === 403) setStatus({ key: 'needsLink' });
      else if (error.nativeStatus === 'cancelled') setStatus(null);
      else if (error.nativeStatus === 'unavailable') setStatus({ key: 'unavailable' });
      else if (error.nativeStatus === 'timeout') setStatus({ key: 'timeout' });
      else if (error.appleCode) setStatus({ key: 'nativeFailed', code: error.appleCode });
      else setStatus({ key: 'failed' });
    } finally {
      setBusy(false);
      requesting = false;
    }
  }

  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={authorize}>
        {t(link ? 'appleAuth.link' : 'appleAuth.button')}
      </button>
      {status && <p role={status.key === 'linked' ? 'status' : 'alert'}>
        {t(`appleAuth.${status.key}`, { code: status.code })}
      </p>}
    </>
  );
}
