// Compression des photos de terrain : JPEG ≤ 1200 px, ≤ 400 000 caractères en base64.
// Limite identique côté serveur (models.BreakdownPhoto).
export const MAX_PHOTO_LENGTH = 400_000;

export async function preparePhoto(file) {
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
