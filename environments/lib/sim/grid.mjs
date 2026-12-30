export const size=8,cellSize=22.5/7,courseWidth=size*cellSize
export { cellSize as tile, courseWidth as boardWidth }
export const world = (i) => (i - (size - 1) / 2) * cellSize
