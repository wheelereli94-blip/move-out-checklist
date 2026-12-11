import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, ROOM_TYPES, WHOLE_HOME, DEFAULT_ROOMS, HOME_TYPES } from '../js/data.js';
import {
  normalizeSelection, defaultSelection, buildRooms, mergePhotoTasks, cleanPhotoTasks,
  applyPhotoTasks, totals, formatMinutes, hashText,
} from '../js/checklist.js';
import { encodeSelection, decodeSelection } from '../js/share.js';
import {
  buildRequestBody, parseGeminiResponse, describeHttpError, suggestTasks, DEFAULT_MODEL,
} from '../js/gemini.js';

test('every room type has baseline items with unique ids and sane minutes', () => {
  for (const r of ROOM_TYPES) {
    const items = BASELINE[r.id];
    assert.ok(items && items.length >= 5, `${r.id} has items`);
    const ids = items.map((i) => i.id);
    assert.equal(new Set(ids).size, ids.length, `${r.id} ids unique`);
    for (const it of items) {
      assert.ok(it.text.length > 5);
      assert.ok(it.minutes > 0 && it.minutes <= 120);
      assert.equal(typeof it.deposit, 'boolean');
    }
    assert.ok(items.some((i) => i.deposit), `${r.id} has deposit items`);
  }
  assert.equal(new Set(WHOLE_HOME.items.map((i) => i.id)).size, WHOLE_HOME.items.length);
  for (const h of HOME_TYPES) assert.ok(DEFAULT_ROOMS[h.id]);
});

test('baseline covers key landlord checks', () => {
  const all = Object.values(BASELINE).flat().concat(WHOLE_HOME.items).map((i) => i.text.toLowerCase()).join('\n');
  for (const word of ['oven', 'fridge', 'microwave', 'baseboards', 'blinds', 'window tracks', 'grout', 'shower glass', 'toilet base', 'vent', 'nail holes', 'keys', 'garage', 'walkthrough photos', 'trash', 'cabinets', 'outlets', 'under']) {
    assert.ok(all.includes(word), `mentions ${word}`);
  }
});

test('normalizeSelection clamps and drops unknown rooms', () => {
  const s = normalizeSelection({ homeType: 'castle', rooms: { bathroom: 99, bedroom: -2, kitchen: 1.7, spaceship: 3, garage: 'x' } });
  assert.deepEqual(s, { homeType: 'apartment', rooms: { kitchen: 1, bathroom: 6 } });
});

test('buildRooms numbers multiple rooms and always adds whole-home section', () => {
  const rooms = buildRooms({ homeType: 'house', rooms: { bathroom: 2, bedroom: 1, garage: 1 } });
  assert.deepEqual(rooms.map((r) => r.label), ['Bathroom 1', 'Bathroom 2', 'Bedroom', 'Garage', 'Whole home and handover']);
  assert.deepEqual(rooms.map((r) => r.id), ['bathroom-1', 'bathroom-2', 'bedroom-1', 'garage', 'whole-home']);
  const ids = rooms.flatMap((r) => r.items.map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length, 'item ids unique across rooms');
  assert.ok(rooms[0].items.every((i) => i.source === 'base'));
});

test('room ids stay stable when the count changes (keeps checkmarks)', () => {
  const one = buildRooms({ rooms: { bedroom: 1 } }).find((r) => r.type === 'bedroom');
  const two = buildRooms({ rooms: { bedroom: 2 } }).filter((r) => r.type === 'bedroom');
  assert.equal(one.id, two[0].id);
});

test('cleanPhotoTasks trims, clamps and dedupes', () => {
  const out = cleanPhotoTasks([
    { task: '  Grease on range hood filter ', priority: 'HIGH', minutes: 900, depositSensitive: true },
    { task: 'grease on range-hood filter!', priority: 'low', minutes: 5 },
    { task: 'x' },
    { task: 'Soap scum on tub', priority: 'weird', minutes: 'abc' },
    null,
  ]);
  assert.deepEqual(out, [
    { text: 'Grease on range hood filter', priority: 'high', minutes: 240, deposit: true },
    { text: 'Soap scum on tub', priority: 'medium', minutes: 10, deposit: false },
  ]);
  assert.deepEqual(cleanPhotoTasks('nope'), []);
});

test('mergePhotoTasks adds marked tasks, skips baseline repeats, sorts by priority, replaces old photo tasks', () => {
  const [kitchen] = buildRooms({ rooms: { kitchen: 1 } });
  const baseCount = kitchen.items.length;
  const repeat = kitchen.items[0].text;
  const merged = mergePhotoTasks(kitchen, [
    { task: 'Crumbs in toaster drawer', priority: 'low', minutes: 3 },
    { task: repeat, priority: 'high', minutes: 5 },
    { task: 'Grease splatter on wall by stove', priority: 'high', minutes: 10 },
  ]);
  const photo = merged.items.filter((i) => i.source === 'photo');
  assert.equal(merged.items.length, baseCount + 2);
  assert.deepEqual(photo.map((p) => p.text), ['Grease splatter on wall by stove', 'Crumbs in toaster drawer']);
  assert.ok(photo.every((p) => p.id.startsWith('kitchen-1:photo-')));
  assert.equal(kitchen.items.length, baseCount, 'input not changed');
  const again = mergePhotoTasks(merged, [{ task: 'Dust on light', priority: 'medium', minutes: 2 }]);
  assert.equal(again.items.filter((i) => i.source === 'photo').length, 1);
  assert.equal(hashText('Soap scum!'), hashText('soap scum'));
});

