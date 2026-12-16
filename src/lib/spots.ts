/**
 * Photo spots.
 *  - Curated Lisbon list (hand-checked public places) so the demo works offline.
 *  - "Find spots here": Overpass query in the visible area, with the safety exclusion list
 *    from research brief 02. Overpass is called on demand only (never in the background).
 *  - Wikimedia Commons thumbnails with author + licence (TASL) for inspiration.
 * OSM-derived spots (ODbL) are stored with source='osm' and kept separate from user spots.
 */
import { db, type Spot } from './db';
import { distance, type LngLat } from './geo';

/** facing = bearing (° from north) the photographer looks at the classic shot. */
export const CURATED: Spot[] = [
  { id: 'lx-senhora-monte', name: 'Miradouro da Senhora do Monte', lng: -9.1329, lat: 38.7190, facing: 215, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Highest viewpoint in Lisbon. The whole city and the castle, best as the sun drops behind the bridge.' },
  { id: 'lx-graca', name: 'Miradouro da Graça', lng: -9.1315, lat: 38.7163, facing: 245, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Under the pine trees, looking west over Baixa and the castle.' },
  { id: 'lx-portas-sol', name: 'Miradouro das Portas do Sol', lng: -9.1299, lat: 38.7125, facing: 125, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Alfama rooftops and São Vicente. Warm side-light late in the day.' },
  { id: 'lx-santa-luzia', name: 'Miradouro de Santa Luzia', lng: -9.1302, lat: 38.7118, facing: 150, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Tiles, bougainvillea and the river beyond the rooftops.' },
  { id: 'lx-se', name: 'Sé de Lisboa', lng: -9.1333, lat: 38.7097, facing: 80, kind: 'historic', source: 'curated', city: 'Lisbon', note: 'Tram 28 rounding the cathedral. Wait for the tram.' },
  { id: 'lx-arco-augusta', name: 'Arco da Rua Augusta', lng: -9.1367, lat: 38.7086, facing: 180, kind: 'attraction', source: 'curated', city: 'Lisbon', note: 'Frame the arch from Rua Augusta, square and river behind.' },
  { id: 'lx-cais-colunas', name: 'Cais das Colunas', lng: -9.1365, lat: 38.7068, facing: 230, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Two columns in the water; the sun sets behind the bridge in winter.' },
  { id: 'lx-castelo', name: 'Castelo de São Jorge (outside walls)', lng: -9.1335, lat: 38.7139, facing: 250, kind: 'historic', source: 'curated', city: 'Lisbon', note: 'Walls and battlements glow at golden hour. Paid entry for the inner terrace.' },
  { id: 'lx-sao-pedro', name: 'Miradouro de São Pedro de Alcântara', lng: -9.1442, lat: 38.7155, facing: 95, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Faces east: best at sunrise and for blue hour over the castle.' },
  { id: 'lx-santa-catarina', name: 'Miradouro de Santa Catarina', lng: -9.1475, lat: 38.7096, facing: 205, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'River and the 25 de Abril bridge. Busy at sunset.' },
  { id: 'lx-santa-justa', name: 'Elevador de Santa Justa', lng: -9.1394, lat: 38.7121, facing: 90, kind: 'attraction', source: 'curated', city: 'Lisbon', note: 'Iron lattice from Rua do Carmo, castle behind at blue hour.' },
  { id: 'lx-bica', name: 'Ascensor da Bica', lng: -9.1466, lat: 38.7095, facing: 170, kind: 'attraction', source: 'curated', city: 'Lisbon', note: 'Steep street with the yellow funicular and a slice of river.' },
  { id: 'lx-torel', name: 'Jardim do Torel', lng: -9.1421, lat: 38.7196, facing: 110, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Quiet garden terrace facing the castle.' },
  { id: 'lx-sao-vicente', name: 'São Vicente de Fora', lng: -9.1269, lat: 38.7146, facing: 300, kind: 'historic', source: 'curated', city: 'Lisbon', note: 'White façade catches the last sun.' },
  { id: 'lx-panteao', name: 'Panteão Nacional', lng: -9.1247, lat: 38.7148, facing: 330, kind: 'historic', source: 'curated', city: 'Lisbon', note: 'Dome over Alfama, shoot from Campo de Santa Clara.' },
  { id: 'lx-lx-factory', name: 'LX Factory', lng: -9.1784, lat: 38.7034, facing: null, kind: 'artwork', source: 'curated', city: 'Lisbon', note: 'Street art and the bridge overhead.' },
  { id: 'lx-maat', name: 'MAAT riverside', lng: -9.1936, lat: 38.6957, facing: 220, kind: 'viewpoint', source: 'curated', city: 'Lisbon', note: 'Curved roof walkway; sun sets down the river.' },
  { id: 'lx-padrao', name: 'Padrão dos Descobrimentos', lng: -9.2057, lat: 38.6936, facing: 180, kind: 'attraction', source: 'curated', city: 'Lisbon', note: 'Monument and river, strong silhouettes at sunset.' },
  { id: 'lx-belem', name: 'Torre de Belém', lng: -9.2160, lat: 38.6916, facing: 200, kind: 'historic', source: 'curated', city: 'Lisbon', note: 'Shoot from the riverside path, tower against the sky.' },
];

export async function allSpots(): Promise<Spot[]> {
  const stored = await db.spots.toArray();
  const ids = new Set(stored.map((s) => s.id));
  return [...CURATED.filter((s) => !ids.has(s.id)), ...stored];
}

export function nearest(spots: Spot[], p: LngLat, max = Infinity) {
  return spots
    .map((s) => ({ s, d: distance(p, [s.lng, s.lat]) }))
    .filter((x) => x.d <= max)
    .sort((a, b) => a.d - b.d);
}

/* ---------------- Overpass ---------------- */
const OVERPASS = 'https://overpass-api.de/api/interpreter';

/** Tags that make a place unsafe or not allowed to suggest (research brief 02 §safety). */
export function isUnsafe(t: Record<string, string>): boolean {
  const bad =
    ['private', 'no', 'military', 'customers', 'permit'].includes(t.access) ||
    !!t.military || t.landuse === 'military' || t.landuse === 'railway' || t.landuse === 'construction' ||
    t.landuse === 'industrial' || t.landuse === 'quarry' ||
    (!!t.railway && t.railway !== 'station' && t.railway !== 'halt') ||
    ['motorway', 'trunk', 'motorway_link', 'trunk_link'].includes(t.highway) ||
    t.location === 'roof' || t.building === 'roof' || t['roof:access'] === 'yes' ||
    !!t.construction || t.disused === 'yes' || t.abandoned === 'yes' || !!t['disused:amenity'] || !!t['abandoned:building'] ||
    (t.man_made === 'tower' && t['tower:type'] !== 'observation') ||
    !!t.power || t.amenity === 'prison' || t.aeroway === 'runway';
  return bad;
}

function kindOf(t: Record<string, string>) {
  if (t.tourism === 'viewpoint') return 'viewpoint';
  if (t.tourism === 'artwork') return 'artwork';
  if (t.man_made === 'lighthouse') return 'lighthouse';
  if (t.man_made === 'bridge' || t.bridge) return 'bridge';
  if (t.historic) return 'historic';
  return 'attraction';
}

export async function findSpotsOSM(b: [number, number, number, number]): Promise<Spot[]> {
  const bb = `${b[1]},${b[0]},${b[3]},${b[2]}`;
  const q = `[out:json][timeout:20];(
    nwr["tourism"="viewpoint"](${bb});
    nwr["tourism"="artwork"]["name"](${bb});
    nwr["tourism"="attraction"]["name"](${bb});
    nwr["historic"~"monument|memorial|castle|ruins|city_gate|fort"]["name"](${bb});
    nwr["man_made"="lighthouse"](${bb});
    nwr["man_made"="tower"]["tower:type"="observation"](${bb});
    way["man_made"="bridge"]["name"](${bb});
  );out center tags 120;`;
  const r = await fetch(OVERPASS, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!r.ok) throw new Error('Overpass ' + r.status);
  const j = await r.json();
  const out: Spot[] = [];
  for (const e of j.elements ?? []) {
    const t = e.tags ?? {};
    if (isUnsafe(t)) continue;
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (lat == null) continue;
    const dir = t.direction && /^\d+$/.test(t.direction) ? Number(t.direction) : null;
    out.push({ id: `osm-${e.type[0]}${e.id}`, name: t.name || t['name:en'] || (t.tourism === 'viewpoint' ? 'Viewpoint' : 'Spot'), lng, lat, facing: dir, kind: kindOf(t), source: 'osm' });
  }
  await db.spots.bulkPut(out);
  return out;
}

/* ---------------- Wikimedia Commons ---------------- */
export interface CommonsImage { thumb: string; full: string; page: string; author: string; license: string; title: string }
const commonsMemo = new Map<string, CommonsImage[]>();

const strip = (h?: string) => (h ?? '').replace(/<[^>]+>/g, '').trim();

export async function commonsNear(lat: number, lng: number, radius = 120, limit = 4): Promise<CommonsImage[]> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (commonsMemo.has(key)) return commonsMemo.get(key)!;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=${radius}&ggslimit=${limit * 3}&ggsnamespace=6&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=640`;
  try {
    const j = await (await fetch(url)).json();
    const pages = Object.values(j?.query?.pages ?? {}) as any[];
    const imgs = pages
      .map((p) => ({ p, ii: p.imageinfo?.[0] }))
      .filter(({ ii }) => ii && /jpeg|png|webp/.test(ii.mime ?? ''))
      .slice(0, limit)
      .map(({ p, ii }) => ({
        thumb: ii.thumburl, full: ii.url, page: ii.descriptionurl,
        author: strip(ii.extmetadata?.Artist?.value) || 'Unknown author',
        license: strip(ii.extmetadata?.LicenseShortName?.value) || 'see source',
        title: String(p.title).replace(/^File:/, '').replace(/\.[a-z]+$/i, ''),
      }));
    commonsMemo.set(key, imgs);
    return imgs;
  } catch { return []; }
}
