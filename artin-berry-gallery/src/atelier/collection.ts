import { ARTWORKS, POSES, poseOf, type Artwork } from '../data/artworks'
import { localDraft, slots, type Entry, type Exhibition } from './model'
import { configured, loadAccount, loadPublic } from './remote'

function imageURL(source: Entry['image']) {
  if (source instanceof Blob) return URL.createObjectURL(source)
  if (source.startsWith('https://')) return source
  throw new Error('Une image de cette galerie est indisponible.')
}

function frame(work: Entry): Artwork {
  const slot = slots[work.slot]
  if (!slot || !(work.aspect > 0) || !Number.isFinite(work.aspect)) throw new Error('Emplacement ou format incorrect.')
  const width = Math.min(slot.display.width, slot.display.height * work.aspect)
  return {
    id: work.id,
    title: work.title,
    artist: work.artist,
    year: work.year,
    dimensions: work.dimensions,
    description: work.description,
    price: work.price,
    frame: work.frame,
    image: imageURL(work.image),
    imagePreview: imageURL(work.preview),
    room: slot.room,
    display: { width, height: width / work.aspect },
    placement: slot.placement,
  }
}

/** Appel unique avant le montage de React et l’import différé de la scène. */
export async function loadExhibition() {
  const params = new URLSearchParams(window.location.search)
  const gallery = params.get('galerie')
  let draft: Exhibition | null
  if (gallery !== null) {
    if (!configured || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(gallery)) {
      throw new Error('Cette galerie est indisponible.')
    }
    draft = await loadPublic(gallery)
  } else if (params.has('apercu')) {
    if (configured) {
      draft = (await loadAccount())?.draft ?? null
    } else {
      draft = await localDraft()
    }
  } else {
    throw new Error('Lien de visite incomplet.')
  }
  if (!draft) throw new Error('Connectez-vous à votre atelier pour consulter le brouillon.')
  const visible = draft.works.filter(w => w.active).sort((a, b) => a.slot - b.slot)
  if (!visible.length) throw new Error('Aucune œuvre n’est exposée pour le moment.')
  if (visible.length > slots.length || new Set(visible.map(w => w.slot)).size !== visible.length) {
    throw new Error('Les emplacements de cette galerie sont incorrects.')
  }
  const artworks = visible.map(frame)
  ARTWORKS.splice(0, ARTWORKS.length, ...artworks)
  for (const id of Object.keys(POSES)) delete POSES[id]
  Object.assign(POSES, Object.fromEntries(artworks.map(a => [a.id, poseOf(a)])))
  return { title: draft.title, artworks }
}
