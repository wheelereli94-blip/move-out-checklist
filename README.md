# Move-Out Clean Checklist

**Live:** https://move-out-checklist.eli-4c5.workers.dev/ (Cloudflare Workers static assets, free plan). Cloudflare redeploys on every push to `main` (`wrangler.jsonc`; `.assetsignore` keeps tests and build files off the site).

A free, room-by-room move-out cleaning checklist that matches what landlords check before returning a deposit. Add photos of a room and AI adds the specific things it sees.

For renters moving out, landlords, and turnover or vacation-rental cleaners.

## What it does

- **Works without AI.** Pick your home type and rooms (kitchen, appliances, bathrooms, bedrooms, living room, dining, laundry, entry and halls, garage, outdoor or patio) and get a thorough built-in checklist for each room, plus a "whole home and handover" section (trash, keys and remotes, final walkthrough photos, forwarding address).
- **Deposit-sensitive items are marked**, and you can show only those.
- **Date-stamped photo proof.** Take or choose up to 8 photos per room. Each one gets the room and the date and time stamped on it (the camera's "date taken" when the photo has it, otherwise the time you added it) and is saved on your device.
- **Optional AI photo tips.** Google Gemini (5 free tries a day, or your own free key) looks at the first 4 photos of a room and adds extra tasks it can see (like "grease on range hood filter" or "soap scum on tub") with a priority and a time estimate. They are marked "From your photos".
- **Check items off** as you go. Progress and estimated time left update live and are saved in your browser.
- **Print** a clean checklist with boxes.
- **Share a move-out report** in one tap: a single file that opens with a summary page (tasks done, rooms finished, deposit-sensitive items left, time left, photo count and the time span of the photos, plus a per-room table), then every room with what's done and your stamped photos. The room and date and time are printed onto each photo itself, so they stay with the photo. You can also share just the photos, or save the report file.
- **Share a link** to the checklist. The link holds the room choices only (no photos, no checkmarks), so a landlord can send the same list to a tenant.
- **Start over** clears everything on the device (it asks first; your Gemini key stays).

## New in this version

- Install it on your phone's home screen and open it like an app.
- The checklist works offline after the first visit (only AI tips need a connection).
- Photos and progress are saved on your device and survive closing the app.
- Date and time stamps on every photo, for move-out proof.
- One-tap sharing of the report or photos (falls back to saving a file on browsers without sharing).
- Better phone layout: bigger tap targets, notch-safe spacing, dark mode.
- Clear message when a photo can't be opened (for example an iPhone HEIC photo in a browser that can't read it).
- Nicer link previews when the app's address is shared in messages and social apps.

## Install on your phone

- **iPhone (Safari):** open the app, tap the Share button, then **Add to Home Screen**.
- **Android (Chrome):** open the app and tap **Install app** when it appears, or open the menu (⋮) and tap **Add to Home screen** / **Install app**.

After that it opens full screen from your home screen and works offline.

## How to use

1. Pick your home type and adjust the rooms.
2. Work through each room and tick items off. Use "Show only deposit-sensitive items" if time is short.
3. Optional: open Settings, add your free Gemini key, then add photos in a room and tap "Find extra tasks".

## Privacy

