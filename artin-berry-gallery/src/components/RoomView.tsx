import { ARTWORKS, asset } from '../data/artworks'
import { custom, places, roomWorks, type Place } from '../visit'

export const view = (place: string) => asset('visite/' + place + '.webp')

/** Même cadrage pour la couverture et le passage à la 3D. */
export function RoomView({ place, onLoad, onError }: { place: Place; onLoad?: (image: HTMLImageElement) => void; onError?: () => void }) {
  const work = custom ? roomWorks(place)[0] ?? ARTWORKS[0] : null
  return <picture>
    {!work && place === 'rot' && <source media="(max-width: 700px) and (orientation: portrait), (max-width: 519px)" srcSet={view('rot-mobile')} />}
    <img className="cover__view" data-place={work ? undefined : place} fetchPriority="high" onLoad={e => onLoad?.(e.currentTarget)} onError={onError}
      src={work ? asset(work.imagePreview ?? work.image) : view(place)}
      alt={work?.title ?? 'Vue 3D · ' + places[place].name} />
  </picture>
}
