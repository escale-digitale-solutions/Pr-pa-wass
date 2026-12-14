/**
 * Plan « La Rotonde » (en mètres).
 * x : ouest (-) → est (+) · y : hauteur · z : nord (-) → sud (+)
 * Rotonde au centre (origine), hall au sud, cinq salles reliées en deux boucles au nord.
 */
export interface Box {
  min: [number, number, number]
  max: [number, number, number]
}
export interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}
const b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({
  min: [x0, y0, z0],
  max: [x1, y1, z1],
})

export const EYE = 1.62
export const PLINTH = 0.1
/** Rotonde : rayon, hauteur, demi-largeur et hauteur des quatre portails. */
export const ROT = { r: 6, h: 7, door: 1.5, doorH: 4.05 }
export const HALL = { x0: -5, x1: 5, z0: 6.4, z1: 12, h: 4.6 }

/** Salles : emprise intérieure, hauteur sous plafond et couleur des murs. */
export const ROOMS = [
  { id: 'nuit', name: 'Salle Bleu nuit', color: '#294152', x0: -6, x1: 6, z0: -14, z1: -6.4, h: 5 },
  { id: 'terra', name: 'Salle Terracotta', color: '#b76549', x0: -14, x1: -6.4, z0: -6, z1: 6, h: 5 },
  { id: 'ocre', name: 'Salle Ocre', color: '#c5954c', x0: 6.4, x1: 14, z0: -6, z1: 6, h: 5 },
  { id: 'sauge', name: 'Salle Sauge', color: '#849880', x0: -14, x1: -6.4, z0: -14, z1: -6.4, h: 4.25 },
  { id: 'rose', name: 'Salle Rose', color: '#cd9c8b', x0: 6.4, x1: 14, z0: -14, z1: -6.4, h: 4.25 },
  { id: 'hall', name: 'Hall', color: '#ded0b8', x0: HALL.x0, x1: HALL.x1, z0: HALL.z0, z1: HALL.z1, h: HALL.h },
]

const IN = 5.75 // face intérieure du carré qui porte la rotonde
const OUT = 6.4
const D = ROT.door
const TOP = 7.3
const P = PLINTH

/** Couleur du mur vu depuis le point (x, z) ; null = blanc galerie. */
export function wallColorAt(x: number, z: number): string | null {
  if (Math.abs(x) < IN && Math.abs(z) < IN) return null
  for (const r of ROOMS) if (x > r.x0 - 0.1 && x < r.x1 + 0.1 && z > r.z0 - 0.1 && z < r.z1 + 0.1) return r.color
  return null
}

// Les quatre passages relient les deux ailes aux galeries voisines.
export const PASSAGE = { start: 6.65, end: 8.65, height: 3.18 }
const { start, end, height } = PASSAGE
const crossings = (level: number, lintel = false) => {
  const parts: Box[] = []
  for (const sign of [-1, 1]) {
    const wall = (x0: number, x1: number, z0: number, z1: number) =>
      parts.push(b(sign < 0 ? -x1 : x0, sign < 0 ? -x0 : x1, level, 5.3, z0, z1))
    if (lintel) {
      wall(6, 6.4, -end, -start)
      wall(start, end, -6.4, -6)
    } else {
      wall(6, 6.4, -14, -end)
      wall(6, 6.4, -start, -6.4)
      wall(end, 14, -6.4, -6)
      wall(6.4, start, -6.4, -6)
    }
  }
  return parts
}

