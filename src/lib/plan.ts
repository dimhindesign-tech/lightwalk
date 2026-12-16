/**
 * "Plan a golden walk": pick 3–5 spots near the start and time the route so the best-facing
 * spot is reached in the middle of golden (or blue) hour.
 *  1. finale = spot whose facing best matches the sun azimuth at the window mid-point
 *  2. greedily add the stops that add the least detour on the way start → finale
 *  3. route on foot, then count back from the finale to get the start time
 */
import { distance, bearing, type LngLat } from './geo';
import { nextWindow, sunPos, type Window } from './sun';
import { lightScore } from './lightScore';
import type { Spot } from './db';
import type { WeatherHour } from './weather';
import { pickHour } from './weather';
import { routeFoot, type Route } from './route';

export interface PlanStop { spot: Spot; eta: Date; score: number; reason: string }
export interface Plan { start: LngLat; startAt: Date; window: Window; stops: PlanStop[]; route: Route; phase: 'golden' | 'blue' }

const STOP_MS = 6 * 60000;

export async function planWalk(opts: { start: LngLat; spots: Spot[]; minutes: number; phase: 'golden' | 'blue'; wx: WeatherHour[] | null; from?: Date }): Promise<Plan | null> {
  const { start, minutes, phase } = opts;
  const win = nextWindow(opts.from ?? new Date(), start[1], start[0], phase);
  if (!win) return null;
  const mid = new Date((win.start.getTime() + win.end.getTime()) / 2);
  const sun = sunPos(mid, start[1], start[0]);
  const reach = Math.min(3500, (minutes / 60) * 4500 * 0.45);
  const cand = opts.spots.filter((s) => distance(start, [s.lng, s.lat]) <= reach);
  if (cand.length === 0) return null;

  // 1. finale
  const wxMid = pickHour(opts.wx, mid);
  const scored = cand.map((s) => ({ s, sc: lightScore(sun.altitude, sun.azimuth, wxMid, s.facing).score + (s.kind === 'viewpoint' ? 5 : 0) }));
  scored.sort((a, b) => b.sc - a.sc);
  const finale = scored[0].s;

  // 2. greedy insertion of extra stops
  const maxStops = Math.max(2, Math.min(5, Math.floor(minutes / 15)));
  let order: Spot[] = [finale];
  const pool = cand.filter((s) => s.id !== finale.id);
  const pathLen = (o: Spot[]) => { let p = start, d = 0; for (const s of o) { d += distance(p, [s.lng, s.lat]); p = [s.lng, s.lat]; } return d; };
  while (order.length < maxStops && pool.length) {
    let best: { i: number; at: number; cost: number } | null = null;
    pool.forEach((s, i) => {
      for (let at = 0; at < order.length; at++) { // never after the finale
        const o = [...order.slice(0, at), s, ...order.slice(at)];
        const cost = pathLen(o);
        if (!best || cost < best.cost) best = { i, at, cost };
      }
    });
    if (!best) break;
    const b = best as { i: number; at: number; cost: number };
    const walkMin = (b.cost * 1.3) / 1.25 / 60 + (order.length + 1) * (STOP_MS / 60000);
    if (walkMin > minutes) break;
    order = [...order.slice(0, b.at), pool[b.i], ...order.slice(b.at)];
    pool.splice(b.i, 1);
  }

  // 3. route + timing (count back from finale arrival = window mid)
  const route = await routeFoot([start, ...order.map((s) => [s.lng, s.lat] as LngLat)]);
  const legMs = route.legs.map((l) => l.duration * 1000);
  const total = legMs.reduce((a, b) => a + b, 0) + STOP_MS * (order.length - 1);
  const startAt = new Date(mid.getTime() - total);
  let t = startAt.getTime();
  const stops: PlanStop[] = order.map((s, i) => {
    t += legMs[i] ?? 0;
    const eta = new Date(t);
    t += STOP_MS;
    const sp = sunPos(eta, s.lat, s.lng);
    const ls = lightScore(sp.altitude, sp.azimuth, pickHour(opts.wx, eta), s.facing);
    return { spot: s, eta, score: ls.score, reason: ls.reason };
  });
  return { start, startAt, window: win, stops, route, phase };
}

/** Bearing from a spot towards the sun at a time (for the sun cone on the map). */
export const sunBearingAt = (d: Date, p: LngLat) => sunPos(d, p[1], p[0]).azimuth;
export { bearing };
