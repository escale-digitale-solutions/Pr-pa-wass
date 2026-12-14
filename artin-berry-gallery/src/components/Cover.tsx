import { useRef, useState, type Touch, type TouchEvent } from 'react'
import { ARTWORKS, asset } from '../data/artworks'
import { useGallery } from '../store'
import { custom, numberLabel, placeIds, places, query, type Entry, type Place } from '../visit'
import { Glyph } from './Glyph'
import { RoomView, view } from './RoomView'

const introductions: Record<Place, string> = {
  rot: 'Cinq salles et vingt œuvres, de la grande verrière aux jardins de Monet.',
  terra: 'Du visage de Senecio aux façades d’Old City, entrez dans la ville de Paul Klee.',
  sauge: 'Quatre estampes suivent le cours de l’eau, des hautes herbes à l’île flottante.',
  nuit: 'De Giverny aux amandiers en fleurs, le bleu réunit Monet, Van Gogh et Klee.',
  rose: 'Autour de la sculpture, quatre estampes suivent le soleil de Zénith à L’éclipse.',
  ocre: 'La fenêtre ouverte de Matisse donne sur Collioure. Plus loin, le voyage mène au Maroc.',
  hall: 'Une pause face au bassin, entre les arbres du jardin et la lumière de la rotonde.',
}

interface Props {
  title?: string
  slide: number
  destination: Place
  setSlide: (index: number) => void
  open: (destination: Entry) => void
  jump: (section: string) => void
}

/** La salle active reste affichée pendant le décodage de la vue suivante. */
function Panorama({ place }: { place: Place }) {
  const [shown, setShown] = useState(place)
  const [missing, setMissing] = useState<Place | null>(null)
  const display = (image: HTMLImageElement) => {
    if (shown === place) return
    if (!image.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(place)
      return
    }
    const fade = image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 230, easing: 'ease-out' })
    fade.onfinish = () => { if (image.isConnected) setShown(place) }
  }
  return <>
    {shown !== place && missing !== place && <RoomView key={shown} place={shown} />}
    {missing !== place && <RoomView key={place} place={place}
      onLoad={display} onError={() => setMissing(place)} />}
    {missing === place && <p className="cover__missing" role="status">Aperçu indisponible</p>}
  </>
}

export function Cover({ title, slide, destination, setSlide, open, jump }: Props) {
  const count = useGallery(s => ARTWORKS.reduce((n, a) => a.price == null ? n : n + (s.cart[a.id] || 0), 0))
  const swipe = useRef<Touch | null>(null)
  const move = (step: number) => setSlide((slide + step + placeIds.length) % placeIds.length)
  const endSwipe = (event: TouchEvent) => {
    const start = swipe.current
    swipe.current = null
    if (!start || custom) return
    const end = event.changedTouches[0]
    const dx = end.clientX - start.clientX
    if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - start.clientY) * 1.6)) move(dx > 0 ? -1 : 1)
  }

  return <section className={'cover' + (custom ? ' cover--private' : '')} id="galerie"
    onTouchStart={e => { swipe.current = e.touches.length === 1 ? e.touches[0] : null }}
    onTouchEnd={endSwipe}
    onKeyDown={e => {
      if (custom || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        move(e.key === 'ArrowLeft' ? -1 : 1)
      }
    }}>
    <Panorama place={destination} />
    <header className="masthead">
      <a href="./" aria-label="Artin Berry · Accueil">
        <span className="wordmark"><img width="447" height="447" src={asset('logo/artin-berry-logo.png')} alt="Artin Berry" /></span>
      </a>
      <nav aria-label="Sommaire">
        <button onClick={() => jump('galerie')} aria-current="location">La galerie</button>
        {!custom && <button onClick={() => jump('parcours')}>Parcours</button>}
        <button onClick={() => jump('collection')}>Collection</button>
      </nav>
      <div>
        <a href="?atelier">{query.has('apercu') ? 'Mon atelier' : 'Espace pro'} <Glyph name="up" size={15} /></a>
        <button onClick={() => useGallery.getState().setCart(true)} aria-label={'Panier, ' + count + (count === 1 ? ' article' : ' articles')}>
          <Glyph name="bag" size={19} />{count > 0 && <span>{count}</span>}
        </button>
      </div>
    </header>

    <div className="cover__intro">
      <p className="kicker"><i />{query.has('apercu') ? 'Aperçu de la visite' : 'Galerie d’art virtuelle'}</p>
      <div aria-live="polite" aria-atomic="true">
        <h1 key={destination}>{custom ? title : <em>{places[destination].name}</em>}</h1>
        <p className="cover__lead">{custom ? ARTWORKS.length + (ARTWORKS.length > 1 ? ' œuvres exposées' : ' œuvre exposée') : introductions[destination]}</p>
      </div>
      <div className="cover__links">
        <button data-enter onClick={() => open({ place: destination })}><Glyph name="cube" size={21} />Entrer en 3D</button>
        <button onClick={() => jump('collection')}>Voir les œuvres <Glyph name="down" size={17} /></button>
      </div>
    </div>

    {!custom && <nav className="cover__controls" aria-label="Choisir la salle de départ">
      <button className="discover" onClick={() => jump('parcours')}><Glyph name="down" size={17}/>Les parcours</button>
      <div className="filmstrip">
        {placeIds.map((id, i) => <button key={id} onClick={() => setSlide(i)} title={places[id].name}
          aria-label={places[id].name} aria-pressed={i === slide}>
          <span style={{ backgroundImage: 'url(' + view('index') + ')', backgroundPosition: (i * 100 / (placeIds.length - 1)) + '% center' }} />
        </button>)}
      </div>
      <div className="arrows">
        <span>{numberLabel(slide + 1)} <i /> {numberLabel(placeIds.length)}</span>
        <button aria-label="Vue précédente" onClick={() => move(-1)}><Glyph name="left" /></button>
        <button aria-label="Vue suivante" onClick={() => move(1)}><Glyph name="right" /></button>
      </div>
    </nav>}
  </section>
}
