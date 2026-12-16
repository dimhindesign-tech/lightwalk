/** GPX 1.1 export (privacy zones already trimmed by the caller). */
import type { TrackPoint, Photo } from './db';
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
export function toGpx(title: string, track: TrackPoint[], photos: Photo[] = []): Blob {
  const wpts = photos.map((p, i) => `<wpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"><time>${new Date(p.t).toISOString()}</time><name>Photo ${i + 1}</name></wpt>`).join('\n');
  const pts = track.map((p) => `<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"><time>${new Date(p.t).toISOString()}</time></trkpt>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Lightwalk" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${esc(title)}</name></metadata>
${wpts}
<trk><name>${esc(title)}</name><trkseg>
${pts}
</trkseg></trk>
</gpx>`;
  return new Blob([xml], { type: 'application/gpx+xml' });
}
