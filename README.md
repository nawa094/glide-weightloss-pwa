# Glide: lose 50 kg in 2027

An offline-first PWA for a 2027 weight-loss goal, written in TypeScript and built with Vite. All data stays on the device (localStorage). Export a backup from the **Me** tab.

## Features
- **Glide Path**: your smoothed trend weight against the plan line, ahead/behind, projection, milestones, daily calorie budget
- **Food diary**: calendar, barcode scan, manual entries, calorie lookup via [Open Food Facts](https://world.openfoodfacts.org)
- **Weight**: weigh-ins, waist, BMI, day-to-day change, daily reminder
- **Move**: steps chart, manual entry, iOS Shortcut paste, `?steps=` / `?weight=` URL import
- **Me**: profile + change history, water/fasting reminders, nudge-a-friend share messages, backup/restore

## Develop
```
npm install
npm run dev        # local dev server
npm test           # unit tests for the maths and import parsing
npm run typecheck
npm run build      # production build into dist/
```

## Layout
```
src/
  main.ts            router + startup
  types.ts           data model
  store.ts           localStorage state + change events
  maths.ts           trend, pace, plan line, TDEE, budget (pure, tested)
  dates.ts format.ts ui.ts icons.ts
  food-api.ts        Open Food Facts
  scanner.ts         barcode camera (BarcodeDetector or WASM ponyfill)
  notifications.ts   local reminders
  importer.ts        clipboard / URL import
  views/             one file per tab, plus the glide-path chart
public/              sw.js, manifest, icons (copied as-is)
tests/
```

## Deploy
Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes `dist/` to GitHub Pages.
The repo's **Settings → Pages → Source** must be set to **GitHub Actions**.

## Known limits
- No web API for Apple Health or Health Connect, so steps are manual or pasted from a Shortcut
- Reminders only fire while the app is open or in the background. Closed-app push needs a small server (planned)
