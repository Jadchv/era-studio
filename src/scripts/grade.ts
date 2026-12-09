// Colour grade for photos (Info portrait), after the "colour doubling" look: the whole photo is mapped to
// pale cyan / blue tones, then a vivid red copy of the subject, shifted diagonally (down and to the right) and
// stretched by a motion blur, is laid over it, violet where it fades out, plus film grain. Works on any photo
// whose subject stands out from a light background. Rendered in WebGL over the plain <img> (which stays
// visible if WebGL is missing).
// Usage: <div class="graded"><img src="..." alt="..."></div>, then grade(el).

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
const FRAG = `precision highp float;
uniform sampler2D t; uniform vec2 res, uvScale, uvOff, focus; uniform float dpr, seed, zoom;
// box uv -> zoomed around the focus point (CSS transform: scale) -> image uv (object-fit: cover)
vec3 src(vec2 uv) { uv = focus + (uv - focus) / zoom; return texture2D(t, uvOff + clamp(uv, 0.0, 1.0) * uvScale).rgb; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// 1 on the subject, 0 on the light background
float subject(vec3 c) { return smoothstep(0.78, 0.5, luma(c)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 coolMap(float l) {   // gradient map: ink blue -> steel blue -> pale cyan-grey
  l = clamp((l - 0.04) / 0.76, 0.0, 1.0);   // levels: a white wall (~0.8) becomes the palest tone
  vec3 a = vec3(0.02, 0.05, 0.12), b = vec3(0.17, 0.33, 0.46), c = vec3(0.68, 0.81, 0.83);
  return l < 0.5 ? mix(a, b, l / 0.5) : mix(b, c, (l - 0.5) / 0.5);
}
vec3 redMap(float l) {    // gradient map for the copy: saturated red -> bright red-orange
  return mix(vec3(0.82, 0.04, 0.05), vec3(1.0, 0.36, 0.18), smoothstep(0.1, 0.6, l));
}
const vec2 SHIFT = vec2(0.13, 0.19);   // where the red copy goes: diagonally down and to the right, share of the frame
const int TAPS = 26;
void main() {
  vec2 uv = vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / (res * dpr);
  vec3 base = src(uv);
  vec3 col = coolMap(luma(base));
  // Red copy: the photo seen from uv - SHIFT * k, k from 0.3 to 1, i.e. smeared along the motion.
  // It keeps the photo's light and shade (redMap of each sample), only where the subject is.
  vec3 copy = vec3(0.0); float alpha = 0.0, wsum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float k = mix(0.3, 1.0, float(i) / float(TAPS - 1));
    vec3 s = src(uv - SHIFT * k);
    float w = 1.0 - 0.45 * k;             // denser near the subject, fainter at the end of the trail
    float m = subject(s) * w;
    copy += redMap(luma(s)) * m; alpha += m; wsum += w;
  }
  copy /= max(alpha, 0.001); alpha /= wsum;
  // Lighter where the copy passes over the subject itself, so the face stays readable
  float a = smoothstep(0.06, 0.55, alpha) * mix(1.0, 0.6, subject(base));
  vec3 violet = vec3(0.52, 0.3, 0.88);
  col = mix(col, violet, smoothstep(0.0, 0.25, a) * (1.0 - smoothstep(0.25, 0.6, a)) * 0.5);  // violet fringe
  col = mix(col, copy, smoothstep(0.15, 0.75, a) * 0.95);
  // Film grain
  col += (hash(gl_FragCoord.xy + seed) - 0.5) * 0.08;
  gl_FragColor = vec4(col, 1.0);
}`;

export function grade(box: HTMLElement) {
  const img = box.querySelector("img");
  if (!img) return;
  const c = document.createElement("canvas");
  const gl = c.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return;   // keep the plain photo

  const prog = gl.createProgram()!;
  ([[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const).forEach(([type, s]) => {
    const sh = gl.createShader(type)!; gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(prog, sh);
  });
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  gl.uniform1f(U("seed"), Math.random() * 100);

  const im = new Image(); im.crossOrigin = "anonymous";
  let ratio = 1;
  // Same framing as the <img>: object-fit cover + object-position, then the CSS zoom (--zoom) around that point
  const draw = () => {
    const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    gl.viewport(0, 0, c.width, c.height);
    const [fx, fy] = getComputedStyle(img).objectPosition.split(" ").map((v) => parseFloat(v) / 100 || 0.5);
    const boxR = w / h, sx = ratio > boxR ? boxR / ratio : 1, sy = ratio > boxR ? 1 : ratio / boxR;
    gl.uniform2f(U("uvScale"), sx, sy); gl.uniform2f(U("uvOff"), (1 - sx) * fx, (1 - sy) * fy);
    gl.uniform2f(U("focus"), fx, fy);
    gl.uniform1f(U("zoom"), parseFloat(getComputedStyle(box).getPropertyValue("--zoom")) || 1);
    gl.uniform2f(U("res"), w, h); gl.uniform1f(U("dpr"), dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  im.onload = () => {
    try {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
      ratio = im.naturalWidth / im.naturalHeight;
      box.appendChild(c);
      new ResizeObserver(draw).observe(box);
      draw();
    } catch { c.remove(); }  // unreadable image: keep the plain photo
  };
  im.src = img.currentSrc || img.src;
}
