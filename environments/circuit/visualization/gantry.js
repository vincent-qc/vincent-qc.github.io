import * as T from 'three'
import { landHeight } from '../sim/banks.mjs'
import { lineOffset } from '../sim/physics.mjs'
import { asphalt, border } from '../sim/tiles.mjs'

// One byte per column, with the top pixel in the low bit.
const font = {
  S: [0x46, 0x49, 0x49, 0x49, 0x31],
  ' ': [0, 0, 0],
  U: [0x3f, 0x40, 0x40, 0x40, 0x3f],
  M: [0x7f, 0x02, 0x0c, 0x02, 0x7f],
  E: [0x7f, 0x49, 0x49, 0x49, 0x41],
  R: [0x7f, 0x09, 0x19, 0x29, 0x46],
  0: [0x3e, 0x41, 0x41, 0x41, 0x3e],
  1: [0x00, 0x42, 0x7f, 0x40, 0x00],
  2: [0x62, 0x51, 0x49, 0x49, 0x46],
  3: [0x22, 0x41, 0x49, 0x49, 0x36],
  6: [0x3c, 0x4a, 0x49, 0x49, 0x30],
}
const ticker = [...'SUMMER 26 '].flatMap((letter) => [...font[letter], 0])
const background = '#262b31'
const columns = 37
const glyphRows = 7
const rows = glyphRows + 2 // Leave a blank row between strips on each side.
const columnsPerSecond = 5

// Paint the pixel shapes once. Move both textures by fractional columns
// so the grid scrolls smoothly without uploading a new bitmap each frame.
function displayStrip() {
  const canvas = document.createElement('canvas')
  const cell = 8
  canvas.width = ticker.length * cell
  canvas.height = 4 * rows * cell
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  // A matching emissive atlas keeps the halo on the lettering alone.
  // Draw each line as one path so neighboring squares keep their gaps.
  const glow = canvas.cloneNode()
  const light = glow.getContext('2d')
  light.fillStyle = '#000'
  light.fillRect(0, 0, glow.width, glow.height)
  light.shadowBlur = cell * 1.25
  for (const [line, pixels] of [ticker, font[1], font[2], font[3]].entries()) {
    const glyphs = new Path2D()
    ctx.fillStyle = line ? '#ffcc45' : '#fff'
    const start = Math.floor((ticker.length - pixels.length) / 2)
    pixels.forEach((bits, x) => {
      for (let y = 0; y < glyphRows; y++) {
        if (bits & (1 << y))
          glyphs.rect((start + x) * cell, (line * rows + y + 1) * cell, cell - 1, cell - 1)
      }
    })
    ctx.fill(glyphs)
    light.fillStyle = line ? '#ffac28' : '#fff'
    light.shadowColor = line ? '#ffb329' : '#e0f7ff'
    light.fill(glyphs)
  }
  function strip(image) {
    const texture = new T.CanvasTexture(image)
    texture.colorSpace = T.SRGBColorSpace
    texture.wrapS = T.RepeatWrapping
    texture.repeat.set(columns / ticker.length, 1 / 4)
    texture.anisotropy = 4
    return texture
  }
  return { map: strip(canvas), emissiveMap: strip(glow) }
}

export function startGantry(scene) {
  const root = new T.Group()
  root.name = 'Start gantry'
  scene.add(root)
  const post = (asphalt + border) / 2
  const clearance = 1.54
  const postWidth = 0.11
  const width = 2 * post - postWidth
  const depth = 0.1
  // Measure padding from the lit pixels, in square display cells.
  const sidePadding = 3.5
  const verticalPadding = 4
  const pitch = width / (columns + 2 * sidePadding)
  const height = (glyphRows + 2 * verticalPadding) * pitch
  const postHeight = clearance + height
  const pole = new T.BoxGeometry(postWidth, postHeight, 0.14)
  const gray = new T.MeshStandardMaterial({ color: 0x949494 })
  for (const x of [-post, post]) {
    const support = new T.Mesh(pole, gray)
    support.position.set(x, postHeight / 2, 0)
    support.castShadow = support.receiveShadow = true
    root.add(support)
  }

  const screen = new T.Mesh(
    new T.BoxGeometry(width, height, depth),
    new T.MeshStandardMaterial({ color: background }),
  )
  screen.position.y = clearance + height / 2
  screen.castShadow = screen.receiveShadow = true
  root.add(screen)

  // Keep the scrolling grid inside the panel even when a letter is
  // entering or leaving the display.
  const { map, emissiveMap } = displayStrip()
  const face = new T.PlaneGeometry(columns * pitch, rows * pitch)
  const pixels = new T.MeshStandardMaterial({
    map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.8,
  })
  pixels.addEventListener('dispose', () => emissiveMap.dispose())
  for (const side of [-1, 1]) {
    const grid = new T.Mesh(face, pixels)
    grid.position.z = side * (depth / 2 + 0.001)
    grid.rotation.y = side < 0 ? Math.PI : 0
    grid.castShadow = grid.receiveShadow = true
    screen.add(grid)
  }

  function place(track) {
    const { x, z, a } = track.pose(track.start + lineOffset)
    root.position.set(x, landHeight, z)
    root.rotation.y = Math.PI / 2 - a
  }

  function display(time, remaining) {
    if (Number.isFinite(remaining)) {
      const digit = Math.max(1, Math.min(3, Math.ceil(remaining)))
      const center = Math.floor((ticker.length - columns) / 2)
      map.offset.set(center / ticker.length, (3 - digit) / 4)
    } else {
      const column = (time * columnsPerSecond) % ticker.length
      map.offset.set(column / ticker.length, 0.75)
    }
    emissiveMap.offset.copy(map.offset)
  }

  return { place, display }
}
