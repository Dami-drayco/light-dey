# PRD — LightDey: Live Power Map & Area Light Ratings for Nigeria
### Detailed Product Requirements Document · v2.0 · 2026-12-11 · Owner: Damilare

---

## 1. Product summary

**LightDey** is a mobile-first Progressive Web App (PWA) where Nigerians crowdsource live electricity status ("light") for their area, and anyone can check any area in Nigeria in real time. Accumulated history produces an **Area Light Score (0–100, grade A–E)** used for **rent recommendations**.

**Pitch:** *Waze for NEPA light — live, crowdsourced, rated by area.*

**Problem:** Power in Nigeria is unreliable and varies street-by-street (different transformers/feeders). No live source tells you if a specific area has light. People waste fuel/time guessing, and renters choose homes with zero data on light reliability — often the biggest quality-of-life factor — trusting agents who may lie.

## 2. Users & personas

1. **Resident** — "Is there light at home before I leave work?"
2. **Visitor/commuter** — "Should I charge my phone before going there?"
3. **Generator owner** — "Buy fuel now, or wait? Light usually returns by 8."
4. **House hunter** — "Which areas in Ibadan have the best light for ₦400k/year rent?"
5. **Small business owner** — plan hours, fuel budget, shop location.
6. **Student** — hostels/areas with light for night reading.

## 3. Goals / non-goals

**Goals:** (1) live status for any Nigerian area, trustworthy within minutes; (2) Light Score per area for rent decisions; (3) runs on low-end Android, tiny data, no Play Store; (4) all 36 states + FCT and 774 LGAs structured from day one.

**Non-goals:** DisCo integration/fault reporting; exact-address tracking; native apps initially; payments in V1–V2.

## 4. Scope by version

### V1 — Personal tracker
- One-tap report for your area; personal history (hrs/day, weekly chart); generator fuel calculator; GPS or manual area pick; PWA + dark mode + offline queue.

### V2 — Community live map
- Shared live zone status; browse State → LGA → Area; map view; search; follow areas + alerts; trust system; badges/streaks/leaderboards.

### V3 — Light Score & rent helper
- Score + grade per area; area profile pages; rent ranking by state/LGA/budget; compare two areas; state leaderboards; inverter/solar payback calculator.

## 5. Nigeria coverage model

- Hierarchy: **State (37) → LGA (774) → Area/Zone (crowdsourced, unlimited)**.
- Seed all states + LGAs at launch (official list). Seed major-city neighbourhoods; elsewhere first reporter creates the area (with duplicate-merge moderation).
- Zone ≈ transformer/feeder size (~500m–1km grid). GPS snapped to zone; exact coordinates never stored/shown.
- Every area page exists from day one; empty areas show "No reports yet — be the first."
- Rollout: one dense launch area → Lagos-wide → Abuja/PH/Ibadan/Kano → nationwide via user-created areas.

## 6. Light Score & rent recommendation

**Score (rolling 30 days):** avg hrs/day 40% · uptime % 25% · night availability (7pm–7am) 15% · predictability 10% · outage frequency 10%.
**Grades:** A ≥80 · B 65–79 · C 50–64 · D 35–49 · E <35.
**Confidence gate:** publish only after ≥14 days history AND ≥50 reports; else "Collecting data…".
**Rent helper:** pick state/LGA + budget → areas ranked by score (score, grade, hrs/day, night %, confidence). Compare mode: two areas side-by-side. Insight copy: e.g. "Area X is ₦100k/yr cheaper but 4 fewer hrs/day ≈ ₦X more fuel/month."

## 7. User stories & acceptance criteria

**US-1 Report:** As a resident, I tap one button to report light came/went.
- AC: report completes in <5s; area auto-detected by GPS or saved home area; works offline (queued, original timestamp kept); confirmation feedback shown.

**US-2 Check my area:** As a resident, I open the app and instantly see my area's status.
- AC: status + freshness ("5 mins ago · 12 people") visible without scrolling; stale (>3h) shows "unknown" + prompt to report.

**US-3 Browse anywhere:** As a visitor, I browse State → LGA → Area or search any area.
- AC: all 37 states/774 LGAs browsable; each area row shows 🟢/🔴/⚪, freshness, reporter count; search returns results as I type.

**US-4 Map:** As a user, I see zones coloured by status and tap for detail.
- AC: green/red/grey zones; tap opens area summary; map usable on slow 3G (lightweight tiles).

**US-5 Alerts:** As a follower, I'm notified when my area's status flips.
- AC: follow/unfollow any area; alert within ~1 min of confirmed flip; no spam (debounced, max frequency cap).

**US-6 Rent ranking:** As a house hunter, I rank areas by Light Score within state/budget.
- AC: only confidence-gated scores ranked; each result shows score breakdown + confidence; compare two areas side-by-side.

**US-7 Trust:** As a user, one fake report can't flip my area.
- AC: status = recency-weighted majority; reports expire ~3h; rate limit per device/zone.

## 8. Screen specifications

