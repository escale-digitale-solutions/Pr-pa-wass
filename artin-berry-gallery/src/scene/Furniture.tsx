import { useFrame, useLoader } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LOGO_TEXTURES } from './assets'
import { BENCHES, DESK, HALL } from './layout'
import type { Materials } from './materials'
import { OLIVES, OliveTrees } from './OliveTrees'
import { Sculptures } from './Sculptures'
import { poolTexture, softRectTexture } from './textures'

const sign = { x: -3.25, y: 2.45, z: HALL.z0 + 0.045 }

/** Chaque finition est regroupée en une seule géométrie statique. */
function furnitureGeometry() {
  const brass: THREE.BufferGeometry[] = []
  const wood: THREE.BufferGeometry[] = []
  const leather: THREE.BufferGeometry[] = []
  const pages: THREE.BufferGeometry[] = []
  const shadows: THREE.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, r = 0) =>
    r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d).toNonIndexed()

  for (const { x, z, len } of BENCHES) {
    wood.push(box(0.65, 0.065, len, 0.014).translate(x, 0.337, z))
    for (const sign of [-1, 1]) {
      const footZ = z + sign * (len / 2 - 0.34)
      brass.push(box(0.55, 0.028, 0.065).translate(x, 0.014, footZ))
      for (const dx of [-0.245, 0.245]) brass.push(box(0.036, 0.32, 0.065).translate(x + dx, 0.16, footZ))
    }
    brass.push(box(0.048, 0.063, len - 0.35).translate(x, 0.29, z))
    for (let i = -1; i <= 1; i++) {
      leather.push(box(0.587, 0.105, (len - 0.12) / 3, 0.032).translate(x, 0.418, z + i * (len - 0.08) / 3))
    }
    shadows.push(new THREE.PlaneGeometry(1.48, len + 0.9).rotateX(-Math.PI / 2).translate(x, 0.008, z))
  }

  const { x, z, w, h, d } = DESK
  // Banque d’accueil en noyer rainuré, plinthe en retrait et plateau de pierre.
  wood.push(box(w - 0.06, h - 0.14, d - 0.06).translate(x, h / 2, z))
  for (const side of [-1, 1]) {
    for (let k = -22; k <= 22; k++) wood.push(box(0.037, h - 0.14, 0.024).translate(x + k * 0.047, h / 2, z + side * (d / 2 - 0.022)))
  }
  brass.push(box(w - 0.15, 0.07, d - 0.15).translate(x, 0.035, z))
  brass.push(box(w - 0.032, 0.009, d - 0.028).translate(x, h - 0.068, z))
  shadows.push(new THREE.PlaneGeometry(1.6, w + 0.81).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(x, 0.008, z))
  // Lampe champignon à diffuseur opalin et pile de catalogues reliés.
  const lx = x + w * 0.31
  brass.push(new THREE.CylinderGeometry(0.1, 0.11, 0.019, 32).toNonIndexed().translate(lx, h + 0.0095, z))
  brass.push(new THREE.CylinderGeometry(0.021, 0.024, 0.32, 16).toNonIndexed().translate(lx, h + 0.172, z))
  brass.push(new THREE.CylinderGeometry(0.164, 0.164, 0.012, 36).toNonIndexed().translate(lx, h + 0.327, z))
  for (let i = 0; i < 3; i++) {
    const y = h + i * 0.042
    const theta = 0.135 * i - 0.16
    pages.push(box(0.223, 0.032, 0.304).rotateY(theta).translate(x - 0.64, y + 0.021, z))
    for (const dy of [0.0025, 0.0395]) leather.push(box(0.229, 0.005, 0.309).rotateY(theta).translate(x - 0.64, y + dy, z))
    leather.push(box(0.006, 0.041, 0.309).translate(-0.113, 0, 0).rotateY(theta).translate(x - 0.64, y + 0.021, z))
  }
  // Fond de noyer pour que le logo clair reste lisible sur le mur de pierre.
  brass.push(box(3.045, 0.87, 0.029).translate(sign.x, sign.y, sign.z - 0.031))
  wood.push(box(3, 0.83, 0.02).translate(sign.x, sign.y, sign.z - 0.01))
  // Ombres des pots, du socle central et des deux sculptures latérales.
  const circular = [[0, 0, 2.45], [-10.2, -10.2, 1.33], [10.2, -10.2, 1.33],
    ...OLIVES.map(([x, z]) => [x, z, 1.17])]
    .map(([px, pz, size]) => new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2).translate(px, 0.008, pz))
  return {
    brass: mergeGeometries(brass)!, wood: mergeGeometries(wood)!, leather: mergeGeometries(leather)!,
    pages: mergeGeometries(pages)!, shadows: mergeGeometries(shadows)!, circular: mergeGeometries(circular)!,
    table: box(w, 0.064, d, 0.012).translate(x, h - 0.032, z),
    shade: new THREE.SphereGeometry(0.164, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.84, 1).translate(lx, h + 0.33, z),
    ao: softRectTexture(128, 256, 36, 32, 56, 192, 30),
    roundAO: softRectTexture(128, 128, 28, 28, 72, 72, 21, 36),
  }
}

