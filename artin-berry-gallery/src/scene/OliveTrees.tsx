import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from './textures'
import { hiddenByWall } from './visibility'
import { viewFrustum } from './viewFrustum'
import { useGallery } from '../store'
import type { Materials } from './materials'

const TAU = Math.PI * 2
export const OLIVES = [[-3.3, -3.2], [3.3, -3.2], [-4.2, 8.3], [4.15, 7.35]]
const garden = [[-4.8, 16.8], [5.8, 18.4], [-7.8, 27.9], [8, 28.5], [-1.6, 27.8], [2.6, 28.4]]

/** Feuilles en losanges et rameaux effilés, avec leurs ombres peintes directement
 * aux sommets. Un seul tampon indexé par bosquet, sans texture alpha à trier.
 */
function grove(positions: number[][], outside: boolean, rand = mulberry32(67)) {
  // Tampons bornés dès la génération, sans recopier de grandes listes JS sur mobile.
  const mobile = useGallery.getState().isTouch
  const arms = 4, forks = mobile ? 4 : 5, twigs = mobile ? 5 : 6, leaves = mobile ? 8 : 11
  const branches = positions.length * (1 + arms * (1 + forks * (1 + twigs)))
  const foliage = positions.length * arms * forks * twigs * leaves
  const xyz = new Float32Array(3 * (branches * 14 + foliage * 4))
  const rgb = new Uint8Array(xyz.length)
  const indices = new Uint16Array(6 * (branches * 7 + foliage))
  let count = 0, index = 0
  const vertex = (p: THREE.Vector3, c: THREE.Color, intensity: number) => {
    const offset = count++ * 3
    p.toArray(xyz, offset)
    rgb[offset] = c.r * intensity * 255
    rgb[offset + 1] = c.g * intensity * 255
    rgb[offset + 2] = c.b * intensity * 255
  }
  const quad = (a: number, b: number, c: number, d: number) => {
    indices[index++] = a
    indices[index++] = b
    indices[index++] = c
    indices[index++] = a
    indices[index++] = c
    indices[index++] = d
  }
  const wood = new THREE.Color('#604732')
  // Réutiliser les vecteurs de construction pour tous les rameaux et les feuilles.
  const dir = new THREE.Vector3()
  const vertexPosition = new THREE.Vector3()
  function branch(a: THREE.Vector3, b: THREE.Vector3, r: number, tip: number) {
    const start = count
    const n = r > 0.035 ? 7 : 4
    for (let k = 0; k < n; k++) {
      const t = TAU * k / n
      dir.set(Math.cos(t), 0, Math.sin(t))
      const light = 0.64 + 0.4 * (dir.z - 0.5 * dir.x)
      vertex(vertexPosition.copy(a).addScaledVector(dir, r), wood, light)
      vertex(vertexPosition.copy(b).addScaledVector(dir, tip), wood, light * 1.1)
      const i = start + 2 * k, j = start + 2 * ((k + 1) % n)
      quad(i, i + 1, j + 1, j)
    }
  }

  const dark = new THREE.Color('#30472b')
  const silver = new THREE.Color('#9caf69')
  const color = new THREE.Color()
  const end = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3()
  const across = new THREE.Vector3(), mid = new THREE.Vector3()
  for (const [x, z] of positions) {
    const scale = outside ? 1.7 + rand() * 1.4 : (z > 6 ? 0.69 : 0.91) + rand() * 0.17
    const base = new THREE.Vector3(x, outside ? 0 : 0.44, z)
    const point = (u: number, v: number, w: number) => new THREE.Vector3(x + u * scale, base.y + v * scale, z + w * scale)
    const root = point(0.06, 0.43, -0.07)
    branch(base, root, scale * 0.075, scale * 0.054)
    for (let arm = 0; arm < arms; arm++) {
      const az = 1.57 * arm + rand()
      const h = 0.92 + arm * 0.18 + rand() * 0.18
      const fork = point(Math.cos(az) * 0.25, h, Math.sin(az) * 0.26)
      branch(root, fork, scale * 0.04, scale * 0.019)
      for (let j = 0; j < forks; j++) {
        const a = az + rand() * 2.6 - 1.3
        const reach = 0.29 + rand() * 0.37
        const crown = point(Math.cos(a) * reach, h + 0.38 + rand() * 0.39, Math.sin(a) * reach)
        branch(fork, crown, scale * 0.018, scale * 0.007)
        for (let twig = 0; twig < twigs; twig++) {
          const t = rand() * TAU
          end.copy(crown).addScaledVector(dir.set(Math.sin(t) * 0.28, 0.075 + rand() * 0.29, Math.cos(t) * 0.28), scale)
          branch(crown, end, scale * 0.006, scale * 0.001)
          for (let leaf = 0; leaf < leaves; leaf++) {
            const b = t + leaf * 2.39
            o.copy(crown).lerp(end, 0.2 + leaf * (mobile ? 0.12 : 0.085))
            d.set(Math.sin(b), rand() * 1.2 - 0.7, Math.cos(b)).multiplyScalar(scale * ((mobile ? 0.16 : 0.115) + rand() * 0.12))
            across.set(Math.cos(b), rand() - 0.5, -Math.sin(b)).multiplyScalar(scale * (outside ? 0.062 : mobile ? 0.048 : 0.036))
            mid.copy(o).addScaledVector(d, 0.45)
            color.copy(dark).lerp(silver, rand() ** 2)
            const lum = (outside ? 1.2 : 0.84) * (0.67 + 0.26 * (o.y - base.y) / scale)
            const k = count
            vertex(o, color, lum * 0.58)
            vertex(vertexPosition.copy(mid).sub(across), color, lum * 0.81)
            vertex(o.add(d), color, lum * 1.14)
            vertex(mid.add(across), color, lum)
            quad(k, k + 1, k + 2, k + 3)
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(xyz.subarray(0, 3 * count), 3))
  g.setAttribute('color', new THREE.BufferAttribute(rgb.subarray(0, 3 * count), 3, true))
  g.setIndex(new THREE.BufferAttribute(indices.subarray(0, index), 1))
  return g
}

/** Le jardin n'est visible que depuis l'axe du hall, derrière sa façade. */
export function Garden({ mats }: { mats: Materials }) {
  const { trees, beds, hedges } = useMemo(() => {
    const beds = [], hedges = []
    for (const side of [-1, 1]) {
      beds.push(new THREE.BoxGeometry(2.4, 0.32, 13).translate(5.35 * side, 0.13, 21))
      hedges.push(new THREE.BoxGeometry(2.15, 0.52, 12.75).translate(5.35 * side, 0.4, 21))
    }
    beds.push(new THREE.BoxGeometry(5.6, 0.21, 9.8).translate(0, 0.07, 20.25))
    hedges.push(new THREE.BoxGeometry(43, 1.05, 2.25).translate(0, 0.48, 28.5))
    return { trees: grove(garden, true), beds: mergeGeometries(beds)!, hedges: mergeGeometries(hedges)! }
  }, [])
  useEffect(() => () => {
    trees.dispose()
    beds.dispose()
    hedges.dispose()
  }, [trees, beds, hedges])
  return (
    <group>
      <mesh geometry={beds} material={mats.stone} />
      <mesh geometry={hedges}><meshStandardMaterial color="#526036" roughness={0.96} /></mesh>
      <mesh geometry={trees}><meshBasicMaterial side={THREE.DoubleSide} vertexColors /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.181, 20.25]}>
        <planeGeometry args={[5.36, 9.56]} />
        <meshStandardMaterial color="#3b7073" roughness={0.4} metalness={0.16} />
      </mesh>
    </group>
  )
}

const planters = [OLIVES.slice(0, 2), OLIVES.slice(2)]

function plantersGeometry(positions: number[][], rand: () => number) {
  const profile = [[0.232, 0], [0.252, 0.012], [0.317, 0.21], [0.327, 0.418], [0.318, 0.507],
    [0.33, 0.517], [0.33, 0.543], [0.3, 0.543], [0.289, 0.491], [0.281, 0.44]].map(([r, h]) => new THREE.Vector2(r, h))
  const pots = positions.map(([x, z]) => new THREE.LatheGeometry(profile, 36).translate(x, 0, z))
  const soil = positions.map(([x, z]) => new THREE.CircleGeometry(0.29, 32).rotateX(-Math.PI / 2).translate(x, 0.466, z))
  const trees = grove(positions, false, rand)
  const bounds = positions.map(([x, z]) => ({ x0: x - 1.6, x1: x + 1.6, z0: z - 1.6, z1: z + 1.6 }))
  trees.computeBoundingBox()
  const box = trees.boundingBox!
  box.min.y = 0 // inclure la poterie
  return { trees, pots: mergeGeometries(pots)!, soil: mergeGeometries(soil)!, bounds, box }
}

/** Deux groupes pour ne pas dessiner le feuillage du hall depuis la rotonde, et inversement. */
export function OliveTrees({ mats }: { mats: Materials }) {
  const group = useRef<THREE.Group>(null!)
  const groups = useMemo(() => {
    const rand = mulberry32(384)
    return planters.map(positions => plantersGeometry(positions, rand))
  }, [])
  useFrame(({ camera, gl }) => {
    const { x, z } = camera.position
    const frustum = viewFrustum(camera)
    for (let i = 0; i < groups.length; i++) {
      const { bounds, box } = groups[i]
      group.current.children[i].visible = gl.xr.isPresenting ||
        (frustum.intersectsBox(box) && bounds.some(b => !hiddenByWall(x, z, b)))
    }
  })
  useEffect(() => () => {
    for (const { trees, pots, soil } of groups) {
      trees.dispose()
      pots.dispose()
      soil.dispose()
    }
  }, [groups])
  return (
    <group ref={group}>
      {groups.map(({ trees, pots, soil }, index) => (
        <group key={index}>
          <mesh geometry={trees}><meshBasicMaterial side={THREE.DoubleSide} vertexColors /></mesh>
          <mesh geometry={pots} material={mats.stone} />
          <mesh geometry={soil}><meshBasicMaterial color="#352c23" /></mesh>
        </group>
      ))}
    </group>
  )
}