export const WALLS: Box[] = [
  // carré de la rotonde, percé de quatre portails. Les quatre angles sont des poteaux distincts :
  // aucune boîte ne se chevauche, donc aucune face coplanaire (pas de scintillement dans les angles).
  b(-IN, -D, P, TOP, -OUT, -IN), b(D, IN, P, TOP, -OUT, -IN),
  b(-IN, -D, P, TOP, IN, OUT), b(D, IN, P, TOP, IN, OUT),
  b(-OUT, -IN, P, TOP, -IN, -D), b(-OUT, -IN, P, TOP, D, IN),
  b(IN, OUT, P, TOP, -IN, -D), b(IN, OUT, P, TOP, D, IN),
  b(-OUT, -IN, P, TOP, -OUT, -IN), b(IN, OUT, P, TOP, -OUT, -IN),
  b(-OUT, -IN, P, TOP, IN, OUT), b(IN, OUT, P, TOP, IN, OUT),
  ...crossings(P),
  // Chaque aile garde sa teinte sur le prolongement de la façade.
  b(-14.4, -6.2, P, 5.3, -14.4, -14), b(-6.2, 6.2, P, 5.3, -14.4, -14), b(6.2, 14.4, P, 5.3, -14.4, -14),
  b(-14.4, -14, P, 5.3, -14, -6.2), b(14, 14.4, P, 5.3, -14, -6.2),
  b(-14.4, -14, P, 5.3, -6.2, 6.4), b(14, 14.4, P, 5.3, -6.2, 6.4),
  b(-14, -6.4, P, 5.3, 6, 6.4), b(6.4, 14, P, 5.3, 6, 6.4),
  // hall
  b(-5.4, -5, P, 4.9, 6.4, 12.2), b(5, 5.4, P, 4.9, 6.4, 12.2),
]

/** Nombre de boîtes qui composent le carré de la rotonde, en tête de WALLS (collisions et joints creux). */
export const SQUARE_BOXES = 12

/** Linteaux, plafonds et couverture. */
export const UPPER: Box[] = [
  b(-D, D, ROT.doorH, TOP, -OUT, -IN), b(-D, D, ROT.doorH, TOP, IN, OUT),
  b(-OUT, -IN, ROT.doorH, TOP, -D, D), b(IN, OUT, ROT.doorH, TOP, -D, D),
  ...crossings(height, true),
  b(-14.4, -6.4, 4.25, 4.55, -14.4, -6.4), b(6.4, 14.4, 4.25, 4.55, -14.4, -6.4),
  b(-6.4, 6.4, 5, 5.3, -14.4, -6.4), b(-14.4, -6.4, 5, 5.3, -6.4, 6.4), b(6.4, 14.4, 5, 5.3, -6.4, 6.4),
  b(-5.4, 5.4, HALL.h, 4.9, 6.4, 12.2),
  b(-OUT, OUT, TOP, 7.5, -OUT, OUT),
]

export const BENCHES = [
  { x: -10.2, z: 0, len: 2.4 },
  { x: 10.2, z: 0, len: 2.4 },
  { x: 0, z: -10.2, len: 2.4 },
]
export const DESK = { x: 3.3, z: 9.7, w: 2.2, d: 0.7, h: 1.06 }

const rectOf = (box: Box): Rect => ({ x0: box.min[0], x1: box.max[0], z0: box.min[2], z1: box.max[2] })
// Les montants des portes s’avancent de 39 cm dans la rotonde.
const jambs = [-1, 1].flatMap(sign => {
  const x0 = sign < 0 ? -2.04 : D - 0.05
  const x1 = sign < 0 ? -D + 0.05 : 2.04
  return [
    { x0, x1, z0: -OUT, z1: -5.36 }, { x0, x1, z0: 5.36, z1: OUT },
    { z0: x0, z1: x1, x0: -OUT, x1: -5.36 }, { z0: x0, z1: x1, x0: 5.36, x1: OUT },
  ]
})
export const COLLIDERS: Rect[] = [
  ...WALLS.map(rectOf),
  ...jambs,
  { x0: -5.4, x1: 5.4, z0: HALL.z1 - 0.14, z1: HALL.z1 + 0.4 },
  ...BENCHES.map((bn) => ({ x0: bn.x - 0.33, x1: bn.x + 0.33, z0: bn.z - bn.len / 2, z1: bn.z + bn.len / 2 })),
  // Le passage derrière le bureau et les pots du hall est plus étroit que le visiteur.
  { x0: DESK.x - DESK.w / 2, x1: HALL.x1, z0: DESK.z - DESK.d / 2, z1: DESK.z + DESK.d / 2 },
  { x0: HALL.x0, x1: -3.84, z0: 7.94, z1: 8.66 },
  { x0: 3.79, x1: HALL.x1 + 0.4, z0: HALL.z0 - 0.4, z1: 7.71 },
  // Sculpture centrale, jardinières de la rotonde et socles des ailes.
  ...[[0, 0, 0.72], [-3.3, -3.2, 0.36], [3.3, -3.2, 0.36],
      [-10.2, -10.2, 0.38], [10.2, -10.2, 0.38]].map(([x, z, r]) => ({ x0: x - r, x1: x + r, z0: z - r, z1: z + r })),
]

