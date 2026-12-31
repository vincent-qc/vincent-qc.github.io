import { OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import body from '../../../environments/little_rl_worlds/assets/body.glb?url'
import { finish } from '../../../environments/lib/visualization/prepare.js'
import { campusRound } from './campusRound.js'
import { createDaylight } from './daylight/index.js'

const loaders = {
  async campus() {
    const [campus, round] = await Promise.all([import('./campus.js'), campusRound()])
    return { create: (...args) => campus.create(...args, round) }
  },
  circuit: () => import('./circuit.js'),
  ski: () => import('./ski.js'),
}

export function mount(canvas, revealAt) {
  const worlds = new Map()
  const pending = new Map()
  const compile = new Set()
  let loading = 0
  let active, frame, previous, disposed = false
  const template = new GLTFLoader().loadAsync(body).then(asset => asset.scene.getObjectByName('Dragon'))
  const requested = new Set()
  const names = Object.keys(loaders)

  function request(name) {
    if (requested.has(name)) return
    requested.add(name)
    loading++
    Promise.all([loaders[name](), template]).then(([module, dragon]) => {
      if (disposed) return
      const scene = new Scene()
      pending.set(name, { scene, steps: module.create(scene, renderer, camera, dragon) })
    }).catch(error => console.warn('Unable to load island', name, error))
      .finally(() => { loading-- })
  }
  request(canvas.dataset.world)

  const renderer = new WebGLRenderer({ canvas, premultipliedAlpha: false })
  const daylight = createDaylight(renderer)
  renderer.setClearColor(0xffffff, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
  camera.position.set(-18, 44, 66)
  // Keep the camera exclusively on the intro path. A gesture that begins
  // while the island is tiny must not cancel the spin or latch onto the zoom.
  const home = camera.position.clone()
  const homeZoom = 0.93
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const duration = 3.2
  let intro = 0
  let controls, interacting = false

  function introduce(delta) {
    if (controls) return
    intro = reducedMotion.matches ? duration : Math.min(duration, intro + delta)
    const remaining = 1 - intro / duration
    camera.position.copy(home).applyAxisAngle(camera.up, 4 * Math.PI * remaining ** 3)
    camera.zoom = homeZoom - (homeZoom - 0.12) * Math.max(0, 1 - intro / 1.65) ** 2
    camera.updateProjectionMatrix()
    camera.lookAt(0, 0, 0)
    if (intro === duration) {
      controls = new OrbitControls(camera, canvas)
      controls.maxPolarAngle = 1.39
      controls.minZoom = 0.7
      controls.maxZoom = 5
      controls.addEventListener('start', () => { interacting = true })
      controls.addEventListener('end', () => { interacting = false })
      canvas.dataset.interactive = ''
    }
  }

  function prepare(name, deadline) {
    const job = pending.get(name)
    const shadows = renderer.shadowMap.needsUpdate
    try {
      let world
      if (deadline === undefined) {
        // A click promotes the partially built island. Never restart it.
        world = finish(job.steps)
      } else {
        let step
        do {
          step = job.steps.next()
        } while (!step.done && performance.now() < deadline)
        if (!step.done) return
        world = step.value
        compile.add(world)
      }
      world.name = name
      world.time = 0
      worlds.set(name, world)
      pending.delete(name)
    } catch (error) {
      pending.delete(name)
      console.warn('Unable to prepare island', name, error)
    } finally {
      // Each island requests its own shadows when first displayed.
      renderer.shadowMap.needsUpdate = shadows
    }
  }

  // Use the text entrance to assemble one island at a time. Warm the full
  // render path on a separate frame without advancing the simulation or intro.
  function prewarm(name, start) {
    if (pending.has(name)) {
      prepare(name, start + 6)
    } else if (compile.size) {
      const selected = worlds.get(name)
      const world = compile.has(selected) ? selected : compile.values().next().value
      compile.delete(world)
      introduce(0)
      world.update(0, 0)
      daylight.render(world, camera)
    } else if (pending.size) {
      prepare(pending.keys().next().value, start + 6)
    }
  }

  function draw(now) {
    frame = requestAnimationFrame(draw)
    const start = performance.now()
    const name = canvas.dataset.world
    const delta = Math.min(0.06, (now - (previous ?? now)) / 1000)
    previous = now

    // Stagger background transfers. The requested tab always bypasses the queue.
    request(name)
    const presented = active && active === worlds.get(name)
    const waiting = !active && !reducedMotion.matches && now < revealAt
    if ((waiting || presented) && !loading && requested.size < names.length) {
      request(names.find(other => !requested.has(other)))
    }
    if (waiting) {
      // Leave a little room for the final setup step and the first visible paint.
      if (start + 100 < revealAt) prewarm(name, start)
      return
    }
    if (pending.has(name)) prepare(name)
    const first = !active
    const dt = first ? 0 : delta
    active = worlds.get(name) ?? active
    if (!active) return
    const spinning = !controls
    introduce(dt)
    active.time += dt
    active.update(dt, active.time)
    if (first) canvas.dataset.revealed = ''
    daylight.render(active, camera)

    // Reserve the intro and interaction frames entirely for the visible world.
    // Spend at most a few milliseconds between checkpoints on other frames.
    if (spinning || interacting || !presented || performance.now() - start > 6) return
    compile.delete(active)
    if (compile.size) {
      const world = compile.values().next().value
      compile.delete(world)
      renderer.compileAsync(world.scene, camera)
        .catch(error => console.warn('Unable to precompile island', error))
    } else if (pending.size) {
      prepare(pending.keys().next().value, Math.min(start + 6, performance.now() + 3))
    }
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas
    cancelAnimationFrame(frame)
    previous = undefined
    if (!width || !height || document.hidden) return
    // Change the frustum on resize, leaving zoom, target and orbit untouched.
    const unit = Math.min(width / 39.5, height / 36)
    camera.left = -(camera.right = width / (2 * unit))
    camera.bottom = -(camera.top = height / (2 * unit))
    camera.updateProjectionMatrix()
    daylight.resize(width, height)
    frame = requestAnimationFrame(draw)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  document.addEventListener('visibilitychange', resize)

  return () => {
    disposed = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    document.removeEventListener('visibilitychange', resize)
    controls?.dispose()
    delete canvas.dataset.interactive
    delete canvas.dataset.revealed
    for (const world of [...worlds.values(), ...pending.values()]) {
      world.dispose?.()
      world.scene.traverse(object => {
        object.geometry?.dispose()
        object.shadow?.dispose()
        for (const material of [object.material].flat()) {
          material?.map?.dispose()
          material?.dispose()
        }
      })
    }
    pending.clear()
    compile.clear()
    daylight.dispose()
    renderer.dispose()
  }
}
