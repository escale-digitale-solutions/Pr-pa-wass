import { type Rect, WALLS } from './layout'

// Seuls les pans pleins, sans portes ni linteaux, font écran à hauteur d'œuvre.
// On garde 2 cm de marge au bord des ouvertures.
const spans = WALLS.flatMap(({ min, max }) => {
  const horizontal = max[0] - min[0] >= max[2] - min[2]
  const u = horizontal ? 0 : 2
  const v = horizontal ? 2 : 0
  // Tester les deux faces du mur et prolonger le pan jusqu'au bord des piliers contigus.
  return [min[v] + 0.02, max[v] - 0.02].map(plane => {
    let a = min[u]
    let b = max[u]
    for (const w of WALLS) {
      if (w.min[v] >= plane || w.max[v] <= plane || w.min[u] > b || w.max[u] < a) continue
      a = Math.min(a, w.min[u])
      b = Math.max(b, w.max[u])
    }
    return { horizontal, a: a + 0.02, b: b - 0.02, plane }
  })
})

/** Un seul pan doit cacher la totalité du rectangle en plan, jamais juste son centre. */
export function hiddenByWall(x: number, z: number, box: Rect) {
  for (const wall of spans) {
    const { horizontal, plane } = wall
    // Dans le repère du mur, u longe le pan et v mesure la profondeur.
    const v = horizontal ? z : x
    const v0 = horizontal ? box.z0 : box.x0
    const v1 = horizontal ? box.z1 : box.x1
    if (!(v < plane && plane < v0) && !(v > plane && plane > v1)) continue
    const u = horizontal ? x : z
    const left = (horizontal ? box.x0 : box.z0) - u
    const right = (horizontal ? box.x1 : box.z1) - u
    const t0 = (plane - v) / (v0 - v)
    const t1 = (plane - v) / (v1 - v)
    // Intersections des quatre rayons œil → coins avec cette face du mur.
    if (u + Math.min(left * t0, left * t1) > wall.a && u + Math.max(right * t0, right * t1) < wall.b)
      return true
  }
  return false
}
