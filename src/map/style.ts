/**
 * Map style built in code from the design tokens.
 * Base map: OpenFreeMap vector tiles (OpenMapTiles schema), no key. Terrain: AWS Terrain Tiles (terrarium).
 * Theme changes repaint existing layers (see controller.applyTheme) instead of rebuilding the style.
 */
import type { StyleSpecification } from 'maplibre-gl';
import { THEMES, type Theme, C } from '../lib/tokens';

export const OFM = 'https://tiles.openfreemap.org/planet';
export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const TERRAIN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const FONT = ['Noto Sans Regular'];
export const FONT_B = ['Noto Sans Bold'];
const EMPTY = { type: 'FeatureCollection', features: [] } as any;

export function buildStyle(theme: Theme): StyleSpecification {
  const t = THEMES[theme];
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      ofm: { type: 'vector', url: OFM, attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' },
      dem: { type: 'raster-dem', tiles: [TERRAIN], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank">AWS Terrain Tiles</a> (Mapzen, USGS, others)' },
      'dem-hs': { type: 'raster-dem', tiles: [TERRAIN], encoding: 'terrarium', tileSize: 256, maxzoom: 13 },
      fog: { type: 'geojson', data: EMPTY },
      sun: { type: 'geojson', data: EMPTY },
      plan: { type: 'geojson', data: EMPTY },
      track: { type: 'geojson', data: EMPTY },
      progress: { type: 'geojson', data: EMPTY },
      draw: { type: 'geojson', data: EMPTY },
      spots: { type: 'geojson', data: EMPTY },
      photos: { type: 'geojson', data: EMPTY },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': t.ground } },
      { id: 'water', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: { 'fill-color': t.water } },
      { id: 'park', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: { 'fill-color': t.park, 'fill-opacity': 0.9 } },
      { id: 'landcover', type: 'fill', source: 'ofm', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]], paint: { 'fill-color': t.park, 'fill-opacity': 0.6 } },
      { id: 'hillshade', type: 'hillshade', source: 'dem-hs', paint: { 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': t.street, 'hillshade-exaggeration': 0.25, 'hillshade-accent-color': t.ground } },
      { id: 'road-minor', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'path', 'track', 'pedestrian']]], paint: { 'line-color': t.street, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.4, 18, 7] } },
      { id: 'road-major', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['primary', 'secondary', 'tertiary', 'trunk', 'motorway']]], paint: { 'line-color': t.streetMajor, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 10, 0.6, 18, 12] } },
      { id: 'rail', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': t.street, 'line-width': 1, 'line-dasharray': [3, 3] } },
      { id: 'building-flat', type: 'fill', source: 'ofm', 'source-layer': 'building', maxzoom: 14.5, paint: { 'fill-color': t.building } },
      { id: 'building-3d', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 14.5, filter: ['!=', ['get', 'hide_3d'], true],
        paint: { 'fill-extrusion-color': t.building, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.92, 'fill-extrusion-vertical-gradient': true } },
      { id: 'fog', type: 'fill', source: 'fog', layout: { visibility: 'none' }, paint: { 'fill-color': C.ink0, 'fill-opacity': 0.62 } },
      { id: 'sun-cone', type: 'fill', source: 'sun', paint: { 'fill-color': t.accent, 'fill-opacity': 0.16 } },
      { id: 'sun-ray', type: 'line', source: 'sun', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': t.accent, 'line-width': 1.5, 'line-dasharray': [2, 2] } },
      { id: 'plan-casing', type: 'line', source: 'plan', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.ink, 'line-width': 7, 'line-opacity': 0.7 } },
      { id: 'plan-line', type: 'line', source: 'plan', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.paper, 'line-width': 3, 'line-dasharray': [1.5, 1.5] } },
      { id: 'track-line', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.paper, 'line-width': 4, 'line-opacity': 0.35 } },
      { id: 'progress-glow', type: 'line', source: 'progress', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': t.accent, 'line-width': 12, 'line-opacity': 0.25, 'line-blur': 6 } },
      { id: 'progress-line', type: 'line', source: 'progress', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': t.accent, 'line-width': 4.5 } },
      { id: 'draw-line', type: 'line', source: 'draw', paint: { 'line-color': C.lime, 'line-width': 3 } },
      { id: 'draw-pts', type: 'circle', source: 'draw', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': C.lime, 'circle-radius': 5, 'circle-stroke-color': C.ink, 'circle-stroke-width': 2 } },
      { id: 'street-labels', type: 'symbol', source: 'ofm', 'source-layer': 'transportation_name', minzoom: 15,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11, 'text-letter-spacing': 0.04 },
        paint: { 'text-color': t.label, 'text-halo-color': t.ground, 'text-halo-width': 1.2 } },
      { id: 'place-labels', type: 'symbol', source: 'ofm', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'suburb', 'neighbourhood', 'quarter']]],
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 16, 14], 'text-transform': 'uppercase', 'text-letter-spacing': 0.12 },
        paint: { 'text-color': t.label, 'text-halo-color': t.ground, 'text-halo-width': 1.2, 'text-opacity': 0.85 } },
      { id: 'photos', type: 'symbol', source: 'photos', layout: { 'icon-image': 'pin-photo', 'icon-size': 0.5, 'icon-allow-overlap': true, 'icon-anchor': 'bottom' } },
      { id: 'spots', type: 'symbol', source: 'spots',
        layout: {
          'icon-image': ['case', ['get', 'visited'], 'pin-visited', ['get', 'golden'], 'pin-golden', ['get', 'planned'], 'pin-planned', 'pin'],
          'icon-size': 0.5, 'icon-allow-overlap': true, 'icon-anchor': 'center',
          'text-field': ['case', ['get', 'planned'], ['to-string', ['get', 'order']], ''], 'text-font': FONT_B, 'text-size': 12, 'text-allow-overlap': true,
          'symbol-sort-key': ['case', ['get', 'planned'], 0, 1],
        },
        paint: { 'text-color': C.ink } },
      { id: 'spot-names', type: 'symbol', source: 'spots', minzoom: 14.5,
        layout: { 'text-field': ['get', 'short'], 'text-font': FONT, 'text-size': 11, 'text-offset': [0, 1.6], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
        paint: { 'text-color': C.paper, 'text-halo-color': C.ink, 'text-halo-width': 1.4 } },
    ],
  };
}

