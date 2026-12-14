const paths = {
  left: 'M20 12H4m7-7-7 7 7 7',
  right: 'M4 12h16m-7-7 7 7-7 7',
  up: 'M5 19 19 5M6 5h13v13',
  down: 'M12 3v18m-7-7 7 7 7-7',
  close: 'M5 5l14 14M5 19 19 5',
  bag: 'M4 7h16l1 14H3L4 7Zm4 1V6a4 4 0 0 1 8 0v2',
  heart: 'M12 21C9 18 2 14 2 8a5.4 5.4 0 0 1 10-2.8A5.4 5.4 0 0 1 22 8c0 6-7 10-10 13Z',
  cube: 'm12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10 9-5m-9 5L3 7m9 5v10',
  route: 'M6 9a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm12 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6ZM9 6h8a3 3 0 0 1 0 6H7a3 3 0 1 0 0 6h8',
  map: 'm2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3V5Zm7-3v17m6-14v17',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  menu: 'M2 8h20M2 16h20', help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-13-3a3 3 0 1 1 4 2.8q-1 .4-1 2.2m0 3v.2',
  expand: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
}
export function Glyph({ name, size = 20, fill = false }: { name: keyof typeof paths; size?: number; fill?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor"
    strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]} /></svg>
}
