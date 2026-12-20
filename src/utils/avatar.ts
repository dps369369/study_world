import { MAX_AVATAR_DATA_URL_LENGTH } from './publicProfile';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SOURCE_BYTES = 8 * 1024 * 1024; // 8 MB upload ceiling before resize

/**
 * Center-crops and compresses a user-selected image file into a compact
 * square WebP/JPEG data URL suitable for storing safely in Firestore.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Image is too large. Please pick a file under 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image file.'));
      el.src = objectUrl;
    });

    const size = 160;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable.');
    }

    const srcMin = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - srcMin) / 2;
    const sy = (img.naturalHeight - srcMin) / 2;
    ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, size, size);

    const qualities = [0.82, 0.7, 0.56];
    for (const q of qualities) {
      const webp = canvas.toDataURL('image/webp', q);
      if (webp.startsWith('data:image/webp;base64,') && webp.length <= MAX_AVATAR_DATA_URL_LENGTH) {
        return webp;
      }
      const jpeg = canvas.toDataURL('image/jpeg', q);
      if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= MAX_AVATAR_DATA_URL_LENGTH) {
        return jpeg;
      }
    }

    throw new Error('Image could not be compressed small enough. Try a simpler photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
