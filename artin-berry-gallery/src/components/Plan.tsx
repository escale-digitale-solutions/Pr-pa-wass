import { useEffect, useRef } from 'react'
import { controller } from '../scene/controller'
import { ROOMS, ROT } from '../scene/layout'
import { useGallery } from '../store'
import { custom, places, roomWorks, routes, type Place } from '../visit'
import { Glyph } from './Glyph'

interface Props {
  go: (id: Place) => void
  tour: (index: number) => void
  instant: boolean
  setInstant: (on: boolean) => void
}

/** Le marqueur suit la caméra sans faire passer le mouvement par React. */
export function Plan({ go, tour, instant, setInstant }: Props) {
  const marker = useRef<SVGGElement>(null)
  const close = () => useGallery.getState().setMap(false)
  useEffect(() => controller.subscribe(({ x, z, yaw }) => {
    marker.current?.setAttribute('transform', 'translate(' + x + ' ' + z + ') rotate(' + -yaw * 180 / Math.PI + ')')
  }), [])
  return <div className="overlay is-open" onClick={close}>
    <section className="plan" role="dialog" aria-modal aria-label="Plan de la galerie" onClick={e => e.stopPropagation()}>
      <div className="panel__head">
        <h2>Plan de la galerie</h2>
        <button className="icon-btn" onClick={close} aria-label="Fermer le plan" autoFocus><Glyph name="close"/></button>
      </div>
      <p>Choisissez une salle pour vous y rendre.</p>
      <svg viewBox="-14.4 -14.4 28.8 26.9" className="floor-plan" aria-label="Destinations de visite">
        <path d="M-10 0H10 M0 8V-10 M-7.65 0V-7.65H7.65V0" fill="none" stroke="#99805b" strokeWidth="1.25" />
        {[...ROOMS, {id: 'rot', x0: -ROT.r, x1: ROT.r, z0: -ROT.r, z1: ROT.r}].map(r => {
          const key = r.id as Place
          const n = roomWorks(key).length
          const x = (r.x0 + r.x1) / 2
          const y = (r.z0 + r.z1) / 2
          return <g key={key} tabIndex={0} role="button" aria-label={places[key].name} onClick={() => go(key)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(key) } }}>
            <rect x={r.x0} y={r.z0} width={r.x1-r.x0} height={r.z1-r.z0} rx={key === 'rot' ? ROT.r : .14} fill={places[key].color} />
            <text x={x} y={y + (n ? -.32 : .3)}>{places[key].name}</text>
            {!!n && <text x={x} y={y + 1.15} className="plan-count">{n} {n === 1 ? 'œuvre' : 'œuvres'}</text>}
          </g>
        })}
        <g ref={marker} pointerEvents="none">
          <circle r=".61" fill="white" stroke="#392c23" strokeWidth=".08" />
          <path d="M0 -1.08 L.44 .31 0 .11 -.44 .31Z" fill="#331c16" />
        </g>
      </svg>
      <label className="plan-switch"><input type="checkbox" disabled={matchMedia("(prefers-reduced-motion: reduce)").matches} checked={instant} onChange={e => setInstant(e.target.checked)} /> Déplacement instantané</label>
      {!custom && <div className="plan-trails">
        <p className="eyebrow">Parcours guidés</p>
        {routes.map((r, i) => <button key={i} onClick={() => tour(i)}>{r.name} <Glyph name="right" size={18}/></button>)}
      </div>}
    </section>
  </div>
}
