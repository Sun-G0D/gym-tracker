# Plan and decisions

Status: all five stages are built. Remaining: the on-phone checklist in the README.

1. Data model and calculations: `src/lib`
2. Logging: `src/screens/Workout.tsx`, `src/ui`
3. Import and backup: `src/import`
4. Progress: `src/lib/progress.ts`, `src/screens/Progress.tsx`
5. Offline: `vite.config.ts`

## Decisions

- **A workout is one record.** Exercises and sets sit inside it, so every change is a single write.
- **Plates are stored, totals are not.** Changing the bar weight corrects all history. It starts at 10 lb, the user's estimate.
- **Two copies while a workout is open.** IndexedDB commits a moment after a tap, so `src/lib/live.ts` also writes the open workout to localStorage and restores it on launch.
- **Stopwatch from timestamps.** Nothing is counted, so locking the phone cannot break it. "Start set" saves true rest. Skipping it saves "set to set", which includes lifting time.
- **Estimated max = weight × (1 + reps / 30).** First segment only, without extra reps. The weaker side counts for left/right sets. Over 12 reps is drawn hollow.
- **Overall strength** averages each exercise against its first two sessions. A skipped week keeps the last value, so missing a lift does not look like a change. Imported sets marked uncertain are left out until confirmed.
- **The app does not read free-form notes.** An AI converts them to a fixed format and the app validates it. Backups use the same format.
- **Updates wait for a tap**, so a new version never reloads the page mid-set.

## Changing the data model

Never edit `version(1)` in `src/lib/db.ts`. Add `version(2)` with an upgrade function, and raise `VERSION` in `src/import/format.ts` if the file format changes.

## Known

- `npm audit` reports moderate issues in `workbox-build`. It runs only at build time and is not part of the app.
- iPhone web apps cannot vibrate or alert while locked. That would need a native app.
