import { useId } from 'react';

const MAX_PHOTOS = 3;
const MAX_PHOTO_LENGTH = 400_000;
const galleryStyle = { display: 'flex', flexWrap: 'wrap', gap: '0.75rem' };

async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.6, 0.4, 0.25]) {
      const photo = canvas.toDataURL('image/jpeg', quality);
      if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= MAX_PHOTO_LENGTH) return photo;
    }
    throw new Error('Photo trop volumineuse');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function BreakdownPhotoGallery({ photos, onRemove }) {
  return (
    <div style={galleryStyle}>
      {photos.map((photo, index) => (
        <div key={index} style={{ display: 'grid', gap: '0.3rem', width: onRemove ? '7rem' : 'min(100%, 26rem)' }}>
          <img src={photo} alt={`Photo de la panne ${index + 1}`}
            style={{ width: '100%', aspectRatio: onRemove ? '1' : undefined, objectFit: 'cover', borderRadius: '6px' }} />
          {onRemove && <button className="mt-btn-outline" type="button" onClick={() => onRemove(index)}
            aria-label={`Retirer la photo ${index + 1}`}>Retirer</button>}
        </div>
      ))}
    </div>
  );
}

export default function BreakdownPhotos({ photos, onChange, processing, onProcessing, disabled, onError }) {
  const id = useId();
  const remaining = MAX_PHOTOS - photos.length;

  async function addPhotos(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length || processing || disabled) return;
    if (files.length > remaining) onError(`Vous pouvez joindre jusqu’à ${MAX_PHOTOS} photos.`);
    onProcessing(true);
    try {
      const results = await Promise.allSettled(files.slice(0, remaining).map(preparePhoto));
      onChange([...photos, ...results.filter(result => result.status === 'fulfilled').map(result => result.value)]);
      if (results.some(result => result.status === 'rejected')) {
        onError('Une photo n’a pas pu être ajoutée. Essayez une image JPEG ou PNG.');
      }
    } finally {
      onProcessing(false);
    }
  }

  return (
    <fieldset disabled={disabled || processing} style={{ minWidth: 0, margin: '0.75rem 0', padding: '0.75rem' }}>
      <legend>Photos de la panne ({photos.length}/{MAX_PHOTOS}, facultatif)</legend>
      <BreakdownPhotoGallery photos={photos} onRemove={index => onChange(photos.filter((_, i) => i !== index))} />
      {remaining > 0 && (
        <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.5rem' }}>
          <label htmlFor={`${id}-files`}>Choisir des photos</label>
          <input id={`${id}-files`} type="file" accept="image/*" multiple onChange={addPhotos} style={{ maxWidth: '100%' }} />
          <label htmlFor={`${id}-camera`}>Prendre une photo</label>
          <input id={`${id}-camera`} type="file" accept="image/*" capture="environment" onChange={addPhotos} style={{ maxWidth: '100%' }} />
        </div>
      )}
      {processing && <span role="status">Préparation des photos…</span>}
    </fieldset>
  );
}
