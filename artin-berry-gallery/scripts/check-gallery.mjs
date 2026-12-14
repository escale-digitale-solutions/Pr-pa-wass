import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'

// Vite interprète les mêmes modules TypeScript que l’application, sans lancer WebGL.
globalThis.location = { search: '' }
globalThis.window = { location, matchMedia: () => ({ matches: true }) }
globalThis.document = { hidden: false }
const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } })
try {
  const { places, routes, roomWorks, roomView, startRoom } = await vite.ssrLoadModule('/src/visit.ts')
  const { ARTWORKS, POSES } = await vite.ssrLoadModule('/src/data/artworks.ts')
  const { clearLine, findPath, pathLength } = await vite.ssrLoadModule('/src/scene/nav.ts')
  const { advance, directionAhead, roundCorners } = await vite.ssrLoadModule('/src/scene/cameraPath.ts')
  const { hiddenByWall } = await vite.ssrLoadModule('/src/scene/visibility.ts')
  const { MotionBudget } = await vite.ssrLoadModule('/src/scene/MotionBudget.ts')

  assert.equal(startRoom({}), 'rot')
  routes.forEach(({ stops }, tour) => assert.equal(startRoom({ tour }), stops[0]))
  for (const id of ['index', 'rot-mobile']) assert.ok(existsSync('public/visite/' + id + '.webp'))
  const { MATERIAL_TEXTURES, LOGO_TEXTURES } = await vite.ssrLoadModule('/src/scene/assets.ts')
  assert.ok(MATERIAL_TEXTURES.includes('./textures/oak-mobile.webp'))
  for (const path of [...MATERIAL_TEXTURES, ...LOGO_TEXTURES, './textures/oak_diff.jpg']) {
    assert.ok(existsSync('public/' + path), path)
  }
  assert.equal(ARTWORKS.length, 20)
  assert.equal(new Set(ARTWORKS.map(a => a.id)).size, ARTWORKS.length)
  for (const id of Object.keys(places)) {
    assert.equal(startRoom({ place: id }), id)
    assert.equal(roomWorks(id).length, ['rot', 'hall'].includes(id) ? 0 : 4, id)
    assert.ok(existsSync('public/visite/' + id + '.webp'), id)
  }
  for (const { stops } of routes) for (const id of stops) assert.ok(places[id], id)
  for (const a of ARTWORKS) {
    assert.equal(startRoom({ art: a.id }), a.placement.wall.split('-')[0])
    for (const file of [a.image, a.imagePreview, a.imageFull].filter(Boolean))
      assert.ok(existsSync('public/' + file), file)
    const p = POSES[a.id]
    const point = { x: p.x + p.nx * 1.65, z: p.z + p.nz * 1.65 }
    const face = { x0: p.x, x1: p.x, z0: p.z, z1: p.z }
    assert.ok(!hiddenByWall(point.x, point.z, face), a.id)
    assert.ok(findPath(places.rot.view, point), a.id)
  }
  let trips = 0
  for (const id of Object.keys(places)) assert.equal(roomView(id, 1.6), places[id].view)
  for (const [id, art] of Object.entries({
    terra: 'klee-senecio', nuit: 'van-gogh-printemps', ocre: 'matisse-paysage-marocain',
  })) {
    for (const aspect of [0.38, 390/844, 0.75]) {
      const v = roomView(id, aspect)
      const p = POSES[art]
      const dx = p.x - v.x, dz = p.z - v.z
      const depth = -dx * Math.sin(v.yaw) - dz * Math.cos(v.yaw)
      const center = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)
      const width = ARTWORKS.find(a => a.id === art).display.width
      const halfView = depth * Math.tan(38 * Math.PI / 180) * aspect
      assert.ok(center - width / 2 > -halfView && center + width / 2 + .6 < halfView, art)
    }
  }
  // Inclure les deux orientations et les changements de format entre deux étapes.
  const views = Object.keys(places).map(id => roomView(id, 1.6))
  for (const ratio of [.38, 390/844]) for (const id of Object.keys(places)) {
    const view = roomView(id, ratio)
    if (!views.some(v => v.x === view.x && v.z === view.z)) views.push(view)
  }
  for (const start of views) {
    for (const end of views) {
      const path = findPath(start, end)
      assert.ok(path)
      const curve = roundCorners(start, path)
      const length = pathLength(start, curve)
      for (let i = 0; i < curve.length; i++) assert.ok(clearLine(i ? curve[i-1] : start, curve[i]))
      for (const fps of [12, 30, 60, 120]) {
        const points = curve.slice()
        const camera = { ...start }
        let remaining = length
        while (points.length) {
          const step = Math.min(4 / fps, remaining)
          const prev = { ...camera }
          assert.ok(Number.isFinite(directionAhead(camera, points, 1.4)))
          remaining -= step
          advance(camera, points, remaining < .0001 ? Infinity : step)
          assert.ok(Math.hypot(camera.x - prev.x, camera.z - prev.z) < step + .001)
        }
        assert.ok(Math.hypot(camera.x - end.x, camera.z - end.z) < .001)
        trips++
      }
    }
  }

  const { useGallery } = await vite.ssrLoadModule('/src/store.ts')
  useGallery.getState().enter()
  useGallery.getState().setReady()
  const budget = new MotionBudget()
  const scales = []
  const measure = (frames, dt, moving) => {
    for (let i = 0; i < frames; i++) budget.sample(dt, moving, value => scales.push(value))
  }
  measure(20, .3, false)
  assert.deepEqual(scales, [])
  measure(41, 1 / 20, true)
  assert.deepEqual(scales, [.8])
  measure(400, 1 / 60, true)
  assert.deepEqual(scales, [.8, 1])
  console.log(ARTWORKS.length, 'œuvres vérifiées,', trips, 'trajets simulés, résolution adaptative vérifiée.')
} finally {
  await vite.close()
}
