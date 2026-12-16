/**
 * App shell: one persistent map behind everything, a tab bar, and overlays.
 * LightDriver keeps theme, sky and light in step with the real sun (unless a replay overrides it).
 */
import { useEffect, useRef } from 'react';
import { useApp, type Tab } from './store';
import { initMap, applyTheme, applySun, setGeo, fc, point, setQuality, getMap, setFogVisible, avatar } from './map/controller';
import { Icon } from './components/Icon';
import { Toasts } from './components/ui';
import { sunPos, phaseOf, nextWindow } from './lib/sun';
import { forecast, pickHour } from './lib/weather';
import { allSpots, CURATED } from './lib/spots';
import { db } from './lib/db';
import { wedge } from './lib/geo';
import { fogGeoJSON, OUTFITS, CAMERAS } from './lib/game';
import { useRec } from './lib/recorder';
import * as geo from './services/geolocation';
import * as notifications from './services/notifications';
import { requestPersistence } from './services/storage';
import { MapScreen } from './screens/MapScreen';
import { SpotSheet } from './screens/SpotSheet';
import { PlanSheet } from './screens/PlanSheet';
import { RecordScreen, RecEvents } from './screens/RecordScreen';
import { WalksScreen } from './screens/WalksScreen';
import { WalkDetail } from './screens/WalkDetail';
import { ReplayScreen } from './screens/ReplayScreen';
import { PosterScreen } from './screens/PosterScreen';
import { LightScreen } from './screens/LightScreen';
import { MeScreen } from './screens/MeScreen';
import { ARScreen } from './screens/ARScreen';
import { SubmitSpot } from './screens/SubmitSpot';
import { Develop } from './screens/Develop';
import { OfflineSheet } from './screens/OfflineSheet';

let wired = false;
function MapHost() {
  const ref = useRef<HTMLDivElement>(null);
  const { settings, center } = useApp.getState();
  useEffect(() => {
    if (wired) return;
    wired = true;
    initMap(ref.current!, { center, zoom: 14.6, theme: useApp.getState().theme, lowQuality: settings.lowQuality }).then((map) => {
      map.on('click', 'spots', (e) => { const id = e.features?.[0]?.properties?.id; if (id) useApp.getState().open({ kind: 'spot', id }); });
      map.on('mouseenter', 'spots', () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', 'spots', () => (map.getCanvas().style.cursor = ''));
      map.on('contextmenu', (e) => { if (useApp.getState().tab === 'map' && !useApp.getState().overlay) useApp.getState().open({ kind: 'submit', lngLat: [e.lngLat.lng, e.lngLat.lat] }); });
      map.on('moveend', () => { const c = map.getCenter(); useApp.setState({ center: [c.lng, c.lat] }); });
      useApp.setState({ mapReady: true } as any);
    });
  }, []);
  return <div ref={ref} className="map-host" />;
}

/** Keeps spots, plan, sun cone, fog of war and theme on the map in sync with state. */
function MapSync() {
  const spots = useApp((s) => s.spots), plan = useApp((s) => s.plan), ready = useApp((s: any) => s.mapReady);
  const visited = useRec((s) => s.visited);
  const settings = useApp((s) => s.settings), theme = useApp((s) => s.theme);
  useEffect(() => {
    if (!ready) return;
    const order = new Map(plan?.stops.map((s, i) => [s.spot.id, i + 1]) ?? []);
    // "Golden" pins: spots that face the sun during the next golden window.
    const c = useApp.getState().here ?? useApp.getState().center;
    const w = nextWindow(new Date(), c[1], c[0], 'golden');
    const az = w ? sunPos(new Date((w.start.getTime() + w.end.getTime()) / 2), c[1], c[0]).azimuth : null;
    const soon = new Set(spots.filter((s) => az != null && s.facing != null && Math.abs(((s.facing - az + 540) % 360) - 180) < 35).map((s) => s.id));
    setGeo('spots', fc(spots.map((s) => point([s.lng, s.lat], {
      id: s.id, short: s.name.replace(/^Miradouro (da |das |de |do )?/, ''), planned: order.has(s.id), order: order.get(s.id) ?? 0,
      visited: visited.includes(s.id), golden: soon.has(s.id),
    }))));
    setGeo('plan', plan ? fc([{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: plan.route.coords } }]) : fc([]));
  }, [ready, spots, plan, visited]);
  useEffect(() => { if (ready) applyTheme(theme); }, [ready, theme]);
  useEffect(() => { if (ready) setQuality(settings.lowQuality); }, [ready, settings.lowQuality]);
  useEffect(() => {
    if (!ready) return;
    setFogVisible(settings.fog);
    if (settings.fog) fogGeoJSON().then((f) => setGeo('fog', f));
  }, [ready, settings.fog]);
  useEffect(() => {
    avatar.setOutfit(OUTFITS.find((o) => o.id === settings.outfit)?.color ?? '#b89a7a');
    avatar.setCamera((CAMERAS.find((c) => c.id === settings.camera)?.id ?? 'compact') as any);
  }, [settings.outfit, settings.camera]);
  return null;
}

