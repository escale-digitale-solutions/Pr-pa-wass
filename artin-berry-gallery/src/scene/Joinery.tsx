import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HALL, PASSAGE, ROOMS, ROT } from './layout'
import type { Materials } from './materials'

const TAU = Math.PI * 2

// Tous les tasseaux d'une finition reprennent le même profil. Écrire directement
// dans le tampon final évite de créer puis de fusionner un millier de BoxGeometry.
type Beam = [x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, tilt: number]
const cube = new THREE.BoxGeometry()

function beams(parts: Beam[], wood: boolean) {
  const { position, normal, uv } = cube.attributes
  const indices = cube.index!.array
  const xyz = new Float32Array(parts.length * position.count * 3)
  const normals = new Float32Array(xyz.length)
  const tex = new Float32Array(parts.length * uv.count * 2)
  const Index = parts.length * position.count <= 65535 ? Uint16Array : Uint32Array
  const index = new Index(parts.length * indices.length)
  const p = new THREE.Vector3()
  const euler = new THREE.Euler()
  const rotation = new THREE.Matrix4()
  for (let k = 0; k < parts.length; k++) {
    const [x, y, z, w, h, d, yaw, tilt] = parts[k]
    rotation.makeRotationFromEuler(euler.set(0, yaw, tilt))
    const offset = k * position.count
    const shift = wood ? Math.sin(x + z) : 0
    for (let i = 0; i < position.count; i++) {
      const j = offset + i
      p.set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d).applyMatrix4(rotation)
      p.set(p.x + x, p.y + y, p.z + z).toArray(xyz, j * 3)
      p.fromBufferAttribute(normal, i).applyMatrix4(rotation).toArray(normals, j * 3)
      if (wood) {
        const face = Math.floor(i / 4)
        const u = face < 2 ? d : w
        const v = face === 2 || face === 3 ? d : h
        tex[j * 2] = uv.getX(i) * u * 0.6 + shift
        tex[j * 2 + 1] = uv.getY(i) * v * 0.22
      }
    }
    for (let i = 0; i < indices.length; i++) index[k * indices.length + i] = offset + indices[i]
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(xyz, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(tex, 2))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  return geometry
}