/** Logo officiel Artin Berry appliqué sur le mur du hall, éclairé par un projecteur. */
function LogoWall() {
  const [mask, shadow] = useLoader(THREE.TextureLoader, LOGO_TEXTURES)
  useMemo(() => {
    for (const t of [mask, shadow]) {
      t.anisotropy = 4
      t.colorSpace = THREE.NoColorSpace
      t.needsUpdate = true
    }
  }, [mask, shadow])
  const img = mask.image as HTMLImageElement
  const width = 2.7
  const height = (width * img.height) / img.width
  const { x, y, z } = sign
  const pool = useMemo(poolTexture, [])
  useEffect(() => () => pool.dispose(), [pool])
  return (
    <group>
      <mesh position={[x, y - 0.012, z + 0.004]} renderOrder={2}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial color="#1c1611" alphaMap={shadow} transparent opacity={0.32} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[x, y, z + 0.008]} renderOrder={3}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color="#efe7da" alphaMap={mask} transparent roughness={0.5} metalness={0.2} depthWrite={false} />
      </mesh>
      <mesh position={[x, y + 0.25, HALL.z0 + 0.002]} renderOrder={1}>
        <planeGeometry args={[4.4, 3.4]} />
        <meshBasicMaterial map={pool} color={[0.16, 0.14, 0.115]} blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Le mur du logo tourne le dos à la rotonde, il ne se voit que du hall. */
function HallSign() {
  const [approaching, setApproaching] = useState(false)
  useFrame(({ camera }) => {
    if (!approaching && camera.position.z > HALL.z0 - 1.2) setApproaching(true)
  })
  return approaching ? <Suspense fallback={null}><LogoWall /></Suspense> : null
}

export function Furniture({ mats }: { mats: Materials }) {
  const model = useMemo(furnitureGeometry, [])
  useEffect(() => () => Object.values(model).forEach(item => item.dispose()), [model])
  return (
    <group>
      <mesh geometry={model.wood}>
        <meshStandardMaterial map={mats.oak.map} color="#845231" roughness={0.58} />
      </mesh>
      <mesh geometry={model.leather} material={mats.leather} />
      <mesh geometry={model.brass} material={mats.bronze} />
      <mesh geometry={model.table} material={mats.stone} />
      <mesh geometry={model.pages}><meshBasicMaterial color="#eee0c7" /></mesh>
      <mesh geometry={model.shade}><meshBasicMaterial color={[1.8, 1.39, 0.83]} toneMapped={false} /></mesh>
      <mesh geometry={model.shadows} renderOrder={4}>
        <meshBasicMaterial map={model.ao} transparent opacity={0.48} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={model.circular} renderOrder={4}>
        <meshBasicMaterial map={model.roundAO} transparent opacity={0.72} depthWrite={false} toneMapped={false} />
      </mesh>
      <OliveTrees mats={mats} />
      <Sculptures mats={mats} />
      <HallSign />
    </group>
  )
}
