// Build the move-out report (text and a self-contained HTML file) and pick
// how to share it. Pure: no DOM, so it runs under node --test.
import { totals, formatMinutes } from './checklist.js';

export const APP_URL = 'https://wheelereli94-blip.github.io/move-out-checklist/';

const pad = (n) => String(n).padStart(2, '0');

/** Accepts a local "YYYY-MM-DDTHH:MM:SS" string, a Date or epoch ms. */
export function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value || ''));
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)); // local time
}

export function formatWhen(value, locale) {
  const d = toDate(value);
  if (!d) return '';
  return d.toLocaleString(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Caption burned into each photo and shown in the report. */
export function stampLabel({ roomLabel, takenAt, addedAt }, locale) {
  const when = takenAt ? `Taken ${formatWhen(takenAt, locale)}` : `Added ${formatWhen(addedAt, locale)}`;
  return [roomLabel, when].filter(Boolean).join(' · ');
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function isJpegDataUrl(s) {
  return typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s);
}

export function dataUrlToBytes(dataUrl) {
  if (!isJpegDataUrl(dataUrl)) return null;
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function reportFileName(now = new Date(), ext = 'html') {
  const d = toDate(now) || new Date();
  return `move-out-report-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.${ext}`;
}

export function photoFileName(roomId, index, takenAt, addedAt) {
  const d = toDate(takenAt) || toDate(addedAt) || new Date(0);
  const safeRoom = String(roomId || 'room').replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  return `${safeRoom}-${index + 1}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.jpg`;
}

/** Plain-text summary used for text sharing and as the share message. */
export function buildReportText({ rooms, checked = {}, homeLabel = '', photoCount = 0, now = new Date(), appUrl = APP_URL, locale }) {
  const t = totals(rooms, checked);
  const lines = [
    `Move-out cleaning report (${formatWhen(now, locale)})`,
    homeLabel ? `Home: ${homeLabel}` : null,
    `${t.done} of ${t.items} tasks done (${t.percent}%).`,
    t.depositLeft ? `${t.depositLeft} deposit-sensitive item${t.depositLeft === 1 ? '' : 's'} left.` : 'All deposit-sensitive items done.',
    photoCount ? `${photoCount} date-stamped photo${photoCount === 1 ? '' : 's'}.` : null,
    '',
    ...rooms.map((r) => {
      const rt = totals([r], checked);
      return `${rt.done === rt.items ? '✓' : '○'} ${r.label}: ${rt.done}/${rt.items}`;
    }),
    '',
    `Made with the free Move-Out Clean Checklist: ${appUrl}`,
  ];
  return lines.filter((l) => l !== null).join('\n');
}

/** A single HTML file with the checklist status and the stamped photos. */
export function buildReportHtml({ rooms, checked = {}, photosByRoom = {}, homeLabel = '', now = new Date(), appUrl = APP_URL, locale }) {
  const t = totals(rooms, checked);
  const isChecked = (id) => Boolean(checked[id]);
  const roomHtml = rooms.map((r) => {
    const rt = totals([r], checked);
    const items = r.items.map((it) => `<li class="${isChecked(it.id) ? 'done' : 'todo'}"><span class="mark">${isChecked(it.id) ? '✓' : '○'}</span> ${escapeHtml(it.text)}${it.deposit ? ' <span class="tag">Deposit</span>' : ''}${it.source === 'photo' ? ' <span class="tag ai">From photos</span>' : ''}</li>`).join('');
    const photos = (photosByRoom[r.id] || []).filter((p) => isJpegDataUrl(p.dataUrl)).map((p, i) => {
      const cap = stampLabel({ roomLabel: r.label, takenAt: p.takenAt, addedAt: p.addedAt }, locale);
      return `<figure><img src="${p.dataUrl}" alt="${escapeHtml(`${r.label} photo ${i + 1}`)}"><figcaption>${escapeHtml(cap)}</figcaption></figure>`;
    }).join('');
    return `<section><h2>${escapeHtml(r.label)} <small>${rt.done}/${rt.items} done</small></h2><ul>${items}</ul>${photos ? `<div class="photos">${photos}</div>` : ''}</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Move-out cleaning report</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1f2933;max-width:800px;margin:0 auto;padding:16px;line-height:1.45}
h1{font-size:1.5rem;margin:0 0 4px}h2{font-size:1.15rem;margin:24px 0 8px;border-bottom:1px solid #e3e7eb;padding-bottom:4px}
h2 small{font-weight:normal;color:#5b6672;font-size:.85rem}ul{list-style:none;padding:0;margin:0}li{padding:3px 0}
li.todo{color:#5b6672}.mark{display:inline-block;width:1.2em;color:#0f766e;font-weight:bold}
.tag{font-size:.75rem;background:#fff4dc;color:#8a5a00;border-radius:999px;padding:0 6px}.tag.ai{background:#e8efff;color:#1d4ed8}
.photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:10px}
figure{margin:0}img{width:100%;height:auto;border-radius:6px;display:block}figcaption{font-size:.85rem;color:#5b6672}
.meta{color:#5b6672}footer{margin-top:32px;font-size:.85rem;color:#5b6672}
@media print{section{break-inside:avoid-page}figure{break-inside:avoid}}
</style></head><body>
<h1>Move-out cleaning report</h1>
<p class="meta">Made ${escapeHtml(formatWhen(now, locale))}${homeLabel ? ` · ${escapeHtml(homeLabel)}` : ''}</p>
<p><strong>${t.done} of ${t.items} tasks done (${t.percent}%).</strong> ${t.depositLeft ? `${t.depositLeft} deposit-sensitive item${t.depositLeft === 1 ? '' : 's'} left.` : 'All deposit-sensitive items done.'} About ${escapeHtml(formatMinutes(t.minutesLeft))} of work left.</p>
<p class="meta">Photo times come from the camera when the photo has that data ("Taken"), otherwise from when the photo was added to the app ("Added").</p>
${roomHtml}
<footer>Made with the free <a href="${escapeHtml(appUrl)}">Move-Out Clean Checklist</a>. A general guide; your lease and landlord have the final word.</footer>
</body></html>
`;
}

/**
 * How to share, given what the browser supports:
 * 'files' (share sheet with the report file), 'text' (share sheet, text and
 * link only) or 'download' (save the file and copy the text).
 */
export function chooseShareMethod({ hasShare, canShareFiles }) {
  if (hasShare && canShareFiles) return 'files';
  if (hasShare) return 'text';
  return 'download';
}