/** Paint properties that follow the theme. */
export function themePaint(theme: Theme): [string, string, any][] {
  const t = THEMES[theme];
  return [
    ['bg', 'background-color', t.ground], ['water', 'fill-color', t.water], ['park', 'fill-color', t.park], ['landcover', 'fill-color', t.park],
    ['road-minor', 'line-color', t.street], ['road-major', 'line-color', t.streetMajor], ['rail', 'line-color', t.street],
    ['building-flat', 'fill-color', t.building], ['building-3d', 'fill-extrusion-color', t.building],
    ['hillshade', 'hillshade-highlight-color', t.street], ['hillshade', 'hillshade-accent-color', t.ground],
    ['sun-cone', 'fill-color', t.accent], ['sun-ray', 'line-color', t.accent],
    ['progress-glow', 'line-color', t.accent], ['progress-line', 'line-color', t.accent],
    ['street-labels', 'text-color', t.label], ['street-labels', 'text-halo-color', t.ground],
    ['place-labels', 'text-color', t.label], ['place-labels', 'text-halo-color', t.ground],
  ];
}

/** Pin images drawn on a canvas at 2× (icon-size 0.5). */
export function pinImages(): Record<string, ImageData> {
  const mk = (draw: (g: CanvasRenderingContext2D) => void, w = 64, h = 64) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; draw(g); return g.getImageData(0, 0, w, h);
  };
  const disc = (fill: string, ring: string) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(32, 34, 22, 0, 7); g.fill();
    g.fillStyle = ring; g.beginPath(); g.arc(32, 32, 22, 0, 7); g.fill();
    g.fillStyle = fill; g.beginPath(); g.arc(32, 32, 17, 0, 7); g.fill();
  };
  return {
    pin: mk(disc(C.graphite2, C.paper)),
    'pin-planned': mk(disc(C.lime, C.ink)),
    'pin-golden': mk((g) => {
      g.save(); g.translate(32, 32); g.rotate(Math.PI / 4);
      g.fillStyle = 'rgba(242,179,61,.35)'; g.fillRect(-24, -24, 48, 48);
      g.fillStyle = C.amber; g.fillRect(-17, -17, 34, 34); g.restore();
      g.fillStyle = C.ink; g.beginPath(); g.arc(32, 32, 5, 0, 7); g.fill();
    }),
    'pin-visited': mk((g) => {
      disc(C.paper, C.ink)(g);
      g.strokeStyle = C.ink; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(23, 33); g.lineTo(30, 40); g.lineTo(42, 25); g.stroke();
    }),
    'pin-photo': mk((g) => {
      g.fillStyle = C.ink; g.beginPath(); g.moveTo(32, 62); g.lineTo(24, 48); g.lineTo(40, 48); g.fill();
      g.fillStyle = C.paper; g.fillRect(10, 6, 44, 44);
      g.fillStyle = C.negOrange; g.fillRect(15, 11, 34, 34);
      g.fillStyle = C.paper; g.beginPath(); g.arc(32, 28, 8, 0, 7); g.fill();
    }),
  };
}
