import { useLoader, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { MATERIAL_TEXTURES } from './assets'

export interface Materials {
  wall: THREE.MeshStandardMaterial
  plinth: THREE.MeshStandardMaterial
  bronze: THREE.MeshStandardMaterial
  blackMetal: THREE.MeshStandardMaterial
  champagne: THREE.MeshStandardMaterial
  chrome: THREE.MeshStandardMaterial
  leather: THREE.MeshStandardMaterial
  oak: THREE.MeshStandardMaterial
  oakFrame: THREE.MeshStandardMaterial
  whiteFrame: THREE.MeshStandardMaterial
  limestone: THREE.MeshStandardMaterial
  stone: THREE.MeshStandardMaterial
  terrace: THREE.MeshStandardMaterial
}

function tile(t: THREE.Texture, rx: number, ry: number, aniso: number) {
  const c = t.clone()
  c.wrapS = c.wrapT = THREE.RepeatWrapping
  c.repeat.set(rx, ry)
  c.anisotropy = aniso
  c.colorSpace = THREE.SRGBColorSpace
  c.needsUpdate = true
  return c
}

/** Matériaux PBR partagés par toute la scène. */
export function useMaterials(): Materials {
  const gl = useThree((s) => s.gl)
  // Reprend les fichiers préchargés sans transférer aussi les originaux au GPU.
  // Seules les variantes répétables sRGB partagent une texture GPU par image.
  const [oakDiff, floorDiff] = useLoader(THREE.TextureLoader, MATERIAL_TEXTURES)
  return useMemo(() => {
    const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy())
    const wall = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true, // couleur de chaque salle portée par la géométrie
      roughness: 0.93,
      metalness: 0,
    })
    const plinth = new THREE.MeshStandardMaterial({ color: '#4a4640', roughness: 0.9 })
    const bronze = new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.42, metalness: 0.75 })
    const blackMetal = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.5, metalness: 0.55 })
    const champagne = new THREE.MeshStandardMaterial({ color: '#bfa980', roughness: 0.34, metalness: 0.9 })
    const oak = new THREE.MeshStandardMaterial({
      map: tile(oakDiff, 1, 2.2, aniso),
      roughness: 0.85,
      color: '#e9dcc8',
    })
    const oakFrame = new THREE.MeshStandardMaterial({
      map: tile(oakDiff, 0.6, 0.6, aniso),
      roughness: 0.62,
      color: '#ead9c0',
    })
    const whiteFrame = new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.55 })
    const stone = new THREE.MeshStandardMaterial({
      map: tile(floorDiff, 0.9, 0.45, aniso),
      roughness: 0.72,
      color: '#f6f1e8',
    })
    const limestone = new THREE.MeshStandardMaterial({
      map: tile(floorDiff, 28.8 / 5.6, 26.6 / 5.6, aniso),
      roughness: 0.63,
      color: '#fcf5e8',
      vertexColors: true,
    })
    const terrace = new THREE.MeshStandardMaterial({
      map: tile(floorDiff, 26, 30, aniso),
      roughness: 0.95,
      color: '#d9d4ca',
    })
    const chrome = new THREE.MeshStandardMaterial({ color: '#8e8c88', roughness: 0.32, metalness: 1 })
    const leather = new THREE.MeshStandardMaterial({ color: '#7a4a2e', roughness: 0.58, metalness: 0 })
    return { wall, plinth, bronze, blackMetal, champagne, chrome, leather, oak, oakFrame, whiteFrame, stone, terrace, limestone }
  }, [gl, oakDiff, floorDiff])
}
