// UI wiring. Pure logic lives in data.js, checklist.js, share.js, gemini.js.
import { HOME_TYPES, ROOM_TYPES } from './data.js';
import {
  normalizeSelection, defaultSelection, buildRooms, applyPhotoTasks,
  cleanPhotoTasks, totals, formatMinutes,
} from './checklist.js';
import { encodeSelection, decodeSelection } from './share.js';
import { suggestTasks, DEFAULT_MODEL } from './gemini.js';
import { shrinkPhoto, PhotoDecodeError } from './photos.js';
import {
  buildReportText, buildReportHtml, reportFileName, photoFileName, dataUrlToBytes,
  chooseShareMethod, stampLabel, APP_URL,
} from './report.js';
import { savePhoto, deletePhoto, loadPhotos, clearPhotos, askPersistentStorage } from './store.js';
import { reportMailto } from './report-link.js';
import { by5FindProLink, by5SignupLink } from './by5-link.js';
import { CONFIG } from './config.js';
import { applyBy5Cta } from './cta.js';
import { track, trackResult, trackShare, countBucket } from './track.js';
import { errorCategory } from './errors.js';
import { referralUrl } from './referral.js';
import { setupEmbed, postEmbedResult } from './embed.js';
import { keyOrFreeTries } from './freetries.js';
import { setupExtras, sendToWebhook, trackKeySaved } from './extras.js';

const KEYS = {
  selection: 'moc.selection',
  checked: 'moc.checked',
  photoTasks: 'moc.photoTasks',
  apiKey: 'moc.geminiKey',
  model: 'moc.geminiModel',
  installDismissed: 'moc.installDismissed',
  by5Hidden: 'moc.by5Hidden',
};
const MAX_PHOTOS = 8; // per room, kept on this device
const MAX_AI_PHOTOS = 4; // the first ones are sent when you ask for AI tips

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
  photos: {}, // roomId -> [{ id, roomId, dataUrl, takenAt, addedAt }], saved in IndexedDB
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
  $('print-home').textContent = `${home ? home.label : ''}, ${state.rooms.length - 1} rooms, about ${formatMinutes(totals(state.rooms).minutes)} total`;
}

function renderRoom(room) {
  const headingId = `h-${room.id}`;
  const t = totals([room], state.checked);
  const list = el('ul', { class: 'items' }, room.items.map((it) => renderItem(it)));
  const section = el('section', { class: 'card room', 'aria-labelledby': headingId, 'data-room': room.id },
    el('div', { class: 'room-head' },
      el('h2', { id: headingId }, room.label),
      el('span', { class: 'small room-count', id: `rc-${room.id}` }, `${t.done}/${t.items}, ${formatMinutes(t.minutesLeft)} left`)),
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
    if (node) node.textContent = `${rt.done}/${rt.items}, ${formatMinutes(rt.minutesLeft)} left`;
  }
  updateReportCard();
}

/* ---------- Photos and AI ---------- */