// Une seule géométrie par finition, y compris les centaines de tasseaux et de nervures.
function joinery() {
  const brass: THREE.BufferGeometry[] = []
  const dark: THREE.BufferGeometry[] = []
  const timber: THREE.BufferGeometry[] = []
  const light: THREE.BufferGeometry[] = []
  const white: THREE.BufferGeometry[] = []
  const glass: THREE.BufferGeometry[] = []
  const batches = new Map<THREE.BufferGeometry[], Beam[]>()
  function beam(batch: THREE.BufferGeometry[], x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, tilt = 0) {
    if (!batches.has(batch)) batches.set(batch, [])
    batches.get(batch)!.push([x, y, z, w, h, d, yaw, tilt])
  }
  function hoop(batch: THREE.BufferGeometry[], y: number, radius: number, gauge: number) {
    batch.push(new THREE.TorusGeometry(radius, gauge, 6, 96).rotateX(Math.PI / 2).translate(0, y, 0))
  }

  // Les portails de la rotonde sont voûtés en haut, sans réduire la largeur de circulation au sol.
  for (let k = 0; k < 4; k++) {
    const angle = k * Math.PI / 2
    const cs = Math.cos(angle), sn = Math.sin(angle)
    const local = (batch: THREE.BufferGeometry[], x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) =>
      beam(batch, x * cs + z * sn, y, z * cs - x * sn, w, h, d, angle, tilt)
    const radius = ROT.door
    const spring = ROT.doorH - radius
    // Le remplissage derrière les lattes est sombre et descend jusqu’à l’intrados.
    const inset = new THREE.Shape()
    inset.moveTo(-2.01, 0)
    inset.lineTo(-2.01, 6.78)
    inset.lineTo(2.01, 6.78)
    inset.lineTo(2.01, 0)
    inset.lineTo(radius, 0)
    inset.lineTo(radius, spring)
    inset.absarc(0, spring, radius, 0, Math.PI, false)
    inset.lineTo(-radius, 0)
    inset.closePath()
    const reveal = new THREE.ExtrudeGeometry(inset, { depth: 0.08, bevelEnabled: false, curveSegments: 22 })
    reveal.setIndex(Array.from({ length: reveal.attributes.position.count }, (_, i) => i))
    dark.push(reveal.translate(0, 0, -5.6).rotateY(angle))
    for (let i = -22; i <= 22; i++) {
      const x = i * 0.089
      const begin = Math.abs(x) > radius + 0.025 ? 0.05 : spring + Math.sqrt(Math.max(0, radius ** 2 - x ** 2))
      local(timber, x, (6.78 + begin) / 2, -5.487, 0.074, 6.78 - begin, 0.082)
    }
    for (const sign of [-1, 1]) {
      local(brass, sign * 2.013, 3.42, -5.52, 0.032, 6.76, 0.16)
      local(brass, sign * radius, spring / 2, -5.445, 0.085, spring, 0.17)
      local(dark, sign * (radius - 0.012), spring / 2, -5.96, 0.03, spring, 0.94)
      local(timber, sign * (radius - 0.032), spring / 2, -5.99, 0.027, spring, 0.84)
      local(brass, sign * (radius - 0.015), spring / 2, -6.417, 0.07, spring, 0.04)
    }
    // Un parement arqué existe également sur le côté galerie, avec une sous-face profonde.
    const back = new THREE.Shape()
    back.moveTo(-radius, spring)
    back.lineTo(-radius, ROT.doorH)
    back.lineTo(radius, ROT.doorH)
    back.lineTo(radius, spring)
    back.absarc(0, spring, radius, 0, Math.PI, false)
    back.closePath()
    const liner = new THREE.ExtrudeGeometry(back, { depth: 0.92, bevelEnabled: false, curveSegments: 22 })
    liner.setIndex(Array.from({ length: liner.attributes.position.count }, (_, i) => i))
    dark.push(liner.translate(0, 0, -6.39).rotateY(angle))
    for (let i = 0; i < 36; i++) {
      const a = Math.PI * (i + 0.5) / 36
      const x = Math.cos(a) * radius
      const y = spring + Math.sin(a) * radius
      for (const z of [-5.445, -6.417]) local(brass, x, y, z, 0.087, 0.137, 0.092, a)
      local(timber, Math.cos(a) * 1.47, spring + Math.sin(a) * 1.47, -5.95, 0.05, 0.132, 0.89, a)
    }
  }

  // Oculus de 6 m, charpente rayonnante et double suspension en laiton brossé.
  for (let k = 0; k < 56; k++) {
    const a = TAU * k / 56
    beam(timber, Math.sin(a) * 4.42, 6.925, Math.cos(a) * 4.42, 0.087, 0.135, 2.83, a)
  }
  for (let k = -4; k <= 4; k++) {
    const t = k * 0.62, span = Math.sqrt(9 - t * t) * 2
    beam(dark, t, 7.07, 0, 0.048, 0.11, span)
    beam(dark, 0, 7.12, t, span, 0.065, 0.041)
  }
  hoop(brass, 6.88, 3, 0.075)
  hoop(light, 6.92, 3.24, 0.019)
  for (const [r, h] of [[2.3, 4.63], [1.71, 5.18]]) {
    hoop(brass, h, r, 0.047)
    hoop(light, h - 0.038, r, 0.021)
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3 + r
      beam(dark, Math.sin(a) * r, (h + 7.11) / 2, Math.cos(a) * r, 0.009, 7.11 - h, 0.009)
    }
  }

  // Quatre seuils secondaires en laiton et noyer, sans marche ni ressaut.
  const mid = (PASSAGE.start + PASSAGE.end) / 2
  const h = PASSAGE.height
  for (const side of [-1, 1]) {
    for (const [x, z, a] of [[mid * side, -6.2, 0], [6.2 * side, -mid, Math.PI / 2]]) {
      for (const sign of [-1, 1]) {
        const px = x + Math.cos(a) * sign
        const pz = z + Math.sin(a) * sign
        beam(timber, px, h / 2, pz, 0.096, h, 0.5, a)
        for (const face of [-1, 1]) beam(brass, px + Math.sin(a) * face * 0.26, h / 2, pz + Math.cos(a) * face * 0.26, 0.036, h, 0.025, a)
      }
      beam(timber, x, h, z, 2.095, 0.117, 0.5, a)
      beam(light, x, h - 0.059, z, 1.86, 0.009, 0.034, a)
      beam(brass, x, 0.002, z, 2, 0.004, 0.036, a)
    }
  }

  // Les puits de jour sont allongés dans le sens de chaque salle. Les ailes ont des plafonds à caissons.
  for (const r of ROOMS) {
    const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2
    const w = r.x1 - r.x0, d = r.z1 - r.z0
    if (r.id === 'hall') {
      for (let i = -37; i <= 37; i++) beam(timber, i * 0.127, r.h - 0.075, z, 0.094, 0.145, d - 0.39)
      for (const s of [-1, 1]) {
        beam(light, s * 2.41, r.h - 0.144, z, 0.04, 0.012, d - 0.36)
        for (let i = 0; i < 30; i++) beam(timber, s * 4.938, 2.29, HALL.z0 + 0.18 + i * 0.18, 0.11, 4.42, 0.14)
      }
      continue
    }
    const a = w > d ? Math.PI / 2 : 0
    const length = Math.max(w, d) - 5.15
    const width = Math.min(w, d) - 5.15
    const y = r.h - 0.14
    beam(white, x, y + 0.11, z, width + 0.2, 0.035, length + 0.2, a)
    beam(glass, x, y + 0.075, z, width, 0.018, length, a)
    for (const b of [-1, 1]) {
      beam(timber, x + Math.cos(a) * width * b / 2, y, z - Math.sin(a) * width * b / 2, 0.085, 0.24, length + 0.15, a)
      beam(timber, x + Math.sin(a) * length * b / 2, y, z + Math.cos(a) * length * b / 2, width + 0.15, 0.24, 0.085, a)
    }
    const steps = Math.ceil(length / 0.56)
    for (let i = 1; i < steps; i++) {
      const off = (i / steps - 0.5) * length
      beam(timber, x + Math.sin(a) * off, y, z + Math.cos(a) * off, width, 0.15, 0.061, a)
    }
  }
  for (const [batch, items] of batches) batch.push(beams(items, batch === timber))
  return [brass, dark, timber, light, white, glass].map(parts => parts.length === 1 ? parts[0] : mergeGeometries(parts)!)
}