- There is no account, and the checklist runs in your browser. Only the optional AI photo tips use the network.
- Your checkmarks, room choices, AI tasks, Gemini key and model setting are saved only in your browser's local storage on this device.
- Photos are shrunk to about 1024 px, stamped with the room and date, and saved on this device only (in the browser's IndexedDB storage). They are sent to Google only when you tap "Find extra tasks" (the first 4 of that room), directly from your browser with your own key, or through BY5's free-tries server (which keeps no copy) without one. "Start over" deletes them.
- A report or photo leaves your device only when you share or save it yourself.
- On Gemini's free tier, Google may use what you send to improve its products, so don't send anything you're not okay with.
- Shared links contain only the home type and room counts.

- **BY5 links:** after you share or save the report, a small note (you can hide it) offers "Find a cleaner" (BY5's find-a-pro page) and, for cleaning businesses, BY5's free sign-up; the footer links to find-a-pro too. Links carry UTM tags that say only which tool and spot the click came from (built in `js/by5-link.js`).

## Google Play

This app can also ship on Google Play as a Trusted Web Activity (TWA): a small Android app that opens the live site
(<https://move-out-checklist.eli-4c5.workers.dev/>) full screen in Chrome, with no browser bar.

- `android/twa-manifest.json`: the [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) config. Package name
  `app.by5.moveoutchecklist`, launcher name "Move-Out", version 1.0.0 (code 1).
- `android/.gitignore`: keeps signing keys and build outputs out of git.
- `play/listing.md`: store listing draft (name, descriptions, content rating, Data safety and App access answers, screenshot list).
- `play/icon-512.png` and `play/feature-graphic.png`: store graphics. Redraw with `python3 tools/make-play-images.py`.
- `privacy.html`: the privacy policy (linked in the footer; use its live address in Play Console).

The build happens **after the site is public**, because Bubblewrap downloads the icons from the live site and the
Android app checks `https://move-out-checklist.eli-4c5.workers.dev/.well-known/assetlinks.json` (a `.well-known/assetlinks.json` file in this repo) to open without a browser bar. Then, on a computer with Node:

1. `npm i -g @bubblewrap/cli`
2. In `android/`, create your own signing key (keep the file and its passwords safe; they are never committed):
   `keytool -genkeypair -v -keystore android.keystore -alias android -keyalg RSA -keysize 2048 -validity 10000`
3. In `android/`: `bubblewrap update --skipVersionUpgrade` (creates the Android project from `twa-manifest.json`),
   then `bubblewrap build`. Upload `app-release-bundle.aab` in Play Console.
4. In Play Console, open App integrity, copy the app signing key's SHA-256 fingerprint and paste it into
   `.well-known/assetlinks.json` in the user-site repo for `app.by5.moveoutchecklist`.

Bubblewrap's Android template targets API level 36, which Google Play requires for new apps (`twa-manifest.json` has no
target SDK setting; `minSdkVersion` is Bubblewrap's default, 24). For each new release, raise `appVersionCode` and
`appVersionName` (for example with `bubblewrap update`).

## Run locally

No build step and no dependencies. Serve the folder with any static file server, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

(Opening `index.html` straight from disk won't work in most browsers because it uses JavaScript modules.)

Run the tests (Node 18 or newer, nothing to install):

```sh
node --test
```

## Project layout

- `index.html`, `styles.css` - the page
- `js/data.js` - built-in checklist data
- `js/checklist.js` - building rooms, merging AI tasks, time and progress totals
- `js/share.js` - encoding the room choices in the link
- `js/gemini.js` - the Gemini API call, response schema and error messages
- `js/photos.js` - shrinking and date-stamping photos in the browser
- `js/exif.js` - reading the "date taken" from a photo
- `js/report.js` - building the shareable report and picking how to share it
- `js/store.js` - saving photos on the device (IndexedDB)
- `js/app.js` - the user interface
- `sw.js` - service worker for offline use (bump `CACHE_VERSION` when you change any app file)
- `manifest.webmanifest`, `icons/` - home-screen install
- `og-image.png` - link preview image; `tools/make-images.py` regenerates it and the icons (needs Pillow)
- `test/` - tests for the pure logic, the service worker and the install files

## License

MIT. See [LICENSE](LICENSE).

## Analytics

Anonymous usage stats go to PostHog (the same project BY5 uses) by plain `fetch`/`sendBeacon` calls in
`js/track.js`, with no PostHog script or SDK. Events: `app_opened`, `key_saved`, `first_result`,
`result_created`, `result_shared`, `result_failed`, `install_prompt_shown`, `installed`,
`by5_link_clicked`, `embed_loaded`, `webhook_sent`, `report_clicked`, `feature_used` (only `photo_report` and a count range) and `$exception` (errors, at most 5 a
session). Each carries a random ID stored on the device (`move-out-checklist-anon-id`), the app name and version, the page
address without query or hash, the referring domain, first-touch `utm_*` tags, platform (`web`, `installed` or
`twa`), a screen-width group and the browser language. Property values must be short tokens, so free text,
file contents, AI results, amounts and the Gemini key can't be sent. At most 200 events per device per day,
batched and sent when the page is hidden or every 20 events. No cookies, autocapture or session recording.

- **Turn it off for one person:** uncheck **Share anonymous usage stats** in Settings (stored as `move-out-checklist-analytics` = `off`).
  Browsers that send Global Privacy Control are never tracked, and neither is `localhost` or a `file:` page.
- **Turn it off everywhere or move it:** edit `analytics.host` and `analytics.key` in `js/config.js`. A blank key turns
  stats off. The key is PostHog's public client-side project key, made to be shipped in front-end code.
- **Sponsor slot:** `ads: { enabled: false }` in `js/config.js` and an empty, hidden `<aside id="sponsor-slot">` below
  results. No ad code is loaded. Update `privacy.html` and the Play Data safety form before turning it on.

## Embed

Any site can show the tool in an iframe with `?embed=1`; see `embed.html` for the copy-paste code:

```html
<iframe src="https://move-out-checklist.eli-4c5.workers.dev/?embed=1" loading="lazy" style="width:100%;border:0;min-height:640px" title="Move-Out Clean Checklist by BY5"></iframe>
```

Embed mode hides the header and footer and shows a small "Powered by BY5" link. The page posts
`{ source: 'by5-tool', app, type: 'ready' | 'resize' | 'result', height, summary }` to the parent window; `summary`
only holds coarse fields (a progress range (for example "50-74%"), never photos or report text).

## Webhook

In Settings, people can add their own https webhook address and press **Send test**. After each result the app
POSTs `{ app, version, created_at, result }` as JSON to that address (falling back to a `no-cors` request when the
address doesn't allow browser requests). It sends your checklist progress (home type, rooms, items done and left, deposit-sensitive items left and time left). Never the photos. The Gemini key is never sent. Code: `js/webhook.js`.

## SEO and AI visibility

- `index.html` has a plain title and description, a canonical link, Open Graph and Twitter tags, `SoftwareApplication`
  and `FAQPage` JSON-LD, a visible "What this does" section and `<noscript>` text.
- `llms.txt` describes the tool for AI assistants (llmstxt.org format), and `sitemap.xml` lists the app, privacy and
  embed pages. `robots.txt` lives at the site root, not here.
- `test/seo.test.js` checks all of this.
