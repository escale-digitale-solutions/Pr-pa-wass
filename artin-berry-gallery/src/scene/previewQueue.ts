import * as THREE from 'three'
import { ARTWORKS, POSES } from '../data/artworks'
import { previewScore, previewURL, requestImage, takeFirstPreviews } from './assets'
import { viewFrustum } from './viewFrustum'

/**
 * Les cadres restent consultables pendant le chargement. Le dessin ne dépend
 * jamais de la réussite d’un aperçu. La file appartient à une seule visite.
 */
export function createPreviewQueue(gl: THREE.WebGLRenderer, touch: boolean, invalidate: () => void) {
  const paper = document.createElement('canvas')
  paper.width = paper.height = 1
  const ctx = paper.getContext('2d')!
  ctx.fillStyle = '#d7c6ae'
  ctx.fillRect(0, 0, 1, 1)
  const anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy())
  const slots = ARTWORKS.map((a, index) => {
    const texture = new THREE.Texture(paper)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = anisotropy
    texture.needsUpdate = true
    const { x, y, z } = POSES[a.id]
    // Inclure le bord de l’œuvre un peu avant son entrée dans le champ.
    const radius = Math.hypot(a.display.width, a.display.height) / 2 + 0.6
    const bounds = new THREE.Sphere(new THREE.Vector3(x, y, z), radius)
    return { a, index, texture, bounds }
  })
  type Slot = typeof slots[number]
  const waiting = new Set(slots)
  const pending = new Map<HTMLImageElement, Slot>()
  const loaded = new Set<Slot>()
  const limit = touch ? 8 : 14

  function replace(slot: Slot, image: HTMLImageElement | HTMLCanvasElement) {
    // Les dimensions changent, l’allocation GPU précédente doit être libérée.
    slot.texture.dispose()
    slot.texture.image = image
    slot.texture.needsUpdate = true
  }

  function load(slot: Slot, image = requestImage(previewURL(slot.a))) {
    waiting.delete(slot)
    if (image.complete && image.naturalWidth) {
      replace(slot, image)
      loaded.add(slot)
      return
    }
    pending.set(image, slot)
    image.decode().then(() => {
      if (!pending.delete(image)) return
      replace(slot, image)
      loaded.add(slot)
      invalidate()
    }, () => {
      // Un aperçu manquant ne doit pas bloquer les autres ni lancer une boucle de requêtes.
      if (pending.delete(image)) invalidate()
    })
  }

  // Revoir la priorité dès qu’une place se libère, y compris si le visiteur
  // a changé de salle pendant le décodage. Aucun minuteur de rendu au repos.
  let first = true
  function update(camera: THREE.Camera, pieces: THREE.Object3D[]) {
    if (first) {
      first = false
      const prepared = takeFirstPreviews()
      for (const slot of slots) {
        const image = prepared.get(slot.a)
        if (image) load(slot, image)
      }
    }
    const frustum = gl.xr.isPresenting ? null : viewFrustum(camera)
    const visible = (slot: Slot) => pieces[slot.index].visible && (!frustum || frustum.intersectsSphere(slot.bounds))
    for (const [image, slot] of pending) {
      // Un chargement bloqué dans la salle précédente ne monopolise pas un créneau.
      if (pieces[slot.index].visible) continue
      pending.delete(image)
      image.removeAttribute('src')
      waiting.add(slot)
    }
    for (const slot of loaded) {
      if (loaded.size <= limit) break
      if (visible(slot)) continue
      replace(slot, paper)
      loaded.delete(slot)
      waiting.add(slot)
    }
    if (pending.size >= 2 || !waiting.size) return
    const { x, z } = camera.position
    const fx = -Math.sin(camera.rotation.y)
    const fz = -Math.cos(camera.rotation.y)
    while (pending.size < 2) {
      let next: Slot | undefined
      let best = -Infinity
      for (const slot of waiting) {
        if (!visible(slot)) continue
        const score = previewScore(slot.a, x, z, fx, fz)
        if (score > best) {
          next = slot
          best = score
        }
      }
      if (!next) break
      load(next)
    }
  }

  function dispose() {
    for (const image of pending.keys()) image.removeAttribute('src')
    pending.clear()
    for (const { texture } of slots) texture.dispose()
  }
  return { slots, update, dispose }
}