1. **Home:** app name, your area name, giant status (🟢 LIGHT DEY / 🔴 NO LIGHT / ⚪ UNKNOWN), freshness + reporter count, two big report buttons, today's hours so far, quick links (Browse, Map, Rent Helper).
2. **Browse:** state list (searchable) → LGA list → area list with live status chips; state summary header ("% of reporting areas with light now").
3. **Map:** full-screen map, coloured zone pins/clusters, tap → bottom sheet with status + "View area".
4. **Area detail:** live status, last-24h timeline bar, today/7-day hours, Light Score card (V3) or "collecting data" progress, follow button, report buttons, top reporters.
5. **Rent Helper (V3):** state/LGA + budget filters → ranked area cards; compare tray (pick 2) → side-by-side breakdown.
6. **Profile:** home area setting, my reports, streak/badges, followed areas, settings (notifications, language flavour).
7. **Onboarding (3 screens max):** what it is → pick/detect your area → first report prompt. Skippable; no account wall.

## 9. Design requirements

- **Mobile-first**, one-handed use, big tap targets (≥48px), readable in sunlight.
- **Dark mode default** (battery + night checking); light mode available.
- **Colours:** green = light dey, red = no light, grey = unknown; dark neutral background; one accent colour for brand/actions.
- **Copy:** clear English with light pidgin flavour ("Light dey", "No light", "Light just come"). Never confusing.
- **Performance:** first load target <200KB compressed where feasible; status checks tiny JSON; no heavy images; skeleton loading states.
- **Accessibility:** status never by colour alone (icon + text), sufficient contrast, large type for status.

## 10. Functional requirements

- FR-1 GPS zone detection + manual State→LGA→Area picker + saved home area.
- FR-2 One-tap on/off report; confirm-existing-status tap; offline queue with sync.
- FR-3 Recency-weighted majority status engine; 3h expiry; per-device rate limiting.
- FR-4 Browse/search/map over full Nigeria hierarchy; area detail with 24h timeline.
- FR-5 Follow areas + flip alerts (push where available, in-app otherwise).
- FR-6 Daily stats aggregation per zone (hours on, night hours, outage count).
- FR-7 Light Score computation + confidence gate + grades + 30-day trend.
- FR-8 Rent ranking + compare.
- FR-9 Gamification: streaks, badges, per-area top reporters.
- FR-10 Admin/moderation: merge duplicate areas, rename, flag abuse, view zone health.
- FR-11 Shareable area status links (WhatsApp-friendly preview text).

## 11. Non-functional requirements

- Low-end Android (2GB RAM), slow 3G usable; PWA installable; offline shell.
- Scale target: 100k DAU; pre-aggregated cached zone status; append-only report rows.
- Privacy: zone-level only; coordinates snapped & discarded; no exact addresses.
- Reliability: cached status reads; graceful offline degradation.
- Cost: free tiers first (Supabase, Vercel, OpenStreetMap/Leaflet — no paid map keys).

## 12. Recommended tech stack

- **Frontend:** React (Next.js) + Tailwind CSS, PWA (service worker, manifest). *Alternative for pure beginner build: vanilla HTML/CSS/JS V1, migrate to React in V2.*
- **Backend/DB:** Supabase (Postgres, realtime subscriptions, row-level security, optional auth).
- **Maps:** Leaflet + OpenStreetMap tiles.
- **Hosting:** Vercel (frontend) + Supabase (backend).
- **Seed data:** official Nigeria states/LGAs list (774 LGAs) as JSON seed.

## 13. Data model

- `states(id, name)` · `lgas(id, state_id, name)` · `zones(id, lga_id, name, centre_lat, centre_lng, grid_cell)`
- `reports(id, zone_id, device_id, user_id?, status[on|off], source[gps|manual|confirm], created_at)`
- `zone_status(zone_id, status, confidence, reporter_count, updated_at)` — pre-aggregated
- `zone_daily_stats(zone_id, date, hours_on, night_hours, outage_count, report_count)`
- `area_scores(zone_id, score, grade, confidence, computed_at)`
- `users(id, home_zone_id, streak, badges)` · `follows(user_id, zone_id)`

## 14. Metrics

Zones with ≥10 reports/day (density) · % active zones fresh <60min · weekly reporter retention · areas with published scores by state · rent comparisons run · alert opt-ins.

## 15. Risks & mitigations

Cold start → one dense launch area + solo-useful V1 + WhatsApp share links. Fake reports → majority/expiry/rate-limit/reputation. Indoor GPS error → zone snapping + manual pick. Negativity bias (only reporting outages) → prompts + streaks for both directions. Premature score trust → confidence gate. Costs → aggregation/caching/free tiers.

## 16. Monetisation (V3+)

Light ads · premium alerts/multi-follow · business dashboards · anonymised area-reliability insights for property platforms.

## 17. Open questions

Launch neighbourhood? · Device-only identity vs account to report (assumed device-only + optional account) · Rent ranges: crowdsource vs partner later · Alerts: PWA push vs WhatsApp (reach vs cost).
