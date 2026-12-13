import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useGallery } from './store'
import { Cart } from './components/Cart'
import { Catalogue, type Selection } from './components/Catalogue'
import { Lightbox } from './components/Lightbox'
import { ArtworkPanel } from './components/ArtworkPanel'
import type { Entry } from './visit'
import './styles/gallery.css'

const ImmersiveApp = lazy(() => import('./ImmersiveApp'))
class RenderBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFailure() }
  render() { return this.state.failed ? null : this.props.children }
}

const { goHome, enter } = useGallery.getState()

export default function App({ title }: { title?: string }) {
  const [entry, setEntry] = useState<Entry>({})
  const [failure, setFailure] = useState(false)
  const visiting = useGallery(s => s.phase === 'visiting')
  const ready = useGallery(s => s.ready)
  const panel = useGallery(s => s.selectedId)
  const modal = useGallery(s => s.lightbox || s.cartOpen)
  const selection = useRef<Selection>({ top: 0, slide: 0, room: '', search: '' })
  const save = useCallback((value: Selection) => { selection.current = value }, [])
  const open = (destination: Entry) => {
    setEntry(destination)
    setFailure(false)
    enter()
  }
  const fail = () => {
    selection.current.top = 0
    goHome()
    setFailure(true)
  }
  useEffect(() => {
    window.addEventListener('gallery-render-failed', fail)
    return () => window.removeEventListener('gallery-render-failed', fail)
  }, [])
  useEffect(() => {
    if (visiting) return
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const st = useGallery.getState()
      if (st.lightbox) st.setLightbox(false)
      else if (st.cartOpen) st.setCart(false)
      else if (st.selectedId) st.select(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visiting])
  return <>
    {visiting ? <>
      <RenderBoundary onFailure={fail}>
        <Suspense fallback={<div className="notice" role="status">Ouverture de la visite 3D…</div>}>
          <ImmersiveApp entry={entry} />
        </Suspense>
      </RenderBoundary>
      {!ready && <button className="exitLoad btn btn--ghost" onClick={goHome}>Retour au catalogue</button>}
    </> : <>
      <Catalogue title={title} open={open} failure={failure} restore={selection.current} save={save} blocked={!!panel || modal} />
      {panel && <div className="paper-shade" onClick={() => useGallery.getState().select(null)} />}
    </>}
    <ArtworkPanel key={visiting ? 'scene' : 'catalogue'} enter={visiting ? undefined : open} />
    <Cart />
    <Lightbox />
  </>
}
