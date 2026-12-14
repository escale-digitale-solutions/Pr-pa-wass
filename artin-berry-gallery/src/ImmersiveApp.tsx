import { Help } from './components/Help'
import { Hud } from './components/Hud'
import { Menu } from './components/Menu'
import { Experience } from './scene/Experience'
import { useGallery } from './store'
import type { Entry } from './visit'

export default function ImmersiveApp({ entry }: { entry: Entry }) {
  const veil = useGallery(s => s.veil)
  const ready = useGallery(s => s.ready)
  return (
    <div className="app">
      <Experience entry={entry} />
      <div className={'veil' + (veil ? ' is-on' : '')} aria-hidden />
      {ready && <Hud entry={entry} />}
      <Menu />
      <Help />
    </div>
  )
}
