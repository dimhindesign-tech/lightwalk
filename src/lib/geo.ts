/** Small geodesy helpers. Coordinates are [lng, lat] everywhere (GeoJSON order). */
export type LngLat = [number, number];
const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in metres. */
export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing a→b in degrees clockwise from north (0..360). */
export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Point at `dist` metres from `p` along `brg` degrees. */
export function destination(p: LngLat, brg: number, dist: number): LngLat {
  const d = dist / R, b = rad(brg), la = rad(p[1]), lo = rad(p[0]);
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
  const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return [deg(lo2), deg(la2)];
}

export function lineLength(pts: LngLat[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += distance(pts[i - 1], pts[i]);
  return s;
}

/** Cumulative distances for a polyline (same length as pts). */
export function cumulative(pts: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + distance(pts[i - 1], pts[i]));
  return out;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export function lerpLngLat(a: LngLat, b: LngLat, t: number): LngLat {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}

export function bbox(pts: LngLat[]): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of pts) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [w, s, e, n];
}

/** Grow a bbox by `m` metres on every side. */
export function padBbox(b: [number, number, number, number], m: number): [number, number, number, number] {
  const dLat = m / 111320, dLng = m / (111320 * Math.cos(rad((b[1] + b[3]) / 2)));
  return [b[0] - dLng, b[1] - dLat, b[2] + dLng, b[3] + dLat];
}

/** Slippy-map tile x/y for a lng/lat at zoom z. */
export function tileXY(lng: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(rad(lat)) + 1 / Math.cos(rad(lat))) / Math.PI) / 2) * n);
  return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
}

/** All tiles covering a bbox for zooms zMin..zMax. */
export function tilesForBbox(b: [number, number, number, number], zMin: number, zMax: number) {
  const out: { z: number; x: number; y: number }[] = [];
  for (let z = zMin; z <= zMax; z++) {
    const [x0, y0] = tileXY(b[0], b[3], z), [x1, y1] = tileXY(b[2], b[1], z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ z, x, y });
  }
  return out;
}

/** Shortest angular difference in degrees (-180..180). */
export const angleDiff = (a: number, b: number) => ((a - b + 540) % 360) - 180;

/** Distance from point p to segment ab in metres (local equirectangular approximation). */
export function distToSegment(p: LngLat, a: LngLat, b: LngLat): number {
  const k = Math.cos(rad(p[1])) * 111320;
  const ax = (a[0] - p[0]) * k, ay = (a[1] - p[1]) * 110540;
  const bx = (b[0] - p[0]) * k, by = (b[1] - p[1]) * 110540;
  const dx = bx - ax, dy = by - ay;
  const t = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** Wedge polygon (for the sun / view cone) from `p` towards `brg` with half-angle `half` and radius `r` m. */
export function wedge(p: LngLat, brg: number, half: number, r: number, steps = 16): LngLat[] {
  const ring: LngLat[] = [p];
  for (let i = 0; i <= steps; i++) ring.push(destination(p, brg - half + (2 * half * i) / steps, r));
  ring.push(p);
  return ring;
}

export const fmtKm = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
export function fmtDur(ms: number) {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
export const fmtTime = (d: Date | number) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const fmtDate = (d: Date | number) => new Date(d).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
export const compass = (b: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((b % 360) + 360) % 360 / 45) % 8];
