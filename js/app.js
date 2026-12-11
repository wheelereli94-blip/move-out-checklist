// UI wiring. Pure logic lives in data.js, checklist.js, share.js, gemini.js.
import { HOME_TYPES, ROOM_TYPES } from './data.js';
import {
  normalizeSelection, defaultSelection, buildRooms, applyPhotoTasks,
  cleanPhotoTasks, totals, formatMinutes,
} from './checklist.js';
import { encodeSelection, decodeSelection } from './share.js';
import { suggestTasks, DEFAULT_MODEL } from './gemini.js';
import { shrinkPhoto } from './photos.js';

const KEYS = {
  selection: 'moc.selection',
  checked: 'moc.checked',
  photoTasks: 'moc.photoTasks',
  apiKey: 'moc.geminiKey',
  model: 'moc.geminiModel',
};
const MAX_PHOTOS = 4;

const $ = (id) => document.getElementById(id);

function load(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked; the app still works for this visit */
  }
}

const state = {
  selection: defaultSelection('apartment'),
  checked: load(KEYS.checked, {}),
  photoTasks: load(KEYS.photoTasks, {}),
  photos: {}, // roomId -> [{ preview, base64 }], memory only
  depositOnly: false,
  rooms: [],
};

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

/* ---------- Setup: home type and rooms ---------- */

function renderHomeTypes() {
  const box = $('home-types');
  box.replaceChildren(...HOME_TYPES.map((h) => el('label', { class: 'chip' },
    el('input', {
      id: `home-${h.id}`, type: 'radio', name: 'home-type', value: h.id, checked: state.selection.homeType === h.id,
      onchange: () => {
        state.selection = defaultSelection(h.id);
        selectionChanged();
      },
    }),
    el('span', {}, h.label))));
}

function renderRoomPicker() {
  const box = $('rooms');
  box.replaceChildren(...ROOM_TYPES.map((r) => {
    const count = state.selection.rooms[r.id] || 0;
    if (r.max === 1) {
      return el('label', { class: 'room-row' },
        el('input', {
          id: `room-${r.id}`, type: 'checkbox', checked: count > 0,
          onchange: (e) => setRoomCount(r.id, e.target.checked ? 1 : 0),
        }),
        el('span', {}, r.label));
    }
    const id = `count-${r.id}`;
    return el('div', { class: 'room-row stepper' },
      el('label', { for: id }, r.label),
      el('div', { class: 'stepper-controls' },
        el('button', { id: `dec-${r.id}`, type: 'button', class: 'btn small', 'aria-label': `Fewer ${r.label.toLowerCase()}s`, disabled: count <= 0, onclick: () => setRoomCount(r.id, count - 1) }, '−'),
        el('input', {
          id, type: 'number', min: 0, max: r.max, value: count, inputMode: 'numeric',
          onchange: (e) => setRoomCount(r.id, Number(e.target.value)),
        }),
        el('button', { id: `inc-${r.id}`, type: 'button', class: 'btn small', 'aria-label': `More ${r.label.toLowerCase()}s`, disabled: count >= r.max, onclick: () => setRoomCount(r.id, count + 1) }, '+')));
  }));
}

function setRoomCount(roomType, n) {
  state.selection = normalizeSelection({ ...state.selection, rooms: { ...state.selection.rooms, [roomType]: n } });
  selectionChanged(roomType);
}

function selectionChanged(focusRoomType) {
  save(KEYS.selection, state.selection);
  const active = document.activeElement;
  const activeId = active && active.id;
  renderHomeTypes();
  renderRoomPicker();
  renderChecklist();
  // Keep keyboard focus near where it was after re-rendering.
  if (activeId && $(activeId) && !$(activeId).disabled) $(activeId).focus();
  else if (focusRoomType && $(`count-${focusRoomType}`)) $(`count-${focusRoomType}`).focus();
}

/* ---------- Checklist ---------- */

function renderChecklist() {
  state.rooms = applyPhotoTasks(buildRooms(state.selection), state.photoTasks);
  const box = $('checklist');
  box.replaceChildren(...state.rooms.map(renderRoom));
  updateSummary();
  const home = HOME_TYPES.find((h) => h.id === state.selection.homeType);
  $('print-home').textContent = `${home ? home.label : ''} · ${state.rooms.length - 1} rooms · about ${formatMinutes(totals(state.rooms).minutes)} total`;
}

function renderRoom(room) {
  const headingId = `h-${room.id}`;
  const t = totals([room], state.checked);
  const list = el('ul', { class: 'items' }, room.items.map((it) => renderItem(it)));
  const section = el('section', { class: 'card room', 'aria-labelledby': headingId, 'data-room': room.id },
    el('div', { class: 'room-head' },
      el('h2', { id: headingId }, room.label),
      el('span', { class: 'small room-count', id: `rc-${room.id}` }, `${t.done}/${t.items} · ${formatMinutes(t.minutesLeft)} left`)),
    list);
  if (room.type !== 'whole-home') section.append(renderPhotoBox(room));
  return section;
}