/** Theme + sky + light follow the real sun every minute; forecast refresh; golden-hour alert. */
function LightDriver() {
  const here = useApp((s) => s.here), center = useApp((s) => s.center), override = useApp((s) => s.sunOverride);
  const ready = useApp((s: any) => s.mapReady), alerts = useApp((s) => s.settings.alerts), autoTheme = useApp((s) => s.settings.autoTheme), manual = useApp((s) => s.settings.theme);
  const p = here ?? center;
  const key = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  useEffect(() => {
    forecast(p[1], p[0]).then((wx) => useApp.setState({ wx, wxOk: !!wx }));
  }, [key]);
  useEffect(() => {
    if (override || !ready) return;
    const tick = () => {
      const { wx } = useApp.getState();
      const now = new Date(), sp = sunPos(now, p[1], p[0]);
      const theme = autoTheme ? phaseOf(sp.altitude) : manual;
      document.documentElement.dataset.theme = theme;
      useApp.setState({ theme });
      applySun(sp.altitude, sp.azimuth, pickHour(wx, now));
      const origin = here ?? (getMap()?.getCenter().toArray() as [number, number]);
      if (sp.altitude > -6 && origin) setGeo('sun', fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [wedge(origin, sp.azimuth, 14, 450)] } }]));
      else setGeo('sun', fc([]));
    };
    tick();
    const t = setInterval(tick, 60000);
    return () => clearInterval(t);
  }, [override, ready, key, autoTheme, manual, here?.[0], here?.[1]]);
  useEffect(() => {
    if (!alerts) { notifications.cancel('golden'); return; }
    const w = nextWindow(new Date(), p[1], p[0], 'golden');
    if (w) notifications.scheduleAt('golden', new Date(w.start.getTime() - 20 * 60000), () => {
      useApp.getState().toast({ title: 'Golden hour in 20 min', body: 'Head to your first spot.' });
      notifications.notify('Golden hour in 20 min', 'Head to your first spot.');
    });
  }, [alerts, key]);
  return null;
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'map', label: 'Map', icon: 'map' }, { id: 'walks', label: 'Walks', icon: 'walks' },
  { id: 'record', label: 'Rec', icon: 'rec' }, { id: 'light', label: 'Light', icon: 'sun' }, { id: 'me', label: 'Me', icon: 'me' },
];

function TabBar() {
  const tab = useApp((s) => s.tab), setTab = useApp((s) => s.setTab);
  const rec = useRec((s) => s.state);
  return (
    <nav className="tabbar glass" aria-label="Main">
      {TABS.map((t) => t.id === 'record' ? (
        <button key={t.id} className="tab" onClick={() => setTab('record')} aria-label="Record">
          <span className={`tab-rec ${rec !== 'idle' ? 'live' : ''}`}><Icon name={rec !== 'idle' ? 'stop' : 'rec'} fill={rec === 'idle'} /></span>
        </button>
      ) : (
        <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
          <Icon name={t.icon} /> {t.label}
        </button>
      ))}
    </nav>
  );
}

export default function App() {
  const tab = useApp((s) => s.tab), overlay = useApp((s) => s.overlay);
  const fullscreen = overlay && ['replay', 'poster', 'ar', 'develop', 'walk'].includes(overlay.kind);

  useEffect(() => {
    // Seed curated spots, load all spots, find the user (quietly), ask for persistent storage.
    (async () => {
      const existing = new Set((await db.spots.where('source').equals('curated').primaryKeys()) as string[]);
      await db.spots.bulkPut(CURATED.filter((s) => !existing.has(s.id)));
      useApp.setState({ spots: await allSpots() });
      requestPersistence();
      const f = await geo.currentPosition(6000);
      if (f) {
        useApp.setState({ here: [f.lng, f.lat], hereAcc: f.acc });
      }
    })();
  }, []);

  return (
    <div className="app">
      <MapHost />
      <MapSync />
      <LightDriver />
      <RecEvents />
      {tab === 'map' && !fullscreen && <MapScreen />}
      {tab === 'record' && !fullscreen && <RecordScreen />}
      {tab === 'walks' && !fullscreen && <WalksScreen />}
      {tab === 'light' && !fullscreen && <LightScreen />}
      {tab === 'me' && !fullscreen && <MeScreen />}
      {!fullscreen && <TabBar />}
      {overlay?.kind === 'spot' && <SpotSheet id={overlay.id} />}
      {overlay?.kind === 'plan' && <PlanSheet />}
      {overlay?.kind === 'submit' && <SubmitSpot lngLat={overlay.lngLat} />}
      {overlay?.kind === 'offline' && <OfflineSheet />}
      {overlay?.kind === 'walk' && <WalkDetail walkId={overlay.walkId} />}
      {overlay?.kind === 'replay' && <ReplayScreen walkId={overlay.walkId} />}
      {overlay?.kind === 'poster' && <PosterScreen walkId={overlay.walkId} />}
      {overlay?.kind === 'ar' && <ARScreen spotId={overlay.spotId} />}
      {overlay?.kind === 'develop' && <Develop result={overlay.result} />}
      <Toasts />
    </div>
  );
}
