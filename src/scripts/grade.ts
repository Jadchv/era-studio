// Colour grade for photos (Info portrait): cool blue-grey shadows and background, warm tones (skin, warm
// light) pushed to red-orange, a soft red motion trail and film grain. Works on any photo, rendered in WebGL
// over the plain <img> (which stays visible if WebGL is missing).
// Usage: <div class="graded"><img src="..." alt="..."></div>, then grade(el).

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
const FRAG = `precision highp float;
uniform sampler2D t; uniform vec2 res, uvScale, uvOff, focus; uniform float dpr, seed, zoom;
// box uv -> zoomed around the focus point (CSS transform: scale) -> image uv (object-fit: cover)
vec3 src(vec2 uv) { uv = focus + (uv - focus) / zoom; return texture2D(t, uvOff + clamp(uv, 0.0, 1.0) * uvScale).rgb; }
// How "warm" a colour is: skin, orange light, reds. 0 for greys and blues.
float warmth(vec3 c) { return clamp((c.r - c.b) * 2.6 + (c.r - c.g) * 1.2 - 0.05, 0.0, 1.0); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 coolMap(float l) {   // gradient map: ink blue -> steel blue -> pale blue-grey
  vec3 a = vec3(0.03, 0.06, 0.12), b = vec3(0.19, 0.33, 0.45), c = vec3(0.62, 0.74, 0.77);
  return l < 0.5 ? mix(a, b, l * 2.0) : mix(b, c, (l - 0.5) * 2.0);
}
vec3 hotMap(float l) {    // gradient map: deep red -> vivid red-orange
  return mix(vec3(0.38, 0.03, 0.06), vec3(1.0, 0.29, 0.13), smoothstep(0.08, 0.65, l));
}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / (res * dpr);
  vec3 c = src(uv);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float w = warmth(c);
  vec3 col = mix(coolMap(l), hotMap(l), w);
  // Motion trail: warm areas smeared toward the right and slightly down, fading out
  float trail = 0.0;
  for (int i = 1; i <= 14; i++) {
    float k = float(i) / 14.0;
    vec3 s = src(uv - vec2(0.16, 0.035) * k);
    trail += warmth(s) * (1.0 - k);
  }
  trail = clamp(trail / 5.0, 0.0, 1.0) * (1.0 - w);
  vec3 smear = mix(vec3(0.93, 0.16, 0.14), vec3(0.55, 0.27, 0.85), smoothstep(0.35, 0.0, trail));  // red, violet at the tail
  col = mix(col, smear, trail * 0.55);
  // Film grain
  col += (hash(gl_FragCoord.xy + seed) - 0.5) * 0.09;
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
