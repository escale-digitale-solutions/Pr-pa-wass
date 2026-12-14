import { type Camera, Frustum, Matrix4, Quaternion, Vector3 } from 'three'

const frustum = new Frustum()
const position = new Vector3()
const rotation = new Quaternion()
const projection = new Matrix4()
const clip = new Matrix4()

/**
 * Caméra indépendante de Player. Réutiliser les six plans du champ de vision
 * pour la cour, les oliviers et les aperçus, y compris au chargement à l'arrêt.
 * À consulter dans useFrame après le déplacement de Player (priorité −1).
 */
export function viewFrustum(camera: Camera): Frustum {
  if (camera.parent || !position.equals(camera.position) || !rotation.equals(camera.quaternion)
      || !projection.equals(camera.projectionMatrix)) {
    position.copy(camera.position)
    rotation.copy(camera.quaternion)
    projection.copy(camera.projectionMatrix)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(projection, camera.matrixWorldInverse))
  }
  return frustum
}
