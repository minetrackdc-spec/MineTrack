import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserX } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

// Suppression du compte par l'utilisateur lui-meme (exigence App Store 5.1.1(v)).
export default function DeleteAccountButton() {
  const { deleteAccount } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleDelete = async () => {
    if (busy || !window.confirm(t('account.delete_confirm'))) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      toast(t('account.deleted'), 'success');
      navigate('/login', { replace: true });
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' && detail ? detail : t('account.delete_error'));
      setBusy(false);
    }
  };

  return (
    <div>
      <button type="button" onClick={handleDelete} disabled={busy} className="mt-side__link"
        style={{ border: 0, background: 'transparent', cursor: busy ? 'wait' : 'pointer', color: 'var(--color-ruby)', fontFamily: 'inherit', width: '100%' }}>
        <UserX size={19} />
        {busy ? t('account.deleting') : t('account.delete')}
      </button>
      {error && <p role="alert" style={{ margin: '0.25rem 0.75rem 0', fontSize: '0.75rem', color: 'var(--color-ruby)' }}>{error}</p>}
    </div>
  );
}
