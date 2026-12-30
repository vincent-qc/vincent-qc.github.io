import { size, cellSize } from './grid.mjs'
export const divisions=8,waterLevel=-.88
export const bankCut=.83,bankLip=.24
export const compass=[[0,-1],[1,0],[0,1],[-1,0]]
// Each cell shares corners with its neighbors. The diagonal connects the
// northeast and southwest vertices, forming a continuous inside/outside bend.
export function terrain(s,x,z){
  const u=Math.max(0,Math.min(size,x/cellSize+size/2))
  const v=Math.max(0,Math.min(size,z/cellSize+size/2))
  const i=Math.min(size-1,Math.floor(u)),j=Math.min(size-1,Math.floor(v))
  const a=u-i,b=v-j,k=j*(size+1)+i,h=s.heights
  const nw=h[k],ne=h[k+1],sw=h[k+size+1],se=h[k+size+2]
  const top=a+b<=1
  const dx=top?ne-nw:se-sw,dz=top?sw-nw:se-ne
  return {y:top?nw+a*dx+b*dz:se+(a-1)*dx+(b-1)*dz,gx:dx/cellSize,gz:dz/cellSize}
}
