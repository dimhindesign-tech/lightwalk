/**
 * Demo walk: "Alfama at last light", Lisbon. Baixa → Sé → Portas do Sol → Graça → Senhora do Monte,
 * timed so the finale lands in golden hour on the most recent evening.
 * Track = hand-traced waypoints (works offline), densified with light GPS noise.
 * Photos = Wikimedia Commons images near each spot (with credit) when online, otherwise
 * generated stand-ins clearly marked as such.
 */
import { CURATED, commonsNear } from './spots';
import { lightWindows, sunPos } from './sun';
import { distance, lerpLngLat, type LngLat } from './geo';
import { uid, type Photo, type TrackPoint } from './db';
import { finishWalk } from './walks';
import { historical } from './weather';
import { C } from './tokens';

export const WAYPOINTS: LngLat[] = [
  [-9.1365, 38.7076], [-9.1366, 38.7081], [-9.1367, 38.7086], // Praça do Comércio → Arco
  [-9.1355, 38.7088], [-9.1343, 38.7090], [-9.1336, 38.7094], [-9.1333, 38.7097], // → Sé
  [-9.1327, 38.7100], [-9.1320, 38.7104], [-9.1312, 38.7110], [-9.1306, 38.7115], [-9.1302, 38.7118], // Rua Augusto Rosa → Santa Luzia
  [-9.1300, 38.7122], [-9.1299, 38.7125], // Portas do Sol
  [-9.1295, 38.7131], [-9.1291, 38.7138], [-9.1292, 38.7144], [-9.1298, 38.7150], [-9.1305, 38.7156], [-9.1311, 38.7160], [-9.1315, 38.7163], // → Graça
  [-9.1312, 38.7168], [-9.1313, 38.7174], [-9.1318, 38.7179], [-9.1323, 38.7184], [-9.1327, 38.7188], [-9.1329, 38.7190], // → Senhora do Monte
];
const STOPS = ['lx-arco-augusta', 'lx-se', 'lx-portas-sol', 'lx-graca', 'lx-senhora-monte'];
const DWELL = [3, 4, 6, 6, 9].map((m) => m * 60000);
const SPEED = 1.05; // m/s, unhurried

/** Densify the polyline to ~1 point every 5 s of walking. */
function densify(pts: LngLat[]): LngLat[] {
  const out: LngLat[] = [];
  for (let i = 1; i < pts.length; i++) {
    const d = distance(pts[i - 1], pts[i]);
    const n = Math.max(1, Math.round(d / (SPEED * 5)));
    for (let k = 0; k < n; k++) out.push(lerpLngLat(pts[i - 1], pts[i], k / n));
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** The latest evening golden window that has already finished (so weather history exists). */
function demoFinaleTime(): Date {
  const [lng, lat] = WAYPOINTS[WAYPOINTS.length - 1];
  for (let d = 0; d < 4; d++) {
    const day = new Date(Date.now() - d * 86400000);
    const w = lightWindows(day, lat, lng).find((w) => w.phase === 'golden' && w.kind === 'evening' && w.end.getTime() < Date.now());
    if (w) return new Date(w.start.getTime() + (w.end.getTime() - w.start.getTime()) * 0.45);
  }
  return new Date(Date.now() - 86400000);
}

/** Abstract stand-in image (NOT a user photo, so styling is allowed). */
async function standIn(name: string, i: number): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 900);
  sky.addColorStop(0, ['#2b2f9e', '#4a5fa8', '#e8642c', '#f2b33d', '#f7a35c'][i % 5]);
  sky.addColorStop(1, '#ffd9a0');
  g.fillStyle = sky; g.fillRect(0, 0, 1200, 900);
  g.fillStyle = 'rgba(255,240,200,.85)'; g.beginPath(); g.arc(300 + i * 140, 560 - i * 40, 70, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#17130f';
  let x = 0; const rnd = (n: number) => (Math.sin(n * 91.7 + i * 13.3) + 1) / 2;
  while (x < 1200) { const w = 40 + rnd(x) * 90, h = 160 + rnd(x + 1) * 260; g.fillRect(x, 900 - h, w - 4, h); x += w; }
  g.fillStyle = 'rgba(243,241,236,.9)'; g.font = '500 34px "Space Grotesk Variable", sans-serif';
  g.fillText(name, 40, 70); g.font = '20px "Space Mono", monospace'; g.fillText('DEMO STAND-IN IMAGE', 40, 104);
  return new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.86));
}

