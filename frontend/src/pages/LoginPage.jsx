import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Loader2, WifiOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import AppleAccountButton from '../components/AppleAccountButton';
import api from '../api';

function PasswordField({ id, ...props }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="login__password">
      <input {...props} id={id} type={visible ? 'text' : 'password'} />
      <button type="button" aria-controls={id}
        aria-label={t(visible ? 'login.hide_password' : 'login.show_password')}
        onClick={() => setVisible(!visible)}>
        <Icon size={19} aria-hidden="true" />
      </button>
    </div>
  );
}

// Raccourcis de rôle : ils pré-remplissent seulement l'EMAIL du compte.
// Aucun mot de passe n'est embarqué dans la page (audit : avant, n'importe
// qui pouvait se connecter en admin d'un clic sur le site public).
const ROLE_EMAILS = {
  admin: 'admin@minetrack.com',
  management: 'management@minetrack.com',
  supervisor: 'supervision@minetrack.com',
  logistique: 'logistique@minetrack.com',
  support: 'support@minetrack.com',
};

// Fonctions proposees a l'inscription (le serveur refuse « admin »).
const SIGNUP_ROLES = [
  { key: 'operator', labelKey: 'app.role_operator_signup' },
  { key: 'geologist', labelKey: 'user.role_geologist' },
  { key: 'logistique', labelKey: 'user.role_logistique' },
  { key: 'support', labelKey: 'user.role_support' },
  { key: 'supervisor', labelKey: 'user.role_supervisor' },
  { key: 'management', labelKey: 'user.role_management' },
];

// Rôles backend actuels : admin | management | supervisor | logistique | support
// (+ geologist | operator, hérités d'une itération antérieure).
const ROLES = [
  { key: 'admin', labelKey: 'login.role_admin', home: '/admin/operations' },
  { key: 'management', labelKey: 'login.role_management', home: '/management/reports' },
  { key: 'supervisor', labelKey: 'login.role_supervisor', home: '/supervisor/dashboard' },
  { key: 'logistique', labelKey: 'login.role_logistique', home: '/logistique/dashboard' },
  { key: 'support', labelKey: 'login.role_support', home: '/support/dashboard' },
];

const HOME_BY_ROLE = {
  admin: '/admin/operations',
  management: '/management/reports',
  supervisor: '/supervisor/dashboard',
  logistique: '/logistique/dashboard',
  support: '/support/dashboard',
  geologist: '/geologist/dashboard',
  operator: '/miner/dashboard',
};

