const key = account => `minetrack-ios-push:${account}`;

export function savedPushToken(account) {
  try { return localStorage.getItem(key(account)); } catch { return null; }
}

export function storePushToken(account, token) {
  try {
    if (token) localStorage.setItem(key(account), token);
    else localStorage.removeItem(key(account));
  } catch { /* Device permissions and registration remain managed by iOS. */ }
}

export function requestPushToken(bridge) {
  return new Promise((resolve, reject) => {
    const finish = (token) => {
      clearTimeout(timeout);
      window.removeEventListener('minetrack:ios-push', receive);
      if (typeof token === 'string' && /^[a-f0-9]{32,256}$/.test(token)) resolve(token);
      else reject(new Error('Notifications iPhone indisponibles'));
    };
    const receive = event => finish(event.detail);
    const timeout = setTimeout(() => finish(null), 45_000);
    window.addEventListener('minetrack:ios-push', receive, { once: true });
    try { bridge.postMessage('enable'); } catch { finish(null); }
  });
}
