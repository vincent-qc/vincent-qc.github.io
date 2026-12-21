import { size, cellSize as tile, courseWidth as boardWidth } from '../ski/env.mjs'
export { size, tile, boardWidth }
export const world = (i) => (i - (size - 1) / 2) * tile
