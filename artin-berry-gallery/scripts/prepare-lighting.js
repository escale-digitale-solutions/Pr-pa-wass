/**
 * Depuis la console du serveur de développement Vite, exécuter
 *   await import('/scripts/prepare-lighting.js')
 * puis compresser sans perte depuis la racine du projet avec ImageMagick
 *   convert lighting.png -strip -alpha off -define png:compression-level=9 -define png:exclude-chunk=all src/scene/lighting.png
 * Régénérer après modification de la lumière ou du format CubeUV de Three.
 */
import * as THREE from 'three'

const renderer = new THREE.WebGLRenderer()
const scene = new THREE.Scene()
scene.background = new THREE.Color('#d4d2ce')
function panel(x, y, z, width, height, color, intensity) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  )
  mesh.position.set(x, y, z)
  mesh.lookAt(0, 0, 0)
  scene.add(mesh)
}
panel(0, 14, 0, 18, 30, '#ffffff', 2.2)
panel(0, 4, 24, 16, 7, '#fff4e4', 2.4)
panel(0, -14, 0, 60, 60, '#f4f0e8', 0.8)

const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType })
new THREE.CubeCamera(0.1, 1000, cube).update(renderer, scene)
const pmrem = new THREE.PMREMGenerator(renderer)
const target = pmrem.fromCubemap(cube.texture)
const { width, height } = target
const pixels = new Uint16Array(width * height * 4)
renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
const canvas = document.createElement('canvas')
canvas.width = width
canvas.height = height
const context = canvas.getContext('2d')
const image = context.createImageData(width, height)
for (let i = 0; i < pixels.length; i++) {
  // Valeurs linéaires limitées à 2,4, remises à l’échelle dans Lighting.
  image.data[i] = i % 4 === 3 ? 255 : THREE.DataUtils.fromHalfFloat(pixels[i]) * (255 / 2.4)
}
context.putImageData(image, 0, 0)
const link = document.createElement('a')
link.href = canvas.toDataURL()
link.download = 'lighting.png'
link.click()

target.dispose()
pmrem.dispose()
cube.dispose()
renderer.dispose()
renderer.forceContextLoss()
