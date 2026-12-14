import { ARTWORKS, type FrameStyle } from '../data/artworks'

export interface Entry {
  id: string
  slot: number
  title: string
  artist: string
  year: string
  dimensions: string
  description: string
  price?: number
  frame: FrameStyle
  aspect: number
  active: boolean
  image: Blob | string
  preview: Blob | string
}

export interface Exhibition {
  title: string
  works: Entry[]
}

export const frameNames: Record<FrameStyle, string> = {
  oak: 'Chêne', black: 'Noir', champagne: 'Champagne', white: 'Blanc',
}

// L’index correspond à une place du plan, jamais à la position dans le brouillon.
export const slots = ARTWORKS.map(({ placement, display, room }) => ({ placement, display, room }))

export function slotLabel(index: number) {
  const { room, placement } = slots[index]
  const wall = placement.wall.split('-').at(-1)
  return [String(index + 1).padStart(2, '0'), room, 'mur ' + wall].join(' · ')
}

export function availableSlot(works: Entry[]) {
  return slots.findIndex((_, i) => !works.some(work => work.active && work.slot === i))
}

export const emptyDraft = (): Exhibition => ({ title: 'Ma galerie', works: [] })

const storageError = 'Le stockage de ce navigateur est indisponible ou saturé. Libérez de l’espace ou autorisez le stockage local.'

/** Démonstration uniquement. Aucun identifiant ou contenu de compte dans cet espace. */
export async function localDraft(write?: Exhibition): Promise<Exhibition> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('artin-atelier-demo', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('drafts')
    open.onerror = () => reject(new Error(storageError))
    open.onsuccess = () => resolve(open.result)
  })
  try {
    return await new Promise<Exhibition>((resolve, reject) => {
      const tx = db.transaction('drafts', write ? 'readwrite' : 'readonly')
      const drafts = tx.objectStore('drafts')
      const request = write ? drafts.put(write, 'current') : drafts.get('current')
      tx.oncomplete = () => resolve(write ?? request.result ?? emptyDraft())
      tx.onabort = tx.onerror = () => reject(new Error(storageError))
    })
  } finally {
    db.close()
  }
}
