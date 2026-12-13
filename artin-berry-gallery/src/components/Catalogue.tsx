import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ARTWORKS, asset, formatPrice } from '../data/artworks'
import { useGallery } from '../store'
import { custom, numberLabel, placeIds, places, query, roomWorks, routes, type Entry, type Place } from '../visit'
import { Glyph } from './Glyph'

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe')
const { select, setCart } = useGallery.getState()
const view = (place: string) => asset('visite/' + place + '.webp')

/** Évite la marge de préchargement de plusieurs écrans de Chrome sur mobile. */
function Thumbnail({ src }: { src: string }) {
  const img = useRef<HTMLImageElement>(null)
  const [visible, setVisible] = useState(!('IntersectionObserver' in window))
  useEffect(() => {
    if (visible || !img.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true)
    }, { rootMargin: '240px' })
    observer.observe(img.current)
    return () => observer.disconnect()
  }, [visible])
  return <img ref={img} src={visible ? src : undefined} alt="" decoding="async" />
}

export interface Selection { slide: number; room: Place | ''; search: string; top: number }
interface Props {
  title?: string
  failure: boolean
  blocked: boolean
  restore: Selection
  save: (selection: Selection) => void
  open: (destination: Entry) => void
}

export function Catalogue({ title, open, failure, blocked, restore, save }: Props) {
  const page = useRef<HTMLElement>(null)
  const [slide, setSlide] = useState(restore.slide)
  const [room, setRoom] = useState<Place | ''>(restore.room)
  const [search, setSearch] = useState(restore.search)
  const count = useGallery(s => ARTWORKS.reduce((n, a) => a.price == null ? n : n + (s.cart[a.id] || 0), 0))
  const rooms = placeIds.filter(k => roomWorks(k).length)
  const choices = custom ? rooms : placeIds
  const destination = choices[slide]
  const move = (step: number) => setSlide((slide + step + choices.length) % choices.length)
  const hero = custom ? asset(ARTWORKS[0].image) : view(destination)
  const works = (room ? roomWorks(room) : ARTWORKS).filter(a => fold([a.title, a.artist, a.year, a.room].join(' ')).includes(fold(search.trim())))
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  useLayoutEffect(() => { if (page.current) page.current.scrollTop = restore.top }, [])
  useLayoutEffect(() => {
    const el = page.current
    return () => save({ slide, search, room, top: el?.scrollTop ?? 0 })
  }, [slide, search, room, save])
  return <main className="catalogue" ref={page} inert={blocked}>
    <header className="masthead" id="accueil">
      <a href="./" aria-label="Artin Berry · Accueil"><img width="175" height="32" src={asset('logo/artin-berry-logo-ink.png')} alt="Artin Berry" /></a>
      <nav aria-label="Sommaire">
        <button onClick={() => jump('galerie')}>La galerie</button>
        {!custom && <button onClick={() => jump('parcours')}>Parcours</button>}
        <button onClick={() => jump('collection')}>Collection</button>
      </nav>
      <div>
        <a href="?atelier">{query.has('apercu') ? 'Mon atelier' : 'Espace pro'} <Glyph name="up" size={14} /></a>
        <button onClick={() => setCart(true)} aria-label={'Panier, ' + count + ' articles'}><Glyph name="bag" />{count || null}</button>
      </div>
    </header>
    {failure && <p className="alert" role="alert">La visite 3D a été interrompue. Vous pouvez toujours consulter les œuvres et les agrandir dans la collection.</p>}
    <section className={'cover' + (custom ? ' cover--private' : '')} id="galerie">
      <picture key={hero}>
        {!custom && destination === 'rot' && <source media="(max-width: 600px)" srcSet={view('rot-mobile')} />}
        <img className="cover__view" src={hero} fetchPriority="high" alt={custom ? ARTWORKS[0].title : 'Vue 3D · ' + places[destination].name} />
      </picture>
      <div className="cover__intro">
        <p className="kicker">{query.has('apercu') ? 'Aperçu de la visite' : 'Galerie virtuelle'}</p>
        <h1>{custom ? title : <>La <em>Rotonde</em></>}</h1>
        <p className="cover__lead">{custom ? ARTWORKS.length + (ARTWORKS.length > 1 ? ' œuvres exposées' : ' œuvre exposée') : 'Cinq salles, vingt œuvres et trois sculptures sous la lumière de la verrière.'}</p>
        <div className="cover__links">
          <button data-enter onClick={() => open({ place: destination })}><Glyph name="cube" size={19} /> Entrer en 3D</button>
          <button onClick={() => jump('collection')}>Voir les œuvres <Glyph name="down" size={17} /></button>
        </div>
      </div>
      {!custom && <div className="cover__controls">
        <span aria-live="polite">{numberLabel(slide + 1)} <i /> {places[destination].name}</span>
        <button aria-label="Vue précédente" onClick={() => move(-1)}><Glyph name="left" /></button>
        <button aria-label="Vue suivante" onClick={() => move(1)}><Glyph name="right" /></button>
      </div>}
    </section>
    {!custom && <section className="explore" id="parcours">
      <div className="section-title"><h2>Les <em>parcours</em></h2><p>Choisissez votre première salle et avancez à votre rythme.</p></div>
      <div className="tours">{routes.map((r, i) => <button key={r.name} onClick={() => open({ tour: i })}>
        <div className="tour-image"><Thumbnail src={view(r.cover === 'rot' ? 'central' : r.cover)} /><span><Glyph name="route" /> {r.stops.length} étapes</span></div>
        <h3>{r.name} <Glyph name="up" /></h3><p>{r.intro}</p>
      </button>)}</div>
    </section>}
    <section id="collection" className="explore">
      <div className="section-title">
        <h2>La <em>collection</em> <sup aria-live="polite">{numberLabel(works.length)}</sup></h2>
        <label className="find"><Glyph name="search" /><input value={search} type="search" aria-label="Rechercher une œuvre ou un artiste" placeholder="Une œuvre, un artiste…" onChange={e => setSearch(e.target.value)} /></label>
      </div>
      <div className="filters" role="group" aria-label="Filtrer par salle">
        <button aria-pressed={!room} onClick={() => setRoom('')}>Toutes les salles</button>
        {rooms.map(k => <button key={k} aria-pressed={room === k} onClick={() => setRoom(k)}><i style={{ background: places[k].color }} />{places[k].name}</button>)}
      </div>
      {!works.length && <p>Aucun résultat. <button className="text-btn" onClick={() => { setRoom(''); setSearch('') }}>Tout afficher</button></p>}
      <div className="art-grid">{works.map(a => <button key={a.id} onClick={() => select(a.id)}>
        <div><Thumbnail src={asset(a.imagePreview ?? a.image)} /></div>
        <p>{a.artist ?? a.room}</p>
        <h3>{a.title}</h3>
        {a.price != null && <span>{formatPrice(a.price)}</span>}
      </button>)}</div>
    </section>
    <footer className="catalogue-end"><button onClick={() => jump('accueil')}>Retour en haut ↑</button><a href="?atelier">Espace professionnel <Glyph name="up" size={16}/></a></footer>
  </main>
}
