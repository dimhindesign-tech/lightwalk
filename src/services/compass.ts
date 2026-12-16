/**
 * Compass / orientation service. Web: deviceorientation(absolute). iOS needs a permission call
 * from a user gesture and gives webkitCompassHeading. Capacitor later: @capacitor/motion.
 */
export interface Orientation { alpha: number; beta: number; gamma: number; heading: number | null; accuracy: number | null; absolute: boolean }

export async function requestPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  const DOE: any = (window as any).DeviceOrientationEvent;
  if (!DOE) return 'unsupported';
  if (typeof DOE.requestPermission === 'function') {
    try { return (await DOE.requestPermission()) === 'granted' ? 'granted' : 'denied'; } catch { return 'denied'; }
  }
  return 'granted';
}

/** Subscribe to orientation. Prefers absolute (true-north-ish) events. Returns a stop function. */
export function listen(cb: (o: Orientation) => void): () => void {
  let gotAbsolute = false;
  const onAbs = (e: DeviceOrientationEvent) => {
    if (e.alpha == null) return;
    gotAbsolute = true;
    cb({ alpha: e.alpha, beta: e.beta ?? 0, gamma: e.gamma ?? 0, heading: (360 - e.alpha) % 360, accuracy: null, absolute: true });
  };
  const onRel = (e: any) => {
    if (gotAbsolute || e.alpha == null) return;
    const h = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : null;
    // iOS: derive an absolute alpha from the compass heading
    const alpha = h != null ? (360 - h) % 360 : e.alpha;
    cb({ alpha, beta: e.beta ?? 0, gamma: e.gamma ?? 0, heading: h, accuracy: e.webkitCompassAccuracy ?? null, absolute: h != null || e.absolute === true });
  };
  window.addEventListener('deviceorientationabsolute' as any, onAbs as any, true);
  window.addEventListener('deviceorientation', onRel, true);
  return () => { window.removeEventListener('deviceorientationabsolute' as any, onAbs as any, true); window.removeEventListener('deviceorientation', onRel, true); };
}

export const screenAngle = () => (screen.orientation?.angle ?? (window as any).orientation ?? 0) as number;