export function Joinery({ mats }: { mats: Materials }) {
  const [brass, dark, timber, light, white, glass] = useMemo(joinery, [])
  return (
    <group>
      <mesh geometry={brass} material={mats.champagne} />
      <mesh geometry={dark} material={mats.bronze} />
      <mesh geometry={timber}>
        <meshStandardMaterial map={mats.oak.map} color="#c7976e" roughness={0.65} />
      </mesh>
      <mesh geometry={light}><meshBasicMaterial color={[3.2, 2.4, 1.45]} toneMapped={false} /></mesh>
      <mesh geometry={white}><meshBasicMaterial color="#cdbb9e" /></mesh>
      <mesh geometry={glass}><meshBasicMaterial color={[1.3, 1.26, 1.16]} toneMapped={false} /></mesh>
    </group>
  )
}

/** Projection légèrement décentrée de la verrière. Les croisillons et la pénombre sont peints une seule fois. */
export function Daylight() {
  const texture = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const ctx = c.getContext('2d')!
    ctx.translate(256, 256)
    const g = ctx.createRadialGradient(0, 0, 32, 0, 0, 254)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.82, '#f4f4f4')
    g.addColorStop(0.90, '#aaa')
    g.addColorStop(0.99, '#000')
    ctx.fillStyle = g
    ctx.fillRect(-256, -256, 512, 512)
    ctx.globalCompositeOperation = 'multiply'
    ctx.shadowColor = '#111'
    ctx.shadowBlur = 8
    ctx.lineWidth = 3.8
    ctx.strokeStyle = '#494949'
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath()
      ctx.moveTo(-256, 47 * i)
      ctx.lineTo(256, 47 * i)
      ctx.moveTo(47 * i, -256)
      ctx.lineTo(47 * i, 256)
      ctx.stroke()
    }
    return new THREE.CanvasTexture(c)
  }, [])
  return (
    <mesh rotation={[-Math.PI / 2, 0, -0.21]} position={[1.11, 0.0045, -0.8]} renderOrder={1}>
      <planeGeometry args={[7.1, 7.1]} />
      <meshBasicMaterial alphaMap={texture} color="#ffe4ae" opacity={0.145} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  )
}
