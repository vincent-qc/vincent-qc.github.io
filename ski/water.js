import * as T from 'three'

// Shared by the lake surface and the race island's spillway.
export const waveHeight = `
    float waveHeight(vec2 p, float time){
      return .057*sin(dot(p,vec2(2.1,1.3))-time*1.55)
           + .034*sin(dot(p,vec2(-1.4,3.6))+time*1.92)
           + .018*sin(dot(p,vec2(5.1,1.2))-time*2.25);
    }`

export const waterColor = `
    vec4 waterColor(vec3 world){
      // One normal per displaced triangle, with broad sky reflections.
      vec3 n = normalize(cross(dFdx(world),dFdy(world)));
      vec3 eye = normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
      float sky = smoothstep(-.26,.28,dot(n.xz,vec2(-.64,.77)));
      float glint = smoothstep(.14,.31,dot(n.xz,vec2(-.64,.77)));
      float grazing = pow(1.-clamp(dot(n,eye),0.,1.),3.);
      vec3 tint = mix(vec3(.013,.265,.49),vec3(.17,.77,.89),sky);
      tint = mix(tint,vec3(.86,.99,1.),.52*glint+.25*grazing);
      return vec4(tint,.57+.16*sky+.18*grazing);
    }`

export function addShelf(scene, waves, waterLevel) {
  // A submerged blue shelf remains visible through the translucent surface.
  const shelf = new T.Mesh(waves, new T.MeshBasicMaterial({ color: '#26688b' }))
  shelf.rotation.x = -Math.PI / 2
  shelf.position.y = waterLevel - 0.58
  scene.add(shelf)
}

export function addWater(scene, waterWidth, waterLevel) {
  // Shared vertices keep waves continuous across connected openings. Stagger
  // the rows and jitter the interior so the facets don't form a square lattice.
  const cols = Math.round(waterWidth),
    rows = Math.round(waterWidth * 1.1)
  const waves = new T.PlaneGeometry(waterWidth, waterWidth, cols, rows)
  const points = waves.attributes.position
  for (let i = 0; i < points.count; i++) {
    const row = Math.floor(i / (cols + 1))
    const col = i % (cols + 1)
    if (row === 0 || row === rows || col === 0 || col === cols) continue
    points.setXY(
      i,
      points.getX(i) + (row % 2 ? 0.24 : -0.24) + 0.16 * Math.sin(43 * i),
      points.getY(i) + 0.17 * Math.sin(17 * i),
    )
  }
  addShelf(scene, waves, waterLevel)
  const lake = new T.Mesh(
    waves,
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
    ${waveHeight}
    uniform float time;
    varying vec3 world;
    void main(){
      vec3 p = position;
      p.z += waveHeight(p.xy,time);
      world = (modelMatrix*vec4(p,1.)).xyz;
      gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
      fragmentShader: `
    ${waterColor}
    varying vec3 world;
    void main(){
      gl_FragColor = waterColor(world);
      #include <colorspace_fragment>
    }`,
    }),
  )
  lake.rotation.x = -Math.PI / 2
  lake.position.y = 0.05 + waterLevel
  scene.add(lake)
  return lake
}
