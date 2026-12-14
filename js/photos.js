// Browser-only: shrink a photo to about 1024px on the long side as JPEG and
// add a caption strip under it with the room and the date and time, so the
// photo works as move-out proof. The EXIF "date taken" is used when present.
import { readExifDate } from './exif.js';
import { stampLabel } from './report.js';

const MAX_SIDE = 1024;

export class PhotoDecodeError extends Error {
  constructor(file) {
    super('Could not open this photo.');
    this.maybeHeic = /hei[cf]/i.test(`${file?.type || ''} ${file?.name || ''}`);
  }
}

async function loadImage(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall back below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function exifDate(file) {
  try {
    return readExifDate(await file.slice(0, 128 * 1024).arrayBuffer());
  } catch {
    return null;
  }
}

/** Returns { dataUrl, takenAt, addedAt } or throws PhotoDecodeError. */
export async function shrinkPhoto(file, { roomLabel = '', locale } = {}) {
  const takenAt = await exifDate(file);
  const addedAt = Date.now();
  let img;
  try {
    img = await loadImage(file);
  } catch {
    throw new PhotoDecodeError(file);
  }
  const w = img.width, h = img.height;
  if (!w || !h) throw new PhotoDecodeError(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const strip = Math.max(28, Math.round(cw * 0.045));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch + strip;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, 0, 0, cw, ch);
  if (img.close) img.close();
  ctx.fillStyle = '#111';
  ctx.fillRect(0, ch, cw, strip);
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.round(strip * 0.5)}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(stampLabel({ roomLabel, takenAt, addedAt }, locale), Math.round(strip * 0.35), ch + strip / 2, cw - strip * 0.7);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.82), takenAt, addedAt };
}
