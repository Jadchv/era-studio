// Colour grade for photos (Info portrait), after the "colour doubling" look: the whole photo is mapped to
// cool blue-grey tones, then a faint blue copy of the subject is laid to its left and a thin red cut runs
// along its right edge (both subtle), plus film grain. Works on any photo whose subject stands out from a
// light background. Rendered in WebGL over the plain <img> (which stays visible if WebGL is missing).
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
vec3 coolMap(float l) {   // gradient map: ink blue -> steel blue -> pale blue-grey
  vec3 a = vec3(0.02, 0.05, 0.11), b = vec3(0.16, 0.30, 0.42), c = vec3(0.60, 0.73, 0.76);
  return l < 0.55 ? mix(a, b, l / 0.55) : mix(b, c, (l - 0.55) / 0.45);
}
const vec2 BLUE_SHIFT = vec2(-0.045, 0.0);  // blue copy: to the left, as a share of the frame
const float RED_W = 0.012;                 // width of the red cut on the right edge of the subject
const int TAPS = 12;
void main() {
  vec2 uv = vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / (res * dpr);
  vec3 base = src(uv);
  float here = subject(base);
  vec3 col = coolMap(luma(base));
  // Blue copy: the subject seen from uv - BLUE_SHIFT * k (so it sits to the left), lightly smeared
  float blue = 0.0, wsum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float k = mix(0.5, 1.0, float(i) / float(TAPS - 1));
    float w = 1.3 - k;
    blue += subject(src(uv - BLUE_SHIFT * k)) * w; wsum += w;
  }
  blue = smoothstep(0.1, 0.8, blue / wsum) * (1.0 - here);   // only outside the subject, so the face stays clean
  col = mix(col, vec3(0.30, 0.52, 0.95), blue * 0.35);
  // Red cut: a thin band just outside the subject's right edge
  float red = subject(src(uv - vec2(RED_W, 0.0))) * (1.0 - here);
  col = mix(col, vec3(0.92, 0.16, 0.12), red * 0.55);
  // Film grain
  col += (hash(gl_FragCoord.xy + seed) - 0.5) * 0.1;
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
