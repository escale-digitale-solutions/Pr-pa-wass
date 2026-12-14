import { ARTWORKS, POSES } from '../data/artworks'
import { ROOMS } from '../scene/layout'
import { slotLabel, slots, type Entry } from './model'

interface Props {
  item?: Entry
  works: Entry[]
  selected: number
  choose: (index: number) => void
}

export function Placement({ item, works, selected, choose }: Props) {
  const occupied = new Set(works.filter(w => w !== item && w.active).map(w => w.slot))
  return <div className="studio-placement">
    <label>Emplacement<select value={selected} onChange={e => choose(Number(e.target.value))}>
      <option value="-1">En réserve · non exposée</option>
      {slots.map((_, i) => <option key={i} value={i} disabled={occupied.has(i)}>
        {slotLabel(i)}{occupied.has(i) ? ' · occupé' : ''}
      </option>)}
    </select></label>
    <details>
      <summary>Choisir sur le plan</summary>
      <svg viewBox="-16 -16 32 24" aria-hidden="true">
        <circle r="5.6" fill="#ece7df" />
        <text y=".4">Rotonde</text>
        {ROOMS.filter(r => r.id !== 'hall').map(r => <g key={r.id}>
          <rect x={r.x0} y={r.z0} width={r.x1-r.x0} height={r.z1-r.z0} fill={r.color} fillOpacity=".28" />
          <text x={(r.x1+r.x0)/2} y={(r.z1+r.z0)/2 + .4}>{r.name.replace('Salle ', '')}</text>
        </g>)}
        {ARTWORKS.map((a, i) => {
          const {x, z} = POSES[a.id]
          const taken = occupied.has(i)
          return <g key={a.id} onClick={() => !taken && choose(i)} transform={`translate(${x} ${z})`}
            style={{ cursor: taken ? 'not-allowed' : 'pointer' }}>
            <title>{slotLabel(i)}{taken ? ' · occupé' : ''}</title>
            <circle r="1.12" fill={i === selected ? '#6f2c37' : taken ? '#c1bbb3' : '#fffefa'} stroke="#6b5b4b" strokeWidth=".08" />
            <text y=".37" fill={i === selected ? 'white' : '#24211e'}>{i + 1}</text>
          </g>
        })}
      </svg>
      <small>Blanc · libre &nbsp; Gris · occupé &nbsp; Bordeaux · sélection</small>
    </details>
  </div>
}
