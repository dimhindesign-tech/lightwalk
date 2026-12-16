/**
 * Sun position and light phases (SunCalc v2: degrees, azimuth clockwise from north).
 * App definitions (research brief 03):
 *   golden hour = sun altitude −4° … +6°
 *   blue hour   = sun altitude −6° … −4°
 * Windows are found by sampling, which also behaves at polar latitudes
 * where SunCalc events can be null.
 */
import * as SunCalc from 'suncalc';
import type { Theme } from './tokens';

export type Phase = 'night' | 'blue' | 'golden' | 'day';
export interface SunPos { altitude: number; azimuth: number }

export function sunPos(date: Date, lat: number, lng: number): SunPos {
  const p = SunCalc.getPosition(date, lat, lng); // degrees, azimuth clockwise from north
  const altitude = p.altitude, azimuth = p.azimuth;
  return { altitude, azimuth: ((azimuth % 360) + 360) % 360 };
}

export function phaseOf(alt: number): Phase {
  if (alt >= 6) return 'day';
  if (alt >= -4) return 'golden';
  if (alt >= -6) return 'blue';
  return 'night';
}

export const themeOfPhase = (p: Phase): Theme => p;

export interface Window { phase: 'golden' | 'blue'; start: Date; end: Date; kind: 'morning' | 'evening' }

/** Golden and blue windows for the local day containing `date`. Sampled every 2 min. */
export function lightWindows(date: Date, lat: number, lng: number): Window[] {
  const start = new Date(date); start.setHours(0, 0, 0, 0);
  const step = 2 * 60000, out: Window[] = [];
  let cur: Window | null = null;
  let noonPassed = false;
  for (let t = start.getTime(); t <= start.getTime() + 86400000; t += step) {
    const d = new Date(t);
    const { altitude } = sunPos(d, lat, lng);
    if (d.getHours() >= 12) noonPassed = true;
    const ph = phaseOf(altitude);
    const want = ph === 'golden' || ph === 'blue' ? ph : null;
    if (cur && cur.phase !== want) { cur.end = d; out.push(cur); cur = null; }
    if (!cur && want) cur = { phase: want, start: d, end: d, kind: noonPassed ? 'evening' : 'morning' };
  }
  if (cur) { cur.end = new Date(start.getTime() + 86400000); out.push(cur); }
  return out;
}

/** Next golden/blue window starting (or in progress) after `from`, looking up to 3 days ahead. */
export function nextWindow(from: Date, lat: number, lng: number, phase: 'golden' | 'blue' = 'golden'): Window | null {
  for (let d = 0; d < 3; d++) {
    const day = new Date(from.getTime() + d * 86400000);
    const w = lightWindows(day, lat, lng).find((w) => w.phase === phase && w.end > from);
    if (w) return w;
  }
  return null;
}

export function sunTimes(date: Date, lat: number, lng: number) {
  const t: any = SunCalc.getTimes(date, lat, lng);
  return { sunrise: t.sunrise as Date | null, sunset: t.sunset as Date | null, solarNoon: t.solarNoon as Date | null };
}

export function moon(date: Date, lat: number, lng: number) {
  const p: any = SunCalc.getMoonPosition(date, lat, lng);
  const i: any = SunCalc.getMoonIllumination(date);
  return { altitude: p.altitude as number, azimuth: ((p.azimuth % 360) + 360) % 360, fraction: i.fraction as number };
}

/** Next date/time (within 24 h) when the sun sits at `azimuth`±tol and above `minAlt`. Used for "best time" per spot. */
export function whenSunAt(from: Date, lat: number, lng: number, azimuth: number, minAlt = -2, tol = 25): Date | null {
  let best: Date | null = null, bestScore = Infinity;
  for (let t = from.getTime(); t < from.getTime() + 86400000; t += 5 * 60000) {
    const d = new Date(t), p = sunPos(d, lat, lng);
    if (p.altitude < minAlt || p.altitude > 12) continue;
    const diff = Math.abs(((p.azimuth - azimuth + 540) % 360) - 180);
    if (diff < tol && diff + p.altitude < bestScore) { best = d; bestScore = diff + p.altitude; }
  }
  return best;
}
