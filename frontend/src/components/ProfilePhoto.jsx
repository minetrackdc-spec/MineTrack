import { useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import './ProfilePhoto.css';

export function ProfileAvatar({ user, size = 36 }) {
  return (
    <span className="profile-avatar" style={{ width: size, height: size }} aria-hidden="true">
      {user?.profile_photo
        ? <img src={user.profile_photo} alt="" />
        : (user?.name || user?.email || 'M').slice(0, 1).toUpperCase()}
    </span>
  );
}

async function prepareAvatar(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(side, 384);
    canvas.getContext('2d', { alpha: false }).drawImage(
      image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side,
      0, 0, canvas.width, canvas.height,
    );
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ProfilePhotoEditor() {
  const { user, updateProfilePhoto } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  async function save(file) {
    setBusy(true);
    try {
      await updateProfilePhoto(file ? await prepareAvatar(file) : null);
      toast(t('profilePhoto.saved'), 'success');
    } catch {
      toast(t('profilePhoto.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="profile-photo-controls" aria-busy={busy}>
      <label className="btn btn-soft-orange profile-photo-picker">
        <Camera size={15} aria-hidden="true" />
        {t('profilePhoto.choose')}
        <input type="file" accept="image/*" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) save(file);
        }} />
      </label>
      {user?.profile_photo && (
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => save(null)}>
          <Trash2 size={15} aria-hidden="true" /> {t('profilePhoto.remove')}
        </button>
      )}
    </div>
  );
}