const CSS = `
.login{--ore:#EE9B5F;--ore-hot:#F6C29A;--shaft:#F2F3F5;--panel:#FFFFFF;--line:#ECEDF0;--txt:#2A2C31;--muted:#8B8E95;
min-height:100vh;display:grid;grid-template-columns:1fr 1fr;background:var(--shaft);color:var(--txt);
font-family:'Inter',system-ui,sans-serif}
.login__visual{position:relative;
background:radial-gradient(90% 70% at 15% 10%,rgba(255,178,120,.55),transparent 70%),
linear-gradient(160deg,rgba(255,227,204,.88),rgba(255,241,226,.86) 40%,rgba(242,243,245,.94) 85%),url('/login-bg.png') center/cover no-repeat}
.login__visual::after{content:'';position:absolute;inset:0;pointer-events:none;
background:linear-gradient(to right,transparent 50%,var(--shaft) 99%,var(--shaft))}
.login__panel{position:relative;display:flex;align-items:center;justify-content:center;padding:4.5rem 2rem 3rem}
.login__langpos{position:absolute;top:1.25rem;right:1.25rem;z-index:2}
.login__card{width:min(28rem,100%);background:var(--panel);border-radius:24px;padding:2rem;box-shadow:0 1px 2px rgba(17,18,20,.04),0 12px 32px rgba(17,18,20,.06)}
.login__brand{display:flex;flex-direction:column;align-items:center;gap:.4rem;margin-bottom:1.5rem;text-align:center}
.login__logo{width:min(13rem,70%);height:auto}
.login__mark{display:grid;place-items:center;width:2.9rem;height:2.9rem;border-radius:10px;
background:linear-gradient(145deg,var(--ore-hot),var(--ore));color:#3F1F08}
.login__brand strong{display:block;font-size:1.15rem}
.login__brand em{display:block;font-style:normal;font-size:.7rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.login__roles{display:grid;gap:.6rem}
.login__role{display:flex;align-items:center;justify-content:center;gap:.5rem;width:100%;padding:.7rem 1rem;
border:0;border-radius:14px;
background:linear-gradient(180deg,var(--ore-hot),var(--ore));color:#3F1F08;font-size:.95rem;font-weight:600;
box-shadow:0 6px 16px rgba(238, 155, 95,.22);cursor:pointer;transition:filter .15s ease,transform .15s ease}
.login__role:hover:not(:disabled){filter:brightness(1.06);transform:translateY(-1px)}
.login__role:disabled{opacity:.7;cursor:not-allowed}
.login__role:focus-visible{outline:2px solid #fff;outline-offset:2px}
.login__hint{margin:0 0 .75rem;font-size:.85rem;color:var(--muted);text-align:center}
.login__chips{display:flex;flex-wrap:wrap;gap:.4rem;justify-content:center;margin-bottom:1.1rem}
.login__chip{border:0;border-radius:999px;padding:.45rem .85rem;background:#F4F5F7;color:var(--txt);font:inherit;font-size:.85rem;cursor:pointer}
.login__chip:hover{background:#ECEDF0}
.login__chip.is-active{background:#FFF1E6;color:#A65218;font-weight:600}
.login__tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.25rem;padding:.25rem;margin-bottom:1rem;border-radius:16px;background:#F4F5F7}
.login__tab{min-width:0;min-height:44px;border:0;border-radius:12px;padding:.45rem .4rem;background:transparent;color:var(--muted);font:inherit;font-size:.9rem;cursor:pointer;overflow-wrap:anywhere}
.login__tab.is-active{background:#fff;color:var(--txt);font-weight:600;box-shadow:0 1px 3px rgba(17,18,20,.08)}
.login__notice{margin:1rem 0 0;padding:.75rem .9rem;border-radius:12px;background:#E7F7EF;color:#047857;font-size:.85rem}
.login__form select{width:100%;padding:.75rem .9rem;border:1px solid transparent;border-radius:12px;background:#F7F8FA;color:var(--txt);font:inherit;font-size:.95rem}
.login__form{display:grid;gap:.4rem}
.login__provider{display:flex;justify-content:center;align-items:center;min-height:44px;margin-top:.85rem;
width:100%;border:1px solid var(--line);border-radius:12px;color:var(--txt);background:var(--panel);font:inherit;font-weight:600;cursor:pointer}
.login__provider:hover,.login__provider:focus-visible{color:var(--txt);border-color:var(--ore)}
.login__form label{font-size:.8rem;color:var(--muted);margin-top:.35rem}
.login__form input{width:100%;padding:.75rem .9rem;border:1px solid transparent;border-radius:12px;background:#F7F8FA;color:var(--txt);font:inherit;font-size:.95rem;outline:none}
.login__form input:focus{background:#fff;border-color:var(--ore);box-shadow:0 0 0 3px rgba(238,155,95,.2)}
.login__password{position:relative}
.login__password input{padding-inline-end:3rem}
.login__password input::-ms-reveal{display:none}
.login__password button{position:absolute;inset-block:0;inset-inline-end:0;width:44px;display:grid;place-items:center;border:0;border-radius:12px;background:transparent;color:var(--muted);cursor:pointer}
.login__password button:hover{color:var(--txt)}
.login__password button:focus-visible{outline:2px solid var(--ore);outline-offset:-2px}
.login__form .login__role{margin-top:.9rem}
.login__error{margin:1rem 0 0;font-size:.82rem;color:#DC2626;display:flex;align-items:center;gap:.4rem}
.login__spin{animation:login-spin .9s linear infinite}
@keyframes login-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.login__spin{animation:none}}
@media (max-width:900px){.login{grid-template-columns:1fr}.login__visual{min-height:9rem}
.login__visual::after{background:linear-gradient(to bottom,transparent 18%,var(--shaft) 98%,var(--shaft))}
.login__panel{display:grid;justify-items:center;align-content:start;gap:1rem;padding:.75rem 1rem 2rem}
.login__langpos{position:relative;inset:auto;width:min(28rem,100%);text-align:end}
.login__card{padding:clamp(1rem,5vw,2rem)}
.login__chips{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem}
.login__chip{min-width:0;min-height:44px;padding:.4rem .35rem;border-radius:12px;overflow-wrap:anywhere}
.login__chip:last-child:nth-child(odd){grid-column:1 / -1}}
`;

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [googleAvailable, setGoogleAvailable] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [oauthError, setOauthError] = useState(() => new URLSearchParams(window.location.search).get('oauth_error'));
  const googleBridge = window.webkit?.messageHandlers?.minetrackGoogle;

  useEffect(() => {
    let active = true;
    const agent = navigator.userAgent;
    // Google rejects sign-in embedded in the current iOS WKWebView.
    const embeddedIOS = /iPhone|iPad|iPod|Macintosh/.test(agent) && /Mobile\//.test(agent) && !/Safari\//.test(agent);
    if (!embeddedIOS || googleBridge) {
      api.get('/auth/oauth/providers').then(({ data }) => {
        if (active) setGoogleAvailable(data.google === true);
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [googleBridge]);

  useEffect(() => {
    if (!googleBridge) return;
    async function finish(event) {
      try {
        const { grant, verifier, error } = event.detail || {};
        if (!grant || !verifier) {
          setOauthError(error === 'account' ? 'account' : 'failed');
          return;
        }
        await api.post('/auth/oauth/google/native', { grant, verifier });
        window.location.assign('/');
      } catch {
        setOauthError('failed');
      } finally {
        setGoogleBusy(false);
      }
    }
    window.addEventListener('minetrack:google-auth', finish);
    return () => window.removeEventListener('minetrack:google-auth', finish);
  }, [googleBridge]);
  const { user: sessionUser, login, register } = useAuth();

  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [signup, setSignup] = useState({ name: '', email: '', role: 'operator', password: '', confirm: '' });
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const pickRole = (roleKey) => {
    setRole(roleKey);
    setEmail(ROLE_EMAILS[roleKey]);
    setError('');
    setTimeout(() => document.getElementById('login-password')?.focus(), 0);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!online) {
      setError(t('login.offline_error'));
      return;
    }
    setBusy(true);
    try {
      const user = await login({ email: email.trim(), password });
      navigate(HOME_BY_ROLE[user.role] || '/');
    } catch (err) {
      const status = err?.response?.status;
      setError(
        status === 401 ? t('login.error_invalid')
          : status === 403 ? t('app.err_pending')
            : status === 429 ? t('app.err_too_many')
              : t('login.error_server')
      );
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setNotice('');
  };

  const submitSignup = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (signup.password.length < 8) { setError(t('app.err_pw_short')); return; }
    if (signup.password !== signup.confirm) { setError(t('app.err_pw_mismatch')); return; }
    if (!online) { setError(t('login.offline_error')); return; }
    setBusy(true);
    try {
      await register({ name: signup.name.trim(), email: signup.email.trim(), role: signup.role, password: signup.password });
      setEmail(signup.email.trim());
      setSignup({ name: '', email: '', role: 'operator', password: '', confirm: '' });
      setMode('login');
      setNotice(t('app.signup_sent'));
    } catch (err) {
      setError(err?.response?.data?.detail && typeof err.response.data.detail === 'string'
        ? err.response.data.detail
        : t('login.error_server'));
    } finally {
      setBusy(false);
    }
  };

  if (sessionUser) return <Navigate to={HOME_BY_ROLE[sessionUser.role] || '/'} replace />;

  return (
    <div className="login">
      <style>{CSS}</style>

      <section className="login__visual" aria-hidden="true" />

      <section className="login__panel">
        <LanguageSwitcher className="login__langpos" />
        <div className="login__card">
          <header className="login__brand">
            <img src="/logo-full.png" alt="MineTrack" className="login__logo" width="412" height="337" />
            <em>{t('login.brand_subtitle')}</em>
          </header>

          <div className="login__tabs" role="tablist" aria-label={`${t('app.tab_login')} / ${t('app.tab_signup')}`}>
            <button type="button" role="tab" aria-selected={mode === 'login'}
              className={`login__tab${mode === 'login' ? ' is-active' : ''}`} onClick={() => switchMode('login')}>
              {t('app.tab_login')}
            </button>
            <button type="button" role="tab" aria-selected={mode === 'signup'}
              className={`login__tab${mode === 'signup' ? ' is-active' : ''}`} onClick={() => switchMode('signup')}>
              {t('app.tab_signup')}
            </button>
          </div>

          {mode === 'login' ? (
            <>
              <p className="login__hint">{t('app.hint_role')}</p>
              <nav className="login__chips" aria-label={t('login.demo_title')}>
                {ROLES.map((r) => (
                  <button key={r.key} type="button" aria-pressed={role === r.key}
                    className={`login__chip${role === r.key ? ' is-active' : ''}`}
                    onClick={() => pickRole(r.key)}>
                    {t(r.labelKey)}
                  </button>
                ))}
              </nav>

              <form className="login__form" onSubmit={submit}>
                <label htmlFor="login-email">{t('login.email')}</label>
                <input id="login-email" type="email" autoComplete="username" required value={email}
                  onChange={(e) => { setEmail(e.target.value); setRole(null); }} />
                <label htmlFor="login-password">{t('login.password')}</label>
                <PasswordField id="login-password" autoComplete="current-password" required value={password}
                  onChange={(e) => setPassword(e.target.value)} />
                <button type="submit" className="login__role" disabled={busy || !online}>
                  {busy && <Loader2 size={18} className="login__spin" />} {busy ? t('login.submitting') : t('login.submit')}
                </button>
              </form>
              {googleAvailable && (googleBridge ? (
                <button type="button" className="login__provider" disabled={googleBusy || busy || !online} onClick={() => {
                  setOauthError(null);
                  setGoogleBusy(true);
                  try { googleBridge.postMessage('login'); } catch {
                    setGoogleBusy(false);
                    setOauthError('failed');
                  }
                }}>{t('googleAuth.button')}</button>
              ) : <a className="login__provider" href="/api/auth/oauth/google">{t('googleAuth.button')}</a>)}
              <AppleAccountButton className="login__provider" />
              {oauthError && <p className="login__error" role="alert">
                {t(oauthError === 'account' ? 'googleAuth.account' : 'googleAuth.failed')}
              </p>}
            </>
          ) : (
            <form className="login__form" onSubmit={submitSignup}>
              <p className="login__hint" style={{ marginBottom: '.25rem' }}>
                {t('app.signup_hint')}
              </p>
              <label htmlFor="su-name">{t('app.full_name')}</label>
              <input id="su-name" required autoComplete="name" value={signup.name}
                onChange={(e) => setSignup({ ...signup, name: e.target.value })} />
              <label htmlFor="su-email">{t('login.email')}</label>
              <input id="su-email" type="email" required autoComplete="email" value={signup.email}
                onChange={(e) => setSignup({ ...signup, email: e.target.value })} />
              <label htmlFor="su-role">{t('app.function')}</label>
              <select id="su-role" value={signup.role} onChange={(e) => setSignup({ ...signup, role: e.target.value })}>
                {SIGNUP_ROLES.map((r) => <option key={r.key} value={r.key}>{t(r.labelKey)}</option>)}
              </select>
              <label htmlFor="su-pass">{t('app.password_min')}</label>
              <PasswordField id="su-pass" required minLength={8} autoComplete="new-password" value={signup.password}
                onChange={(e) => setSignup({ ...signup, password: e.target.value })} />
              <label htmlFor="su-confirm">{t('app.password_confirm')}</label>
              <PasswordField id="su-confirm" required minLength={8} autoComplete="new-password" value={signup.confirm}
                onChange={(e) => setSignup({ ...signup, confirm: e.target.value })} />
              <button type="submit" className="login__role" disabled={busy || !online}>
                {busy && <Loader2 size={18} className="login__spin" />} {t('app.signup_submit')}
              </button>
            </form>
          )}

          {notice && <p className="login__notice" role="status">{notice}</p>}

          {!online && (
            <p className="login__error" role="status"><WifiOff size={15} /> {t('login.offline_banner')}</p>
          )}
          {error && <p className="login__error" role="alert">{error}</p>}
          <p style={{ marginTop: '1.25rem', textAlign: 'center', fontSize: '0.8rem' }}>
            <Link to="/privacy" style={{ color: 'inherit', opacity: 0.75 }}>{t('privacy.link')}</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
