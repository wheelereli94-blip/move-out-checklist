// Pure checklist logic: build rooms from a selection, merge photo tasks,
// count time and progress. No browser APIs, so it runs under node --test.
import { BASELINE, ROOM_TYPES, WHOLE_HOME, DEFAULT_ROOMS, HOME_TYPES } from './data.js';

const ROOM_BY_ID = Object.fromEntries(ROOM_TYPES.map((r) => [r.id, r]));
export const PRIORITIES = ['high', 'medium', 'low'];
export const MAX_PHOTO_TASKS_PER_ROOM = 15;

/** Clamp room counts to what each room type allows and drop unknown rooms. */
export function normalizeSelection(sel) {
  const homeType = HOME_TYPES.some((h) => h.id === sel?.homeType) ? sel.homeType : 'apartment';
  const rooms = {};
  for (const type of ROOM_TYPES) {
    const raw = Number(sel?.rooms?.[type.id]);
    const n = Number.isFinite(raw) ? Math.max(0, Math.min(type.max, Math.floor(raw))) : 0;
    if (n > 0) rooms[type.id] = n;
  }
  return { homeType, rooms };
}

export function defaultSelection(homeType = 'apartment') {
  return normalizeSelection({ homeType, rooms: DEFAULT_ROOMS[homeType] || DEFAULT_ROOMS.apartment });
}

/** Turn a selection into a list of room instances, each with baseline items. */
export function buildRooms(selection) {
  const sel = normalizeSelection(selection);
  const rooms = [];
  for (const type of ROOM_TYPES) {
    const count = sel.rooms[type.id] || 0;
    for (let i = 1; i <= count; i++) {
      const id = count > 1 || type.max > 1 ? `${type.id}-${i}` : type.id;
      const label = count > 1 ? `${type.label} ${i}` : type.label;
      rooms.push({
        id,
        type: type.id,
        label,
        items: BASELINE[type.id].map((it) => ({ ...it, id: `${id}:${it.id}`, source: 'base' })),
      });
    }
  }
  rooms.push({
    id: WHOLE_HOME.id,
    type: WHOLE_HOME.id,
    label: WHOLE_HOME.label,
    items: WHOLE_HOME.items.map((it) => ({ ...it, id: `${WHOLE_HOME.id}:${it.id}`, source: 'base' })),
  });
  return rooms;
}

export function normalizeText(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Small stable hash so a photo task keeps the same id (and checkmark). */
export function hashText(s) {
  let h = 5381;
  for (const ch of normalizeText(s)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** Clean up tasks returned by the AI: trim, clamp, drop junk and repeats. */
export function cleanPhotoTasks(tasks) {
  if (!Array.isArray(tasks)) return [];
  const seen = new Set();
  const out = [];
  for (const t of tasks) {
    const text = String(t?.task ?? t?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (text.length < 3) continue;
    const key = normalizeText(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const priority = PRIORITIES.includes(String(t?.priority).toLowerCase()) ? String(t.priority).toLowerCase() : 'medium';
    let minutes = Math.round(Number(t?.minutes));
    if (!Number.isFinite(minutes) || minutes < 1) minutes = 10;
    minutes = Math.min(minutes, 240);
    out.push({ text, priority, minutes, deposit: Boolean(t?.depositSensitive ?? t?.deposit) });
    if (out.length >= MAX_PHOTO_TASKS_PER_ROOM) break;
  }
  return out;
}

/**
 * Merge photo tasks into a room. Tasks that repeat a baseline item are
 * skipped. Returns a new room object; the input is not changed.
 */
export function mergePhotoTasks(room, tasks) {
  const existing = new Set(room.items.filter((i) => i.source === 'base').map((i) => normalizeText(i.text)));
  const base = room.items.filter((i) => i.source !== 'photo');
  const added = [];
  for (const t of cleanPhotoTasks(tasks)) {
    if (existing.has(normalizeText(t.text))) continue;
    added.push({ ...t, id: `${room.id}:photo-${hashText(t.text)}`, source: 'photo' });
  }
  const order = { high: 0, medium: 1, low: 2 };
  added.sort((a, b) => order[a.priority] - order[b.priority]);
  return { ...room, items: [...base, ...added] };
}

/** Apply saved photo tasks (map of roomId -> tasks) to built rooms. */
export function applyPhotoTasks(rooms, photoTasksByRoom = {}) {
  return rooms.map((r) => (photoTasksByRoom[r.id]?.length ? mergePhotoTasks(r, photoTasksByRoom[r.id]) : r));
}

/** Totals for a list of rooms given a set (or object) of checked ids. */
export function totals(rooms, checked = {}) {
  const isChecked = (id) => (checked instanceof Set ? checked.has(id) : Boolean(checked[id]));
  let items = 0, done = 0, minutes = 0, minutesLeft = 0, deposit = 0, depositLeft = 0;
  for (const r of rooms) {
    for (const it of r.items) {
      items++;
      minutes += it.minutes || 0;
      if (it.deposit) deposit++;
      if (isChecked(it.id)) done++;
      else {
        minutesLeft += it.minutes || 0;
        if (it.deposit) depositLeft++;
      }
    }
  }
  const percent = items ? Math.round((done / items) * 100) : 0;
  return { items, done, percent, minutes, minutesLeft, deposit, depositLeft };
}

export function formatMinutes(min) {
  const m = Math.max(0, Math.round(min || 0));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
