import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { readExifDate, normalizeExifDate } from '../js/exif.js';
import {
  toDate, formatWhen, stampLabel, escapeHtml, isJpegDataUrl, dataUrlToBytes, reportFileName,
  photoFileName, buildReportText, buildReportHtml, chooseShareMethod, APP_URL,
} from '../js/report.js';
import { buildRooms, mergePhotoTasks } from '../js/checklist.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

/* ---------- EXIF ---------- */

// Build a minimal JPEG: SOI, APP1 Exif (IFD0 -> Exif IFD -> DateTimeOriginal), SOS.
function jpegWithExif(date, { little = true, tag = 0x9003, inIfd0 = false } = {}) {
  const tiff = [];
  const u16 = (v) => (little ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const u32 = (v) => (little ? [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24] : [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255]);
  const text = [...Buffer.from(date + '\0', 'latin1')];
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  if (inIfd0) {
    // IFD0 at 8 with one ASCII tag; value at 8 + 2 + 12 + 4 = 26
    tiff.push(...u16(1), ...u16(tag), ...u16(2), ...u32(text.length), ...u32(26), ...u32(0), ...text);
  } else {
    // IFD0 at 8: one entry pointing to Exif IFD at 26; Exif IFD: one entry; value at 26 + 18 = 44
    tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0));
    tiff.push(...u16(1), ...u16(tag), ...u16(2), ...u32(text.length), ...u32(44), ...u32(0), ...text);
  }
  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = payload.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xe1, len >> 8, len & 255, ...payload, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

test('readExifDate finds DateTimeOriginal in little- and big-endian EXIF', () => {
  assert.equal(readExifDate(jpegWithExif('2026:12:11 14:03:09')), '2026-12-11T14:03:09');
  assert.equal(readExifDate(jpegWithExif('2025:01:02 03:04:05', { little: false }).buffer), '2025-01-02T03:04:05');
  assert.equal(readExifDate(jpegWithExif('2024:06:30 23:59:00', { tag: 0x9004 })), '2024-06-30T23:59:00');
  assert.equal(readExifDate(jpegWithExif('2023:03:04 05:06:07', { tag: 0x0132, inIfd0: true })), '2023-03-04T05:06:07');
});

test('readExifDate returns null for non-JPEG, no EXIF, junk dates and truncated data', () => {
  assert.equal(readExifDate(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(readExifDate(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2])), null);
  assert.equal(readExifDate(jpegWithExif('0000:00:00 00:00:00')), null);
  assert.equal(readExifDate(jpegWithExif('2026:12:11 14:03:09').slice(0, 30)), null);
  assert.equal(readExifDate(null), null);
  assert.equal(normalizeExifDate('2026:13:01 00:00:00'), null);
  assert.equal(normalizeExifDate('2026:12:01 10:20:30'), '2026-12-01T10:20:30');
});

/* ---------- Report ---------- */

test('dates: local EXIF strings, stamp labels and file names', () => {
  const d = toDate('2026-12-11T14:03:00');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()], [2026, 11, 11, 14, 3]);
  assert.equal(toDate('nope'), null);
  assert.match(formatWhen('2026-12-11T14:03:00', 'en-US'), /Dec 11, 2026.*2:03/);
  assert.match(stampLabel({ roomLabel: 'Kitchen', takenAt: '2026-12-11T14:03:00', addedAt: 0 }, 'en-US'), /^Kitchen · Taken Dec 11, 2026/);
  assert.match(stampLabel({ roomLabel: 'Bath', takenAt: null, addedAt: new Date(2026, 0, 2, 9, 5).getTime() }, 'en-US'), /^Bath · Added Jan 2, 2026/);
  assert.equal(reportFileName(new Date(2026, 11, 1)), 'move-out-report-2026-12-01.html');
  assert.equal(photoFileName('bedroom-2', 0, '2026-12-11T14:03:00'), 'bedroom-2-1-20261211-1403.jpg');
  assert.equal(photoFileName('../x y', 2, null, new Date(2026, 0, 2, 9, 5).getTime()), '-x-y-3-20260102-0905.jpg');
});