function renderPhotoBox(room) {
  const photos = state.photos[room.id] || [];
  const hasTasks = Boolean(state.photoTasks[room.id]?.length);
  const fileId = `f-${room.id}`;
  const camId = `c-${room.id}`;
  const statusId = `s-${room.id}`;
  const full = photos.length >= MAX_PHOTOS;
  const details = el('details', { class: 'photo-box no-print', open: photos.length > 0 || undefined },
    el('summary', {}, photos.length ? `Photos (${photos.length})` : 'Add photos: proof and AI tips (optional)'),
    el('p', { class: 'small' }, `Add up to ${MAX_PHOTOS} photos. Each gets the room and date stamped on it for your records and is saved on this device. For AI tips, the first ${MAX_AI_PHOTOS} are sent to Google.`),
    el('input', {
      id: fileId, type: 'file', accept: 'image/*', multiple: true, class: 'sr-only', disabled: full,
      onchange: (e) => { addPhotos(room, e.target.files); e.target.value = ''; },
    }),
    el('input', {
      id: camId, type: 'file', accept: 'image/*', capture: 'environment', class: 'sr-only', disabled: full,
      onchange: (e) => { addPhotos(room, e.target.files); e.target.value = ''; },
    }),
    el('div', { class: 'actions' },
      el('label', { for: camId, class: `btn${full ? ' is-disabled' : ''}` }, 'Take a photo'),
      el('label', { for: fileId, class: `btn${full ? ' is-disabled' : ''}` }, photos.length ? 'Add more photos' : 'Choose photos')),
    photos.length ? el('div', { class: 'thumbs' }, photos.map((p, i) => el('figure', { class: 'thumb' },
      el('img', { src: p.dataUrl, alt: `Photo ${i + 1} of ${room.label}` }),
      el('figcaption', { class: 'small' }, stampLabel({ takenAt: p.takenAt, addedAt: p.addedAt })),
      el('button', { type: 'button', class: 'btn small ghost', 'aria-label': `Remove photo ${i + 1} of ${room.label}`, onclick: () => removePhoto(room, i) }, 'Remove')))) : null,
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn primary', disabled: !photos.length, onclick: (e) => runAi(room, e.currentTarget) }, 'Find extra tasks'),
      hasTasks ? el('button', { type: 'button', class: 'btn ghost', onclick: () => clearPhotoTasks(room) }, 'Remove photo tasks') : null),
    // Play AI content policy: let people flag the AI's suggested tasks. The email lists only those
    // task lines (capped, editable before sending), never the photos or the key.
    hasTasks ? el('p', { class: 'report-row small' }, el('a', { class: 'report-link', href: reportMailto('Move-Out Clean Checklist', photoTaskText(room)) }, 'Report this result')) : null,
    el('p', { class: 'small status', id: statusId, role: 'status', 'aria-live': 'polite' }));
  return details;
}

function photoTaskText(room) {
  const tasks = state.photoTasks[room.id] || [];
  return `AI tasks for ${room.label}:\n${tasks.map((t) => `- ${t.text}`).join('\n')}`;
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

function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function addPhotos(room, fileList) {
  const files = Array.from(fileList || []);
  const list = state.photos[room.id] || (state.photos[room.id] = []);
  let overLimit = 0, notImage = 0, failed = 0, heic = false, notSaved = false;
  const box = document.querySelector(`section[data-room="${CSS.escape(room.id)}"] .status`);
  if (box && files.length) box.textContent = 'Adding photos…';
  for (const f of files) {
    if (f.type && !f.type.startsWith('image/')) { notImage++; continue; }
    if (list.length >= MAX_PHOTOS) { overLimit++; continue; }
    try {
      const shot = await shrinkPhoto(f, { roomLabel: room.label });
      const photo = { id: newId(), roomId: room.id, ...shot };
      list.push(photo);
      if (!(await savePhoto(photo))) notSaved = true;
    } catch (err) {
      failed++;
      if (err instanceof PhotoDecodeError && err.maybeHeic) heic = true;
    }
  }
  if (list.length) askPersistentStorage();
  const fresh = replaceRoom(room.id, 'summary');
  const msgs = [];
  if (failed) {
    msgs.push(heic
      ? `${failed === 1 ? 'A photo' : `${failed} photos`} could not be opened. This browser can't read iPhone HEIC photos. Please use a JPG or a screenshot of the photo instead.`
      : `${failed === 1 ? 'A photo' : `${failed} photos`} could not be opened. Please try a JPG or a screenshot of the photo instead.`);
  }
  if (overLimit) msgs.push(`Up to ${MAX_PHOTOS} photos per room, so ${overLimit} ${overLimit === 1 ? 'was' : 'were'} left out.`);
  if (notImage) msgs.push(`${notImage} file${notImage === 1 ? ' was not a photo' : 's were not photos'}.`);
  if (notSaved) msgs.push('Photos could not be saved on this device (storage may be full or private browsing is on). They will stay until you close this page.');
  if (fresh) fresh.querySelector('.status').textContent = msgs.join(' ');
  updateReportCard();
}

function removePhoto(room, index) {
  const [gone] = state.photos[room.id]?.splice(index, 1) || [];
  if (gone) deletePhoto(gone.id);
  replaceRoom(room.id, 'summary');
  updateReportCard();
}

function clearPhotoTasks(room) {
  delete state.photoTasks[room.id];
  save(KEYS.photoTasks, state.photoTasks);
  renderChecklist();
}

async function runAi(room, button) {
  const status = button.closest('.photo-box').querySelector('.status');
  const apiKey = keyOrFreeTries(load(KEYS.apiKey, ''));
  if (!apiKey) {
    status.textContent = 'Add your free Gemini key in Settings first.';
    openSettings();
    return;
  }
  if (navigator.onLine === false) {
    status.textContent = "You're offline. The checklist still works, but AI tips need an internet connection.";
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
      photos: (state.photos[room.id] || []).slice(0, MAX_AI_PHOTOS).map((p) => p.dataUrl.split(',')[1]),
    });
    const cleaned = cleanPhotoTasks(tasks);
    state.photoTasks[room.id] = cleaned;
    save(KEYS.photoTasks, state.photoTasks);
    state.rooms = applyPhotoTasks(buildRooms(state.selection), state.photoTasks);
    const fresh = replaceRoom(room.id);
    updateSummary();
    const addedItems = state.rooms.find((r) => r.id === room.id).items.filter((i) => i.source === 'photo');
    const added = addedItems.length;
    // Stats get a count only. The webhook gets the room name and the tasks the AI added, never photos.
    trackResult({ kind: 'ai_tips', room_type: room.type, count: countBucket(added) });
    sendToWebhook({ type: 'ai_tips', room: room.label, room_type: room.type, tasks: addedItems.map((i) => i.text) });
    postEmbedResult({ kind: 'ai_tips', count: Math.min(added, 100) });
    const msg = added ? `Added ${added} task${added === 1 ? '' : 's'} from your photos.` : 'No extra tasks found. The list already covers what the AI saw.';
    if (fresh) {
      const s = fresh.querySelector('.status');
      s.textContent = msg;
      fresh.querySelector('.photo-box').open = true;
    }
  } catch (err) {
    track('result_failed', { kind: 'ai_tips', error: errorCategory(err) });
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
    if (key) trackKeySaved();
  });
  $('remove-key').addEventListener('click', () => {
    try { localStorage.removeItem(KEYS.apiKey); } catch { /* ignore */ }
    $('api-key').value = '';
    $('settings-status').textContent = 'Key removed from this browser.';
  });
}