test('applyPhotoTasks only touches rooms with tasks', () => {
  const rooms = buildRooms({ rooms: { kitchen: 1, bathroom: 1 } });
  const out = applyPhotoTasks(rooms, { 'bathroom-1': [{ task: 'Soap scum on tub door', priority: 'high', minutes: 10 }] });
  assert.equal(out[0], rooms[0]);
  assert.equal(out[1].items.length, rooms[1].items.length + 1);
});

test('totals and progress', () => {
  const rooms = [{ id: 'r', items: [
    { id: 'a', minutes: 10, deposit: true },
    { id: 'b', minutes: 20, deposit: false },
    { id: 'c', minutes: 30, deposit: true },
  ] }];
  assert.deepEqual(totals(rooms, { a: true }), { items: 3, done: 1, percent: 33, minutes: 60, minutesLeft: 50, deposit: 2, depositLeft: 1 });
  assert.equal(totals(rooms, new Set(['a', 'b', 'c'])).percent, 100);
  assert.equal(totals([], {}).percent, 0);
  assert.equal(formatMinutes(45), '45 min');
  assert.equal(formatMinutes(60), '1 h');
  assert.equal(formatMinutes(200), '3 h 20 min');
  const big = totals(buildRooms(defaultSelection('house')));
  assert.ok(big.minutes > 300 && big.items > 100);
});

test('URL hash round-trips the room selection', () => {
  const sel = { homeType: 'house', rooms: { kitchen: 1, bathroom: 3, bedroom: 4, garage: 1 } };
  const hash = encodeSelection(sel);
  assert.match(hash, /^#home=house&rooms=/);
  assert.deepEqual(decodeSelection(hash), normalizeSelection(sel));
  assert.equal(decodeSelection(''), null);
  assert.equal(decodeSelection('#other=1'), null);
  assert.deepEqual(decodeSelection('#home=evil&rooms=bathroom.999,<script>.2'), { homeType: 'apartment', rooms: { bathroom: 6 } });
});

test('Gemini request body uses JSON schema and inline JPEGs', () => {
  const body = buildRequestBody('hi', ['AAA', 'BBB']);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.ok(body.generationConfig.responseSchema.properties.tasks);
  assert.equal(body.contents[0].parts.length, 3);
  assert.deepEqual(body.contents[0].parts[1], { inlineData: { mimeType: 'image/jpeg', data: 'AAA' } });
});

test('Gemini response parsing and errors', () => {
  const ok = { candidates: [{ content: { parts: [{ text: '{"tasks":[{"task":"Soap scum on tub","priority":"high","minutes":10}]}' }] } }] };
  assert.equal(parseGeminiResponse(ok)[0].task, 'Soap scum on tub');
  assert.throws(() => parseGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } }), (e) => e.kind === 'blocked');
  assert.throws(() => parseGeminiResponse({ candidates: [{ finishReason: 'SAFETY' }] }), (e) => e.kind === 'blocked');
  assert.throws(() => parseGeminiResponse({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }), (e) => e.kind === 'format');
  assert.equal(describeHttpError(400, { error: { message: 'API key not valid. Please pass a valid API key.' } }).kind, 'bad-key');
  assert.equal(describeHttpError(403, {}).kind, 'bad-key');
  assert.equal(describeHttpError(429, {}).kind, 'rate-limit');
  assert.equal(describeHttpError(404, {}).kind, 'model');
  assert.equal(describeHttpError(503, {}).kind, 'server');
});

test('suggestTasks sends key in header to the right URL (fake fetch)', async () => {
  let seen;
  const fakeFetch = async (url, opts) => {
    seen = { url, opts };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"tasks":[]}' }] } }] }) };
  };
  const tasks = await suggestTasks({ apiKey: 'test-key', roomLabel: 'Kitchen', baselineTexts: ['a'], photos: ['AAA'], fetchImpl: fakeFetch });
  assert.deepEqual(tasks, []);
  assert.equal(seen.url, `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`);
  assert.equal(seen.opts.headers['x-goog-api-key'], 'test-key');
  assert.ok(!seen.url.includes('test-key'));
  await assert.rejects(suggestTasks({ apiKey: '', photos: ['A'], fetchImpl: fakeFetch }), (e) => e.kind === 'no-key');
  const rateLimited = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'quota' } }) });
  await assert.rejects(suggestTasks({ apiKey: 'k', photos: ['A'], fetchImpl: rateLimited }), (e) => e.kind === 'rate-limit');
  const offline = async () => { throw new TypeError('fail'); };
  await assert.rejects(suggestTasks({ apiKey: 'k', photos: ['A'], fetchImpl: offline }), (e) => e.kind === 'network');
  await assert.rejects(suggestTasks({ apiKey: 'k', model: '../evil', photos: ['A'], fetchImpl: fakeFetch }), (e) => e.kind === 'model');
});