async function commonsBlob(lat: number, lng: number): Promise<{ blob: Blob; credit: string; w: number; h: number } | null> {
  const imgs = await commonsNear(lat, lng, 150, 3);
  for (const im of imgs) {
    try {
      const r = await fetch(im.thumb);
      if (!r.ok) continue;
      const blob = await r.blob();
      const bmp = await createImageBitmap(blob);
      if (bmp.width < bmp.height * 0.9) continue; // prefer landscape for the demo
      return { blob, credit: `${im.title} · ${im.author} · ${im.license} · Wikimedia Commons`, w: bmp.width, h: bmp.height };
    } catch { /* try next */ }
  }
  return null;
}

export async function createDemoWalk(onStep?: (s: string) => void) {
  onStep?.('Tracing the route');
  const dense = densify(WAYPOINTS);
  const stops = STOPS.map((id) => CURATED.find((s) => s.id === id)!);
  // index of the dense point nearest to each stop
  const stopIdx = stops.map((s) => { let bi = 0, bd = Infinity; dense.forEach((p, i) => { const d = distance(p, [s.lng, s.lat]); if (d < bd) { bd = d; bi = i; } }); return bi; });

  // timestamps: walk at SPEED, dwell at stops; then shift so the finale arrival = golden mid
  const track: TrackPoint[] = [];
  let t = 0;
  dense.forEach((p, i) => {
    if (i > 0) t += (distance(dense[i - 1], p) / SPEED) * 1000;
    const jitter = () => (Math.random() - 0.5) * 0.00004;
    track.push({ t, lng: p[0] + jitter(), lat: p[1] + jitter(), acc: 6 + Math.random() * 6, spd: SPEED });
    const si = stopIdx.indexOf(i);
    if (si >= 0) {
      for (let k = 1; k <= DWELL[si] / 15000; k++) { t += 15000; track.push({ t, lng: p[0] + jitter() / 2, lat: p[1] + jitter() / 2, acc: 8, spd: 0.1 }); }
    }
  });
  const finaleArrive = track[stopIdx[stopIdx.length - 1]].t;
  const shift = demoFinaleTime().getTime() - finaleArrive;
  track.forEach((p) => (p.t += shift));

  onStep?.('Developing photos');
  const photos: Photo[] = [];
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i];
    const at = track[stopIdx[i]].t + DWELL[i] * 0.6;
    const c = await commonsBlob(s.lat, s.lng).catch(() => null);
    const blob = c?.blob ?? (await standIn(s.name, i));
    photos.push({ id: uid(), walkId: '', blob, t: at, lng: s.lng + 0.00008, lat: s.lat - 0.00005, w: c?.w ?? 1200, h: c?.h ?? 900, spotId: s.id, camera: 'Demo', credit: c?.credit ?? 'Generated stand-in image (demo)' });
  }

  onStep?.('Reading the weather');
  const mid = track[Math.floor(track.length / 2)];
  const weather = await historical(mid.lat, mid.lng, new Date(mid.t)).catch(() => null);

  onStep?.('Scoring');
  const visits = stops.map((s, i) => ({ spotId: s.id, t: track[stopIdx[i]].t + 46000 }));
  const res = await finishWalk({ title: 'Alfama at last light', track, photos, plannedSpotIds: STOPS, visits, lingers: 4, lingerMaxMs: DWELL[4], weather, demo: true });
  const sp = sunPos(new Date(finaleArrive + shift), 38.719, -9.1329);
  console.info('[demo] finale sun altitude', sp.altitude.toFixed(1));
  return res;
}
export const DEMO_ACCENT = C.amber;
