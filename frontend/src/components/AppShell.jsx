import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutGrid, LogOut, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import OfflineBanner from './OfflineBanner';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeSwitcher from './ThemeSwitcher';
import ProfilePhotoEditor, { ProfileAvatar } from './ProfilePhoto';
import IOSPushSetting from './IOSPushSetting';
import AppleAccountButton from './AppleAccountButton';
import DeleteAccountButton from './DeleteAccountButton';
import RouteContent from './RouteContent';
import MineTrackAssistant from './MineTrackAssistant';

/**
 * Coquille commune a tous les roles (maquette « Meetings ») :
 * - ordinateur (>= 1024px) : sidebar blanche ;
 * - mobile : barre en pilule en bas + panneau « Menu ».
 *
 * links : [{ to, label, icon, count?, section? }]  (section = titre de groupe)
 * dock  : jusqu'a 3 liens de la pilule
 * fab   : { label, icon, to } ou { label, icon, onClick } — optionnel
 * flushPaths : chemins dont la page gere son propre en-tete pleine largeur
 */
export default function AppShell({ roleLabel, links, dock = [], fab, flushPaths = [], children }) {
  const { logout, user } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname]);

  const isActive = (path) => location.pathname === path;
  const flush = flushPaths.includes(location.pathname);
  const pending = links.some((l) => l.count > 0);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderLinks = (onClick) => links.map(({ to, label, icon: Icon, count, section }, i) => (
    <div key={to}>
      {section && (
        <p style={{ margin: `${i === 0 ? 0 : 0.9}rem 0.75rem 0.35rem`, fontSize: '0.75rem', color: 'var(--color-stone)' }}>{section}</p>
      )}
      <Link to={to} onClick={onClick} className={`mt-side__link${isActive(to) ? ' is-active' : ''}`}>
        <Icon size={19} />
        {label}
        {count > 0 && <span className="mt-side__count">{count}</span>}
      </Link>
    </div>
  ));

  const footer = (
    <div className="mt-side__foot">
      <LanguageSwitcher variant="block" />
      <ThemeSwitcher />
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0 0.25rem' }}>
        <ProfileAvatar user={user} />
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</p>
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-stone)' }}>{roleLabel}</p>
        </div>
      </div>
      {user && <ProfilePhotoEditor />}
      {user && <IOSPushSetting key={user.sub} account={user.sub} />}
      {user && <AppleAccountButton key={`apple-${user.sub}`} link className="btn btn-secondary" />}
      <button type="button" onClick={handleLogout} className="mt-side__link" style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--color-ruby)', fontFamily: 'inherit' }}>
        <LogOut size={19} />
        {t('user.logout')}
      </button>
      {user && <DeleteAccountButton />}
      <Link to="/privacy" className="mt-side__link" style={{ fontSize: '0.78rem', color: 'var(--color-stone)' }}>
        {t('privacy.link')}
      </Link>
    </div>
  );

  const FabIcon = fab?.icon;

  return (
    <div className="mt-shell">
      <aside className="mt-side">
        <div className="mt-side__brand">
          <img src="/logo-mark.png" alt="" className="mt-side__mark" width="44" height="44" />
          <div>
            <strong>MineTrack</strong>
            <span>{roleLabel}</span>
          </div>
        </div>
        {renderLinks()}
        {footer}
      </aside>

      <main className={`mt-main${flush ? ' mt-main--flush' : ''}`}>
        <OfflineBanner />
        <RouteContent path={location.pathname}>
          {children ?? <Outlet />}
        </RouteContent>
      </main>

      <nav className="mt-dock" aria-label={t('app.main_nav')}>
        <div className="mt-dock__pill">
          {dock.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} aria-label={label} title={label} className={`mt-dock__item${isActive(to) ? ' is-active' : ''}`}>
              <Icon size={23} strokeWidth={1.8} />
            </Link>
          ))}
          {user && <MineTrackAssistant key={user.sub} role={user.role} />}
          {fab && (fab.to ? (
            <Link to={fab.to} aria-label={fab.label} title={fab.label} className="mt-dock__item mt-dock__action"><FabIcon size={23} /></Link>
          ) : (
            <button type="button" onClick={fab.onClick} aria-label={fab.label} title={fab.label} className="mt-dock__item mt-dock__action"><FabIcon size={23} /></button>
          ))}
          <button type="button" aria-label={t('app.menu')} title={t('app.menu')} className="mt-dock__item" onClick={() => setMenuOpen(true)}>
            <LayoutGrid size={23} strokeWidth={1.8} />
            {pending && <span className="mt-round__dot" />}
          </button>
        </div>
      </nav>

      {menuOpen && (
        <>
          <div className="mt-sheet-backdrop" onClick={() => setMenuOpen(false)} />
          <div className="mt-sheet" role="dialog" aria-label={t('app.menu')}>
            <div className="mt-sheet__grip" />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: 500 }}>{t('app.menu')}</h3>
              <button type="button" className="mt-round" style={{ width: 38, height: 38 }} aria-label={t('app.close')} onClick={() => setMenuOpen(false)}>
                <X size={18} />
              </button>
            </div>
            {renderLinks(() => setMenuOpen(false))}
            {footer}
          </div>
        </>
      )}
    </div>
  );
}
