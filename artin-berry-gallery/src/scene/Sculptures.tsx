import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { ParametricGeometry } from 'three/examples/jsm/geometries/ParametricGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Materials } from './materials'

const TAU = Math.PI * 2

/**
 * Envol. Le même ruban traverse les deux lobes, avec un décalage en profondeur
 * au croisement et une section ovale qui s'affine et se retourne en montant.
 */
function flight(u: number, v: number, out: THREE.Vector3) {
  const t = u * TAU
  const s = Math.sin(t)
  const c = Math.cos(t)
  const x = 0.75 * Math.sin(2 * t) * (1 + 0.16 * c) - 0.15 * c
  const dx = 1.5 * Math.cos(2 * t) * (1 + 0.16 * c) - 0.12 * s * Math.sin(2 * t) + 0.15 * s
  const tangent = new THREE.Vector3(dx, 1.22 * s, 0.44 * c).normalize()
  const lateral = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize()
  lateral.applyAxisAngle(tangent, t + 0.32 * Math.sin(3 * t) + 0.2)
  const normal = new THREE.Vector3().crossVectors(lateral, tangent)
  out.set(x, -1.22 * c, 0.44 * s)
  out.addScaledVector(lateral, (0.25 + 0.065 * Math.cos(3 * t - 0.2)) * Math.cos(TAU * v))
  out.addScaledVector(normal, (0.118 + 0.035 * Math.sin(2 * t)) * Math.sin(TAU * v))
}

/** Réflexions d'un atelier éclairé par des baies hautes, précalculées sur une sphère.
 * Le métal reste lisible sur téléphone sans cubemap ni seconde passe de rendu.
 */
function bronzeMatcap() {
  const size = 192
  const pixels = new Uint8Array(size * size * 4)
  const band = (x: number, radius: number) => Math.exp(-(x * x) / (radius * radius))
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = 2 * (i + 0.5) / size - 1
      const y = 2 * (j + 0.5) / size - 1
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
      const elevation = y * 2 * z
      const az = Math.atan2(2 * x * z, 2 * z * z - 1)
      const roof = band(elevation - 0.8, 0.18)
      const sky = Math.max(0, elevation + 0.15)
      const floor = Math.max(0, -elevation)
      const windows = (band(az + 1.38, 0.28) + band(az - 1.78, 0.32) + 0.48 * band(az - 0.4, 0.15))
        * band(elevation - 0.27, 0.43)
      const line = band(elevation + 0.37, 0.032) * (0.5 + 0.5 * Math.cos(az * 3))
      const light = 0.08 + 0.09 * Math.cos(az * 4) ** 2 + 0.34 * sky + 0.22 * floor + 0.33 * roof + 0.76 * windows + line * 0.24
      const glint = 0.55 * band(elevation - 0.91, 0.055) + 0.5 * windows + 0.2 * (1 - z) ** 3
      const k = (j * size + i) * 4
      pixels[k] = Math.min(255, 24 + 240 * light + 124 * glint)
      pixels[k + 1] = Math.min(255, 14 + 150 * light + 180 * glint)
      pixels[k + 2] = Math.min(255, 8 + 79 * light + 192 * glint)
      pixels[k + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(pixels, size, size)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

function disc(r: number, h: number, y: number) {
  return new THREE.CylinderGeometry(r, r, h, 64).translate(0, y, 0)
}

function onPlinth(g: THREE.BufferGeometry, x: number, y: number, z: number) {
  g.computeBoundingBox()
  return g.translate(x, y - g.boundingBox!.min.y, z)
}

export function Sculptures({ mats }: { mats: Materials }) {
  const collection = useMemo(() => {
    const metal = [disc(0.65, 0.07, 0.035), disc(0.742, 0.016, 0.103), disc(0.52, 0.036, 0.517)]
    const stone = [disc(0.74, 0.43, 0.285)]
    for (const x of [-10.2, 10.2]) {
      stone.push(disc(0.38, 0.87, 0.515).translate(x, 0, -10.2))
      metal.push(disc(0.336, 0.08, 0.04).translate(x, 0, -10.2), disc(0.31, 0.023, 0.961).translate(x, 0, -10.2))
    }
    // Salle sauge : pierre ajourée et galbée. Salle rose : galets en équilibre.
    const aperture = new ParametricGeometry((u, v, p) => {
      const t = u * TAU
      const a = v * TAU
      const bulge = 0.18 * (1 + 0.4 * Math.cos(2 * t + 0.35))
      const r = 0.358 + bulge * Math.cos(a)
      p.set(r * Math.cos(t) * 0.79 + 0.12 * Math.sin(t), r * Math.sin(t) * 1.33, Math.sin(a) * 0.2 + 0.105 * Math.cos(2 * t))
    }, 52, 20)
    const heights = [0.18, 0.135, 0.225, 0.19]
    let base = 0.962
    const pebbles = heights.map((h, i) => {
      const g = new THREE.SphereGeometry(1, 26, 14).scale([0.304, 0.45, 0.245, 0.178][i], h, 0.21)
      g.rotateY(-0.49 + i * 0.52).rotateZ([0, -0.07, 0.09, -0.05][i])
      g.translate([0, -0.05, 0.048, 0.09][i], base + h, 0)
      base += h * 2 - 0.015
      return g
    })
    return {
      ribbon: onPlinth(new ParametricGeometry(flight, 152, 22), 0, 0.52, 0),
      stone: mergeGeometries(stone)!, metal: mergeGeometries(metal)!,
      aperture: onPlinth(aperture.rotateY(0.62), -10.2, 0.965, -10.2),
      pebbles: mergeGeometries(pebbles)!.translate(10.2, 0, -10.2),
      matcap: bronzeMatcap(),
    }
  }, [])
  useEffect(() => () => Object.values(collection).forEach(item => item.dispose()), [collection])

  return (
    <group>
      <mesh geometry={collection.stone} material={mats.stone} />
      <mesh geometry={collection.metal} material={mats.bronze} />
      <mesh geometry={collection.ribbon}>
        <meshMatcapMaterial matcap={collection.matcap} />
      </mesh>
      <mesh geometry={collection.aperture}>
        <meshStandardMaterial color="#b76a46" roughness={0.57} />
      </mesh>
      <mesh geometry={collection.pebbles}>
        <meshStandardMaterial color="#19483f" roughness={0.24} metalness={0.38} />
      </mesh>
    </group>
  )
}
