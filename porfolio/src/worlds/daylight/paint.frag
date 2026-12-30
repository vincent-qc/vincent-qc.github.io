varying vec2 vUv;
uniform sampler2D source, zBuffer, detailDepth, edges, surfaces, grain;
uniform vec2 resolution;
uniform float density, pixelSize, span;
uniform mat4 toWorld;
uniform bool campus, snow, circuit;

// The site's canvas blends into a white page.
const vec3 paper = vec3(1.);
vec4 noiseAt(vec2 p) { return texture2D(grain, p / 256.) - .5; }
vec3 rgb(vec2 uv) { return sRGBTransferOETF(texture2D(source, uv)).rgb; }
float value(vec3 c) { return dot(c, vec3(.27,.62,.11)); }
float band(float v, float middle, float width) {
  return smoothstep(middle-width, middle+width, v);
}

// Broken courses of stone and narrow standing seams. The coordinates are in
// world space so a wall keeps its drawing when the camera turns or zooms.
float courses(vec2 p, float jitter) {
  p *= vec2(1.12, 2.65);
  p += jitter * .07;
  p.x += .5 * mod(floor(p.y), 2.);
  vec2 gap = abs(fract(p + .5) - .5);
  vec2 w = min(vec2(.25), fwidth(p) * .8);
  vec2 joint = 1. - smoothstep(vec2(0.), w + .001, gap);
  return max(joint.x, joint.y) * (.48 + noiseAt(floor(p)).r);
}

float hatch(vec2 p, float drift) {
  float phase = dot(p, vec2(.85,-.53)) + drift;
  return (1.-smoothstep(.0, .18, abs(fract(phase)-.5))) * band(noiseAt(p*vec2(.4,1.)).g,.0,.27);
}

// Use the unwarped, antialiased render for the moving characters. Their eyes,
// horns and wings need the whole silhouette, even at a few pixels across.
vec3 cleanColor(vec3 c) {
  float l = value(c);
  return mix(vec3(l), c, 1.16) + .16*c*(1.-c);
}

float fineDepth(vec2 uv) {
  float depth = texture2D(detailDepth, uv).r;
  // Only characters use the fine detail pass. Exclude siding and glass.
  if (depth < 1. && texture2D(surfaces, uv).r > .75) return 1.;
  return depth;
}

