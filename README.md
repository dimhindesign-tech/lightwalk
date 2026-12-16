# Lightwalk: v1 prototype

Photo walks that follow the light. Record a walk, get rewarded for stopping at good spots,
then replay it on a 3D map with a camera-carrying avatar, under the real sun of that moment.

This is a **working prototype** (React + Vite PWA). The design will change; all styling comes
from tokens, so a restyle is mostly two files (see *Changing the design*).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also on your LAN with --host)
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ on http://localhost:4173
```

You'll need Node 20 or later. Camera, compass and GPS work only over **HTTPS** (or `localhost`).
To try it on a phone, deploy `dist/` to any static host (Netlify, Vercel, GitHub Pages,
Cloudflare Pages); `base: './'` makes it work from any sub-path.

### Try it without walking
1. **Walks → Load the demo walk**: *Alfama at last light*, Lisbon, 5 spots, timed to the most
   recent evening golden hour. Photos come from Wikimedia Commons with credits. Offline, the app
   uses generated stand-in images that are clearly labelled.
2. **Replay in 3D**: follow, orbit or top camera, at 30, 60 or 120× speed. The walk pauses at each photo.
3. **Poster**: Cyanotype, Contact sheet, Riso gradient or Negative strip. Export as PNG or PDF, or share.
4. **Rec → Simulate**: replays your plan (or the demo route) at 8× through the real recorder,
   so you can test checkpoints, XP and the Develop screen indoors.

## What's in v1

| Feature | Where | Notes |
|---|---|---|
| Recording | `lib/recorder.ts`, `screens/RecordScreen.tsx` | GPS filter, checkpoints, photos (EXIF time/GPS), Wake Lock, pocket mode, crash-safe draft |
| No-GPS fallback | Rec → Draw route | Tap the map to draw the route; drawn walks earn no XP |
| 3D replay | `screens/ReplayScreen.tsx`, `map/avatar.ts` | Three.js custom layer; sky, light, theme and avatar shadow follow the sun at the walk's time and its weather |
| Spots | `lib/spots.ts` | 19 curated Lisbon spots, **Find spots here** (Overpass with a safety filter), Commons inspiration photos with credits, **long-press to suggest a spot** |
| Plan a golden or blue walk | `lib/plan.ts` | Puts the best spot facing the sun last; foot routing via FOSSGIS OSRM; straight-line fallback |
| Light and weather | `lib/sun.ts`, `lib/weather.ts`, `lib/lightScore.ts`, Light tab | Golden −4…+6°, blue −6…−4°, light score 0–100, 24 h forecast, moon, golden-hour alert |
| Game layer | `lib/game.ts`, `lib/walks.ts`, Me tab | XP, levels, 15 badges, weekly challenge, explored map (H3 res 11), cameras and outfits to unlock |
| Offline | `lib/offline.ts`, Map → Offline | Saves tiles, terrain and labels for the area on screen; service worker serves cached files first; all data in IndexedDB |
| AR viewfinder | `screens/ARScreen.tsx`, `lib/ar.ts` | Camera, compass and gyro; today's sun path with golden and blue segments; target spot; falls back to a sun-path chart |
| Walk poster | `lib/poster.ts` | 4 templates × 3 sizes; PNG, PDF (pdf-lib); textures are never applied to user photos |
| Privacy | Me → Privacy | Walks private; privacy zones trimmed from posters and GPX; GPS removed from shared photos |
| Low-quality mode | Me → Settings | No terrain or 3D buildings, 1× pixels; switches on automatically if replay drops below about 24 fps |

## Structure

```
src/
  App.tsx            shell: one persistent map, tab bar, overlays, light driver
  store.ts           UI/session state (zustand); settings in localStorage
  styles.css         ALL CSS tokens + components (themes via html[data-theme])
  lib/               pure logic: sun, weather, light score, spots, plan, game, walks, poster, AR math, offline, demo
  services/          device services, one file each (see services/README.md)
  map/               style (from tokens), controller (single map), avatar (Three.js layer)
  components/        Icon, Sheet, WalkCard (film strip), LightBanner, Toasts…
  screens/           Map, Spot, Plan, Record, Develop, Walks, WalkDetail, Replay, Poster, Light, Me, AR, Offline, SubmitSpot
```

**Device services.** Nothing outside `src/services/` touches GPS, camera, compass, haptics,
notifications, storage or wake lock. Moving to Capacitor means replacing those files with plugin
calls; the signatures stay the same.

## Changing the design
- `src/styles.css`: colours, type, spacing, radius, motion, theme states, components.
- `src/lib/tokens.ts`: the same palette for JavaScript (map style, posters, AR, Three.js).
- `src/map/style.ts`: map layers; `themePaint()` lists what changes per theme.
- Fonts: Space Grotesk, Space Mono and Doto via `@fontsource` (bundled, so they work offline).

## Data sources and licences
- Map: © OpenStreetMap contributors (ODbL), vector tiles by OpenFreeMap / OpenMapTiles. OSM-derived spots are stored apart from user spots (`source: 'osm'`).
- Terrain: AWS Terrain Tiles (Mapzen, USGS and others), attribution required.
- Weather: Open-Meteo, data CC BY 4.0. **The free API is non-commercial**; switch to a paid plan before the app earns money.
- Spot photos: Wikimedia Commons, with author and licence shown for each image.
- Routing: FOSSGIS OSRM (`routing.openstreetmap.de`). Fine for a prototype; self-host OSRM or Valhalla before launch.
- Overpass: called only when you tap *Find spots here*. Use a proxy or cache server before launch.

## Known limits (honest list)
- **Screen-on recording.** A web app loses GPS when the screen locks, iPhone especially.
  Pocket mode dims the screen; locked-screen tracking comes with the Capacitor build.
- **Avatar** is procedural (cap, camera, walk, idle and photo poses, 5 camera bodies). A rigged
  glTF character (Quaternius, CC0) can replace `buildFigure` in `map/avatar.ts`.
- **Shadows:** only the avatar casts one. MapLibre buildings can't cast shadows.
- **AR** uses sensors, not WebXR (iPhone has none). Compass accuracy varies; use the align slider.
- **PMTiles fallback** isn't wired yet. Offline uses cached OpenFreeMap tiles.
- **Alerts** fire only while the app is open (PWA limit). Native alerts come with Capacitor.
- No accounts, sync, social or heatmap: those are v2 (Supabase), as planned.
