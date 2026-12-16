/** Camera service. Web: <input capture> for photos, getUserMedia for the AR viewfinder. Capacitor later: @capacitor/camera. */
export function pickPhoto(capture = true): Promise<File | null> {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*';
    if (capture) i.setAttribute('capture', 'environment');
    i.onchange = () => res(i.files?.[0] ?? null);
    i.oncancel = () => res(null);
    i.click();
  });
}

export async function openViewfinder(video: HTMLVideoElement): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
  video.srcObject = stream; video.playsInline = true; video.muted = true;
  await video.play().catch(() => {});
  return () => stream.getTracks().forEach((t) => t.stop());
}

/** Read EXIF time + GPS from a photo (exifr, loaded on demand). */
export async function readExif(file: Blob): Promise<{ t?: number; lat?: number; lng?: number; camera?: string }> {
  try {
    const exifr = (await import('exifr')).default;
    const x: any = await exifr.parse(file, { gps: true, pick: ['DateTimeOriginal', 'Make', 'Model', 'latitude', 'longitude'] });
    if (!x) return {};
    return { t: x.DateTimeOriginal ? new Date(x.DateTimeOriginal).getTime() : undefined, lat: x.latitude, lng: x.longitude, camera: [x.Make, x.Model].filter(Boolean).join(' ') || undefined };
  } catch { return {}; }
}

/** Re-encode a photo through a canvas: removes EXIF (incl. GPS) for sharing. Pixels are unchanged. */
export async function stripMetadata(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  return new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.95));
}