void main() {
  float visibleDepth = texture2D(zBuffer, vUv).r;
  // Skip grain and detail lookups in the large white margins.
  if (visibleDepth >= 1. && texture2D(edges, vUv).r < .01) {
    gl_FragColor = vec4(paper,1.);
    return;
  }
  float actor = fineDepth(vUv);
  // The resolved MSAA sample and pixel center can disagree on a curved body.
  // Allow for this in world units while rejecting parts hidden by the map.
  float tolerance = 2. * pixelSize / span;
  if (actor < 1. && actor <= visibleDepth + tolerance) {
    gl_FragColor = vec4(cleanColor(rgb(vUv)),1.);
    return;
  }
  // Put the silhouette stroke on adjacent background pixels only. Sampling
  // before the pen distortion keeps a one-pixel tail as wide as it was.
  vec2 offset = 1. / resolution;
  vec4 around = vec4(fineDepth(vUv+vec2(offset.x,0.)),
                     fineDepth(vUv-vec2(offset.x,0.)),
                     fineDepth(vUv+vec2(0.,offset.y)),
                     fineDepth(vUv-vec2(0.,offset.y)));
  float border = dot(vec4(lessThan(around, vec4(visibleDepth - tolerance))), vec4(1.));
  if (border > 0.) {
    float weight = .58 + .11 * min(border, 2.);
    gl_FragColor = vec4(mix(rgb(vUv), vec3(.045,.085,.16), weight),1.);
    return;
  }
  vec2 px = gl_FragCoord.xy / density;
  vec2 stepUV = density / resolution;
  vec4 tooth = noiseAt(gl_FragCoord.xy);
  vec4 nib = noiseAt(px * .095) + .43*noiseAt(px * .28) + .25*tooth;
  // Keep architecture and window fills on their original pixels. Vary the
  // pen separately so thin mullions and trim don't smear into the glass.
  vec2 drift = nib.xy + .8*noiseAt(px * .032).zw;
  vec2 uv = vUv;
  vec2 penUV = vUv + stepUV * (.21*drift + .13*noiseAt(px*.052).xy);
  vec4 edge = texture2D(edges, penUV);
  edge.rg = smoothstep(vec2(.14), vec2(.80), edge.rg);
  // Preserve ink weight after downsampling. Only expand the strongest
  // strokes, never the underlying colors, the characters or the paper.
  if (density > 1.5 && visibleDepth < 1.) {
    vec2 x = vec2(offset.x,0.), y = vec2(0.,offset.y);
    vec2 neighbor = max(max(texture2D(edges,vUv-x).rg,texture2D(edges,vUv+x).rg),
                        max(texture2D(edges,vUv-y).rg,texture2D(edges,vUv+y).rg));
    edge.rg = max(edge.rg, neighbor * vec2(.65,.33) * smoothstep(1.5,2.5,density));
  }
  float z = visibleDepth;
  vec3 world = (toWorld * vec4(vec3(uv,z)*2.-1., 1.)).xyz;
  vec2 plane = world.xz + world.y * vec2(.75, -.64);
  vec4 cloud = noiseAt(plane * .83) + .55*noiseAt(plane * 2.6) + .25*noiseAt(plane * 6.);
  vec4 base = sRGBTransferOETF(texture2D(source,uv));
  vec3 c = base.rgb;
  float l = value(c);
  // Protect the Painted Ladies' pastel siding from grass and stone tints.
  // Check depth so a hidden wall never affects the scenery in front of it.
  vec4 glass = texture2D(surfaces, uv);
  bool siding = circuit && glass.r > .77 && glass.r < .83 &&
                texture2D(detailDepth, uv).r <= z + .5 * fwidth(z) + .000001;
  float grass = siding ? 0. : band(c.g - max(c.r, c.b), .036, .035);
  float stone = siding ? 0. : band(c.r-c.b, .078, .048) * (1. - band(c.r-c.g, .14, .055)) * (1. - grass);
  float blue = band(c.b - c.r, .043,.027);
  float accent = band(max(c.b-c.r,c.r-c.g),.25,.085);
  float shade = edge.b;
  float pressure = clamp(.79 + .39*nib.z + .17*cloud.w, .28, 1.);
  float pencil = hatch(px / 4.8, nib.w*.12) * (1.-band(l,.45,.12));

  // Keep warm stone and grass distinct from the cool shadow planes.
  vec3 daylight = mix(vec3(.085,.16,.245), vec3(1.,.975,.86), l);
  vec3 pigment = daylight + (c-l)*.93;
  pigment += stone * vec3(.095,.006,-.025);
  pigment += blue * vec3(-.105,-.019,.057);
  vec3 lawn = mix(vec3(.055,.26,.245),vec3(.68,.82,.38),band(l,.56,.36));
  pigment = mix(pigment,lawn,.86*grass);
  // Keep snow and ice cool even where they catch the warmest light.
  if (snow) {
    float frost = band(l,.68,.18) * (1.-grass) * (1.-stone);
    pigment = mix(pigment, vec3(.91,.96,1.) * l + (c-l)*.95, .85*frost);
  }
  pigment += .062*cloud.z - .077*pencil;
  pigment += .048*tooth.x + .046*cloud.w - .12*shade;
  if (campus) {
    vec2 wall = vec2(world.x + world.z, world.y);
    float roof = band(world.y, 3.3, .12) * (1.-stone) * (1.-grass);
    float seams = 1.-smoothstep(0.,.067,abs(fract(.3 + 1.43*world.x + cloud.r*.04)-.5));
    seams *= roof * band(l,.49,.04) * band(cloud.g,0.,.38);
    float roofInk = seams * clamp(1.-pixelSize*7.,0.,1.);
    float wallMask = band(world.y,.12,.06) * (1.-band(world.y,3.6,.12)) * stone;
    pigment -= wallMask*courses(wall, cloud.x)*.16 + .095*roofInk;
  }
  if (campus || circuit) {
    // Keep the two custom glass finishes separate from the daylight sky and grid.
    if (glass.r > .94) {
      vec3 sky = mix(vec3(.14,.37,.55), vec3(.61,.845,.92), glass.b) + .06*cloud.x;
      sky = mix(sky, vec3(.91,.97,1.), .31*glass.a);
      pigment = mix(sky, vec3(.055,.12,.195), .69*glass.g);
    } else if (circuit && glass.r > .90) {
      // Gates at Blue hour. Keep the warm bounce inside the pane so
      // the dark ribs and any passing foreground objects stay sharp.
      vec3 lamp = mix(vec3(.75,.392,.16), vec3(1.17,.94,.585), glass.b) + .07*cloud.x;
      lamp += vec3(.048,.026,.01) * glass.a;
      pigment = mix(lamp, vec3(.13,.135,.18), .74*glass.g);
    } else if (glass.r > .85) {
      pigment = glass.gba + .04*cloud.x;
    }
  }
  vec4 lip = texture2D(edges,uv + stepUV*vec2(-1.1,1.1));
  pigment += vec3(.31,.285,.20) * lip.a * pressure * (1.-edge.r);
  pigment += accent * vec3(.075,.049,.014);
  vec3 ink = vec3(.022,.045,.101);
  // Preserve light road markings on dark asphalt.
  if (circuit) edge.g *= 1. - .93 * smoothstep(.40,.68,l);
  float stroke = max(edge.r,.68*edge.g) * min(1.,pressure+.20);
  // The waterfall writes depth even where its lower edge fades to white.
  // Fade the ink with its actual opacity so the mesh tips stay invisible.
  if (circuit && z < 1. && base.a < 1.) {
    float coverage = smoothstep(.01,.95,base.a);
    pigment = mix(c, pigment, coverage);
    stroke *= coverage;
  }
  stroke *= 1.-.36*accent;
  if (z >= 1.) pigment = paper;
  gl_FragColor = vec4(mix(pigment,ink,clamp(stroke,0.,1.)),1.);
}
