/** Line icons (24px grid, 1.6 stroke). Inline SVG so they inherit currentColor. */
const P: Record<string, string> = {
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14',
  walks: 'M4 5h16v14H4zM4 9h16M4 15h16M8 5v4m4-4v4m4-4v4M8 15v4m4-4v4m4-4v4',
  rec: 'M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  sun: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 5l-7 7 7 7',
  play: 'M7 5v14l12-7z',
  pause: 'M8 5v14M16 5v14',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  ar: 'M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4m8-7v6m-3-3h6',
  locate: 'M12 2v3m0 14v3M2 12h3m14 0h3M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm0-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  plus: 'M12 5v14M5 12h14',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 15V9a3 3 0 0 1 3-3h3m6 3v6a3 3 0 0 1-3 3h-3',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5',
  layers: 'M12 3 2 8l10 5 10-5-10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  download: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  share: 'M12 15V3m-5 5 5-5 5 5M5 13v7h14v-7',
  trash: 'M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13',
  flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
  check: 'M5 12l5 5 9-11',
  stop: 'M7 7h10v10H7z',
  pocket: 'M12 3v4m-6 4h12M7 21h10a1 1 0 0 0 1-1V9H6v11a1 1 0 0 0 1 1Z',
  draw: 'M4 20l4-1 11-11-3-3L5 16l-1 4Zm10-13 3 3',
  sim: 'M5 12h14M13 6l6 6-6 6',
  orbit: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 12c0-2.8 4-5 9-5s9 2.2 9 5-4 5-9 5',
  top: 'M4 4h16v16H4zM12 8v8m-4-4h8',
  follow: 'M12 3l6 16-6-4-6 4z',
  poster: 'M5 3h14v18H5zM8 14l3-3 2 2 3-3M8 7h4',
  info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 4h4',
  pin: 'M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  offline: 'M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.5m6 0A10 10 0 0 1 19 13M12 20h.01',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5 5-2Z',
};
export function Icon({ name, size = 22, stroke = 1.6, fill }: { name: keyof typeof P | string; size?: number; stroke?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.info} />
    </svg>
  );
}
