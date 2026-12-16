/** App state (zustand). Persistent data lives in IndexedDB (lib/db.ts); this is UI + session state. */
import { create } from 'zustand';
import type { Theme } from './lib/tokens';
import type { Spot } from './lib/db';
import type { Plan } from './lib/plan';
import type { WeatherHour } from './lib/weather';
import type { WalkResult } from './lib/walks';

export type Tab = 'map' | 'walks' | 'record' | 'light' | 'me';
export type Overlay =
  | { kind: 'spot'; id: string }
  | { kind: 'plan' }
  | { kind: 'walk'; walkId: string }
  | { kind: 'replay'; walkId: string }
  | { kind: 'poster'; walkId: string }
  | { kind: 'ar'; spotId?: string }
  | { kind: 'submit'; lngLat: [number, number] }
  | { kind: 'develop'; result: WalkResult }
  | { kind: 'offline' }
  | null;

export interface Settings {
  lowQuality: boolean; autoTheme: boolean; theme: Theme; alerts: boolean; stripGps: boolean;
  zones: { id: string; name: string; lng: number; lat: number; r: number }[];
  outfit: string; camera: string; fog: boolean; arOffset: number;
}
export const DEFAULT_SETTINGS: Settings = { lowQuality: false, autoTheme: true, theme: 'golden', alerts: false, stripGps: true, zones: [], outfit: 'field', camera: 'compact', fog: false, arOffset: 0 };

export interface Toast { id: number; title: string; body?: string; xp?: number }

interface State {
  tab: Tab; overlay: Overlay; theme: Theme;
  here: [number, number] | null; hereAcc: number | null; center: [number, number];
  spots: Spot[]; plan: Plan | null; wx: WeatherHour[] | null; wxOk: boolean;
  settings: Settings; toasts: Toast[]; sunOverride: boolean;
  setTab: (t: Tab) => void; open: (o: Overlay) => void; close: () => void;
  set: (p: Partial<State>) => void;
  setSettings: (p: Partial<Settings>) => void;
  toast: (t: Omit<Toast, 'id'>) => void;
}

let tid = 0;
const loadSettings = (): Settings => { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('lw-settings') || '{}') }; } catch { return DEFAULT_SETTINGS; } };

export const useApp = create<State>((set, get) => ({
  tab: 'map', overlay: null, theme: 'day',
  here: null, hereAcc: null, center: [-9.1335, 38.7125],
  spots: [], plan: null, wx: null, wxOk: false,
  settings: loadSettings(), toasts: [], sunOverride: false,
  setTab: (tab) => set({ tab, overlay: null }),
  open: (overlay) => set({ overlay }),
  close: () => set({ overlay: null }),
  set: (p) => set(p as any),
  setSettings: (p) => { const s = { ...get().settings, ...p }; localStorage.setItem('lw-settings', JSON.stringify(s)); set({ settings: s }); },
  toast: (t) => { const id = ++tid; set({ toasts: [...get().toasts, { ...t, id }] }); setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== id) }), 3800); },
}));
