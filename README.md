# Glide 🎯 — lose 50kg in 2027

A no-build, offline-first PWA for a 2027 weight-loss goal. All data stays on the device (localStorage). Export a backup from the **Me** tab.

## Features
- **Glide Path**: your smoothed trend weight vs the plan line, ahead/behind, projection, milestones
- **Food diary**: calendar, barcode scan, manual meals, optional calories via [Open Food Facts](https://world.openfoodfacts.org)
- **Weight**: weigh-ins, waist, BMI, daily reminder
- **Move**: steps chart, manual entry, iOS Shortcut paste, `?steps=` / `?weight=` URL import
- **Me**: profile + change history, water/fasting reminders, nudge-a-friend share messages

## Run locally
```
python3 -m http.server 8000
```
Then open http://localhost:8000.

## Known limits
- No web API for Apple Health or Health Connect, so steps are manual or pasted from a Shortcut
- Reminders only fire while the app is open or in the background. Closed-app push needs a small server (planned)
