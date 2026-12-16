/**
 * Walking routes. Online: FOSSGIS OSRM foot profile (routing.openstreetmap.de). Offline or on
 * error: straight lines between stops (the plan still works, distances are estimates).
 */
import type { LngLat } from './geo';
import { lineLength } from './geo';

export interface Route { coords: LngLat[]; distance: number; duration: number; legs: { distance: number; duration: number }[]; approx: boolean }
const WALK_MPS = 1.25; // ~4.5 km/h

export async function routeFoot(stops: LngLat[]): Promise<Route> {
  if (stops.length < 2) return { coords: stops, distance: 0, duration: 0, legs: [], approx: true };
  try {
    const path = stops.map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join(';');
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 7000);
    const r = await fetch(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${path}?overview=full&geometries=geojson&steps=false`, { signal: ctl.signal });
    clearTimeout(to);
    const j = await r.json();
    const rt = j.routes?.[0];
    if (!rt) throw new Error('no route');
    const legs = rt.legs.map((l: any) => ({ distance: l.distance, duration: l.distance / WALK_MPS }));
    return { coords: rt.geometry.coordinates, distance: rt.distance, duration: rt.distance / WALK_MPS, legs, approx: false };
  } catch {
    const legs = stops.slice(1).map((p, i) => { const d = lineLength([stops[i], p]) * 1.3; return { distance: d, duration: d / WALK_MPS }; });
    const distance = legs.reduce((s, l) => s + l.distance, 0);
    return { coords: stops, distance, duration: distance / WALK_MPS, legs, approx: true };
  }
}
