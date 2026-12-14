import { useLoader, useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import * as THREE from 'three'
import lightMap from './lighting.png?inline'

// Données du module 3D, décodées en parallèle des textures du bâtiment.
useLoader.preload(THREE.TextureLoader, lightMap)

/** La carte de lumière est fixe. Voir scripts/prepare-lighting.js.
 * Une seule texture remplace la capture du cube HDR, les passes de flou
 * et leurs tampons intermédiaires à chaque création du contexte WebGL.
 */
export function Lighting() {
  const scene = useThree((s) => s.scene)
  const map = useLoader(THREE.TextureLoader, lightMap)
  useLayoutEffect(() => {
    map.mapping = THREE.CubeUVReflectionMapping
    map.flipY = false
    map.generateMipmaps = false
    map.minFilter = THREE.LinearFilter
    scene.environment = map
    scene.environmentIntensity = 1.08 * 2.4
    return () => {
      scene.environment = null
      scene.environmentIntensity = 1
      map.dispose()
    }
  }, [map, scene])
  return null
}
