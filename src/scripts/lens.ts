// WebGL lens, same recipe as the Rondo template: "pillow" distortion (centre magnified, edge middles bowed
// out, corners kept close = rounded look), RGB channels pulled apart toward the rim (the blue/cyan line),
// rim defocused, and a soft glow around the frame made from a blurred copy of the image itself.
// Usage: <div class="tilt" data-src="/_astro/x.webp"></div>, then mountLenses(root). Hover-only lenses: see scripts/project.ts.

export interface LensBox extends HTMLElement {
  _lens?: Lens | null;
  _tv?: [number, number] | null;   // tilt vector, shifts the colour fringes
  _tilted?: boolean;
  _onload?: (im: HTMLImageElement) => void;
}
interface Lens {
  set: (src: string) => void; gl?: WebGLRenderingContext; draw?: () => void; c?: HTMLCanvasElement;
  /** Effect strength, 0 = flat sharp image, 1 = full lens (default 1). */
  strength?: (k: number) => void;
}
/**
 * tilt: 3D tilt on hover (default true). fallback: show a plain <img> if WebGL fails (default true).
 * dist / chrom / glow: distortion, colour fringes and rim softness (defaults = the strong home/info look).
 */
export interface LensOptions { tilt?: boolean; fallback?: boolean; dist?: number; chrom?: number; glow?: number }

const LENS = { dist: 0.15, chrom: 1.1, glow: 32 };
/** Soft look of the Rondo project pages on hover: slight magnification, thin fringes, nearly sharp rim. */
export const SOFT_LENS: LensOptions = { dist: 0.06, chrom: 0.45, glow: 10 };
// Canvas overflow around the box so the glow can spread; grows with the box like on Rondo (105px for a 368px tall box)
const padFor = (h: number) => Math.round(80 + 0.0685 * h);
const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
const FRAG = `precision highp float;
uniform vec2 res, halfBox, uvs0, uvs1, tiltv; uniform float dpr, a0, a1, dist, chrom, glow, bias0, bias1;
uniform sampler2D t0, t1;
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
// one colour channel: x = premultiplied value, y = coverage
vec2 chan(sampler2D tx, vec2 uvs, float bias, vec2 q, int c) {
  vec2 px = q * halfBox;
  float d = sdBox(px, halfBox);                                   // distance to the frame, in px
  vec2 uv = clamp(0.5 + 0.5 * q * uvs, 0.5 - 0.5 * uvs, 0.5 + 0.5 * uvs);
  vec4 s = texture2D(tx, uv), b = texture2D(tx, uv, bias);        // sharp + heavily blurred (mip bias, ~9% of the image)
  float sv = c == 0 ? s.r : (c == 1 ? s.g : s.b), bv = c == 0 ? b.r : (c == 1 ? b.g : b.b);
  float mask = smoothstep(2.5, -2.5, d);
  float rim = smoothstep(-glow * 1.4, 0.0, d);                    // image goes soft near its outline
  float inside = mix(sv, bv, rim * 0.8);
  float halo = 0.75 * exp(-max(d, 0.0) / (glow * 0.45)) * (1.0 - mask);
  return vec2(inside * mask + bv * 1.15 * halo, mask + halo);
}
vec4 layer(sampler2D tx, vec2 uvs, float bias, vec2 qR, vec2 qG, vec2 qB) {
  vec2 r = chan(tx, uvs, bias, qR, 0), g = chan(tx, uvs, bias, qG, 1), b = chan(tx, uvs, bias, qB, 2);
  float a = mix(max(r.y, max(g.y, b.y)), (r.y + g.y + b.y) / 3.0, 0.35);
  return vec4(min(r.x, a), min(g.x, a), min(b.x, a), a);
}
void main() {
  vec2 p = (vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / dpr - res * 0.5) / halfBox;
  float r2 = dot(p, p);
  vec2 q = p * (1.0 - 0.8 * dist * (1.0 - p.yx * p.yx)) * (1.0 + 0.15 * dist * r2);
  float c = chrom * 0.02;
  vec2 tt = tiltv * c * 0.6;
  vec2 qR = q * (1.0 + c * r2) + tt, qB = q * (1.0 - c * r2) - tt;
  vec4 col = vec4(0.0);
  if (a0 > 0.001) col += a0 * layer(t0, uvs0, bias0, qR, q, qB);
  if (a1 > 0.001) col += a1 * layer(t1, uvs1, bias1, qR, q, qB);
  col.rgb += clamp(dot(p, tiltv) * 0.5, 0.0, 1.0) * 0.07 * col.a;  // faint sheen on the side tilted toward you
  gl_FragColor = col;
}`;

// Power-of-two copy of the image so mipmaps (the blur) work everywhere
function potCanvas(im: HTMLImageElement) {
  const pot = (n: number) => Math.min(2048, 2 ** Math.ceil(Math.log2(Math.max(64, n))));
  const cv = document.createElement("canvas");
  cv.width = pot(im.naturalWidth); cv.height = pot(im.naturalHeight);
  cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height);
  return cv;
}

