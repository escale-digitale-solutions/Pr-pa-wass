import { ARTWORKS, POSES, asset, type Artwork } from '../data/artworks'
import { places, startRoom, type Entry } from '../visit'
import { useGallery } from '../store'

const oak = useGallery.getState().isTouch ? 'textures/oak-mobile.webp' : 'textures/oak_diff.jpg'
export const MATERIAL_TEXTURES = [oak, 'textures/limestone.webp'].map(asset)
export const LOGO_TEXTURES = ['logo/artin-berry-logo-mask.png', 'logo/artin-berry-logo-shadow.png'].map(asset)

export function previewURL(a: Artwork) {
  return asset(a.imagePreview ?? a.image)
}

/** Angle du regard et du cadre, puis distance. Le dos des cadres est exclu. */
export function previewScore(a: Artwork, x: number, z: number, fx: number, fz: number) {
  const p = POSES[a.id]
  const dx = p.x - x
  const dz = p.z - z
  const distance = Math.hypot(dx, dz)
  const facing = -dx * p.nx - dz * p.nz
  if (facing <= 0) return -Infinity
  return (fx * dx + fz * dz + 0.45 * facing) / distance - distance * 0.015
}

// Les requêtes doivent avoir le même mode CORS que le TextureLoader de Three.
export function requestImage(url: string) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.decoding = 'async'
  image.src = url
  return image
}

// Deux entrées au plus. La file 3D reprend les images sans relancer la requête.
let firstPreviews = new Map<Artwork, HTMLImageElement>()
export function takeFirstPreviews() {
  const images = firstPreviews
  firstPreviews = new Map()
  return images
}

/** Dès le geste d’entrée, sans attendre le téléchargement du moteur 3D. */
export function prepareSceneImages(entry: Entry) {
  MATERIAL_TEXTURES.forEach(requestImage)
  const room = startRoom(entry)
  if (room === 'hall') LOGO_TEXTURES.forEach(requestImage)
  const { x, z, yaw } = places[room].view
  const fx = -Math.sin(yaw)
  const fz = -Math.cos(yaw)
  // Les deux œuvres les plus en vue peuvent ainsi être prêtes à la première image.
  const first = ARTWORKS.map(a => ({
    a, score: a.id === entry.art ? Infinity : previewScore(a, x, z, fx, fz),
  })).filter(item => item.score > 0.65).sort((a, b) => b.score - a.score)
  firstPreviews.clear()
  for (const { a } of first.slice(0, 2)) {
    const image = requestImage(previewURL(a))
    firstPreviews.set(a, image)
    void image.decode().catch(() => {})
  }
}