/** Murs d'accrochage référencés dans src/data/artworks.json. */
export const MOUNT_WALLS: Record<string, { axis: 'x' | 'z'; plane: number; normal: [number, number]; ceiling: number }> = {
  'sauge-nord': { axis: 'x', plane: -14, normal: [0, 1], ceiling: 4.25 },
  'sauge-ouest': { axis: 'z', plane: -14, normal: [1, 0], ceiling: 4.25 },
  'rose-nord': { axis: 'x', plane: -14, normal: [0, 1], ceiling: 4.25 },
  'rose-est': { axis: 'z', plane: 14, normal: [-1, 0], ceiling: 4.25 },
  'nuit-nord': { axis: 'x', plane: -14, normal: [0, 1], ceiling: 5 },
  'nuit-ouest': { axis: 'z', plane: -6, normal: [1, 0], ceiling: 5 },
  'nuit-est': { axis: 'z', plane: 6, normal: [-1, 0], ceiling: 5 },
  'terra-ouest': { axis: 'z', plane: -14, normal: [1, 0], ceiling: 5 },
  'terra-nord': { axis: 'x', plane: -6, normal: [0, 1], ceiling: 5 },
  'terra-sud': { axis: 'x', plane: 6, normal: [0, -1], ceiling: 5 },
  'ocre-est': { axis: 'z', plane: 14, normal: [-1, 0], ceiling: 5 },
  'ocre-nord': { axis: 'x', plane: -6, normal: [0, 1], ceiling: 5 },
  'ocre-sud': { axis: 'x', plane: 6, normal: [0, -1], ceiling: 5 },
}

/** Direction du soleil (du soleil vers la scène). */
export const SUN_DIR: [number, number, number] = [0.3, -0.5, -0.78]

/** Tablette de verre posée à droite de chaque œuvre : largeur, hauteur, écart au cadre, décollement du mur (mètres). */
export const TABLET = { w: 0.4, h: 0.58, gap: 0.15, z: 0.024 }

/** Pan de mur intérieur d'une salle : extrémités, normale (vers la salle) et présence d'un portail. */
export interface WallSeg {
  ax: number
  az: number
  bx: number
  bz: number
  nx: number
  nz: number
}
/**
 * Pans de mur d'une salle. `split` : le mur tourné vers la rotonde est coupé de part et d'autre
 * du portail (utile pour ce qui touche le sol) ; sinon il est rendu d'un seul tenant.
 */
export function wallSegments(r: (typeof ROOMS)[number], split: boolean): WallSeg[] {
  const out: WallSeg[] = []
  const add = (fixed: 'x' | 'z', v: number, n: [number, number], a: number, c: number) => {
    const piece = (p: number, q: number) =>
      out.push(fixed === 'z' ? { ax: p, az: v, bx: q, bz: v, nx: n[0], nz: n[1] } : { ax: v, az: p, bx: v, bz: q, nx: n[0], nz: n[1] })
    const door = split && Math.abs(v) <= OUT + 1e-6 && a < -D && c > D
    if (door) {
      piece(a, -D)
      piece(D, c)
    } else if (split && ((fixed === 'z' && (v === -6 || v === -6.4)) || (fixed === 'x' && Math.abs(v) >= 6 && Math.abs(v) <= 6.4)) && (c <= -6.4 || a >= 6.4)) {
      piece(a, c < 0 ? -end : start)
      piece(c < 0 ? -start : end, c)
    } else piece(a, c)
  }
  add('z', r.z0, [0, 1], r.x0, r.x1)
  if (r.id !== 'hall') add('z', r.z1, [0, -1], r.x0, r.x1) // le hall s'ouvre au sud par la façade vitrée
  add('x', r.x0, [1, 0], r.z0, r.z1)
  add('x', r.x1, [-1, 0], r.z0, r.z1)
  return out
}

/**
 * Boîtes affichées telles quelles. Le carré de la rotonde et ses linteaux sont, eux, construits
 * face par face (voir Architecture) : découpés en boîtes, leurs faces internes affleureraient
 * à la surface des murs et scintilleraient.
 */
export const SHELL_BOXES: Box[] = [...WALLS.slice(SQUARE_BOXES), ...UPPER.slice(4)]
