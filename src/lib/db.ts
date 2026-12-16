/**
 * Local database (IndexedDB via Dexie 4). Everything is on-device in v1; walks are private by default.
 * v2 will add an outbox table and sync to Supabase (see TECHNICAL_PLAN §offline).
 */
import Dexie, { type Table } from 'dexie';
import type { WeatherHour } from './weather';

export interface TrackPoint { t: number; lng: number; lat: number; acc?: number; spd?: number }
export interface Walk {
  id: string; title: string; startedAt: number; endedAt: number;
  track: TrackPoint[]; distance: number; photoIds: string[];
  plannedSpotIds: string[]; visitedSpotIds: string[];
  xp: number; badges: string[]; goldenMs: number; blueMs: number;
  weather?: WeatherHour | null; drawn?: boolean; demo?: boolean; private: boolean;
  center: [number, number];
}
export interface Photo {
  id: string; walkId: string; blob: Blob; t: number; lng: number; lat: number; w: number; h: number;
  spotId?: string | null; camera?: string; credit?: string; // credit only for stand-in photos from Commons
}
export interface Spot {
  id: string; name: string; lng: number; lat: number; facing: number | null; kind: string;
  source: 'curated' | 'osm' | 'user'; note?: string; city?: string; createdAt?: number; status?: 'pending' | 'approved';
}
export interface Visit { id: string; spotId: string; walkId: string; t: number; phase: string }
export interface XpEvent { id: string; t: number; amount: number; reason: string; walkId?: string }
export interface Badge { id: string; at: number; walkId?: string }
export interface Cell { h3: string; firstAt: number }
export interface KV { key: string; value: any }

class LightwalkDB extends Dexie {
  walks!: Table<Walk, string>;
  photos!: Table<Photo, string>;
  spots!: Table<Spot, string>;
  visits!: Table<Visit, string>;
  xp!: Table<XpEvent, string>;
  badges!: Table<Badge, string>;
  cells!: Table<Cell, string>;
  kv!: Table<KV, string>;
  constructor() {
    super('lightwalk');
    this.version(1).stores({
      walks: 'id, startedAt',
      photos: 'id, walkId, t, spotId',
      spots: 'id, source, [lng+lat]',
      visits: 'id, spotId, walkId, t',
      xp: 'id, t, walkId',
      badges: 'id',
      cells: 'h3',
      kv: 'key',
    });
  }
}
export const db = new LightwalkDB();

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const r = await db.kv.get(key);
  return r ? (r.value as T) : fallback;
}
export const kvSet = (key: string, value: any) => db.kv.put({ key, value });