test('escapeHtml and data URL checks', () => {
  assert.equal(escapeHtml('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.ok(isJpegDataUrl('data:image/jpeg;base64,/9j/4AA='));
  assert.ok(!isJpegDataUrl('data:text/html;base64,PGI+'));
  assert.ok(!isJpegDataUrl('data:image/jpeg;base64,abc" onload="x'));
  assert.deepEqual([...dataUrlToBytes('data:image/jpeg;base64,/9j/')], [0xff, 0xd8, 0xff]);
  assert.equal(dataUrlToBytes('javascript:alert(1)'), null);
});

function sampleRooms() {
  const rooms = buildRooms({ homeType: 'apartment', rooms: { kitchen: 1, bathroom: 1 } });
  rooms[0] = mergePhotoTasks(rooms[0], [{ task: '<script>alert(1)</script> grease', priority: 'high', minutes: 5 }]);
  return rooms;
}

test('buildReportText summarises progress and links back to the app', () => {
  const rooms = sampleRooms();
  const checked = { [rooms[0].items[0].id]: true };
  const text = buildReportText({ rooms, checked, homeLabel: 'Apartment', photoCount: 3, now: new Date(2026, 11, 11, 10, 0), locale: 'en-US' });
  assert.match(text, /^Move-out cleaning report \(Dec 11, 2026/);
  assert.match(text, /1 of \d+ tasks done/);
  assert.match(text, /3 date-stamped photos/);
  assert.match(text, /Kitchen: 1\/\d+/);
  assert.ok(text.trim().endsWith(APP_URL));
});

test('buildReportHtml escapes AI text, embeds only JPEG photos and stamps them', () => {
  const rooms = sampleRooms();
  const good = { dataUrl: 'data:image/jpeg;base64,/9j/4AA=', takenAt: '2026-12-11T14:03:00', addedAt: 1 };
  const bad = { dataUrl: 'data:text/html;base64,PGI+', takenAt: null, addedAt: 1 };
  const html = buildReportHtml({ rooms, checked: {}, photosByRoom: { [rooms[0].id]: [good, bad] }, homeLabel: 'Apartment', locale: 'en-US' });
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; grease'));
  assert.equal((html.match(/<img /g) || []).length, 1);
  assert.ok(!html.includes('data:text/html'));
  assert.match(html, /Kitchen · Taken Dec 11, 2026/);
  assert.ok(html.includes(APP_URL));
});

test('chooseShareMethod prefers files, then text, then download', () => {
  assert.equal(chooseShareMethod({ hasShare: true, canShareFiles: true }), 'files');
  assert.equal(chooseShareMethod({ hasShare: true, canShareFiles: false }), 'text');
  assert.equal(chooseShareMethod({ hasShare: false, canShareFiles: false }), 'download');
  assert.equal(chooseShareMethod({ hasShare: false, canShareFiles: true }), 'download');
});

/* ---------- Install, service worker, previews ---------- */

function loadServiceWorker() {
  const listeners = {};
  const sandbox = {
    self: { addEventListener: (t, fn) => { listeners[t] = fn; }, location: { origin: 'https://example.github.io' } },
    URL, Request: class {}, caches: {}, fetch: () => {},
    module: { exports: {} },
  };
  vm.runInNewContext(read('sw.js'), sandbox, { filename: 'sw.js' });
  return { ...sandbox.module.exports, listeners };
}

test('service worker: relative shell paths that all exist, Gemini never cached', () => {
  const { SHELL, routeFor, CACHE_NAME, listeners } = loadServiceWorker();
  assert.match(CACHE_NAME, /v\d+/);
  for (const p of SHELL) {
    assert.ok(!p.startsWith('/') && !/^https?:/.test(p), `${p} is relative`);
    assert.ok(existsSync(new URL(p === './' ? 'index.html' : p, root)), `${p} exists`);
  }
  for (const f of ['js/app.js', 'js/checklist.js', 'js/data.js', 'js/exif.js', 'js/gemini.js', 'js/photos.js', 'js/report.js', 'js/share.js', 'js/store.js']) {
    assert.ok(SHELL.includes(f), `${f} is precached`);
  }
  const origin = 'https://example.github.io';
  assert.equal(routeFor('https://generativelanguage.googleapis.com/v1beta/models/x:generateContent', 'POST', origin), 'network');
  assert.equal(routeFor('https://generativelanguage.googleapis.com/anything', 'GET', origin), 'network');
  assert.equal(routeFor(`${origin}/move-out-checklist/js/app.js`, 'GET', origin), 'cache');
  assert.equal(routeFor(`${origin}/move-out-checklist/`, 'POST', origin), 'network');
  assert.equal(routeFor('https://other.example/x.png', 'GET', origin), 'network');
  assert.deepEqual(Object.keys(listeners).sort(), ['activate', 'fetch', 'install']);
  // The fetch handler must not call respondWith for Gemini requests.
  let responded = false;
  listeners.fetch({ request: { url: 'https://generativelanguage.googleapis.com/x', method: 'POST', mode: 'cors' }, respondWith: () => { responded = true; } });
  assert.equal(responded, false);
});

test('app registers the service worker with a relative path', () => {
  const app = read('js/app.js');
  assert.match(app, /serviceWorker\.register\('\.\/sw\.js'\)/);
  assert.match(app, /'serviceWorker' in navigator/);
});

test('manifest is valid and its icons exist', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.display, 'standalone');
  assert.ok(m.name && m.short_name && m.theme_color && m.background_color);
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'));
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, root)), `${i.src} exists`);
});

test('PNG icons and preview image have the right pixel sizes', () => {
  const size = (p) => { const b = readFileSync(new URL(p, root)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(size('icons/icon-192.png'), [192, 192]);
  assert.deepEqual(size('icons/icon-512.png'), [512, 512]);
  assert.deepEqual(size('og-image.png'), [1200, 630]);
});

test('index.html has manifest, previews, BY5 credit and wired buttons', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="manifest.webmanifest">/);
  assert.match(html, /viewport-fit=cover/);
  for (const prop of ['og:title', 'og:description', 'og:image', 'og:url']) assert.ok(html.includes(`property="${prop}"`), prop);
  assert.ok(html.includes('property="og:type" content="website"'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.match(html, /<a href="https:\/\/by5\.app\/\?utm_source=move-out-checklist[^"]*" target="_blank" rel="noopener">Made with BY5<\/a>/);
  assert.ok(!/PLACEHOLDER: credit/.test(html));
  const app = read('js/app.js');
  for (const id of [...app.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1])) {
    assert.ok(html.includes(`id="${id}"`), `#${id} exists in index.html`);
  }
  assert.ok(existsSync(new URL('.nojekyll', root)));
});

test('photo inputs accept any image and the app has no external scripts', () => {
  const app = read('js/app.js');
  assert.ok(app.includes("accept: 'image/*'"));
  assert.ok(app.includes("capture: 'environment'"));
  const html = read('index.html');
  assert.ok(!/<script[^>]+src="https?:/.test(html));
});

