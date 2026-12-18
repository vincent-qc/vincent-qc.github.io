// Clearance includes the tail and wings at the live demo's 0.86 scale.
export const spacing=2.7
export const speeds=[4.6,5.4]
export const extra=['futureSight','flank','futureSpace','turn','retreat']
export const compass=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])
compass.push([0,0])

// Minimum distance during the entire rendered interval, including other
// actors that already chose their destination for this tick.
export function clear(w,a){
  for(const b of w.actors){
    if(b===a)continue
    const x=a.x0-b.x0,z=a.z0-b.z0
    const u=a.x-b.x-x,v=a.z-b.z-z
    const t=Math.max(0,Math.min(1,-(x*u+z*v)/(u*u+v*v||1)))
    if((x+t*u)**2+(z+t*v)**2<spacing**2)return false
  }
  return true
}
const clamp=x=>Math.max(-10,Math.min(10,x))
function predict(a){
  return {x:clamp(a.x+.32*(a.mx||0)),z:clamp(a.z+.32*(a.mz||0)),y:a.y}
}
export function context(w,a,b,c,blocked){
  // Route around the first long face cutting off the closest opponent.
  const dist=o=>(a.x-o.x)**2+(a.z-o.z)**2
  const target=dist(b)<dist(c)?b:c
  let waypoint=null,nearest=Infinity
  for(const p of w.pieces){
    if(p.stair||dist(p)>=nearest||!blocked(a,target,p))continue
    nearest=dist(p)
    const horizontal=p.w>p.d
    const u=horizontal?'x':'z',v=horizontal?'z':'x'
    const side=Math.sign(a[v]-p[v])||1
    const end=Math.sign((a[u]+target[u])/2-p[u])||1
    waypoint={[u]:p[u]+end*(Math.max(p.w,p.d)/2+1.2),[v]:p[v]+side*1.45}
  }
  return {b:predict(b),c:predict(c),waypoint}
}
export function forecast(w,a,ctx,v,x,z,sees){
  const future={x:clamp(a.x+3*x),z:clamp(a.z+3*z),y:a.y}
  let open=1
  for(const p of w.pieces){
    if(!p.stair&&Math.abs(p.x-future.x)<p.w/2+.9&&Math.abs(p.z-future.z)<p.d/2+.9){
      future.x=a.x;future.z=a.z;open=0
      break
    }
  }
  const seen=Number(sees(w,future,ctx.b))+Number(sees(w,future,ctx.c))
  const waypoint=ctx.waypoint
  const route=waypoint?Math.hypot(a.x-waypoint.x,a.z-waypoint.z):0
  const turn=(a.mx||0)*x+(a.mz||0)*z
  const far=Math.min(Math.hypot(future.x-ctx.b.x,future.z-ctx.b.z),Math.hypot(future.x-ctx.c.x,future.z-ctx.c.z))
  return v[12]*seen+v[13]*route+v[14]*open+v[15]*Math.min(0,turn)+v[16]*far
}
