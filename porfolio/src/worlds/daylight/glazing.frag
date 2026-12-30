// Transparent panes do not all write depth. Test against the original scene
// to hide glass behind walls, steps, foliage and moving characters.
varying vec3 p;
uniform sampler2D zBuffer;
uniform vec2 resolution;
uniform float density;
uniform bool missionBay, lantern;

void main() {
  float depth = texture2D(zBuffer, gl_FragCoord.xy / resolution).r;
  // The scene's resolved depth may come from any MSAA sample in this
  // pixel. On oblique panes even half a pixel can span considerable depth.
  float bias = .5 * fwidth(gl_FragCoord.z) + .000001;
  vec2 uv = vec2(p.x+p.z, p.y);
  // Each of the six tapered lantern faces gets one bright patch of the
  // Blue hour Gates gradient. The iron ribs already separate the panes.
  vec2 pane = vec2(fract(6. * p.x), p.y);
  if (lantern) uv = vec2(.8, 0.) + (pane - .5) * vec2(.85, 1.25);
  vec2 grid = uv / vec2(.63, .80) + vec2(.1, .39);
  vec2 gap = abs(fract(grid + .5) - .5);
  vec2 pen = max(vec2(.017), clamp(.5*density,.76,1.35)*fwidth(grid));
  if (gl_FragCoord.z > depth + bias) discard;
  vec2 lines = 1. - smoothstep(vec2(0.), pen, gap);
  float light = .52 + .23*sin(uv.x*1.95 + uv.y) + .24*cos(uv.y*3.);
  float reflection = smoothstep(.82, .97, cos(uv.x*6. + uv.y*3.8));
  if (lantern) {
    vec2 inset = min(pane, 1. - pane);
    float rim = min(inset.x, inset.y);
    gl_FragColor = vec4(.92, 1. - smoothstep(0., .08, rim), light, smoothstep(0., .35, rim));
  } else if (missionBay) {
    // The bronze mullions are geometry. Tint only the glass between them.
    vec3 smoke = mix(vec3(.16,.25,.35), vec3(.51,.64,.76), light);
    vec3 silver = mix(smoke, vec3(.85,.91,.96), .31*reflection);
    gl_FragColor = vec4(.875, silver);
  } else {
    gl_FragColor = vec4(1., max(lines.x, lines.y), light, reflection);
  }
}
