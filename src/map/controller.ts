/**
 * One MapLibre map for the whole app (WebGL contexts are expensive). Screens drive it through
 * these helpers instead of holding their own map.
 */
import { Map as MapLibre, LngLatBounds, setWorkerUrl, type Map as MLMap, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { buildStyle, themePaint, pinImages } from './style';
import { AvatarLayer } from './avatar';
import { THEMES, type Theme } from '../lib/tokens';
import { clamp } from '../lib/geo';
import type { WeatherHour } from '../lib/weather';

setWorkerUrl(workerUrl);

let map: MLMap | null = null;
let ready: Promise<MLMap> | null = null;
export const avatar = new AvatarLayer();
let low = false;
let theme: Theme = 'day';

export function initMap(container: HTMLElement, opts: { center: [number, number]; zoom: number; theme: Theme; lowQuality: boolean }): Promise<MLMap> {
  if (ready) return ready;
  theme = opts.theme; low = opts.lowQuality;
  const m = new MapLibre({
    container, style: buildStyle(opts.theme), center: opts.center, zoom: opts.zoom, pitch: 45, bearing: -20,
    maxPitch: 80, attributionControl: { compact: true }, pixelRatio: low ? 1 : Math.min(2, devicePixelRatio),
    canvasContextAttributes: { antialias: !low },
  } as any);
  map = m;
  ready = new Promise((res) => {
    map!.on('load', () => {
      const imgs = pinImages();
      for (const [k, v] of Object.entries(imgs)) map!.addImage(k, v, { pixelRatio: 1 });
      map!.addLayer(avatar);
      setQuality(low);
      res(map!);
    });
  });
  m.on('error', (e) => console.warn('[map]', e?.error?.message ?? e));
  return ready;
}

export const getMap = () => map;
export const whenReady = () => ready ?? Promise.reject(new Error('map not initialised'));

export function setGeo(id: string, data: GeoJSON.FeatureCollection | GeoJSON.Feature) {
  const s = map?.getSource(id) as GeoJSONSource | undefined;
  s?.setData(data as any);
}
export const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
export const line = (coords: [number, number][], props: any = {}): GeoJSON.Feature => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: coords } });
export const point = (c: [number, number], props: any = {}): GeoJSON.Feature => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: c } });

export function applyTheme(t: Theme) {
  theme = t;
  if (!map?.isStyleLoaded()) return;
  for (const [layer, prop, val] of themePaint(t)) if (map.getLayer(layer)) map.setPaintProperty(layer, prop as any, val);
}

/** Sky, light and avatar sun from real sun position and weather (brief 03 §4 lookup). */
export function applySun(alt: number, az: number, wx: WeatherHour | null) {
  if (!map) return;
  const t = THEMES[theme];
  const vis = wx?.visibility ?? 20000;
  const fogBlend = clamp(1 - vis / 20000, 0.1, 1);
  const overcast = wx ? wx.cloudLow / 100 : 0;
  if (!low) {
    map.setSky({
      'sky-color': t.sky, 'horizon-color': t.horizon, 'fog-color': t.fog,
      'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5 + fogBlend * 0.4, 'fog-ground-blend': 0.4 + fogBlend * 0.5, 'atmosphere-blend': 0.5,
    } as any);
  }
  // Light for extruded buildings: polar angle from zenith; azimuth from north.
  map.setLight({ anchor: 'map', position: [1.5, az, clamp(90 - alt, 10, 89)], color: t.light, intensity: t.lightIntensity * (1 - overcast * 0.5) } as any);
  avatar.setSun(alt, az, t.light, 1 - overcast * 0.6);
}

export function setQuality(isLow: boolean) {
  low = isLow;
  if (!map) return;
  map.setPixelRatio(isLow ? 1 : Math.min(2, devicePixelRatio));
  if (isLow) { map.setTerrain(null); map.setSky(undefined as any); }
  else map.setTerrain({ source: 'dem', exaggeration: 1.2 });
  if (map.getLayer('building-3d')) map.setLayoutProperty('building-3d', 'visibility', isLow ? 'none' : 'visible');
  if (map.getLayer('building-flat')) map.setLayerZoomRange('building-flat', 0, isLow ? 24 : 14.5);
  if (map.getLayer('hillshade')) map.setLayoutProperty('hillshade', 'visibility', isLow ? 'none' : 'visible');
}

export function setFogVisible(v: boolean) { if (map?.getLayer('fog')) map.setLayoutProperty('fog', 'visibility', v ? 'visible' : 'none'); }

export function fitTo(coords: [number, number][], pad = 60, opts: any = {}) {
  if (!map || !coords.length) return;
  const b = new LngLatBounds(coords[0], coords[0]);
  coords.forEach((c) => b.extend(c));
  map.fitBounds(b, { padding: { top: pad + 40, bottom: pad + 160, left: pad, right: pad }, pitch: 50, duration: 1200, maxZoom: 17, ...opts });
}

/** Clear walk-specific overlays. */
export function clearOverlays() { for (const id of ['plan', 'track', 'progress', 'draw', 'photos', 'sun']) setGeo(id, fc([])); avatar.visible = false; map?.triggerRepaint(); }

/** Measure frames per second over `ms`. */
export function measureFps(ms = 3000): Promise<number> {
  return new Promise((res) => {
    let n = 0; const t0 = performance.now();
    const tick = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res((n * 1000) / (performance.now() - t0)); };
    requestAnimationFrame(tick);
  });
}
