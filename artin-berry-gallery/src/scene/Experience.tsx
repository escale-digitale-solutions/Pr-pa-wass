import { Canvas, events, useFrame, useLoader } from '@react-three/fiber'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useGallery, type Quality } from '../store'
import { Architecture } from './Architecture'
import { Artworks } from './Artworks'
import { Furniture } from './Furniture'
import { Lighting } from './Lighting'
import { useMaterials } from './materials'
import { Player } from './Player'
import { Headset, useHeadset } from './Headset'
import { TextureLoader } from 'three'
import { MATERIAL_TEXTURES } from './assets'
import { roomView, startRoom, type Entry } from '../visit'
import { EYE } from './layout'

const Effects = lazy(() => import('./Effects'))
useLoader.preload(TextureLoader, MATERIAL_TEXTURES)

// Les déplacements du doigt pilotent directement le regard via Player.
// Inutile de lancer un rayon sur tous les tableaux pour un survol tactile.
const sceneEvents: typeof events = (store) => {
  const manager = events(store)
  if (manager.handlers) {
    const hover = manager.handlers.onPointerMove
    manager.handlers.onPointerMove = event => {
      if ((event as PointerEvent).pointerType !== 'touch') hover(event)
    }
  }
  return manager
}

// Le contenu « fallback » du canvas est monté même si WebGL fonctionne.
// Écouter les erreurs dès la création, avant de charger les composants 3D.
function guardWebGL(canvas: HTMLCanvasElement | null) {
  if (!canvas) return
  let failed = false
  const fail = (event: Event) => {
    event.preventDefault()
    if (failed) return
    failed = true
    queueMicrotask(() => {
      if (canvas.isConnected) window.dispatchEvent(new Event('gallery-render-failed'))
    })
  }
  canvas.addEventListener('webglcontextcreationerror', fail)
  canvas.addEventListener('webglcontextlost', fail)
  return () => {
    canvas.removeEventListener('webglcontextcreationerror', fail)
    canvas.removeEventListener('webglcontextlost', fail)
  }
}

/** La scène est prête après sa première image réelle, même si les shaders sont longs à compiler. */
function Ready() {
  const pending = useRef<number | null>(null)
  useFrame(() => {
    if (pending.current !== null || useGallery.getState().ready) return
    pending.current = requestAnimationFrame(() => useGallery.getState().setReady())
  })
  useEffect(() => () => {
    if (pending.current !== null) cancelAnimationFrame(pending.current)
    pending.current = null
  }, [])
  return null
}

function Scene() {
  const mats = useMaterials()
  return (
    <>
      <Lighting />
      <Architecture mats={mats} />
      <Furniture mats={mats} />
      <Artworks mats={mats} />
      <Ready />
    </>
  )
}

/** Coût borné aussi sur une tablette haute définition ou un écran externe 4K. */
function pixelRatio(touch: boolean, quality: Quality, scale: number) {
  const budget = touch ? 760_000 : quality === 'low' ? 1_450_000 : 2_500_000
  const area = Math.max(1, window.innerWidth * window.innerHeight)
  const cap = touch || quality === 'low' ? 1 : 1.5
  return Math.min(window.devicePixelRatio || 1, cap, Math.sqrt(budget / area)) * scale
}

export function Experience({ entry = {} }: { entry?: Entry }) {
  const [start] = useState(() => roomView(startRoom(entry)))
  const quality = useGallery((s) => s.quality)
  const isTouch = useGallery((s) => s.isTouch)
  const ready = useGallery((s) => s.ready)
  const immersive = useHeadset((s) => s.status === 'opening' || s.status === 'active')
  const [visible, setVisible] = useState(!document.hidden)
  const [scale, setScale] = useState(1)
  const [dpr, setDpr] = useState(() => pixelRatio(isTouch, quality, scale))
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  useEffect(() => {
    const resize = () => setDpr(pixelRatio(isTouch, quality, scale))
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [quality, isTouch, scale])
  return (
    <Canvas
      ref={guardWebGL}
      events={sceneEvents}
      className="gallery-canvas"
      flat
      fallback={<p>La visite 3D est indisponible. Utilisez le bouton Retour au catalogue.</p>}
      // Fiber suit les images de la session XR en mode demand, même si le document est masqué.
      frameloop={visible || immersive ? 'demand' : 'never'}
      dpr={dpr}
      gl={{ antialias: !isTouch, powerPreference: isTouch ? 'low-power' : 'default', stencil: false }}
      camera={{ fov: 62, near: 0.08, far: 100, position: [start.x, EYE, start.z] }}
    >
      <color attach="background" args={['#e9e6e0']} />
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
      <Player start={start} onScale={setScale} />
      {ready && <Headset />}
      {ready && !immersive && !isTouch && quality === 'high' && (
        <Suspense fallback={null}>
          <Effects />
        </Suspense>
      )}
    </Canvas>
  )
}