/* ---------- Report and sharing ---------- */

function homeLabel() {
  const home = HOME_TYPES.find((h) => h.id === state.selection.homeType);
  return home ? home.label : '';
}

/** Photos for the rooms currently on the checklist, keyed by room id. */
function currentPhotos() {
  const out = {};
  for (const r of state.rooms) if (state.photos[r.id]?.length) out[r.id] = state.photos[r.id];
  return out;
}

function photoCount() {
  return Object.values(currentPhotos()).reduce((n, list) => n + list.length, 0);
}

function updateReportCard() {
  const n = photoCount();
  const t = totals(state.rooms, state.checked);
  $('report-text').textContent = `${t.done} of ${t.items} tasks done, ${n} photo${n === 1 ? '' : 's'}`;
  $('share-photos-btn').disabled = n === 0;
}

function makeFile(parts, name, type) {
  try {
    return new File(parts, name, { type });
  } catch {
    return null; // very old browsers
  }
}

function saveFiles(files) {
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = el('a', { href: url, download: f.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

function copyText(text) {
  try {
    return navigator.clipboard.writeText(text).then(() => true, () => false);
  } catch {
    return Promise.resolve(false);
  }
}

/**
 * Open the share sheet. This must run straight from the click (no await
 * before navigator.share), or iPhone Safari blocks it. Everything shared is
 * built synchronously from data already in memory.
 */
function shareOrSave({ title, text, files, status, savedMsg, what = 'report' }) {
  const say = (msg) => { status.textContent = msg; };
  const hasShare = typeof navigator.share === 'function';
  let canShareFiles = false;
  try {
    canShareFiles = files.length > 0 && typeof navigator.canShare === 'function' && navigator.canShare({ files });
  } catch {
    canShareFiles = false;
  }
  const fallback = () => {
    if (files.length) saveFiles(files);
    if (files.length) trackShare('downloaded', { what });
    copyText(text).then((ok) => {
      say(`${savedMsg}${ok ? ' The summary was also copied, so you can paste it into a message.' : ''}`);
      if (ok && !files.length) trackShare('copied', { what });
    });
  };
  const method = chooseShareMethod({ hasShare, canShareFiles });
  if (method === 'download') { fallback(); return; }
  const data = method === 'files' ? { title, files } : { title, text };
  navigator.share(data).then(
    () => { say(method === 'files' ? 'Shared.' : 'Shared the summary. To send the photos too, use "Save report file".'); trackShare('shared', { what }); },
    (err) => { if (err?.name !== 'AbortError') fallback(); },
  );
}

/* ---------- BY5 note after the report (can be hidden for good) ---------- */

function showBy5Cta() {
  if (!load(KEYS.by5Hidden, false)) $('by5-cta').hidden = false;
}

function hideBy5Cta() {
  save(KEYS.by5Hidden, true);
  $('by5-cta').hidden = true;
}

// A report counts as a result. Stats get coarse numbers; the webhook gets each room's done count
// and the percent done, never photos.
function reportMade(action) {
  const t = totals(state.rooms, state.checked);
  trackResult({ kind: 'report', action, rooms: countBucket(state.rooms.length), percent: Math.min(Math.max(Math.round(t.percent / 10) * 10, 0), 100), photos: countBucket(photoCount()) });
  if (photoCount()) track('feature_used', { feature: 'photo_report', count: countBucket(photoCount()) });
  sendToWebhook({
    type: 'report',
    action,
    home: homeLabel(),
    percent_done: t.percent,
    done: t.done,
    items: t.items,
    rooms: state.rooms.map((r) => { const rt = totals([r], state.checked); return { room: r.label, done: rt.done, items: rt.items }; }),
    photo_count: photoCount(),
  });
  postEmbedResult({ kind: 'report', percent: Math.min(Math.max(t.percent, 0), 100), rooms: Math.min(state.rooms.length, 100) });
}

function shareReport() {
  showBy5Cta();
  reportMade('share');
  const now = new Date();
  const input = { rooms: state.rooms, checked: state.checked, photosByRoom: currentPhotos(), homeLabel: homeLabel(), now };
  const text = buildReportText({ ...input, photoCount: photoCount() });
  const file = makeFile([buildReportHtml(input)], reportFileName(now), 'text/html');
  shareOrSave({
    title: 'Move-out cleaning report',
    text,
    files: file ? [file] : [],
    status: $('report-status'),
    savedMsg: 'Report saved as a file. Open it to view or print it, or attach it to an email.',
  });
}

function saveReport() {
  showBy5Cta();
  const now = new Date();
  const input = { rooms: state.rooms, checked: state.checked, photosByRoom: currentPhotos(), homeLabel: homeLabel(), now };
  const file = makeFile([buildReportHtml(input)], reportFileName(now), 'text/html');
  if (!file) { $('report-status').textContent = 'This browser cannot save files. Try "Print checklist" instead.'; return; }
  saveFiles([file]);
  $('report-status').textContent = 'Report saved. Open the file to view or print it.';
  reportMade('save');
  trackShare('downloaded', { what: 'report' });
}

function sharePhotos() {
  const files = [];
  for (const [roomId, list] of Object.entries(currentPhotos())) {
    list.forEach((p, i) => {
      const bytes = dataUrlToBytes(p.dataUrl);
      const f = bytes && makeFile([bytes], photoFileName(roomId, i, p.takenAt, p.addedAt), 'image/jpeg');
      if (f) files.push(f);
    });
  }
  if (!files.length) { $('report-status').textContent = 'Add photos in a room first.'; return; }
  shareOrSave({
    title: 'Move-out photos',
    text: `Move-out photos (${files.length}), date-stamped. Made with the free Move-Out Clean Checklist: ${referralUrl(APP_URL, CONFIG.app)}`,
    files,
    status: $('report-status'),
    savedMsg: 'Photos saved as files.',
    what: 'photos',
  });
}

function shareLink() {
  const url = referralUrl(location.origin + location.pathname, CONFIG.app) + encodeSelection(state.selection);
  const status = $('copy-status');
  const showField = () => {
    status.replaceChildren('Copy this link: ', el('input', { type: 'text', value: url, readOnly: true, class: 'copy-field', 'aria-label': 'Checklist link', onfocus: (e) => e.target.select() }));
    status.querySelector('input').focus();
  };
  const copy = () => copyText(url).then((ok) => {
    if (ok) { status.textContent = 'Link copied. It shares the rooms, not photos or checkmarks.'; trackShare('copied', { what: 'checklist_link' }); }
    else showField();
  });
  if (typeof navigator.share === 'function') {
    navigator.share({ title: 'Move-out cleaning checklist', text: 'Here is a move-out cleaning checklist for this place:', url })
      .then(() => { status.textContent = 'Shared. The link has the rooms, not photos or checkmarks.'; trackShare('shared', { what: 'checklist_link' }); },
        (err) => { if (err?.name !== 'AbortError') copy(); });
    return;
  }
  copy();
}

/* ---------- Actions ---------- */

async function startOver() {
  if (!confirm('Start over? This clears all checkmarks, AI tasks, room choices and photos on this device. Your Gemini key stays.')) return;
  for (const k of [KEYS.selection, KEYS.checked, KEYS.photoTasks]) {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  }
  state.selection = defaultSelection('apartment');
  state.checked = {};
  state.photoTasks = {};
  state.photos = {};
  await clearPhotos();
  renderHomeTypes();
  renderRoomPicker();
  renderChecklist();
  $('copy-status').textContent = 'Started over with a fresh checklist.';
}

function wireActions() {
  $('print-btn').addEventListener('click', () => window.print());
  $('copy-link-btn').addEventListener('click', shareLink);
  $('clear-btn').addEventListener('click', () => {
    if (!confirm('Clear all checkmarks? Photos and room choices stay.')) return;
    state.checked = {};
    save(KEYS.checked, state.checked);
    renderChecklist();
  });
  $('start-over-btn').addEventListener('click', startOver);
  $('by5-find-pro').href = by5FindProLink('move-out-checklist', 'result');
  $('by5-signup').href = by5SignupLink('move-out-checklist', 'result', 'cleaning');
  applyBy5Cta($('by5-cta-text'), CONFIG);
  $('by5-cta-close').addEventListener('click', hideBy5Cta);
  $('share-report-btn').addEventListener('click', shareReport);
  $('save-report-btn').addEventListener('click', saveReport);
  $('share-photos-btn').addEventListener('click', sharePhotos);
  $('deposit-only').addEventListener('change', (e) => {
    document.body.classList.toggle('deposit-only', e.target.checked);
  });
}

/* ---------- Offline, install and service worker ---------- */

function wireOffline() {
  const note = $('offline-note');
  const update = () => { note.hidden = navigator.onLine !== false; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

function wireInstall() {
  const box = $('install-box');
  const btn = $('install-btn');
  const tip = $('install-tip');
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone || load(KEYS.installDismissed, false)) return;
  $('install-dismiss').addEventListener('click', () => { box.hidden = true; save(KEYS.installDismissed, true); });
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
    tip.textContent = 'Add it to your home screen to open it like an app, even offline.';
    box.hidden = false;
  });
  btn.addEventListener('click', () => {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.finally(() => { deferred = null; box.hidden = true; });
  });
  window.addEventListener('appinstalled', () => { box.hidden = true; });
  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIos) {
    tip.textContent = 'Add it to your home screen: tap the Share button, then "Add to Home Screen". It then opens like an app, even offline.';
    box.hidden = false;
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  // Relative path so it works under /move-out-checklist/ on GitHub Pages.
  navigator.serviceWorker.register('./sw.js').catch(() => { /* app still works without it */ });
}

/* ---------- Start ---------- */

async function loadSavedPhotos() {
  const all = await loadPhotos();
  if (!all.length) return;
  const byRoom = {};
  for (const p of all) {
    if (!p || !p.roomId || typeof p.dataUrl !== 'string') continue;
    (byRoom[p.roomId] || (byRoom[p.roomId] = [])).push(p);
  }
  // Keep any photo added while the saved ones were loading.
  for (const [roomId, list] of Object.entries(state.photos)) {
    const have = new Set((byRoom[roomId] || []).map((p) => p.id));
    for (const p of list) if (!have.has(p.id)) (byRoom[roomId] || (byRoom[roomId] = [])).push(p);
  }
  for (const list of Object.values(byRoom)) list.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
  state.photos = byRoom;
  renderChecklist();
}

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
  wireOffline();
  wireInstall();
  setupExtras({
    hasKey: () => Boolean(load(KEYS.apiKey, '')),
    openSettings,
    saveKey: (key) => { $('api-key').value = key; if (save(KEYS.apiKey, key)) trackKeySaved(); },
  });
  setupEmbed({ app: CONFIG.app, onLoaded: () => track('embed_loaded') });
  renderHomeTypes();
  renderRoomPicker();
  renderChecklist();
  loadSavedPhotos();
  registerServiceWorker();
}

init();
