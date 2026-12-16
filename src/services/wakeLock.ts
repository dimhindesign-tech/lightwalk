/**
 * Wake lock: keeps the screen on while recording (a PWA loses GPS when the screen locks).
 * Capacitor later: @capacitor-community/keep-awake + background geolocation.
 */
let lock: any = null;
export const supported = () => 'wakeLock' in navigator;
export async function acquire(): Promise<boolean> {
  try { lock = await (navigator as any).wakeLock.request('screen'); return true; } catch { return false; }
}
export async function release() { try { await lock?.release(); } catch {} lock = null; }
/** Wake locks are dropped when the tab hides; call this on visibilitychange. */
export async function reacquireIfNeeded(active: boolean) { if (active && document.visibilityState === 'visible' && !lock) await acquire(); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') lock = null; });
