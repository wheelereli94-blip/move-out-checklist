import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reportSummary, buildReportHtml } from '../js/report.js';
import { buildRooms } from '../js/checklist.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const JPEG = 'data:image/jpeg;base64,/9j/4AA=';

function setup() {
  const rooms = buildRooms({ homeType: 'apartment', rooms: { kitchen: 1, bathroom: 1 } });
  const checked = Object.fromEntries(rooms[0].items.map((it) => [it.id, true])); // kitchen all done
  checked[rooms[1].items[0].id] = true;
  const photosByRoom = {
    [rooms[0].id]: [
      { dataUrl: JPEG, takenAt: '2026-12-10T09:15:00', addedAt: 1 },
      { dataUrl: JPEG, takenAt: null, addedAt: new Date(2026, 11, 11, 16, 40).getTime() },
      { dataUrl: 'data:text/html;base64,PGI+', takenAt: null, addedAt: 1 },
    ],
    [rooms[1].id]: [{ dataUrl: JPEG, takenAt: '2026-12-11T08:00:00', addedAt: 1 }],
  };
  return { rooms, checked, photosByRoom };
}

test('reportSummary totals tasks, rooms, deposit items and photos', () => {
  const { rooms, checked, photosByRoom } = setup();
  const s = reportSummary({ rooms, checked, photosByRoom });
  assert.equal(s.rows.length, rooms.length);
  assert.equal(s.rows[0].complete, true);
  assert.equal(s.rows[0].done, rooms[0].items.length);
  assert.equal(s.rows[0].photos, 2, 'non-JPEG photos are not counted');
  assert.equal(s.rows[0].depositLeft, 0);
  assert.equal(s.rows[1].complete, false);
  assert.equal(s.rows[1].done, 1);
  assert.equal(s.total.rooms, rooms.length);
  assert.equal(s.total.roomsDone, 1);
  assert.equal(s.total.photos, 3);
  assert.equal(s.total.done, rooms[0].items.length + 1);
  assert.equal(s.total.items, rooms.reduce((n, r) => n + r.items.length, 0));
  assert.equal(s.total.depositLeft, s.rows.reduce((n, r) => n + r.depositLeft, 0));
  assert.equal(s.total.firstPhoto, new Date(2026, 11, 10, 9, 15).getTime());
  assert.equal(s.total.lastPhoto, new Date(2026, 11, 11, 16, 40).getTime());
});

test('reportSummary handles a home with no photos and nothing checked', () => {
  const rooms = buildRooms({ homeType: 'apartment', rooms: { kitchen: 1 } });
  const s = reportSummary({ rooms });
  assert.equal(s.total.done, 0);
  assert.equal(s.total.roomsDone, 0);
  assert.equal(s.total.photos, 0);
  assert.equal(s.total.firstPhoto, null);
});

test('the report file opens with a summary page of totals, before the rooms', () => {
  const { rooms, checked, photosByRoom } = setup();
  const html = buildReportHtml({ rooms, checked, photosByRoom, locale: 'en-US', now: new Date(2026, 11, 11, 17, 0) });
  const summaryAt = html.indexOf('<section class="summary">');
  assert.ok(summaryAt > 0);
  assert.ok(summaryAt < html.indexOf(`<h2>${rooms[0].label} <small>`));
  assert.match(html, new RegExp(`1 of ${rooms.length}</strong> rooms finished`));
  assert.match(html, /3 photos<\/strong>, each stamped with its room and date and time/);
  assert.match(html, /Photos from Dec 10, 2026.*to Dec 11, 2026/);
  assert.match(html, /<tfoot><tr><th scope="row">Total<\/th><td>\d+\/\d+<\/td><td>\d+<\/td><td>3<\/td><\/tr><\/tfoot>/);
  assert.match(html, /\.summary\{break-after:page\}/, 'summary prints on its own page');
});

test('room names in the summary are escaped', () => {
  const rooms = buildRooms({ homeType: 'apartment', rooms: { kitchen: 1 } });
  rooms[0] = { ...rooms[0], label: '<img src=x onerror=alert(1)>' };
  const html = buildReportHtml({ rooms, locale: 'en-US' });
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('each photo has the room and the date and time burned onto the picture', () => {
  const photos = read('js/photos.js');
  assert.match(photos, /ctx\.fillText\(stampLabel\(\{ roomLabel, takenAt, addedAt \}/);
  assert.match(read('js/app.js'), /shrinkPhoto\(f, \{ roomLabel: room\.label \}\)/);
  // formatWhen includes the hour and minute, not just the date.
  assert.match(read('js/report.js'), /hour: 'numeric', minute: '2-digit'/);
});
