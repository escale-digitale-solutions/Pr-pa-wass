import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as THREE from 'three'
import { ARTWORKS, type Artwork, POSES, asset, formatPrice } from '../data/artworks'
import { useGallery } from '../store'
import { createPreviewQueue } from './previewQueue'
import { ROOMS, TABLET, wallColorAt } from './layout'
import type { Materials } from './materials'
import { frameInnerShadowTexture, poolTexture, softRectTexture } from './textures'
import { hiddenByWall } from './visibility'

const FRAME_SPEC = {
  oak: { width: 0.045, depth: 0.055 },
  black: { width: 0.028, depth: 0.05 },
  champagne: { width: 0.034, depth: 0.06 },
  white: { width: 0.045, depth: 0.055 },
} as const

const PANEL = TABLET
const PW = 400
const PH = 580
const BUTTON_Y = 455
const BURST_MS = 1400

const DEBUG = new URLSearchParams(window.location.search).has('debug')

const geoCache = new Map<string, THREE.BufferGeometry>()

/** Cadre : profil rectangulaire extrudé avec arêtes légèrement adoucies. */
function frameGeometry(w: number, h: number, fw: number, depth: number) {
  const key = `${w}|${h}|${fw}|${depth}`
  const cached = geoCache.get(key)
  if (cached) return cached
  const bev = 0.004
  const ow = w / 2 + fw - bev
  const oh = h / 2 + fw - bev
  const iw = w / 2 + bev
  const ih = h / 2 + bev
  const shape = new THREE.Shape()
  shape.moveTo(-ow, -oh)
  shape.lineTo(ow, -oh)
  shape.lineTo(ow, oh)
  shape.lineTo(-ow, oh)
  shape.closePath()
  const hole = new THREE.Path()
  hole.moveTo(-iw, -ih)
  hole.lineTo(-iw, ih)
  hole.lineTo(iw, ih)
  hole.lineTo(iw, -ih)
  hole.closePath()
  shape.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, steps: 1 })
  g.translate(0, 0, bev)
  geoCache.set(key, g)
  return g
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines = 3) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line)
      line = word
    } else line = test
  }
  lines.push(line)
  lines.slice(0, maxLines).forEach((l, i) => ctx.fillText(i === maxLines - 1 && lines.length > maxLines ? `${l}…` : l, x, y + i * lh, maxW))
  return y + (Math.min(lines.length, maxLines) - 1) * lh
}

/** Cartel ivoire : le titre prime, les commandes n’occupent que le dernier bandeau. */
function drawPanel(c: HTMLCanvasElement, a: Artwork, inCart: boolean) {
  const ctx = c.getContext('2d')!
  const k = c.width / PW
  ctx.setTransform(k, 0, 0, k, 0, 0)
  const sans = '"Jost", "Helvetica Neue", Arial, sans-serif'
  ctx.fillStyle = '#f5f0e2'
  ctx.fillRect(0, 0, PW, PH)
  ctx.fillStyle = '#a58046'
  ctx.fillRect(0, 0, PW, 9)
  ctx.fillRect(33, 118, 72, 4)
  ctx.fillStyle = '#28221b'
  ctx.font = `500 34px ${sans}`
  ctx.fillText(a.artist || a.technique || 'Artiste non renseigné', 32, 80, PW - 64)
  ctx.font = 'italic 700 46px "Cormorant Garamond", Georgia, serif'
  wrap(ctx, a.title, 32, 184, PW - 64, 46, 3)
  ctx.font = `400 29px ${sans}`
  ctx.fillText([a.year, a.dimensions].filter(Boolean).join('   ·   '), 32, 334, PW - 64)
  const forSale = a.price != null
  ctx.font = `500 ${forSale ? 50 : 27}px ${sans}`
  ctx.fillText(a.price != null ? formatPrice(a.price) : 'Hors commerce', 32, 413, PW - 64)
  ctx.fillStyle = inCart && forSale ? '#335345' : '#292621'
  ctx.fillRect(0, BUTTON_Y, PW, PH - BUTTON_Y)
  ctx.fillStyle = '#fffaee'
  ctx.font = `500 32px ${sans}`
  ctx.fillText(!forSale ? 'Découvrir' : inCart ? 'Dans le panier' : 'Ajouter au panier', 32, 529, PW - 112)
  ctx.font = `400 40px ${sans}`
  ctx.fillText(!forSale ? '→' : inCart ? '✓' : '+', 330, 529)
}

