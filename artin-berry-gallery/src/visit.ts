import { START, type Viewpoint } from './scene/controller'
import { ROOMS, TABLET } from './scene/layout'
import { ARTWORKS, byId, POSES } from './data/artworks'

export const places = {
  rot: { name: 'La Rotonde', view: START, color: '#b3a68e' },
  terra: { name: 'Terracotta', view: { x: -7.4, z: 1.65, yaw: 1.28, pitch: 0.06 }, color: '#a55138' },
  sauge: { name: 'Sauge', view: { x: -7.35, z: -7.55, yaw: .82, pitch: .07 }, color: '#6c8062' },
  nuit: { name: 'Bleu nuit', view: { x: -1.75, z: -7.2, yaw: -.29, pitch: .07 }, color: '#2d485c' },
  rose: { name: 'Rose', view: { x: 7.35, z: -7.6, yaw: -.82, pitch: .07 }, color: '#b37061' },
  ocre: { name: 'Ocre', view: { x: 7.4, z: 1.65, yaw: -1.28, pitch: .06 }, color: '#ba883d' },
  hall: { name: 'Le hall', view: { x: -1.2, z: 7.5, yaw: -2.94, pitch: .04 }, color: '#96856b' },
} satisfies Record<string, { name: string; view: Viewpoint; color: string }>
export type Place = keyof typeof places
export const placeIds = Object.keys(places) as Place[]
export const roomOf = ({ x, z }: Viewpoint) =>
  (ROOMS.find(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)?.id ?? 'rot') as Place
export const roomWorks = (id: Place) => ARTWORKS.filter(a => a.placement.wall.startsWith(id + '-'))

// En portrait, les deux cadres du mur de fond sortent du champ.
// Reprendre le tableau de la couverture et garder son cartel à droite.
const portraitArt: Partial<Record<Place, string>> = {
  terra: 'klee-senecio', nuit: 'van-gogh-printemps', ocre: 'matisse-paysage-marocain',
}

export function roomView(id: Place, aspect = window.innerWidth / window.innerHeight): Required<Viewpoint> {
  const view = places[id].view
  const featured = portraitArt[id]
  if (!featured || aspect >= 1) return view
  const art = byId(featured) ?? roomWorks(id)[0]
  if (!art) return view
  const p = POSES[art.id]
  const offset = (TABLET.gap + TABLET.w) / 2
  // Reculer un peu sur les écrans très étroits, sans traverser les bancs.
  const distance = Math.min(4.5, Math.max(3.65, (art.display.width + 2 * offset + .25) / (1.5 * aspect)))
  return {
    x: p.x + p.nx * distance + p.nz * offset,
    z: p.z + p.nz * distance - p.nx * offset,
    yaw: p.rotY,
    pitch: .02,
  }
}

export const routes: { name: string; stops: Place[]; intro: string; cover: string }[] = [
  { name: 'Le grand tour', stops: ['rot', 'terra', 'sauge', 'nuit', 'rose', 'ocre', 'hall'],
    intro: 'De la sculpture sous la verrière aux cinq salles de couleur, jusqu’au jardin du hall.', cover: 'rot' },
  { name: 'À l’ouest, les formes', stops: ['terra', 'sauge', 'nuit'],
    intro: 'Des façades de Klee aux lignes des estampes, une promenade au fil des formes.', cover: 'terra' },
  { name: 'Au fil de la lumière', stops: ['nuit', 'rose', 'ocre'],
    intro: 'Du bleu des jardins de Monet aux chaleurs du Maroc, par les soleils de la salle Rose.', cover: 'nuit' },
]

export type Entry = { place?: Place; tour?: number; art?: string }

/** Une même destination pour les aperçus, le chargement et la première vue 3D. */
export function startRoom({ art, tour, place }: Entry): Place {
  const wall = art && byId(art)?.placement.wall
  if (wall) return placeIds.find(id => wall.startsWith(id + '-')) ?? 'rot'
  if (tour != null) return routes[tour].stops[0]
  return place ?? 'rot'
}

export const query = new URLSearchParams(import.meta.env.SSR ? '' : location.search)
export const custom = query.has('apercu') || query.has('galerie')
export const numberLabel = (n: number) => String(n).padStart(2, '0')
