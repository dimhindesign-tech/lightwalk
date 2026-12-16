/**
 * Game layer (research brief 06). Rewards looking, not distance: no XP per km.
 *
 * Checkpoints: arrival radius = clamp(1.5 × GPS accuracy, 30, 60) m; exit = arrival + 15 m.
 * A spot counts as visited after ≥45 s inside (accuracy ≤50 m, speed ≤2 m/s) or a photo inside it.
 * Anti-cheat: drop fixes with accuracy >80 m or a jump >100 m/s; after any speed >3 m/s, nothing
 * counts for 60 s (vehicle); drawn walks earn no XP.
 */
import { latLngToCell, cellsToMultiPolygon } from 'h3-js';
import { db, uid, type Spot, type TrackPoint, type Walk } from './db';
import { distance, clamp } from './geo';
import { phaseOf, sunPos } from './sun';

/* ---------------- levels ---------------- */
export const xpForLevel = (n: number) => Math.round(100 * Math.pow(n, 1.6)); // total XP to reach level n+1
export function levelOf(total: number) {
  let lvl = 1, need = xpForLevel(1), prev = 0;
  while (total >= need) { lvl++; prev = need; need += xpForLevel(lvl); }
  return { level: lvl, into: total - prev, span: need - prev, next: need };
}

/* ---------------- XP table ---------------- */
export const XP = {
  visit: 20, firstVisit: 30, linger: 10, lingerMax: 3, walkDone: 50, photo: 10, photoMaxPerSpot: 5,
  submit: 25, submitApproved: 25, cell: 1, cellMax: 200, challenge: 100, lightMult: 1.5,
};

/* ---------------- badges ---------------- */
export interface BadgeDef { id: string; name: string; glyph: string; how: string }
export const BADGES: BadgeDef[] = [
  { id: 'first_light', name: 'First light', glyph: '01', how: 'Finish your first photo walk' },
  { id: 'golden_hunter', name: 'Golden hunter', glyph: 'GH', how: 'Visit 3 spots during golden hour in one walk' },
  { id: 'blue_hour', name: 'Blue hour', glyph: 'BH', how: 'Take a photo during blue hour' },
  { id: 'night_walker', name: 'Night walker', glyph: 'NW', how: 'Walk 30 min after dark' },
  { id: 'rain_shot', name: 'Rain shot', glyph: 'RS', how: 'Take a photo while it rains' },
  { id: 'fog_day', name: 'Fog day', glyph: 'FG', how: 'Walk when visibility is under 1 km' },
  { id: 'snow', name: 'Snow', glyph: 'SN', how: 'Take a photo while it snows' },
  { id: 'ten_in_one', name: 'Ten in one', glyph: '10', how: 'Visit 10 spots in one walk' },
  { id: 'new_district', name: 'New district', glyph: 'ND', how: 'Explore 50 new map cells in one walk' },
  { id: 'cartographer', name: 'Cartographer', glyph: 'CT', how: 'Explore 1,000 map cells' },
  { id: 'fog_lifter', name: 'Fog lifter', glyph: 'FL', how: 'Explore 250 map cells' },
  { id: 'slow_looker', name: 'Slow looker', glyph: 'SL', how: 'Linger 6 minutes at one spot' },
  { id: 'regular', name: 'Regular', glyph: 'RG', how: 'Walk on 4 different weeks' },
  { id: 'four_seasons', name: 'Four seasons', glyph: '4S', how: 'Walk in all four seasons' },
  { id: 'challenge_x', name: 'Challenger', glyph: 'CX', how: 'Complete a weekly challenge' },
];

/* ---------------- unlockables ---------------- */
export const CAMERAS = [
  { id: 'compact', name: 'Compact', level: 1 },
  { id: 'slr', name: 'Film SLR', level: 3 },
  { id: 'rangefinder', name: 'Rangefinder', level: 6 },
  { id: 'dslr', name: 'DSLR', level: 10 },
  { id: 'medium', name: 'Medium format', level: 15 },
] as const;
export type CameraId = (typeof CAMERAS)[number]['id'];
export const OUTFITS = [
  { id: 'field', name: 'Field jacket', color: '#b89a7a', badge: null },
  { id: 'graphite', name: 'Graphite', color: '#4a4a52', badge: null },
  { id: 'amber', name: 'Amber jacket', color: '#f2b33d', badge: 'golden_hunter' },
  { id: 'prussian', name: 'Prussian coat', color: '#1d3f6e', badge: 'blue_hour' },
  { id: 'lilac', name: 'Night lilac', color: '#b9a6e8', badge: 'night_walker' },
  { id: 'cyan', name: 'Cyanotype', color: '#3a6ea5', badge: 'cartographer' },
] as const;