// Une seule promesse pour les polices des vingt cartels, sans bloquer la scène.
const panelFonts = Promise.allSettled([
  document.fonts.load('italic 700 46px "Cormorant Garamond"'),
  document.fonts.load('400 29px "Jost"'),
  document.fonts.load('500 34px "Jost"'),
])

function usePanelTexture(a: Artwork, inCart: boolean) {
  const invalidate = useThree((s) => s.invalidate)
  const dirty = useRef(true)
  const texture = useMemo(() => {
    const t = new THREE.Texture()
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [])
  useLayoutEffect(() => {
    dirty.current = true
    invalidate()
  }, [a, inCart, invalidate])
  useEffect(() => {
    let alive = true
    if (document.fonts.status === 'loading') panelFonts.then(() => {
      if (!alive) return
      dirty.current = true
      invalidate()
    })
    return () => { alive = false; texture.dispose() }
  }, [texture, invalidate])

  // Three appelle ce crochet uniquement lorsque le cartel est dans le champ.
  // Aucun canevas alloué ni texte mesuré pour les salles non visitées.
  function paint() {
    if (!dirty.current) return
    if (!texture.image) {
      const canvas = document.createElement('canvas')
      canvas.width = useGallery.getState().isTouch ? 240 : 320
      canvas.height = canvas.width * PH / PW
      texture.image = canvas
    }
    drawPanel(texture.image, a, inCart)
    texture.needsUpdate = true
    dirty.current = false
  }
  return { texture, paint }
}

/**
 * Une seule texture détaillée en 3D, choisie par le regard du visiteur ou par la fiche.
 * Le délai évite les décodages quand la caméra balaye une salle. La pleine définition
 * reste disponible dans la visionneuse sans jamais charger les originaux dans WebGL.
 */
function useDetail(a: Artwork) {
  const active = useGallery((s) => (s.selectedId ?? s.detailId) === a.id)
  const invalidate = useThree((s) => s.invalidate)
  const [detail, setDetail] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!active || !a.imagePreview || a.imagePreview === a.image) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    let alive = true
    let texture: THREE.Texture | undefined
    const timer = window.setTimeout(async () => {
      img.src = asset(a.image)
      try {
        await img.decode()
        if (!alive) return
        texture = new THREE.Texture(img)
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 4
        texture.needsUpdate = true
        setDetail(texture)
        invalidate()
      } catch {
        // Si le réseau se coupe, l'aperçu reste en place.
      }
    }, 170)
    return () => {
      alive = false
      clearTimeout(timer)
      img.removeAttribute('src')
      setDetail(null)
      texture?.dispose()
    }
  }, [active, a, invalidate])
  return active ? detail : null
}

const sparkVertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
  }
`
const sparkFragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float core = smoothstep(0.5, 0.0, length(p));
    core = core * core * core;
    float rays = max(0.0, 1.0 - abs(p.x) * 26.0) * max(0.0, 1.0 - abs(p.y) * 2.2)
               + max(0.0, 1.0 - abs(p.y) * 26.0) * max(0.0, 1.0 - abs(p.x) * 2.2);
    float a = (core * 1.5 + rays * 0.9) * vAlpha;
    gl_FragColor = vec4(vec3(1.0, 0.95, 0.84) * a, 1.0);
  }
`

/**
 * Ajout au panier : deux anneaux de lumière s'enroulent autour de la tablette, l'un vers le haut,
 * l'autre vers le bas, suivis d'une traîne d'étincelles.
 */
