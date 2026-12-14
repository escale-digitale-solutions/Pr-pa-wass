import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { create } from 'zustand'
import { Euler, Quaternion, Vector3, type WebGLRenderer } from 'three'
import { placeIds, places, roomOf } from '../visit'
import { controller, type Viewpoint } from './controller'
import { EYE } from './layout'

interface HeadsetState {
  status: 'hidden' | 'ready' | 'opening' | 'active' | 'error'
  toggle: () => void
}

export const useHeadset = create<HeadsetState>(() => ({ status: 'hidden', toggle: () => {} }))

/**
 * Place le regard au point de visite sans imposer de roulis ou de tangage.
 * On repart du repère physique pour ne pas cumuler les pas entre les salles.
 */
function anchor(base: XRReferenceSpace, target: Viewpoint, pose?: XRViewerPose) {
  const offset = new Vector3()
  let yaw = target.yaw
  if (pose) {
    const { orientation: q, position: p } = pose.transform
    yaw -= new Euler().setFromQuaternion(new Quaternion(q.x, q.y, q.z, q.w), 'YXZ').y
    offset.set(p.x, 0, p.z)
  }
  const rotation = new Quaternion(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2))
  offset.applyQuaternion(rotation)
  const transform = new XRRigidTransform(
    { x: target.x - offset.x, y: EYE, z: target.z - offset.z }, rotation,
  )
  return base.getOffsetReferenceSpace(transform.inverse)
}

function connectHeadset(gl: WebGLRenderer, system: XRSystem) {
  const xr = gl.xr
  let alive = true
  let session: XRSession | null = null
  let base: XRReferenceSpace | null = null
  let index = 0

  const status = (status: HeadsetState['status']) => {
    if (alive) useHeadset.setState({ status })
  }
  const check = async () => {
    let supported = false
    try { supported = await system.isSessionSupported('immersive-vr') }
    catch { /* L'autorisation WebXR peut être refusée par le navigateur. */ }
    if (!session && useHeadset.getState().status !== 'opening') status(supported ? 'ready' : 'hidden')
  }
  const move = (step: number) => {
    if (!base || !session) return
    session.requestAnimationFrame((_, frame) => {
      if (!base || frame.session !== session) return
      const pose = frame.getViewerPose(base)
      if (!pose) return
      index = (index + step + placeIds.length) % placeIds.length
      xr.setReferenceSpace(anchor(base, places[placeIds[index]].view, pose))
    })
  }
  const next = () => move(1)
  const back = () => move(-1)
  const ended = () => {
    session?.removeEventListener('select', next)
    session?.removeEventListener('squeeze', back)
    session?.removeEventListener('end', ended)
    session = base = null
    status('ready')
    if (alive) void check()
  }
  const exit = () => session?.end().catch(() => {})
  const toggle = async () => {
    if (session) return exit()
    const state = useHeadset.getState()
    if (!alive || (state.status !== 'ready' && state.status !== 'error')) return
    status('opening')
    try {
      // Appel direct dans le clic, seule source d'activation de WebXR.
      const current = await system.requestSession('immersive-vr')
      if (!alive) return current.end().catch(() => {})
      session = current
      current.addEventListener('end', ended)
      xr.setFramebufferScaleFactor(0.75)
      // « local » est disponible sur tous les casques, même sans suivi du sol.
      xr.setReferenceSpaceType('local')
      await xr.setSession(current)
      if (!alive || session !== current) return
      base = xr.getReferenceSpace()
      if (!base) throw new Error('Repère WebXR indisponible')
      index = placeIds.indexOf(roomOf(controller.pose))
      xr.setReferenceSpace(anchor(base, places[placeIds[index]].view))
      move(0)
      current.addEventListener('select', next)
      current.addEventListener('squeeze', back)
      status('active')
    } catch {
      await exit()
      status('error')
    }
  }
  useHeadset.setState({ toggle })
  void check()
  system.addEventListener('devicechange', check)
  window.addEventListener('pagehide', exit)
  return () => {
    alive = false
    system.removeEventListener('devicechange', check)
    window.removeEventListener('pagehide', exit)
    void exit()
    ended()
    useHeadset.setState({ status: 'hidden', toggle: () => {} })
  }
}

export function Headset() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    if (window.isSecureContext && navigator.xr && typeof navigator.xr.isSessionSupported === 'function')
      return connectHeadset(gl, navigator.xr)
  }, [gl])
  return null
}
