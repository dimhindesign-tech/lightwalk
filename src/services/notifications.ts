/**
 * Notifications service. Web: Notification API while the app is open (PWAs cannot schedule
 * reliably in the background). Capacitor later: @capacitor/local-notifications.
 */
const timers = new Map<string, number>();
export const supported = () => 'Notification' in window;
export async function request(): Promise<boolean> {
  if (!supported()) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}
export function notify(title: string, body: string) {
  if (supported() && Notification.permission === 'granted') {
    navigator.serviceWorker?.getRegistration().then((r) => { if (r) r.showNotification(title, { body, icon: './icon-192.png' }); else new Notification(title, { body }); })
      .catch(() => new Notification(title, { body }));
  }
}
/** Schedule an in-app alert (fires only while the app is open). */
export function scheduleAt(id: string, at: Date, fire: () => void) {
  cancel(id);
  const ms = at.getTime() - Date.now();
  if (ms <= 0 || ms > 24 * 3600000) return;
  timers.set(id, window.setTimeout(fire, ms));
}
export function cancel(id: string) { const t = timers.get(id); if (t) clearTimeout(t); timers.delete(id); }