function renderItem(it) {
  const inputId = `i-${it.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const checked = Boolean(state.checked[it.id]);
  return el('li', { class: `item${checked ? ' done' : ''}${it.deposit ? ' is-deposit' : ''}`, 'data-id': it.id },
    el('input', { type: 'checkbox', id: inputId, class: 'sr-check', checked, onchange: (e) => toggleItem(it.id, e.target.checked) }),
    el('label', { for: inputId },
      el('span', { class: 'box', 'aria-hidden': 'true' }),
      el('span', { class: 'item-text' },
        it.text,
        el('span', { class: 'meta' },
          el('span', { class: 'mins' }, formatMinutes(it.minutes)),
          it.deposit ? el('span', { class: 'tag deposit' }, 'Deposit') : null,
          it.source === 'photo' ? el('span', { class: 'tag photo' }, 'From your photos') : null,
          it.source === 'photo' && it.priority ? el('span', { class: `tag prio-${it.priority}` }, `${it.priority} priority`) : null))));
}

function toggleItem(id, on) {
  if (on) state.checked[id] = true;
  else delete state.checked[id];
  save(KEYS.checked, state.checked);
  const li = document.querySelector(`li[data-id="${CSS.escape(id)}"]`);
  if (li) li.classList.toggle('done', on);
  updateSummary();
}

function updateSummary() {
  const t = totals(state.rooms, state.checked);
  $('progress-text').textContent = `${t.done} of ${t.items} done`;
  $('progress-percent').textContent = `${t.percent}%`;
  $('progress-bar').setAttribute('aria-valuenow', String(t.percent));
  $('progress-fill').style.width = `${t.percent}%`;
  $('time-text').textContent = `About ${formatMinutes(t.minutesLeft)} left of ${formatMinutes(t.minutes)} total (one person).`;
  $('deposit-text').textContent = t.depositLeft
    ? `${t.depositLeft} deposit-sensitive item${t.depositLeft === 1 ? '' : 's'} left.`
    : 'All deposit-sensitive items done.';
  for (const room of state.rooms) {
    const rt = totals([room], state.checked);
    const node = $(`rc-${room.id}`);
    if (node) node.textContent = `${rt.done}/${rt.items} · ${formatMinutes(rt.minutesLeft)} left`;
  }
}

/* ---------- Photos and AI ---------- */

function renderPhotoBox(room) {
  const photos = state.photos[room.id] || [];
  const hasTasks = Boolean(state.photoTasks[room.id]?.length);
  const fileId = `f-${room.id}`;
  const statusId = `s-${room.id}`;
  const details = el('details', { class: 'photo-box no-print', open: photos.length > 0 || undefined },
    el('summary', {}, 'Add photos for AI tips (optional)'),
    el('p', { class: 'small' }, `Add 1 to ${MAX_PHOTOS} photos of this room. AI adds tasks for the specific things it sees. Photos are not saved.`),
    el('input', {
      id: fileId, type: 'file', accept: 'image/*', multiple: true, class: 'sr-only',
      onchange: (e) => addPhotos(room, e.target.files),
    }),
    el('label', { for: fileId, class: 'btn' }, photos.length ? 'Add more photos' : 'Choose photos'),
    photos.length ? el('div', { class: 'thumbs' }, photos.map((p, i) => el('div', { class: 'thumb' },
      el('img', { src: p.preview, alt: `Photo ${i + 1} of ${room.label}` }),
      el('button', { type: 'button', class: 'btn small', 'aria-label': `Remove photo ${i + 1}`, onclick: () => removePhoto(room, i) }, '×')))) : null,
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn primary', disabled: !photos.length, onclick: (e) => runAi(room, e.currentTarget) }, 'Find extra tasks'),
      hasTasks ? el('button', { type: 'button', class: 'btn ghost', onclick: () => clearPhotoTasks(room) }, 'Remove photo tasks') : null),
    el('p', { class: 'small status', id: statusId, role: 'status', 'aria-live': 'polite' }));
  return details;
}

function replaceRoom(roomId, focusSelector) {
  const room = state.rooms.find((r) => r.id === roomId);
  const old = document.querySelector(`section[data-room="${CSS.escape(roomId)}"]`);
  if (!room || !old) return null;
  const fresh = renderRoom(room);
  old.replaceWith(fresh);
  if (focusSelector) fresh.querySelector(focusSelector)?.focus();
  return fresh;
}

async function addPhotos(room, fileList) {
  const files = Array.from(fileList || []).filter((f) => !f.type || f.type.startsWith('image/'));
  const list = state.photos[room.id] || (state.photos[room.id] = []);
  let skipped = 0;
  for (const f of files) {
    if (list.length >= MAX_PHOTOS) { skipped++; continue; }
    try {
      list.push(await shrinkPhoto(f));
    } catch {
      skipped++;
    }
  }
  const fresh = replaceRoom(room.id, 'summary');
  if (fresh && skipped) {
    fresh.querySelector('.status').textContent = `Some photos were skipped (up to ${MAX_PHOTOS} per room, images only).`;
  }
}

function removePhoto(room, index) {
  state.photos[room.id]?.splice(index, 1);
  replaceRoom(room.id, 'summary');
}

function clearPhotoTasks(room) {
  delete state.photoTasks[room.id];
  save(KEYS.photoTasks, state.photoTasks);
  renderChecklist();
}

async function runAi(room, button) {
  const status = button.closest('.photo-box').querySelector('.status');
  const apiKey = load(KEYS.apiKey, '');
  if (!apiKey) {
    status.textContent = 'Add your free Gemini key in Settings first.';
    openSettings();
    return;
  }
  button.disabled = true;
  status.textContent = 'Looking at your photos…';
  try {
    const baseRoom = buildRooms(state.selection).find((r) => r.id === room.id);
    const tasks = await suggestTasks({
      apiKey,
      model: load(KEYS.model, DEFAULT_MODEL),
      roomLabel: room.label,
      baselineTexts: baseRoom ? baseRoom.items.map((i) => i.text) : [],
      photos: (state.photos[room.id] || []).map((p) => p.base64),
    });
    const cleaned = cleanPhotoTasks(tasks);
    state.photoTasks[room.id] = cleaned;
    save(KEYS.photoTasks, state.photoTasks);
    state.rooms = applyPhotoTasks(buildRooms(state.selection), state.photoTasks);
    const fresh = replaceRoom(room.id);
    updateSummary();
    const added = state.rooms.find((r) => r.id === room.id).items.filter((i) => i.source === 'photo').length;
    const msg = added ? `Added ${added} task${added === 1 ? '' : 's'} from your photos.` : 'No extra tasks found. The list already covers what the AI saw.';
    if (fresh) {
      const s = fresh.querySelector('.status');
      s.textContent = msg;
      fresh.querySelector('.photo-box').open = true;
    }
  } catch (err) {
    status.textContent = err && err.message ? err.message : 'Something went wrong. Try again.';
    button.disabled = false;
  }
}

/* ---------- Settings ---------- */

function openSettings() {
  $('api-key').value = load(KEYS.apiKey, '');
  $('model').value = load(KEYS.model, DEFAULT_MODEL);
  $('settings-status').textContent = '';
  const dlg = $('settings');
  dlg.returnValue = '';
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
}

function wireSettings() {
  $('open-settings').addEventListener('click', openSettings);
  const dlg = $('settings');
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'save') return;
    const key = $('api-key').value.trim();
    const model = $('model').value.trim() || DEFAULT_MODEL;
    if (key) save(KEYS.apiKey, key);
    save(KEYS.model, model);
  });
  $('remove-key').addEventListener('click', () => {
    try { localStorage.removeItem(KEYS.apiKey); } catch { /* ignore */ }
    $('api-key').value = '';
    $('settings-status').textContent = 'Key removed from this browser.';
  });
}

/* ---------- Actions ---------- */

async function copyLink() {
  const url = location.origin + location.pathname + encodeSelection(state.selection);
  const status = $('copy-status');
  try {
    await navigator.clipboard.writeText(url);
    status.textContent = 'Link copied. It shares the rooms, not photos or checkmarks.';
  } catch {
    status.replaceChildren('Copy this link: ', el('input', { type: 'text', value: url, readOnly: true, class: 'copy-field', 'aria-label': 'Checklist link', onfocus: (e) => e.target.select() }));
    status.querySelector('input').focus();
  }
}

function wireActions() {
  $('print-btn').addEventListener('click', () => window.print());
  $('copy-link-btn').addEventListener('click', copyLink);
  $('clear-btn').addEventListener('click', () => {
    if (!confirm('Clear all checkmarks?')) return;
    state.checked = {};
    save(KEYS.checked, state.checked);
    renderChecklist();
  });
  $('deposit-only').addEventListener('change', (e) => {
    document.body.classList.toggle('deposit-only', e.target.checked);
  });
}

/* ---------- Start ---------- */

function init() {
  const shared = decodeSelection(location.hash);
  if (shared) {
    state.selection = shared;
    save(KEYS.selection, shared);
    $('shared-note').hidden = false;
    history.replaceState(null, '', location.pathname + location.search);
  } else {
    const saved = load(KEYS.selection, null);
    if (saved) state.selection = normalizeSelection(saved);
  }
  wireSettings();
  wireActions();
  renderHomeTypes();
  renderRoomPicker();
  renderChecklist();
}

init();
