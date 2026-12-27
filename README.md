# Agape
Grow in faith, one day at a time. A personal Bible reading tracker (HTML, CSS, vanilla JavaScript).

## Run it
- **Computer:** unzip and open `index.html`.
- **Local server (needed for offline caching and install):** `python3 -m http.server 8000`, then open http://localhost:8000
- **Phone:** host the folder on any static HTTPS host and open the address. Each browser and address keeps its own data.

## First steps
1. Settings > Import Excel (.xlsx).
2. Check the preview: date range, year, skipped rows, columns.
3. Save. Export a JSON backup from time to time.

## How it behaves
- Data lives only in this browser (LocalStorage). Clearing browser data erases it.
- Opening from a file and opening from a web address are separate storage. Move between them with a backup.
- A streak counts scheduled days with every assigned reading done. Today does not break it until the day is over.
  Marking an earlier day later counts toward the streak.
- Activity charts count readings on the day you marked them.
- A blank reading stays blank. It is not counted or filled in.
- If NT and Psalms are in separate columns, they are shown as one assignment joined with "; ".
- Replacing a schedule keeps completion marks and reflections by date.

## Reminders
The browser must allow notifications, and Agape must be open. A closed app cannot remind you. Background tabs may be
delayed. Android browsers need the app served over HTTPS. For Android, replace `notifier` in `js/reminders.js`
with native notifications.

## Excel import
Reads `.xlsx` (save `.xls` or Google Sheets files as `.xlsx`). Handles a date/OT/NT table, month headings with
day numbers, one sheet per month and side-by-side months. Columns can be changed in the preview.
Uses the bundled `read-excel-file` library (MIT).

## Layout
`js/storage.js` data · `js/stats.js` calculations · `js/excel.js` parsing · `js/importer.js` preview ·
`js/ui.js` shared components · one file per screen · `sw.js` offline cache (change `CACHE` when releasing).
