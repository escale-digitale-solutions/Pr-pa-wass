/** Passerelle sans dépendance WebGL, aussi utilisable depuis le plan de visite. */
export interface Viewpoint {
  x: number
  z: number
  yaw: number
  pitch?: number
}

export const START = { x: -0.9, z: 4.8, yaw: -0.16, pitch: 0.16 }
type Listener = (pose: Viewpoint) => void
const listeners = new Set<Listener>()

export const controller = {
  pose: { ...START } as Viewpoint,
  subscribe(listener: Listener) {
    listeners.add(listener)
    listener(controller.pose)
    return () => { listeners.delete(listener) }
  },
  publish(point: Viewpoint) {
    controller.pose = point
    listeners.forEach((listener) => listener(point))
  },
  // Renseignées uniquement lorsque le moteur 3D est monté.
  goTo: (_point: Viewpoint, _onDone?: () => void, _instant?: boolean): boolean => false,
  walkTo: (_x: number, _z: number) => {},
  cancel: () => {},
  invalidate: () => {},
}
