# Move-Out Clean Checklist

A free, room-by-room move-out cleaning checklist that matches what landlords check before returning a deposit. Add photos of a room and AI adds the specific things it sees.

For renters moving out, landlords, and turnover or vacation-rental cleaners.

## What it does

- **Works without AI.** Pick your home type and rooms (kitchen, appliances, bathrooms, bedrooms, living room, dining, laundry, entry and halls, garage, outdoor or patio) and get a thorough built-in checklist for each room, plus a "whole home and handover" section (trash, keys and remotes, final walkthrough photos, forwarding address).
- **Deposit-sensitive items are marked**, and you can show only those.
- **Optional AI photo tips.** Add 1 to 4 photos of a room. Google Gemini, using your own free key, adds extra tasks it can see (like "grease on range hood filter" or "soap scum on tub") with a priority and a time estimate. They are marked "From your photos".
- **Check items off** as you go. Progress and estimated time left update live and are saved in your browser.
- **Print** a clean checklist with boxes.
- **Copy a link** to the checklist. The link holds the room choices only (no photos, no checkmarks), so a landlord can send the same list to a tenant.

## How to use

1. Pick your home type and adjust the rooms.
2. Work through each room and tick items off. Use "Show only deposit-sensitive items" if time is short.
3. Optional: open Settings, add your free Gemini key, then add photos in a room and tap "Find extra tasks".

## Privacy

- There is no server and no account. Everything runs in your browser.
- Your checkmarks, room choices, AI tasks, Gemini key and model setting are saved only in your browser's local storage on this device.
- Photos are shrunk to about 1024 px and kept in memory only. They are sent to Google only when you tap "Find extra tasks", directly from your browser using your own key.
- On Gemini's free tier, Google may use what you send to improve its products, so don't send anything you're not okay with.
- Shared links contain only the home type and room counts.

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
- `js/photos.js` - shrinking photos in the browser
- `js/app.js` - the user interface
- `test/logic.test.js` - tests for the pure logic

## License

MIT. See [LICENSE](LICENSE).
