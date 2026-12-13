import * as THREE from 'three'

/** Générateur pseudo-aléatoire reproductible. */
export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Rectangle arrondi (sans dépendre de ctx.roundRect, absent des anciens navigateurs). */
export function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/**
 * Forme noire aux bords fondus, pour les ombres portées. On dessine la forme hors champ
 * et on ne garde que son ombre : ctx.filter n'existe pas sur Safari / iOS.
 */
export function softRectTexture(W: number, H: number, x: number, y: number, w: number, h: number, blur: number, radius = 1) {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  ctx.shadowColor = '#000'
  ctx.shadowBlur = blur
  ctx.shadowOffsetX = W * 2
  ctx.fillStyle = '#000'
  rrect(ctx, x - W * 2, y, w, h, radius)
  ctx.fill()
  return new THREE.CanvasTexture(c)
}

/** Dégradé vertical 0 → 1 (v = 0 en bas), utilisé pour les halos et l'occlusion des pieds de mur. */
export function gradientTexture(power = 2, flip = false) {
  const n = 64
  const data = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const v = flip ? 1 - i / (n - 1) : i / (n - 1)
    const g = Math.round(255 * Math.pow(v, power))
    data.set([g, g, g, 255], i * 4)
  }
  const t = new THREE.DataTexture(data, 1, n)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** Nappe de lumière d'un projecteur sur le mur : cône net en haut, fondu vers le bas. */
export function poolTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 176
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, 128, 176)
  for (const [ry, y0, y1] of [
    [64, 0, 70],
    [100, 70, 176],
  ]) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y0, 128, y1 - y0)
    ctx.clip()
    ctx.translate(64, 70)
    ctx.scale(60, ry)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.32, 'rgba(255,255,255,0.6)')
    g.addColorStop(0.64, 'rgba(255,255,255,0.18)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(-2, -2, 4, 4)
    ctx.restore()
  }
  return new THREE.CanvasTexture(c)
}

/** Ombre intérieure du cadre sur l'œuvre (le cadre fait saillie de 2 cm). */
export function frameInnerShadowTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 192
  const ctx = c.getContext('2d')!
  const band = (x0: number, y0: number, x1: number, y1: number, a: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, `rgba(0,0,0,${a})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 192)
  }
  band(0, 0, 0, 7, 0.34)
  band(0, 0, 4, 0, 0.16)
  band(128, 0, 124, 0, 0.1)
  band(0, 192, 0, 189, 0.08)
  return new THREE.CanvasTexture(c)
}