function CartBurst({ id, panel }: { id: string; panel: THREE.Texture | null }) {
  const group = useRef<THREE.Group>(null!)
  const flash = useRef<THREE.MeshBasicMaterial>(null!)
  const SEG = 56
  const SPARKS = 84
  const { ribbons, sparks, sparkMat, seeds, v } = useMemo(() => {
    // ruban à 5 rangées : bords éteints, halo, cœur lumineux
    const ribbons = [0, 1].map(() => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 15), 3))
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 15), 3))
      const idx: number[] = []
      for (let i = 0; i < SEG; i++)
        for (let r = 0; r < 4; r++) {
          const a = i * 5 + r
          idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5)
        }
      g.setIndex(idx)
      return g
    })
    const sparks = new THREE.BufferGeometry()
    sparks.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3))
    sparks.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(SPARKS), 1))
    sparks.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(SPARKS), 1))
    const sparkMat = new THREE.ShaderMaterial({
      vertexShader: sparkVertex,
      fragmentShader: sparkFragment,
      uniforms: { uScale: { value: 800 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    // les deux premières étincelles marquent la tête de chaque anneau ; les autres forment la traîne
    const seeds = Array.from({ length: SPARKS }, (_, i) => {
      const head = i < 2
      return {
        ring: i % 2,
        lag: head ? 0 : 0.05 + Math.random() * 0.95,
        jx: head ? 0 : (Math.random() - 0.5) * 0.09,
        jy: head ? 0 : (Math.random() - 0.5) * 0.11,
        jz: head ? 0.004 : Math.random() * 0.05,
        size: head ? 0.13 : 0.018 + Math.random() ** 2 * 0.06,
        ph: Math.random() * 6.28,
        sp: head ? 5 : 14 + Math.random() * 22,
      }
    })
    return { ribbons, sparks, sparkMat, seeds, v: new THREE.Vector3() }
  }, [])
  useEffect(() => () => {
    ribbons.forEach(g => g.dispose())
    sparks.dispose()
    sparkMat.dispose()
  }, [ribbons, sparks, sparkMat])

  // point de l'anneau k à l'angle th (repère de la tablette)
  const ringPoint = (k: number, th: number, lift: number) => {
    const dir = k === 0 ? 1 : -1
    return v.set(Math.cos(th) * (PANEL.w / 2 + 0.13), dir * (lift * (PANEL.h / 2 - 0.07) + Math.sin(th) * 0.085), 0.05 + Math.sin(th) * 0.11)
  }

  useFrame((state) => {
    const b = useGallery.getState().burst
    let t = b && b.id === id ? (performance.now() - b.at) / BURST_MS : 2
    // mise au point (?debug) : fige l'animation à un instant donné pour la contrôler
    if (DEBUG) {
      const w = window as unknown as { __abBurst?: { id: string; t: number } }
      if (w.__abBurst?.id === id) t = w.__abBurst.t
    }
    const g = group.current
    g.visible = t >= 0 && t <= 1
    if (!g.visible) return
    if (t < 1) state.invalidate()
    const cam = state.camera as THREE.PerspectiveCamera
    sparkMat.uniforms.uScale.value = (state.size.height * state.viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2))
    const env = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.55
    // le verre s'illumine brièvement au départ de l'animation
    if (flash.current) flash.current.opacity = Math.max(0, 1 - t * 2.6) ** 1.5 * 0.55 + env * 0.1
    const lift = 1 - (1 - Math.min(1, t * 1.5)) ** 3
    const turn = (1 - (1 - t) ** 2.2) * Math.PI * 2 * 2.1
    const tail = Math.PI * 1.45
    for (let k = 0; k < 2; k++) {
      const dir = k === 0 ? 1 : -1
      const head = (k === 0 ? -2.3 : 0.8) + dir * turn
      const pos = ribbons[k].attributes.position as THREE.BufferAttribute
      const col = ribbons[k].attributes.color as THREE.BufferAttribute
      for (let i = 0; i <= SEG; i++) {
        const f = i / SEG
        const th = head - dir * f * tail
        ringPoint(k, th, lift)
        // tête effilée comme une comète, traîne qui s'amincit
        const tip = Math.min(1, f / 0.06)
        const halo = 0.02 * tip * (1 - f * 0.6)
        const core = 0.0036 * tip * (1 - f * 0.5)
        // derrière le verre, le ruban est atténué
        const depth = Math.sin(th) < 0 ? 0.42 : 1
        const bright = (1 - f) ** 1.5 * Math.sqrt(tip) * env * depth * 1.6
        const o = i * 5
        const offs = [halo, core, 0, -core, -halo]
        const lum = [0, 0.13, 1, 0.13, 0]
        for (let r = 0; r < 5; r++) {
          pos.setXYZ(o + r, v.x, v.y + offs[r], v.z)
          const c = bright * lum[r]
          col.setXYZ(o + r, c, c * 0.93, c * 0.78)
        }
      }
      pos.needsUpdate = true
      col.needsUpdate = true
    }
    const sp = sparks.attributes.position as THREE.BufferAttribute
    const ss = sparks.attributes.aSize as THREE.BufferAttribute
    const sa = sparks.attributes.aAlpha as THREE.BufferAttribute
    const time = performance.now() / 1000
    seeds.forEach((s, i) => {
      const dir = s.ring === 0 ? 1 : -1
      const head = (s.ring === 0 ? -2.3 : 0.8) + dir * turn
      ringPoint(s.ring, head - dir * s.lag * tail * 1.15, lift)
      const drift = t * t * 0.1
      sp.setXYZ(i, v.x + s.jx * (1 + t * 2), v.y + s.jy + dir * drift * s.lag, v.z + s.jz)
      const tw = 0.55 + 0.45 * Math.sin(time * s.sp + s.ph)
      ss.setX(i, s.size * (0.6 + tw * 0.7))
      sa.setX(i, env * tw * (1 - s.lag * 0.45))
    })
    sp.needsUpdate = true
    ss.needsUpdate = true
    sa.needsUpdate = true
  })

  return (
    <group ref={group} visible={false}>
      {panel && (
        <mesh position-z={0.001} renderOrder={8}>
          <planeGeometry args={[PANEL.w, PANEL.h]} />
          <meshBasicMaterial ref={flash} map={panel} blending={THREE.AdditiveBlending} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {ribbons.map((g, k) => (
        <mesh key={k} geometry={g} frustumCulled={false} renderOrder={9}>
          <meshBasicMaterial vertexColors blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <points geometry={sparks} material={sparkMat} frustumCulled={false} renderOrder={10} />
    </group>
  )
}

/** Position du cartel dans le repère du cadre. */
function labelOffset(a: Artwork) {
  const spec = FRAME_SPEC[a.frame ?? 'oak']
  return a.display.width / 2 + spec.width + PANEL.gap + PANEL.w / 2
}
const labelY = -0.22

// Emprise en plan du cadre, du cartel et de son animation d'ajout au panier.
function artworkBounds(a: Artwork) {
  const { x, z, nx, nz } = POSES[a.id]
  const left = -a.display.width / 2 - FRAME_SPEC[a.frame ?? 'oak'].width
  const right = labelOffset(a) + PANEL.w / 2 + 0.25
  return {
    x0: x + Math.min(left * nz, right * nz) - 0.22 * Math.abs(nx),
    x1: x + Math.max(left * nz, right * nz) + 0.22 * Math.abs(nx),
    z0: z - Math.max(left * nx, right * nx) - 0.22 * Math.abs(nz),
    z1: z - Math.min(left * nx, right * nx) + 0.22 * Math.abs(nz),
  }
}

function ArtworkPiece({ a, texture, mats }: { a: Artwork; texture: THREE.Texture; mats: Materials }) {
  const pose = POSES[a.id]
  const spec = FRAME_SPEC[a.frame ?? 'oak']
  const { width: w, height: h } = a.display
  const frameGeo = useMemo(() => frameGeometry(w, h, spec.width, spec.depth), [w, h, spec])
  const frameMat = a.frame === 'black' ? mats.blackMetal : a.frame === 'champagne' ? mats.champagne : a.frame === 'white' ? mats.whiteFrame : mats.oakFrame
  const inCart = useGallery((s) => !!s.cart[a.id])
  const bursting = useGallery((s) => s.burst?.id === a.id)
  const { texture: panel, paint } = usePanelTexture(a, inCart)
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const detailed = useDetail(a)

  const active = () => {
    const st = useGallery.getState()
    return st.phase === 'visiting' && !st.selectedId && !st.cartOpen && !st.menuOpen && !st.helpOpen && !st.mapOpen
  }
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (!active() || e.pointerType === 'touch') return
    useGallery.getState().setHovered(a.id)
    gl.domElement.style.cursor = 'pointer'
    invalidate()
  }
  const onOut = () => {
    if (useGallery.getState().hoveredId === a.id) useGallery.getState().setHovered(null)
    gl.domElement.style.cursor = ''
    invalidate()
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 6 || !active()) return
    gl.domElement.style.cursor = ''
    useGallery.getState().select(a.id)
  }
  const onPanel = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 6 || !active()) return
    if (a.price != null && e.uv && 1 - e.uv.y >= BUTTON_Y / PH) {
      useGallery.getState().addToCart(a.id)
      invalidate()
    } else useGallery.getState().select(a.id)
  }

  return (
    <group position={[pose.x, pose.y, pose.z]} rotation-y={pose.rotY}>
      <group onPointerOver={onOver} onPointerOut={onOut} onClick={onClick}>
        <mesh geometry={frameGeo} material={frameMat} />
        <mesh position-z={spec.depth - 0.016}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={detailed ?? texture} toneMapped={false} />
        </mesh>
      </group>
      <group position={[labelOffset(a), labelY, PANEL.z]}>
        <mesh onBeforeRender={paint} onClick={onPanel} onPointerOver={onOver} onPointerOut={onOut}>
          <planeGeometry args={[PANEL.w, PANEL.h]} />
          <meshBasicMaterial map={panel} toneMapped={false} />
        </mesh>
        {(bursting || DEBUG) && !useGallery.getState().isTouch && a.price != null && <CartBurst id={a.id} panel={panel} />}
      </group>
    </group>
  )
}

/** Assemble les détails statiques par matériau pour toute la collection. */
function exhibitionDetails() {
  const pools: THREE.BufferGeometry[] = []
  const shadows: THREE.BufferGeometry[] = []
  const inner: THREE.BufferGeometry[] = []
  const fittings: THREE.BufferGeometry[] = []
  const bulbs: THREE.BufferGeometry[] = []
  const brass: THREE.BufferGeometry[] = []
  for (const a of ARTWORKS) {
    const p = POSES[a.id]
    const spec = FRAME_SPEC[a.frame ?? 'oak']
    const frame = new THREE.Matrix4().makeRotationY(p.rotY).setPosition(p.x, p.y, p.z)
    const { width: w, height: h } = a.display
    const panelX = labelOffset(a)
    const plane = (width: number, height: number, x: number, y: number, z: number) =>
      new THREE.PlaneGeometry(width, height).translate(x, y, z).applyMatrix4(frame)
    const fitting = (x: number, y: number, z: number, width: number, height: number, depth: number) =>
      new THREE.BoxGeometry(width, height, depth).translate(x, y, z).applyMatrix4(frame)

    const pool = plane(Math.min(3.55, w + 1.94), 3.58, 0, 0.78, 0.002)
    const tint = new THREE.Color(wallColorAt(p.x + p.nx * 0.3, p.z + p.nz * 0.3) ?? '#f2efe9')
      .multiply(new THREE.Color(1, 0.9, 0.78)).multiplyScalar(0.7)
    const colors = new THREE.Float32BufferAttribute(new Float32Array(12), 3)
    for (let i = 0; i < 4; i++) colors.setXYZ(i, tint.r, tint.g, tint.b)
    pool.setAttribute('color', colors)
    pools.push(pool)
    shadows.push(
      plane((w + 2 * spec.width) * 1.48, (h + 2 * spec.width) * 1.31, 0.016, -0.052, 0.004),
      plane(PANEL.w * 1.48, PANEL.h * 1.31, panelX + 0.01, labelY - 0.012, 0.004),
    )
    inner.push(plane(w, h, 0, 0, spec.depth - 0.015))
    fittings.push(fitting(panelX, labelY, PANEL.z / 2, PANEL.w - 0.001, PANEL.h - 0.001, PANEL.z - 0.002))
    // Filet intérieur en laiton brossé sur les quatre bords de la feuillure.
    const trim = 0.005
    for (const sign of [-1, 1]) {
      brass.push(
        fitting(0, sign * (h + 0.015) / 2, spec.depth, w + 0.02, trim, 0.002),
        fitting(sign * (w + 0.015) / 2, 0, spec.depth, trim, h + 0.015, 0.002),
      )
    }

    // Rattacher le projecteur au rail même dans les salles d'angle.
    const room = ROOMS.find(r => p.x + p.nx * 0.3 > r.x0 && p.x + p.nx * 0.3 < r.x1
      && p.z + p.nz * 0.3 > r.z0 && p.z + p.nz * 0.3 < r.z1)
    const clamp = THREE.MathUtils.clamp
    const x = p.x + p.nx * 2.2
    const z = p.z + p.nz * 2.2
    // Garder 20 cm libres jusqu'au croisement de deux rails.
    const insetX = p.nx === 0 ? 2.4 : 2.2
    const insetZ = p.nz === 0 ? 2.4 : 2.2
    const pos = new THREE.Vector3(room ? clamp(x, room.x0 + insetX, room.x1 - insetX) : x,
      p.ceiling - 0.19, room ? clamp(z, room.z0 + insetZ, room.z1 - insetZ) : z)
    const dir = new THREE.Vector3(p.x, p.y, p.z).sub(pos).normalize()
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir)
    const lamp = new THREE.Matrix4().makeRotationFromQuaternion(rotation).setPosition(pos)
    fittings.push(
      new THREE.BoxGeometry(0.027, 0.14, 0.027).translate(pos.x, p.ceiling - 0.102, pos.z),
      new THREE.CylinderGeometry(0.052, 0.052, 0.194, 14).rotateX(Math.PI / 2).applyMatrix4(lamp),
    )
    bulbs.push(new THREE.CircleGeometry(0.041, 14).translate(0, 0, 0.098).applyMatrix4(lamp))
  }
  return {
    pools: mergeGeometries(pools)!,
    shadows: mergeGeometries(shadows)!,
    inner: mergeGeometries(inner)!,
    fittings: mergeGeometries(fittings)!,
    bulbs: mergeGeometries(bulbs)!,
    brass: mergeGeometries(brass)!,
  }
}

