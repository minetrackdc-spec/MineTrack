import { useState } from 'react';
import { User, RefreshCw, LogOut } from 'lucide-react';
import ProfilePhotoEditor, { ProfileAvatar } from '../../components/ProfilePhoto';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getQueueCount } from '../../utils/offlineQueue';
import { syncOfflineQueue } from '../../utils/offlineSync';

const card = { background: 'var(--color-rock-2)', border: '1px solid var(--color-rock-3)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' };
const wideButton = { width: '100%', justifyContent: 'center' };

export default function GeologistProfile() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const { synced } = await syncOfflineQueue();
      const pending = await getQueueCount();
      if (pending) toast(`${pending} saisie(s) encore en attente : réseau indisponible.`, 'info');
      else toast(synced ? `${synced} saisie(s) envoyée(s).` : 'Tout est déjà synchronisé.', 'success');
    } catch {
      toast('Synchronisation impossible.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div style={{ maxWidth: '560px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <h2 style={{ margin: 0, color: 'var(--color-white)', fontWeight: 800, fontSize: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <User size={28} color="var(--color-emerald)" /> Mon profil
      </h2>

      <div style={{ ...card, textAlign: 'center' }}>
        <div style={{ marginBottom: '0.75rem' }}><ProfileAvatar user={user} size={80} /></div>
        <ProfilePhotoEditor />
        <h3 style={{ margin: '0 0 0.5rem 0', color: 'var(--color-white)' }}>{user?.name || 'Géologue'}</h3>
        <span className="mt-pill mt-pill--soft-green">Géologue</span>
        <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--color-rock-3)', textAlign: 'left', color: 'var(--color-chalk)', fontSize: '0.9rem', lineHeight: 1.8, overflowWrap: 'anywhere' }}>
          <div><strong style={{ color: 'var(--color-stone)' }}>Email :</strong> {user?.email || '—'}</div>
          <div><strong style={{ color: 'var(--color-stone)' }}>Entreprise :</strong> Reliant Congo</div>
          <div><strong style={{ color: 'var(--color-stone)' }}>Site :</strong> MPAMA North</div>
        </div>
      </div>

      <button type="button" onClick={handleSync} disabled={syncing} className="premium-button secondary" style={wideButton}>
        <RefreshCw size={18} className={syncing ? 'spin' : undefined} /> {syncing ? 'Synchronisation…' : 'Synchroniser'}
      </button>
      <button type="button" onClick={logout} className="premium-button secondary" style={{ ...wideButton, color: 'var(--color-err-text)' }}>
        <LogOut size={18} /> Déconnexion
      </button>
    </div>
  );
}
