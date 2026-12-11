# LightDey ⚡

**Live NEPA light map for Nigeria — crowdsourced, real-time, rated by area.**

LightDey lets anyone report with one tap whether there is electricity ("light") in their area, and anyone can check the live status of any area in Nigeria before rushing home, visiting someone, buying generator fuel, or renting a house. Report history builds an **Area Light Score (0–100, grade A–E)** for every neighbourhood, powering **rent recommendations**: rank areas by how reliable the light actually is.

## Features

- **One-tap reporting** — "Light just come" / "Light just go", GPS zone detection, offline queue, no account required
- **Live status everywhere** — all 36 states + FCT and all 774 LGAs structured from day one; browse State → LGA → Area, search, or use the map
- **Long-duration handling** — "Light dey since Tue 7:42pm · 2 days 14 hrs", gradual confidence decay, one-tap "Light still dey?" confirmations, honest greyed "last known" for stale areas
- **Trust system** — recency-weighted majority vote, report expiry, per-device rate limiting; one fake report can't flip an area
- **Area Light Score** — rolling 30 days: avg hours/day (40%), uptime (25%), night availability (15%), predictability (10%), outage frequency (10%); published only after enough data, with a confidence label
- **Rent helper** — filter by state/LGA/budget, rank areas by score, compare two areas side by side with a fuel-cost verdict
- **Shareable report cards** — polished graphic cards (square + 9:16) for X/WhatsApp/Instagram with QR link back to the area's live page
- **Mobile-first PWA** — installable, dark-friendly, designed for low-end Android phones and slow networks; code-split so first load stays light
- **Extras** — generator fuel & inverter payback calculators, follow-area alerts, reporter streaks and badges

## Tech stack

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS, PWA (vite-plugin-pwa)
- **Backend:** Firebase / Firestore with realtime listeners
- **Maps:** Leaflet + OpenStreetMap
- **Share cards:** Canvas rendering + QR codes

## Getting started

```bash
bun install     # or npm install
bun run dev     # start dev server on http://localhost:3000
bun run build   # production build
bun run lint    # typecheck (tsc --noEmit)
```

Firebase configuration lives in `firebase-applet-config.json`; Firestore security rules are in `firestore.rules`. Copy `.env.example` to `.env` for any local overrides.

## Project structure

```
src/
  components/   Home, Browse, Map, Rent Helper, Profile, modals, share cards
  data/         Nigeria hierarchy (37 states, 774 LGAs) + seed zones
  hooks/        App store (reports, follows, alerts), online/PWA hooks
  lib/          Firebase setup, power/status engine, share-card canvas
  types/        Shared TypeScript types
```

## Status

Early build (v0.1.0). Demo seed data is included so the app is explorable immediately; live reports sync through Firestore.
