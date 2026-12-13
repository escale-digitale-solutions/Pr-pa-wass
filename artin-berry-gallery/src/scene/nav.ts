import { COLLIDERS, HALL, ROT, type Rect } from './layout'

export const PLAYER_R = 0.42
export interface P2 {
  x: number
  z: number
}

const clamp = (v: number, a: number, c: number) => Math.min(c, Math.max(a, v))

function outsideRotunda(p: P2, pad: number) {
  const x = Math.abs(p.x), z = Math.abs(p.z)
  return x < 5.75 && z < 5.75 && x > ROT.door && z > ROT.door && x * x + z * z > (ROT.r - pad) ** 2
}

/** Repousse le visiteur hors des murs et du mobilier (cercle contre rectangles). */
export function resolve(p: P2, r = PLAYER_R, rects: Rect[] = COLLIDERS): void {
  for (let iter = 0; iter < 3; iter++) {
    for (const c of rects) {
      const cx = clamp(p.x, c.x0, c.x1)
      const cz = clamp(p.z, c.z0, c.z1)
      const dx = p.x - cx
      const dz = p.z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= r * r) continue
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2)
        p.x = cx + (dx / d) * r
        p.z = cz + (dz / d) * r
      } else {
        const l = p.x - c.x0
        const rr = c.x1 - p.x
        const t = p.z - c.z0
        const bt = c.z1 - p.z
        const m = Math.min(l, rr, t, bt)
        if (m === l) p.x = c.x0 - r
        else if (m === rr) p.x = c.x1 + r
        else if (m === t) p.z = c.z0 - r
        else p.z = c.z1 + r
      }
    }
    // mur courbe de la rotonde (hors des quatre portails)
    if (outsideRotunda(p, r)) {
      const k = (ROT.r - r) / Math.hypot(p.x, p.z)
      p.x *= k
      p.z *= k
    }
  }
}

/** Le segment et le rectangle se chevauchent sur x, z et la normale du segment. */
function crosses(a: P2, b: P2, x0: number, x1: number, z0: number, z1: number) {
  if (Math.max(a.x, b.x) < x0 || Math.min(a.x, b.x) > x1 ||
      Math.max(a.z, b.z) < z0 || Math.min(a.z, b.z) > z1) return false
  const nx = b.z - a.z, nz = a.x - b.x
  const distance = nx * (x0 + x1 - 2 * a.x) + nz * (z0 + z1 - 2 * a.z)
  return Math.abs(distance) <= Math.abs(nx) * (x1 - x0) + Math.abs(nz) * (z1 - z0)
}

function touchesCorner(a: P2, b: P2, x: number, z: number, pad: number) {
  const dx = b.x - a.x, dz = b.z - a.z
  const len2 = dx * dx + dz * dz
  const t = len2 ? clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1) : 0
  return (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2 < pad * pad
}

/** Le rayon du visiteur arrondit les coins, comme dans resolve, y compris au départ d’un banc. */
function segHits(a: P2, b: P2, { x0, x1, z0, z1 }: Rect, pad: number) {
  if (!crosses(a, b, x0 - pad, x1 + pad, z0 - pad, z1 + pad)) return false
  return crosses(a, b, x0, x1, z0 - pad, z1 + pad) || crosses(a, b, x0 - pad, x1 + pad, z0, z1) ||
    touchesCorner(a, b, x0, z0, pad) || touchesCorner(a, b, x0, z1, pad) ||
    touchesCorner(a, b, x1, z0, pad) || touchesCorner(a, b, x1, z1, pad)
}

const VIS_PAD = PLAYER_R - 1e-5
const NODE_PAD = PLAYER_R + 0.1

export function clearLine(a: P2, bb: P2): boolean {
  for (const c of COLLIDERS) if (segHits(a, bb, c, VIS_PAD)) return false
  return true
}

const inside = (p: P2, pad: number) =>
  COLLIDERS.some((c) => p.x > c.x0 - pad && p.x < c.x1 + pad && p.z > c.z0 - pad && p.z < c.z1 + pad)

const NODES: P2[] = (() => {
  const out: P2[] = []
  for (const c of COLLIDERS) {
    for (const p of [
      { x: c.x0 - NODE_PAD, z: c.z0 - NODE_PAD },
      { x: c.x1 + NODE_PAD, z: c.z0 - NODE_PAD },
      { x: c.x0 - NODE_PAD, z: c.z1 + NODE_PAD },
      { x: c.x1 + NODE_PAD, z: c.z1 + NODE_PAD },
    ]) {
      // on écarte les angles situés dans un mur ou hors du bâtiment
      if (inside(p, VIS_PAD) || outsideRotunda(p, PLAYER_R)) continue
      if (Math.abs(p.x) > 14 || p.z < -14 || p.z > HALL.z1 || (p.z > 6 && Math.abs(p.x) > HALL.x1)) continue
      out.push(p)
    }
  }
  // Le passage entre les jardinières et le mur courbe est étroit. Un parcours
  // par les seuls sommets des rectangles en couperait le virage.
  for (const sign of [-1, 1]) {
    const radius = ROT.r - PLAYER_R - 0.02
    for (let i = 30; i <= 60; i += 5) {
      const a = i * Math.PI / 180
      out.push({ x: sign * radius * Math.cos(a), z: -radius * Math.sin(a) })
    }
  }
  return out
})()

// Les obstacles sont fixes. Seules les arêtes du départ et de l’arrivée sont à recalculer.
const EDGES = NODES.map(() => new Float64Array(NODES.length))
for (let i = 0; i < NODES.length; i++) {
  const a = NODES[i]
  for (let j = 0; j < i; j++) {
    const b = NODES[j]
    if (clearLine(a, b)) EDGES[i][j] = EDGES[j][i] = Math.hypot(a.x - b.x, a.z - b.z)
  }
}

/**
 * Chemin le plus court entre deux points en contournant murs et mobilier
 * (graphe de visibilité + Dijkstra). Retourne les points à rejoindre, arrivée incluse.
 */
export function findPath(start: P2, goalIn: P2): P2[] | null {
  const goal = { x: goalIn.x, z: goalIn.z }
  resolve(goal, PLAYER_R + 0.02)
  if (clearLine(start, goal)) return [goal]
  const pts = [start, goal, ...NODES]
  const n = pts.length
  const dist = new Array<number>(n).fill(Infinity)
  const prev = new Array<number>(n).fill(-1)
  const done = new Array<boolean>(n).fill(false)
  dist[0] = 0
  for (let k = 0; k < n; k++) {
    let u = -1
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i
    if (u < 0 || dist[u] === Infinity) break
    if (u === 1) break
    done[u] = true
    for (let v = 0; v < n; v++) {
      if (done[v]) continue
      const cached = u >= 2 && v >= 2
      const d = cached ? EDGES[u - 2][v - 2] : Math.hypot(pts[u].x - pts[v].x, pts[u].z - pts[v].z)
      if (!d || dist[u] + d >= dist[v]) continue
      if (!cached && !clearLine(pts[u], pts[v])) continue
      dist[v] = dist[u] + d
      prev[v] = u
    }
  }
  if (dist[1] === Infinity) return null
  const path: P2[] = []
  for (let i = 1; i > 0; i = prev[i]) path.unshift(pts[i])
  return path
}

export function pathLength(start: P2, path: P2[]): number {
  let len = 0
  let p = start
  for (const q of path) {
    len += Math.hypot(q.x - p.x, q.z - p.z)
    p = q
  }
  return len
}
