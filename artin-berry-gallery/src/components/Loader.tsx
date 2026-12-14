import { useGallery } from '../store'
import { custom, places, startRoom, type Entry } from '../visit'
import { Glyph } from './Glyph'
import { RoomView } from './RoomView'

/** Un seul écran, du clic à la première image de WebGL. Aucun délai minimum. */
export function Loader({ entry }: { entry: Entry }) {
  const place = startRoom(entry)
  return (
    <div className={'loader' + (custom ? ' cover--private' : '')}>
      <RoomView place={place} />
      <div role="status">
        <p>Ouverture de la visite 3D</p>
        <strong>{places[place].name}</strong>
        <div className="loader__bar" />
      </div>
      <button onClick={useGallery.getState().goHome}><Glyph name="left" size={17} /> Retour au catalogue</button>
    </div>
  )
}
