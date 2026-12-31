# Agape

> **Agape** (*ἀγάπη*, Greek) is the highest form of love—selfless, unconditional, and sacrificial love, used in the New Testament to describe God's love for humanity and the love believers are called to show one another.

Grow in faith, one day at a time. A personal Bible reading tracker (HTML, CSS, vanilla JavaScript) with optional Firebase Auth & Cloud Firestore sync.

> This project is vibe coded.

## Run it
- **Live site:** https://agape-3bfe2.web.app
- **Deploy updates:** `firebase deploy` (configured via `firebase.json`, `firestore.rules`, and `.firebaserc`).
- **Local preview (optional):** `python3 -m http.server 8000`

## First steps
1. Settings > Import Excel (.xlsx).
2. Check the preview: date range, year, skipped rows, columns.
3. Save. Export a JSON backup from time to time, or sign in with Google in Settings > Cloud sync (Firebase) to sync across devices.

## How it behaves
- Data is stored locally in this browser (`localStorage`) so the app works offline. Clearing browser data erases local data unless synced or backed up.
- Opening from a file and opening from a web address are separate storage. Move between them with a JSON backup or Firebase sync.
- When signed in with Google (Settings > Cloud sync), schedules, completion marks, reflections, and settings sync to Cloud Firestore (`users/{uid}/agape/data`) in real time.
- A streak counts scheduled days with every assigned reading done. Today does not break it until the day is over. Marking an earlier day later counts toward the streak.
- Activity counts readings on the day you marked them.
- A blank reading stays blank. It is not counted or filled in.
- If NT and Psalms are in separate columns, they are shown as one assignment joined with "; ".
- Replacing a schedule keeps completion marks and reflections by date.

## Reminders
The browser must allow notifications, and Agape must be open. A closed app cannot remind you. Background tabs may be delayed. Android browsers need the app served over HTTPS.

## Excel import
Reads `.xlsx` (save `.xls` or Google Sheets files as `.xlsx`). Handles a date/OT/NT table, month headings with day numbers, one sheet per month and side-by-side months. Columns can be changed in the preview.
Uses the bundled `read-excel-file` library (MIT).

## Layout
`js/storage.js` data · `js/firebase/` Auth & Firestore sync · `js/stats.js` calculations · `js/excel.js` parsing · `js/importer.js` preview · `js/ui.js` shared components · one file per screen (`dashboard.js`, `schedule.js`, `journal.js`, `settings.js`) · `sw.js` offline cache (change `CACHE` when releasing).