/* ---------------- weekly challenges (on device in v1) ---------------- */
const THEMES = [
  { id: 'reflections', title: 'Reflections', brief: 'Puddles, windows, river: 3 reflections', photos: 3 },
  { id: 'doors', title: 'Doors', brief: 'Three doors with character', photos: 3 },
  { id: 'silhouette', title: 'Silhouettes', brief: 'A figure against a bright sky', photos: 1 },
  { id: 'long-shadows', title: 'Long shadows', brief: 'Shadows longer than the thing casting them', photos: 2 },
  { id: 'stairs', title: 'Stairs', brief: 'Stairs, steps, slopes', photos: 2 },
  { id: 'signs', title: 'Lettering', brief: 'Old signs and hand lettering', photos: 3 },
  { id: 'blue', title: 'Blue', brief: 'One colour: blue', photos: 2 },
  { id: 'windows', title: 'Lit windows', brief: 'Windows glowing at blue hour', photos: 2 },
  { id: 'tiles', title: 'Patterns', brief: 'Tiles, cobbles, repeats', photos: 3 },
  { id: 'trams', title: 'In motion', brief: 'Something moving, shot slow', photos: 1 },
  { id: 'frames', title: 'Frame in frame', brief: 'Arches, doorways, gaps', photos: 2 },
  { id: 'golden-face', title: 'Golden light', brief: 'One photo lit by low sun', photos: 1 },
];
export function weekIndex(d = new Date()) { return Math.floor((d.getTime() / 86400000 + 3) / 7); }
export function currentChallenge(d = new Date()) {
  const w = weekIndex(d);
  const t = THEMES[w % THEMES.length];
  const end = new Date((w * 7 - 3 + 7) * 86400000);
  return { ...t, week: w, endsAt: end };
}

/* ---------------- GPS filter ---------------- */
export class GpsFilter {
  private last: TrackPoint | null = null;
  vehicleUntil = 0;
  /** Returns the fix if it should be kept, else null. `counts` = may earn rewards now. */
  push(p: TrackPoint): { keep: boolean; counts: boolean } {
    if ((p.acc ?? 0) > 80) return { keep: false, counts: false };
    if (this.last) {
      const dt = Math.max(0.5, (p.t - this.last.t) / 1000);
      const d = distance([this.last.lng, this.last.lat], [p.lng, p.lat]);
      const v = d / dt;
      if (v > 100 || (d > 100 && dt <= 1)) return { keep: false, counts: false }; // teleport
      if (d < 2 && dt < 5) return { keep: false, counts: Date.now() > this.vehicleUntil }; // jitter
      const spd = p.spd ?? v;
      if (spd > 3) this.vehicleUntil = p.t + 60000;
    }
    this.last = p;
    return { keep: true, counts: p.t > this.vehicleUntil };
  }
}

/* ---------------- checkpoint engine ---------------- */
export interface CheckEvent { type: 'arrive' | 'visit' | 'linger' | 'leave'; spot: Spot; at: number }
export class Checkpoints {
  private inside = new Map<string, { since: number; visited: boolean; lingers: number }>();
  visited = new Set<string>();
  lingerMax = new Map<string, number>();
  constructor(public spots: Spot[]) {}
  setSpots(s: Spot[]) { this.spots = s; }

