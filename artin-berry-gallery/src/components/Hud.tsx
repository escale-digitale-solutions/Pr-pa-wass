import { useEffect, useRef, useState } from 'react'
import { ARTWORKS, byId } from '../data/artworks'
import { controller } from '../scene/controller'
import { joystick, lookStick, useGallery } from '../store'
import { places, roomOf, routes, type Entry, type Place } from '../visit'
import { Glyph } from './Glyph'
import { Plan } from './Plan'
import { HeadsetButton } from './HeadsetButton'

const { setMenu, setHelp, goHome, select, setCart, setMap, dismissHint } = useGallery.getState()

export function Hud({ entry }: { entry: Entry }) {
  const nearId = useGallery(s => s.hoveredId ?? s.nearId)
  const caption = byId(nearId)
  const blocked = useGallery(s => !!s.selectedId || s.cartOpen || s.menuOpen || s.helpOpen || s.mapOpen)
  const map = useGallery(s => s.mapOpen)
  const hint = useGallery(s => !s.hintShown)
  const isTouch = useGallery(s => s.isTouch)
  const count = useGallery(s => ARTWORKS.reduce((n, a) => a.price == null ? n : n + (s.cart[a.id] || 0), 0))
  const burst = useGallery(s => s.burst)
  const [toast, setToast] = useState<string | null>(null)
  const [room, setRoom] = useState<Place>('rot')
  const [instant, setInstant] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [tour, setTour] = useState(entry.tour)
  const [step, setStep] = useState(0)
  const route = tour == null ? null : routes[tour]
  const [full, setFull] = useState(!!document.fullscreenElement)

  useEffect(() => {
    const off = controller.subscribe(p => setRoom(roomOf(p)))
    const place = entry.tour == null ? entry.place : routes[entry.tour].stops[0]
    if (entry.art) select(entry.art)
    else if (place && place !== 'rot') controller.goTo(places[place].view, undefined, true)
    const update = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => { off(); document.removeEventListener('fullscreenchange', update) }
  }, [entry])
  useEffect(() => {
    if (!burst) return
    setToast(byId(burst.id)?.title ?? null)
    const id = window.setTimeout(() => setToast(null), 2300)
    return () => window.clearTimeout(id)
  }, [burst])
  useEffect(() => {
    if (!hint || blocked) return
    const id = window.setTimeout(dismissHint, 8500)
    return () => window.clearTimeout(id)
  }, [blocked, hint])

  const go = (place: Place, index?: number, next = 0) => {
    dismissHint()
    setMap(false)
    if (controller.goTo(places[place].view, undefined, instant)) {
      setTour(index)
      setStep(next)
    } else setMap(true)
  }
  const stop = () => { controller.cancel(); setTour(undefined) }
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void document.documentElement.requestFullscreen().catch(() => {})
  }
  return <>
    {!blocked && <div className="hud is-shown">
      <header className="hud__top">
        <button className="hud__brand" onClick={goHome} aria-label="Retour au catalogue" title="Retour au catalogue">
          <Glyph name="left" /><span>Catalogue</span>
        </button>
        <nav className="hud__actions" aria-label="Visite">
          <button className="map-btn" aria-label="Plan de la galerie" onClick={() => setMap(true)}><Glyph name="map" size={18}/> Plan</button>
          <button className="map-btn" aria-label="Œuvres" onClick={() => setMenu(true)}><Glyph name="grid" size={16}/> <span>Œuvres</span></button>
          <button className="icon-btn cart-btn" onClick={() => setCart(true)} aria-label={'Panier, ' + count + ' articles'} title="Panier">
            <Glyph name="bag" size={18}/>{count > 0 && <span className="cart-btn__badge">{count}</span>}
          </button>
          <button className="icon-btn" onClick={() => setHelp(true)} aria-label="Aide aux commandes" title="Aide"><Glyph name="help" /></button>
          <HeadsetButton />
          {document.fullscreenEnabled && <button className="icon-btn" onClick={toggle} aria-label={full ? 'Quitter le plein écran' : 'Plein écran'} title="Plein écran"><Glyph name="expand" size={18}/></button>}
        </nav>
      </header>
      {route ? <nav className="guide" aria-label={route.name}>
        <button className="icon-btn" disabled={!step} onClick={() => go(route.stops[step-1], tour, step-1)} aria-label="Étape précédente"><Glyph name="left" /></button>
        <button onClick={() => go(route.stops[step], tour, step)} title="Recentrer la vue" aria-live="polite">
          <small>{step + 1} / {route.stops.length} · {route.name}</small>{places[route.stops[step]].name}
        </button>
        {step < route.stops.length - 1
          ? <button className="icon-btn" onClick={() => go(route.stops[step+1], tour, step+1)} aria-label="Étape suivante"><Glyph name="right" /></button>
          : <button onClick={stop}>Fin</button>}
        <button className="icon-btn" onClick={stop} aria-label="Quitter le parcours"><Glyph name="close" size={16}/></button>
      </nav> : <button className="here" onClick={() => setMap(true)}><Glyph name="pin" size={16} />{places[room].name}</button>}
      {caption && <button className="caption is-shown" onClick={() => select(caption.id)}>
        {caption.artist && <span className="caption__artist">{caption.artist}</span>}
        <span className="caption__title">{caption.title}</span><span className="caption__cta">Découvrir</span>
      </button>}
      {hint && !caption && !route && <p className="hint is-shown">
        {isTouch ? 'Glissez pour regarder · Touchez le sol pour avancer' : 'Glissez pour regarder · Cliquez au sol ou utilisez les flèches pour marcher'}
      </p>}
      {toast && <p className="toast is-shown" role="status"><em>{toast}</em> ajouté au panier</p>}
      {isTouch && <>
        <Joystick target={joystick} side="left" label="Manette de déplacement" />
        <Joystick target={lookStick} side="right" label="Manette du regard" />
      </>}
    </div>}
    {map && <Plan go={id => go(id)} tour={i => go(routes[i].stops[0], i)} instant={instant || reduced} setInstant={setInstant} />}
  </>
}

/** Manette tactile (déplacement à gauche, regard à droite), multi-touch. */
function Joystick({ target, side, label }: { target: { x: number; y: number }; side: 'left' | 'right'; label: string }) {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = base.current!
    let id = -1
    const set = (x: number, y: number) => {
      target.x = x
      target.y = y
      controller.invalidate()
      if (knob.current) knob.current.style.transform = `translate(${x * 30}px, ${y * 30}px)`
    }
    const update = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
      let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
      const m = Math.hypot(x, y)
      if (m > 1) {
        x /= m
        y /= m
      }
      set(x, y)
    }
    const down = (e: PointerEvent) => {
      id = e.pointerId
      el.setPointerCapture(id)
      useGallery.getState().dismissHint()
      update(e)
    }
    const move = (e: PointerEvent) => e.pointerId === id && update(e)
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      set(0, 0)
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('lostpointercapture', up)
    return () => {
      set(0, 0)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('lostpointercapture', up)
    }
  }, [target])
  return (
    <div className={`joystick joystick--${side}`} ref={base} aria-label={label}>
      <span ref={knob} />
    </div>
  )
}
