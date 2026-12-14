import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { ARTWORKS, POSES, byId } from '../data/artworks'
import { joystick, lookStick, useGallery } from '../store'
import { controller, type Viewpoint } from './controller'
import { advance, directionAhead, roundCorners } from './cameraPath'
import { MotionBudget } from './MotionBudget'
import { useHeadset } from './Headset'
import { EYE, TABLET } from './layout'
import { type P2, PLAYER_R, clearLine, findPath, pathLength, resolve } from './nav'

interface Travel {
  pts: P2[]
  yaw?: number
  pitch?: number
  speed: number
  cur: number
  remaining: number
  faceTravel: boolean
  onDone?: () => void
}

const { damp, clamp, degToRad } = THREE.MathUtils
const near = (a: number, ref: number) => a + Math.round((ref - a) / (Math.PI * 2)) * Math.PI * 2
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const keys = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/
const debug = new URLSearchParams(location.search).has('debug')

/** Cadre l'ensemble œuvre + cartel dans l'espace réellement laissé par la fiche. */
function frameArtwork(id: string, camera: THREE.PerspectiveCamera) {
  const a = byId(id)
  if (!a) return
  const p = POSES[id]
  const panel = document.querySelector<HTMLElement>('.panel')
  const width = window.innerWidth
  const height = window.innerHeight
  const sidePanel = width >= 860
  const cutX = sidePanel ? (panel?.offsetWidth || Math.min(500, width * 0.4)) : 0
  const cutY = sidePanel ? 0 : (panel?.offsetHeight || height * 0.5)
  const tan = Math.tan(degToRad(camera.fov / 2))
  const extra = TABLET.gap + TABLET.w
  const dV = (a.display.height + 0.1) / (2 * tan * 0.8 * (1 - cutY / height))
  const dH = (a.display.width + extra + 0.1) / (2 * tan * camera.aspect * 0.85 * (1 - cutX / width))
  const d = clamp(Math.max(dV, dH), 1.9, 7)
  const goal = {
    x: p.x + p.nz * extra / 2 + p.nx * d,
    z: p.z - p.nx * extra / 2 + p.nz * d,
  }
  resolve(goal, PLAYER_R + 0.02)
  return {
    ...goal,
    yaw: Math.atan2(p.nx, p.nz),
    pitch: Math.atan2(p.y - EYE, d),
    offX: cutX / 2, offY: cutY / 2,
  }
}

function nearbyArtwork(x: number, z: number, yaw: number) {
  let best: string | null = null
  let bestScore = 0
  const fx = -Math.sin(yaw)
  const fz = -Math.cos(yaw)
  for (const a of ARTWORKS) {
    const p = POSES[a.id]
    const dx = p.x - x
    const dz = p.z - z
    const d = Math.hypot(dx, dz)
    if (d > 5.2 || d < 0.2 || -(dx * p.nx + dz * p.nz) < 0.5) continue
    const dot = (dx * fx + dz * fz) / d
    const score = dot - d * 0.03
    // Un mur ou un angle de salle peut cacher une œuvre pourtant très proche.
    if (dot >= 0.8 && score > bestScore && clearLine({ x, z }, {
      x: p.x + p.nx * (PLAYER_R + 0.05), z: p.z + p.nz * (PLAYER_R + 0.05),
    })) {
      bestScore = score
      best = a.id
    }
  }
  return best
}

