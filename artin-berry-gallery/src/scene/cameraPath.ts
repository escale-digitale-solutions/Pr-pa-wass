import { clearLine, type P2 } from './nav'

const distance = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z)
const mix = (a: P2, b: P2, t: number) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })

/**
 * Adoucit les changements de direction du chemin piéton. Les quatre cordes
 * du virage doivent rester praticables, sinon on réduit le rayon ou on
 * conserve le point de passage calculé par la navigation.
 */
export function roundCorners(start: P2, path: P2[]): P2[] {
  if (path.length < 2) return path
  const result: P2[] = []
  for (let i = 0; i < path.length - 1; i++) {
    const a = i ? path[i - 1] : start
    const b = path[i]
    const c = path[i + 1]
    const incoming = distance(a, b)
    const outgoing = distance(b, c)
    let radius = Math.min(1.05, incoming * 0.4, outgoing * 0.4)
    while (radius >= 0.12) {
      const enter = mix(b, a, radius / incoming)
      const exit = mix(b, c, radius / outgoing)
      const arc = [enter]
      for (let t = 0.25; t <= 1; t += 0.25)
        arc.push(mix(mix(enter, b, t), mix(b, exit, t), t))
      if (arc.every((p, index) => !index || clearLine(arc[index - 1], p))) {
        result.push(...arc)
        break
      }
      radius *= 0.5
    }
    if (radius < 0.12) result.push(b)
  }
  result.push(path[path.length - 1])
  return result
}

/** Regarde légèrement au-delà du prochain virage, sans changer de cap d'un coup. */
export function directionAhead(start: P2, path: P2[], ahead: number) {
  let prev = start
  let target = start
  for (const point of path) {
    const length = distance(prev, point)
    if (length > ahead) {
      target = mix(prev, point, ahead / length)
      break
    }
    target = prev = point
    ahead -= length
  }
  return Math.atan2(start.x - target.x, start.z - target.z)
}

/** Consomme toute la distance de cette image, même si plusieurs segments sont très courts. */
export function advance(start: P2, path: P2[], step: number) {
  while (path.length > 0) {
    const target = path[0]
    const length = distance(start, target)
    if (length > step) {
      start.x += (target.x - start.x) * step / length
      start.z += (target.z - start.z) * step / length
      return
    }
    start.x = target.x
    start.z = target.z
    step -= length
    path.shift()
  }
}