export function Artworks({ mats }: { mats: Materials }) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const previews = useMemo(() => createPreviewQueue(gl, useGallery.getState().isTouch, invalidate), [gl, invalidate])
  useEffect(() => previews.dispose, [previews])
  const pieces = useRef<THREE.Group>(null!)
  const bounds = useMemo(() => ARTWORKS.map(artworkBounds), [])
  const previous = useRef({ x: NaN, z: NaN })
  useFrame(({ camera }) => {
    const { x, z } = camera.position
    const children = pieces.current.children
    // Seule une translation peut changer l’occlusion par les murs.
    if (x !== previous.current.x || z !== previous.current.z) {
      previous.current.x = x
      previous.current.z = z
      for (let i = 0; i < children.length; i++) children[i].visible = !hiddenByWall(x, z, bounds[i])
    }
    previews.update(camera, children)
  })
  const geo = useMemo(exhibitionDetails, [])
  const maps = useMemo(() => ({
    shadow: softRectTexture(256, 384, 44, 50, 168, 288, 18),
    inner: frameInnerShadowTexture(),
    pool: poolTexture(),
  }), [])
  useEffect(() => () => {
    for (const t of Object.values(maps)) t.dispose()
    for (const g of Object.values(geo)) g.dispose()
    for (const g of geoCache.values()) g.dispose()
    geoCache.clear()
  }, [geo, maps])

  return (
    <group>
      <mesh geometry={geo.pools} renderOrder={1}>
        <meshBasicMaterial map={maps.pool} vertexColors blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={geo.shadows} renderOrder={2}>
        <meshBasicMaterial map={maps.shadow} transparent opacity={0.45} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={geo.inner} renderOrder={3}>
        <meshBasicMaterial map={maps.inner} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={geo.fittings} material={mats.blackMetal} />
      <mesh geometry={geo.brass} material={mats.champagne} />
      <mesh geometry={geo.bulbs}>
        <meshBasicMaterial color={[4, 3.6, 3]} toneMapped={false} />
      </mesh>
      <group ref={pieces}>
        {previews.slots.map(({ a, texture }) => <ArtworkPiece key={a.id} a={a} texture={texture} mats={mats} />)}
      </group>
    </group>
  )
}