  update(p: TrackPoint, counts: boolean): CheckEvent[] {
    const ev: CheckEvent[] = [];
    const acc = p.acc ?? 15;
    const rIn = clamp(1.5 * acc, 30, 60), rOut = rIn + 15;
    for (const s of this.spots) {
      const d = distance([p.lng, p.lat], [s.lng, s.lat]);
      const st = this.inside.get(s.id);
      if (!st && d <= rIn) { this.inside.set(s.id, { since: p.t, visited: false, lingers: 0 }); ev.push({ type: 'arrive', spot: s, at: p.t }); continue; }
      if (st && d > rOut) { this.inside.delete(s.id); ev.push({ type: 'leave', spot: s, at: p.t }); continue; }
      if (!st || !counts) continue;
      const dwell = p.t - st.since;
      const slow = (p.spd ?? 0) <= 2 && acc <= 50;
      if (!st.visited && dwell >= 45000 && slow) { st.visited = true; this.visited.add(s.id); ev.push({ type: 'visit', spot: s, at: p.t }); }
      if (st.visited) {
        const l = Math.floor(dwell / 120000);
        if (l > st.lingers && st.lingers < XP.lingerMax) { st.lingers = l; ev.push({ type: 'linger', spot: s, at: p.t }); }
        this.lingerMax.set(s.id, Math.max(this.lingerMax.get(s.id) ?? 0, dwell));
      }
    }
    return ev;
  }
  /** A photo inside a spot's radius counts as a visit immediately. */
  photoAt(p: TrackPoint): Spot | null {
    const acc = p.acc ?? 15, rIn = clamp(1.5 * acc, 30, 60);
    let best: Spot | null = null, bd = Infinity;
    for (const s of this.spots) { const d = distance([p.lng, p.lat], [s.lng, s.lat]); if (d <= rIn && d < bd) { best = s; bd = d; } }
    return best;
  }
  markVisited(id: string) { this.visited.add(id); }
}

/* ---------------- awarding ---------------- */
export async function addXp(amount: number, reason: string, walkId?: string, t = Date.now()) {
  if (amount <= 0) return;
  await db.xp.put({ id: uid(), t, amount: Math.round(amount), reason, walkId });
}
export async function totalXp() { let s = 0; await db.xp.each((e) => { s += e.amount; }); return s; }

export const lightMult = (t: number, lat: number, lng: number) => {
  const ph = phaseOf(sunPos(new Date(t), lat, lng).altitude);
  return ph === 'golden' || ph === 'blue' ? XP.lightMult : 1;
};

/** Explored H3 res-11 cells along a track. Returns new cells. */
export async function exploreCells(track: TrackPoint[], at = Date.now()): Promise<string[]> {
  const seen = new Set<string>();
  for (const p of track) seen.add(latLngToCell(p.lat, p.lng, 11));
  const fresh: string[] = [];
  for (const h of seen) { if (!(await db.cells.get(h))) fresh.push(h); }
  await db.cells.bulkPut(fresh.map((h) => ({ h3: h, firstAt: at })));
  return fresh;
}

/** World polygon with holes for each explored area (fog of war). */
export async function fogGeoJSON(): Promise<GeoJSON.Feature> {
  const cells = (await db.cells.toArray()).map((c) => c.h3);
  const world: number[][] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  const holes = cells.length ? (cellsToMultiPolygon(cells, true) as number[][][][]).map((poly) => poly[0]) : [];
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...holes] } };
}

/** Evaluate badges after a walk. Returns newly earned badge ids. */
export async function evaluateBadges(w: Walk, ctx: { goldenVisits: number; bluePhotos: number; rainPhotos: number; snowPhotos: number; fog: boolean; newCells: number; lingerMaxMs: number; nightMs: number }) {
  const have = new Set((await db.badges.toArray()).map((b) => b.id));
  const earn: string[] = [];
  const add = (id: string, cond: boolean) => { if (cond && !have.has(id)) earn.push(id); };
  const walks = await db.walks.toArray();
  const cells = await db.cells.count();
  add('first_light', true);
  add('golden_hunter', ctx.goldenVisits >= 3);
  add('blue_hour', ctx.bluePhotos >= 1);
  add('night_walker', ctx.nightMs >= 30 * 60000);
  add('rain_shot', ctx.rainPhotos >= 1);
  add('snow', ctx.snowPhotos >= 1);
  add('fog_day', ctx.fog);
  add('ten_in_one', w.visitedSpotIds.length >= 10);
  add('new_district', ctx.newCells >= 50);
  add('fog_lifter', cells >= 250);
  add('cartographer', cells >= 1000);
  add('slow_looker', ctx.lingerMaxMs >= 6 * 60000);
  add('regular', new Set(walks.map((x) => weekIndex(new Date(x.startedAt)))).size >= 4);
  const season = (d: Date) => Math.floor(((d.getMonth() + 1) % 12) / 3);
  add('four_seasons', new Set(walks.map((x) => season(new Date(x.startedAt)))).size >= 4);
  await db.badges.bulkPut(earn.map((id) => ({ id, at: Date.now(), walkId: w.id })));
  return earn;
}
