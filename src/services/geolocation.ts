/** Geolocation service. Web: navigator.geolocation. Capacitor later: @capacitor/geolocation (+ background plugin). */
export interface Fix { lng: number; lat: number; acc: number; spd: number | null; heading: number | null; t: number }

export const geoAvailable = () => 'geolocation' in navigator;

export function currentPosition(timeout = 8000): Promise<Fix | null> {
  if (!geoAvailable()) return Promise.resolve(null);
  return new Promise((res) => navigator.geolocation.getCurrentPosition(
    (p) => res(toFix(p)), () => res(null), { enableHighAccuracy: true, timeout, maximumAge: 15000 }));
}

/** Watch position. Returns a stop function. onError gets a short human message. */
export function watch(onFix: (f: Fix) => void, onError?: (msg: string) => void): () => void {
  if (!geoAvailable()) { onError?.('No GPS on this device'); return () => {}; }
  const id = navigator.geolocation.watchPosition((p) => onFix(toFix(p)), (e) => onError?.(
    e.code === 1 ? 'Location permission denied' : e.code === 2 ? 'No GPS signal' : 'GPS timed out'),
  { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  return () => navigator.geolocation.clearWatch(id);
}

const toFix = (p: GeolocationPosition): Fix => ({
  lng: p.coords.longitude, lat: p.coords.latitude, acc: p.coords.accuracy,
  spd: p.coords.speed, heading: p.coords.heading, t: p.timestamp,
});
