// Encode and decode a room selection in the URL hash, e.g.
// #home=house&rooms=kitchen.1,bathroom.2,bedroom.3
// Photos and checkmarks are never put in the link.
import { normalizeSelection } from './checklist.js';

export function encodeSelection(selection) {
  const sel = normalizeSelection(selection);
  const rooms = Object.entries(sel.rooms).map(([id, n]) => `${id}.${n}`).join(',');
  const params = new URLSearchParams();
  params.set('home', sel.homeType);
  params.set('rooms', rooms);
  return '#' + params.toString();
}

/** Returns a normalized selection, or null if the hash has no checklist. */
export function decodeSelection(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return null;
  let params;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return null;
  }
  if (!params.has('rooms') && !params.has('home')) return null;
  const rooms = {};
  for (const part of (params.get('rooms') || '').split(',')) {
    const [id, n] = part.split('.');
    if (id) rooms[id.trim()] = Number(n ?? 1);
  }
  return normalizeSelection({ homeType: params.get('home'), rooms });
}