export function Player({ start, onScale }: { start: Required<Viewpoint>; onScale: (scale: number) => void }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const immersive = useHeadset((s) => s.status === 'opening' || s.status === 'active')
  const invalidate = useThree((s) => s.invalidate)
  const s = useRef({
    ...start,
    yawT: start.yaw, pitchT: start.pitch,
    vx: 0, vz: 0, wheel: 0,
    keys: new Set<string>(),
    pointerId: -1, lastX: 0, lastY: 0,
    travel: null as Travel | null,
    offX: 0, offY: 0, offXT: 0, offYT: 0,
    lookRate: 16,
    nearTimer: 0, mapTimer: 0,
    fade: 0,
    budget: new MotionBudget(),
  }).current

  useLayoutEffect(() => {
    if (immersive) return
    const aspect = size.width / size.height
    camera.aspect = aspect
    camera.fov = aspect < 0.8 ? 76 : aspect < 1.2 ? 68 : 62
    camera.updateProjectionMatrix()
    const id = useGallery.getState().selectedId
    if (id) {
      const target = frameArtwork(id, camera)
      if (target) {
        window.clearTimeout(s.fade)
        s.travel = null
        s.x = target.x
        s.z = target.z
        s.yaw = s.yawT = target.yaw
        s.pitch = s.pitchT = target.pitch
        s.offX = s.offXT = target.offX
        s.offY = s.offYT = target.offY
        useGallery.getState().setVeil(false)
      }
    }
    invalidate()
  }, [camera, size, s, invalidate, immersive])

  useEffect(() => {
    const el = gl.domElement
    const locked = () => {
      const st = useGallery.getState()
      return gl.xr.isPresenting || st.phase !== 'visiting' || !!st.selectedId || st.mapOpen || st.menuOpen || st.helpOpen || st.cartOpen
    }
    const stopInput = () => {
      s.keys.clear()
      s.pointerId = -1
      s.vx = s.vz = s.wheel = 0
      joystick.x = joystick.y = lookStick.x = lookStick.y = 0
      el.style.cursor = ''
    }
    const cancel = () => {
      window.clearTimeout(s.fade)
      if (useGallery.getState().veil) useGallery.getState().setVeil(false)
      s.travel = null
      s.yawT = s.yaw
      s.pitchT = s.pitch
      invalidate()
    }
    const pose = (point: Viewpoint) => {
      s.x = point.x
      s.z = point.z
      s.yaw = s.yawT = point.yaw
      s.pitch = s.pitchT = point.pitch ?? 0
      s.offX = s.offXT
      s.offY = s.offYT
      invalidate()
    }
    const travel = (path: P2[], view?: Viewpoint, onDone?: () => void) => {
      const pts = roundCorners(s, path)
      const remaining = pathLength(s, pts)
      s.travel = {
        pts, speed: clamp(remaining * 0.95, 2.4, 6.5), cur: 0, remaining,
        faceTravel: path.length > 1, yaw: view?.yaw, pitch: view?.pitch, onDone,
      }
      s.vx = s.vz = s.wheel = 0
      s.lookRate = 4.2
      invalidate()
    }

    controller.invalidate = () => invalidate()
    controller.cancel = cancel
    controller.walkTo = (x, z) => {
      if (locked()) return
      const path = findPath(s, { x, z })
      if (path) travel(path)
    }
    controller.goTo = (target, onDone, instant) => {
      if (locked()) return false
      const path = findPath(s, target)
      if (!path) return false
      cancel()
      stopInput()
      if (instant || reducedMotion()) {
        pose({ ...target, ...path[path.length - 1] })
        onDone?.()
      } else {
        travel(path, { ...target, pitch: target.pitch ?? 0 }, onDone)
      }
      return true
    }
    controller.publish({ ...start })
    if (debug) {
      gl.info.autoReset = false
      ;(window as unknown as Record<string, unknown>).__ab = {
        pose: (x: number, z: number, yaw = 0, pitch = 0) => {
          stopInput()
          cancel()
          pose({ x, z, yaw, pitch })
        },
        state: s,
        goTo: controller.goTo,
        stats: () => ({
          frames: s.budget.frames, fps: s.budget.fps,
          calls: gl.info.render.calls, triangles: gl.info.render.triangles,
          textures: gl.info.memory.textures, geometries: gl.info.memory.geometries,
          width: el.width, height: el.height, dpr: gl.getPixelRatio(),
        }),
        screen: (x: number, y: number, z: number) => {
          const v = new THREE.Vector3(x, y, z).project(camera)
          return [((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight]
        },
      }
    }

    const unsub = useGallery.subscribe((st, prev) => {
      // La disparition de l’aide au premier geste ne modifie que le HTML.
      if (st.hintShown !== prev.hintShown) return
      if (st.selectedId !== prev.selectedId || st.phase !== prev.phase) {
        cancel()
        stopInput()
        const target = st.selectedId && frameArtwork(st.selectedId, camera)
        if (target) {
          s.offXT = target.offX
          s.offYT = target.offY
          const path = findPath(s, target)
          if (reducedMotion()) pose(target)
          else if (path && pathLength(s, path) <= 17) travel(path, target)
          else {
            // Si la fiche change durant le fondu, cancel() annule aussi le saut différé.
            st.setVeil(true)
            s.fade = window.setTimeout(() => {
              pose(target)
              useGallery.getState().setVeil(false)
            }, 430)
          }
        } else {
          s.offXT = s.offYT = 0
          if (reducedMotion()) s.offX = s.offY = 0
          s.pitchT = clamp(s.pitchT, -0.2, 0.2)
          s.lookRate = 6
        }
      }
      if ((st.mapOpen && !prev.mapOpen) || (st.menuOpen && !prev.menuOpen)
        || (st.cartOpen && !prev.cartOpen) || (st.helpOpen && !prev.helpOpen)
        || (st.lightbox && !prev.lightbox)) stopInput()
      invalidate()
    })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const st = useGallery.getState()
      if (e.code === 'Escape') {
        if (st.lightbox) st.setLightbox(false)
        else if (st.cartOpen) st.setCart(false)
        else if (st.mapOpen) st.setMap(false)
        else if (st.menuOpen) st.setMenu(false)
        else if (st.helpOpen) st.setHelp(false)
        else if (st.selectedId) st.select(null)
        else cancel()
        return
      }
      if (locked() || (e.target instanceof HTMLElement && e.target.matches('input, textarea, select, [contenteditable=true]'))) return
      if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') && st.nearId) {
        if (e.target instanceof HTMLElement && e.target.matches('button, a')) return
        e.preventDefault()
        st.select(st.nearId)
        return
      }
      if (!keys.test(e.code)) return
      if (e.code.startsWith('Arrow')) e.preventDefault()
      if (s.travel && !e.code.startsWith('Shift')) cancel()
      s.keys.add(e.code)
      if (!st.hintShown) st.dismissHint()
      invalidate()
    }
    const onKeyUp = (e: KeyboardEvent) => { if (s.keys.delete(e.code)) invalidate() }
    const onDown = (e: PointerEvent) => {
      if (locked() || s.pointerId !== -1 || e.button !== 0) return
      s.pointerId = e.pointerId
      s.lastX = e.clientX
      s.lastY = e.clientY
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== s.pointerId || locked()) return
      const dx = e.clientX - s.lastX
      const dy = e.clientY - s.lastY
      s.lastX = e.clientX
      s.lastY = e.clientY
      if (s.travel && Math.abs(dx) + Math.abs(dy) > 1) cancel()
      const k = (e.pointerType === 'touch' ? 0.0046 : 0.0031) * (camera.fov / 58)
      s.yawT -= dx * k
      s.pitchT = clamp(s.pitchT - dy * k, -1.05, 1.05)
      s.lookRate = 16
      if (Math.abs(dx) + Math.abs(dy) > 2) {
        el.style.cursor = 'grabbing'
        const st = useGallery.getState()
        if (!st.hintShown) st.dismissHint()
      }
      invalidate()
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== s.pointerId) return
      s.pointerId = -1
      if (el.style.cursor === 'grabbing') el.style.cursor = ''
    }
    const onWheel = (e: WheelEvent) => {
      if (locked()) return
      if (s.travel) cancel()
      s.wheel = clamp(s.wheel - e.deltaY * 0.004, -3.2, 3.2)
      invalidate()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', stopInput)
    gl.xr.addEventListener('sessionstart', stopInput)
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { passive: true })
    invalidate()
    return () => {
      unsub()
      stopInput()
      window.clearTimeout(s.fade)
      controller.walkTo = controller.cancel = controller.invalidate = () => {}
      controller.goTo = () => false
      if (debug) {
        gl.info.autoReset = true
        delete (window as unknown as Record<string, unknown>).__ab
      }
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', stopInput)
      gl.xr.removeEventListener('sessionstart', stopInput)
      el.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      el.removeEventListener('wheel', onWheel)
    }
  }, [camera, gl, s, invalidate, start])

  useFrame((state, delta) => {
    if (debug) gl.info.reset()
    // Three prend le contrôle de la caméra en VR, la pose à l'écran reste intacte.
    if (gl.xr.isPresenting) {
      // Mise à jour avant le masquage des œuvres hors de la salle visitée.
      const xrCamera = gl.xr.getCamera()
      camera.position.copy(xrCamera.position)
      camera.quaternion.copy(xrCamera.quaternion)
      s.nearTimer -= delta
      if (s.nearTimer <= 0) {
        s.nearTimer = 0.2
        useGallery.getState().setNear(nearbyArtwork(camera.position.x, camera.position.z, camera.rotation.y))
      }
      return
    }
    if (immersive) return
    // Une reprise après une pause ne doit pas produire un saut du visiteur.
    const dt = Math.min(delta, 0.08)
    const st = useGallery.getState()
    const paused = st.mapOpen || st.menuOpen || st.helpOpen || st.cartOpen || st.lightbox
    const locked = st.phase !== 'visiting' || !!st.selectedId || paused
    let moving = false
    const stick = Math.abs(joystick.x) + Math.abs(joystick.y) > 0.04
    const turning = Math.abs(lookStick.x) + Math.abs(lookStick.y) > 0.05
    if (s.travel && !locked && (stick || turning)) controller.cancel()

    const tr = s.travel
    if (tr && !paused) {
      const desired = Math.min(tr.speed, 0.22 + tr.remaining * 1.94)
      tr.cur = damp(tr.cur, desired, desired > tr.cur ? 3.2 : 9, dt)
      const step = Math.min(tr.remaining, tr.cur * dt)
      // Le regard précède les pas puis se pose sur la destination.
      if (tr.yaw !== undefined && (!tr.faceTravel || tr.remaining < 2.3)) {
        s.yawT = near(tr.yaw, s.yawT)
        s.pitchT = tr.pitch ?? 0
        s.lookRate = 4.2
      } else if (tr.faceTravel && tr.remaining > 0.3) {
        s.yawT = near(directionAhead(s, tr.pts, 1 + tr.cur * 0.16), s.yawT)
        s.pitchT = 0
        s.lookRate = 3.5
      }
      tr.remaining -= step
      advance(s, tr.pts, tr.remaining < 0.0001 ? Infinity : step)
      if (!tr.pts.length) s.travel = null
    } else if (!locked) {
      const k = s.keys
      let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)
      let r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0)
      if (stick) {
        f -= joystick.y
        r += joystick.x
      }
      const turn = (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0)
      if (turn) {
        s.yawT += turn * 1.45 * dt
        s.lookRate = 10
      }
      // manette du regard : utilisable en même temps que la manette de déplacement
      if (turning) {
        const ease = (v: number) => Math.sign(v) * v * v
        s.yawT -= ease(lookStick.x) * 2.1 * dt
        s.pitchT = clamp(s.pitchT - ease(lookStick.y) * 1.3 * dt, -1.05, 1.05)
        s.lookRate = 12
      }
      moving = !!(f || r || turn || turning)
      const mag = Math.hypot(f, r)
      if (mag > 1) {
        f /= mag
        r /= mag
      }
      const speed = k.has('ShiftLeft') || k.has('ShiftRight') ? 4.4 : 2.5
      const sin = Math.sin(s.yaw)
      const cos = Math.cos(s.yaw)
      const fwd = f * speed + s.wheel
      const tvx = -sin * fwd + cos * r * speed
      const tvz = -cos * fwd - sin * r * speed
      s.vx = damp(s.vx, tvx, 9, dt)
      s.vz = damp(s.vz, tvz, 9, dt)
      s.wheel = damp(s.wheel, 0, 4.5, dt)
      if (Math.abs(s.vx) + Math.abs(s.vz) > 1e-4) {
        const p = { x: s.x + s.vx * dt, z: s.z + s.vz * dt }
        resolve(p)
        s.x = p.x
        s.z = p.z
      }
    } else {
      s.vx = s.vz = s.wheel = 0
    }

    s.yaw = damp(s.yaw, s.yawT, s.lookRate, dt)
    s.pitch = damp(s.pitch, s.pitchT, Math.min(s.lookRate, 12), dt)
    camera.position.set(s.x, EYE, s.z)
    camera.rotation.set(s.pitch, s.yaw, 0, 'YXZ')

    // recentrage de l'image dans la zone laissée libre par la fiche
    s.offX = damp(s.offX, s.offXT, 6, dt)
    s.offY = damp(s.offY, s.offYT, 6, dt)
    if (Math.abs(s.offX) > 0.5 || Math.abs(s.offY) > 0.5) {
      const W = state.size.width
      const H = state.size.height
      camera.setViewOffset(W, H, s.offX, s.offY, W, H)
    } else if (camera.view?.enabled) {
      camera.clearViewOffset()
    }

    moving ||= !!(s.travel && !paused)
      || Math.abs(s.vx) + Math.abs(s.vz) + Math.abs(s.wheel) > 0.001
      || Math.abs(s.yawT - s.yaw) + Math.abs(s.pitchT - s.pitch) > 0.00015
      || Math.abs(s.offX - s.offXT) + Math.abs(s.offY - s.offYT) > 0.12

    // La carte suit le mouvement à 15 Hz sans déclencher un rendu React par image.
    s.mapTimer -= dt
    if (s.mapTimer <= 0 || !moving) {
      s.mapTimer = 1 / 15
      const p = controller.pose
      if (s.x !== p.x || s.z !== p.z || s.yaw !== p.yaw || s.pitch !== p.pitch)
        controller.publish({ x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch })
    }
    s.nearTimer -= dt
    if (s.nearTimer <= 0 || !moving) {
      s.nearTimer = 0.15
      const near = locked ? null : nearbyArtwork(s.x, s.z, s.yaw)
      // La légende reste accessible à distance. Sur tactile, garder l’aperçu
      // tant que sa définition suffit pour la taille à l'écran.
      let detailed = true
      if (near && st.isTouch) {
        const p = POSES[near]
        const d = Math.hypot(s.x - p.x, s.z - p.z)
        const height = byId(near)!.display.height
        const pixels = height * gl.domElement.height / (2 * Math.tan(degToRad(camera.fov / 2)) * d)
        // Hystérésis pour éviter de recharger l’image à chaque petit pas.
        detailed = pixels > (st.detailId === near ? 305 : 380)
      }
      st.setNear(near, detailed)
    }
    s.budget.sample(delta, moving, onScale)
    if (moving) invalidate()
    if (tr && !s.travel) tr.onDone?.()
  }, -1)

  return null
}
