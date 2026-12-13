import { useEffect } from 'react'
import { Help } from './components/Help'
import { Hud } from './components/Hud'
import { Loader } from './components/Loader'
import { Menu } from './components/Menu'
import { Experience } from './scene/Experience'
import { useGallery } from './store'
import type { Entry } from './visit'

export default function ImmersiveApp({ entry }: { entry: Entry }) {
  const veil = useGallery(s => s.veil)
  const ready = useGallery(s => s.ready)
  useEffect(() => {
    if (ready) return
    const timeout = window.setTimeout(() => {
      if (!useGallery.getState().ready) window.dispatchEvent(new Event('gallery-render-failed'))
    }, 35000)
    return () => window.clearTimeout(timeout)
  }, [ready])
  return (
    <div className="app">
      <Experience />
      <div className={'veil' + (veil ? ' is-on' : '')} aria-hidden />
      {ready && <Hud entry={entry} />}
      <Menu />
      <Help />
      <Loader />
    </div>
  )
}
