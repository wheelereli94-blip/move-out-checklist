// Read the "date taken" from a JPEG's EXIF data. Pure: takes bytes, no
// browser APIs, so it runs under node --test. Returns a local date-time
// string like "2026-12-11T14:03:00" (EXIF has no time zone), or null.

const TAG_DATETIME = 0x0132;
const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_DATETIME_DIGITIZED = 0x9004;

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

/** Turn "2026:12:11 14:03:00" into "2026-12-11T14:03:00", or null if odd. */
export function normalizeExifDate(raw) {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(raw || '').trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  if (y < 1990 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
}

function readIfd(bytes, tiff, ifdOffset, little) {
  const u16 = (o) => (little ? bytes[o] | (bytes[o + 1] << 8) : (bytes[o] << 8) | bytes[o + 1]);
  const u32 = (o) => (little
    ? (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0
    : ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0);
  const start = tiff + ifdOffset;
  const tags = new Map();
  if (start + 2 > bytes.length) return tags;
  const count = Math.min(u16(start), 500);
  for (let i = 0; i < count; i++) {
    const e = start + 2 + i * 12;
    if (e + 12 > bytes.length) break;
    const tag = u16(e);
    const type = u16(e + 2);
    const n = u32(e + 4);
    if (tag === TAG_EXIF_IFD) {
      tags.set(tag, u32(e + 8));
    } else if (type === 2 && n > 0 && n <= 64) { // ASCII text
      const at = n <= 4 ? e + 8 : tiff + u32(e + 8);
      if (at + n > bytes.length) continue;
      let s = '';
      for (let k = 0; k < n && bytes[at + k] !== 0; k++) s += String.fromCharCode(bytes[at + k]);
      tags.set(tag, s);
    }
  }
  return tags;
}

/** Date the photo was taken, from a JPEG's first bytes (64 KB is plenty). */
export function readExifDate(input) {
  const bytes = toBytes(input);
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let o = 2;
  while (o + 4 <= bytes.length) {
    if (bytes[o] !== 0xff) return null;
    const marker = bytes[o + 1];
    if (marker === 0xda || marker === 0xd9) return null; // image data starts; no EXIF
    const len = (bytes[o + 2] << 8) | bytes[o + 3];
    if (len < 2) return null;
    const isExif = marker === 0xe1 && o + 10 <= bytes.length
      && bytes[o + 4] === 0x45 && bytes[o + 5] === 0x78 && bytes[o + 6] === 0x69 && bytes[o + 7] === 0x66
      && bytes[o + 8] === 0 && bytes[o + 9] === 0;
    if (isExif) {
      const tiff = o + 10;
      if (tiff + 8 > bytes.length) return null;
      const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
      const big = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d;
      if (!little && !big) return null;
      const u32 = (p) => (little
        ? (bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16) | (bytes[p + 3] << 24)) >>> 0
        : ((bytes[p] << 24) | (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3]) >>> 0);
      const ifd0 = readIfd(bytes, tiff, u32(tiff + 4), little);
      let exif = new Map();
      if (ifd0.has(TAG_EXIF_IFD)) exif = readIfd(bytes, tiff, ifd0.get(TAG_EXIF_IFD), little);
      return normalizeExifDate(exif.get(TAG_DATETIME_ORIGINAL))
        || normalizeExifDate(exif.get(TAG_DATETIME_DIGITIZED))
        || normalizeExifDate(ifd0.get(TAG_DATETIME));
    }
    o += 2 + len;
  }
  return null;
}