const fitAuto = (box: LensBox, im: HTMLImageElement) => {
  if (box.classList.contains("auto")) box.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`;
  box._onload?.(im);
};

export function lens(box: LensBox, { tilt: withTilt = true, fallback = true, ...look }: LensOptions = {}): Lens {
  const P = { ...LENS, ...look };
  const c = document.createElement("canvas"), gl = c.getContext("webgl", { premultipliedAlpha: true });
  box.appendChild(c);
  if (withTilt) tilt(box);
  const alt = box.getAttribute("aria-label") ?? "";
  // No WebGL, or image unreadable by WebGL: show a plain <img>, tilt still works
  const plain = (src: string) => {
    if (!fallback) { c.remove(); return; }
    c.remove(); box.querySelector("img")?.remove();
    const im = new Image(); im.alt = alt;
    im.onload = () => fitAuto(box, im);
    im.src = src; box.appendChild(im);
  };
  if (!gl) { c.remove(); return (box._lens = { set: plain }); }

  const prog = gl.createProgram()!;
  ([[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const).forEach(([type, src]) => {
    const sh = gl.createShader(type)!; gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
  });
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  
  gl.uniform1i(U("t0"), 0); gl.uniform1i(U("t1"), 1);
  const texs = [0, 1].map((i) => { gl.activeTexture(gl.TEXTURE0 + i); const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); return tx; });
  const ratios = [1, 1], biases = [5.5, 5.5];   // per texture slot: image ratio, blur level
  let loaded = false, front = 0, mix = 0, last = 0, k = 1;
  let fade: { raf?: number } | null = null;

  const draw = () => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    const pad = padFor(h), cw = w + pad * 2, ch = h + pad * 2, dpr = Math.min(devicePixelRatio, 2);
    if (c.dataset.pad !== String(pad)) {
      c.dataset.pad = String(pad);
      Object.assign(c.style, { left: `${-pad}px`, top: `${-pad}px`, width: `calc(100% + ${pad * 2}px)`, height: `calc(100% + ${pad * 2}px)` });
    }
    gl.uniform1f(U("dist"), P.dist * k); gl.uniform1f(U("chrom"), P.chrom * k);
    gl.uniform1f(U("glow"), Math.max(0.5, P.glow * k * pad / 105));
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    gl.viewport(0, 0, c.width, c.height);
    gl.uniform2f(U("res"), cw, ch); gl.uniform1f(U("dpr"), dpr); gl.uniform2f(U("halfBox"), w / 2, h / 2);
    const tv = box._tv || [0, 0]; gl.uniform2f(U("tiltv"), tv[0], tv[1]);
    // object-fit: cover inside the box
    const cover = (r: number): [number, number] => (r > w / h ? [(w / h) / r, 1] : [1, r / (w / h)]);
    const slot = (i: number) => (front + i) % 2;
    gl.uniform2f(U("uvs0"), ...cover(ratios[slot(0)])); gl.uniform2f(U("uvs1"), ...cover(ratios[slot(1)]));
    gl.uniform1i(U("t0"), slot(0)); gl.uniform1i(U("t1"), slot(1));
    gl.uniform1f(U("bias0"), biases[slot(0)]); gl.uniform1f(U("bias1"), biases[slot(1)]);
    gl.uniform1f(U("a0"), loaded ? 1 - mix : 0); gl.uniform1f(U("a1"), mix);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (loaded) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  new ResizeObserver(draw).observe(box);

  const upload = (i: number, im: HTMLImageElement) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texs[i]);
    const cv = potCanvas(im);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    biases[i] = Math.log2(Math.max(cv.width, cv.height) * 0.088);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((w) => gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE));
    ratios[i] = im.naturalWidth / im.naturalHeight;
  };
  const settle = () => { if (!fade) return; cancelAnimationFrame(fade.raf ?? 0); front = 1 - front; mix = 0; fade = null; draw(); };
  const set = (src: string) => {
    const n = ++last, im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => {
      if (n !== last) return;  // a newer image was requested meanwhile
      fitAuto(box, im);
      try {
        if (!loaded) { upload(front, im); loaded = true; draw(); c.style.opacity = "1"; return; }
        settle();
        upload(1 - front, im);
        const t0 = performance.now();
        const f: { raf?: number } = (fade = {});
        const step = (now: number) => {   // dissolve to the next image
          const x = Math.min(1, (now - t0) / 650);
          mix = x * x * (3 - 2 * x); draw();
          if (x < 1) f.raf = requestAnimationFrame(step); else settle();
        };
        f.raf = requestAnimationFrame(step);
      } catch { plain(src); }
    };
    im.onerror = () => plain(src);
    im.src = src;
  };
  const strength = (v: number) => { k = v; draw(); };
  return (box._lens = { set, gl, draw, c, strength });
}

export function mountLenses(root: ParentNode) {
  root.querySelectorAll<LensBox>("[data-src]").forEach((el) => { lens(el).set(el.dataset.src!); el.removeAttribute("data-src"); });
}

// 3D tilt following the cursor, only while the cursor is over the image itself
export function tilt(box: LensBox, followPage = false) {
  if (box._tilted) return; box._tilted = true;
  const apply = (x: number, y: number) => {
    box.style.transform = `perspective(1000px) rotateX(${y * 16}deg) rotateY(${-x * 16}deg) scale(1.02)`;
    box._tv = [x * 2, y * 2]; box._lens?.draw?.();
  };
  if (followPage || box.dataset.followPage !== undefined) {  // hero follows the cursor anywhere on screen
    document.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = box.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const clamp = (n: number) => Math.max(-0.5, Math.min(0.5, n));
      apply(clamp((e.clientX - cx) / innerWidth), clamp((e.clientY - cy) / innerHeight));
    });
    return;
  }
  let rect: DOMRect | null = null;
  box.addEventListener("pointerenter", () => (rect = box.getBoundingClientRect()));
  box.addEventListener("pointerleave", () => { box.style.transform = ""; box._tv = null; box._lens?.draw?.(); });
  box.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !rect) return;
    apply((e.clientX - rect.left) / rect.width - 0.5, (e.clientY - rect.top) / rect.height - 0.5);
  });
}
