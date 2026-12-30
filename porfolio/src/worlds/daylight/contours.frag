varying vec2 vUv;
uniform sampler2D source, zBuffer;
uniform vec2 resolution;
uniform float pixelSize, span;
uniform bool circuit;

float depth(vec2 uv) { return texture2D(zBuffer, uv).x; }
vec3 rgb(vec2 uv) { return sRGBTransferOETF(texture2D(source, uv)).rgb; }

// Opposing taps cancel the constant depth slope across a flat surface.
// Only nearby breaks should darken the ground at the foot of a building.
float contact(vec2 stepUV, float center) {
  vec2 d = span * (center - vec2(depth(vUv + stepUV), depth(vUv - stepUV)));
  return smoothstep(.035, .32, d.x + d.y) * (1. - smoothstep(.4, 1.65, max(d.x, d.y)));
}

void main() {
  vec2 x = vec2(1. / resolution.x, 0.);
  vec2 y = vec2(0., 1. / resolution.y);
  float z = depth(vUv);
  vec4 delta = (vec4(depth(vUv+x), depth(vUv-x), depth(vUv+y), depth(vUv-y)) - z) * span / pixelSize;
  vec2 crease = delta.xz + delta.yw;
  float raised = max(crease.x, crease.y);
  float recessed = -min(crease.x, crease.y);
  float contour = max(smoothstep(1.3, 5., raised), .64 * smoothstep(1.3, 6., recessed));
  float light = smoothstep(1.4, 5., max(delta.y, delta.z)) * smoothstep(1., 4., raised);
  if (z >= 1.) {
    // On the white side of a waterfall edge the neighboring alpha tells us
    // how much of the water is still visible.
    if (circuit && contour > 0.) {
      float opacity = max(max(texture2D(source,vUv+x).a, texture2D(source,vUv-x).a),
                          max(texture2D(source,vUv+y).a, texture2D(source,vUv-y).a));
      contour *= smoothstep(.01,.95,opacity);
    }
    gl_FragColor = vec4(contour, 0., 0., 0.);
    return;
  }

  vec3 c = rgb(vUv);
  vec3 contrast = max(abs(rgb(vUv-x) + rgb(vUv+x) - 2.*c),
                      abs(rgb(vUv-y) + rgb(vUv+y) - 2.*c));
  float detail = smoothstep(.075, .36, length(contrast));
  float radius = clamp(.24 / pixelSize, 2.5, 14.);
  float shade = .25 * (contact(x * radius, z) + contact(y * radius, z) +
                contact((x+y) * .55 * radius, z) + contact((x-y) * .55 * radius, z));
  gl_FragColor = vec4(contour, detail, shade, light);
}
