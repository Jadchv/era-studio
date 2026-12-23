// WebGL lens, ported from the "Lens Image" component of the Rondo template (rondo.framer.ai), same shader
// and same numbers: "pillow" distortion (centre magnified, edge middles bowed out, corners kept close),
// RGB channels pulled apart toward the rim, rim defocused, and a glow around the frame made from a
// blurred copy of the image itself. Images dissolve into each other in 450ms; the tilt follows the
// cursor with a spring.
// Usage: lens(box).set(url) — home hero (scripts/home.ts), hover lens on project images (scripts/project.ts).

export interface LensBox extends HTMLElement {
  _lens?: Lens | null;
  _tv?: [number, number] | null;   // tilt vector (-1..1), shifts the colour fringes
  _tilted?: boolean;
  _onload?: (im: HTMLImageElement) => void;
}
interface Lens {
  set: (src: string) => void; gl?: WebGLRenderingContext; draw?: () => void; c?: HTMLCanvasElement;
  /** Effect strength, 0 = flat sharp image, 1 = full lens (default 1). */
  strength?: (k: number) => void;
}
/**
 * tilt: 3D tilt (default true). fallback: show a plain <img> if WebGL fails (default true).
 * dist / chrom / glow: Rondo's "Bulge", "Chromatic" and "Glow" (px) settings.
 */
export interface LensOptions { tilt?: boolean; fallback?: boolean; dist?: number; chrom?: number; glow?: number }

/** Rondo home hero settings. */
const LENS = { dist: 0.15, chrom: 1.1, glow: 32 };
/** Soft look of the Rondo project pages on hover: slight magnification, thin fringes, nearly sharp rim. */
export const SOFT_LENS: LensOptions = { dist: 0.06, chrom: 0.45, glow: 10 };
const FADE = 450;                                     // ms, dissolve between two images
const DPR = () => Math.min(1.5, devicePixelRatio || 1);
// Canvas overflow around the box so the glow and the bulge fit (Rondo's formula)
const marginFor = (P: typeof LENS, w: number, h: number) => Math.ceil(P.glow * 2.2 + P.dist * Math.max(w, h) * 0.35 + 8);
// Texture size: a power of two near the image size, capped by what the box needs on screen (512 / 1024 / 2048)
const tierFor = (w: number, h: number) => { const n = Math.max(w, h) * DPR() * 1.1; return n <= 512 ? 512 : n <= 1024 ? 1024 : 2048; };
const pot = (n: number) => Math.min(2048, 2 ** Math.max(6, Math.round(Math.log2(Math.max(1, n)))));

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
// The blur level is given explicitly (lod0 / lod1), not left to the GPU: outside the image the texture
// coordinates are clamped to its border, the GPU then sees no change from pixel to pixel and picks a much
// sharper level there, which drew hard lines along the extension of the edges (a cross under the corners).
const FRAG_BODY = `
uniform vec2 res, halfBox, uvs0, uvs1, tiltv; uniform float dpr, a0, a1, amt, dist, chrom, glow, lod0, lod1;
uniform sampler2D t0, t1;
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
// one colour channel: x = premultiplied value, y = coverage
vec2 chan(sampler2D tx, vec2 uvs, float lod, vec2 q, int c) {
  vec2 px = q * halfBox;
  float d = sdBox(px, halfBox);                                   // distance to the frame, in px
  vec2 uv = clamp(0.5 + 0.5 * q * uvs, 0.5 - 0.5 * uvs, 0.5 + 0.5 * uvs);
  vec4 s = TEX(tx, uv, lod), b = TEX(tx, uv, lod + 5.5);          // sharp + heavily blurred (5.5 mip levels down)
  float sv = c == 0 ? s.r : (c == 1 ? s.g : s.b), bv = c == 0 ? b.r : (c == 1 ? b.g : b.b);
  float soft = 0.75 + 1.75 * amt;
  float mask = smoothstep(soft, -soft, d);
  float edge = smoothstep(-glow * 1.4, 0.0, d) * amt;             // image goes soft near its outline
  float inner = mix(sv, bv, edge * 0.8);
  float ga = amt * 0.75 * exp(-max(d, 0.0) / max(glow * 0.45, 0.5)) * (1.0 - mask);
  return vec2(inner * mask + bv * 1.15 * ga, mask + ga);
}
vec4 layer(sampler2D tx, vec2 uvs, float lod, vec2 qR, vec2 qG, vec2 qB) {
  vec2 r = chan(tx, uvs, lod, qR, 0), g = chan(tx, uvs, lod, qG, 1), b = chan(tx, uvs, lod, qB, 2);
  // One outline for all three channels (the undistorted green one): the colour fringes stay inside it.
  // Otherwise the blue channel, pushed outward most at the corners, pokes out below the lens and its
  // edges cross under the corners, very visible on dark images.
  float a = g.y;
  return vec4(min(r.x, a), g.x, min(b.x, a), a);
}
void main() {
  vec2 p = (vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / dpr - res * 0.5) / halfBox;
  float r2 = dot(p, p), k = dist * amt;
  vec2 q = p * (1.0 - 0.8 * k * (1.0 - p.yx * p.yx)) * (1.0 + 0.15 * k * r2);
  float c = chrom * 0.02 * amt;
  vec2 tt = tiltv * c * 0.6;
  vec2 qR = q * (1.0 + c * r2) + tt, qB = q * (1.0 - c * r2) - tt;
  vec4 col = vec4(0.0);
  if (a0 > 0.001) col += a0 * layer(t0, uvs0, lod0, qR, q, qB);
  if (a1 > 0.001) col += a1 * layer(t1, uvs1, lod1, qR, q, qB);
  col.rgb += clamp(dot(p, tiltv) * 0.5, 0.0, 1.0) * 0.07 * amt * col.a;   // faint sheen on the side tilted toward you
  gl_FragColor = col;
}`;
// Explicit level with EXT_shader_texture_lod (nearly everywhere); otherwise a bias on the automatic level
const FRAG_LOD = "#extension GL_EXT_shader_texture_lod : enable\nprecision highp float;\n#define TEX(t, uv, l) texture2DLodEXT(t, uv, l)" + FRAG_BODY;
const FRAG_BIAS = "precision highp float;\n#define TEX(t, uv, l) texture2D(t, uv, l)" + FRAG_BODY;

const fitAuto = (box: LensBox, im: HTMLImageElement) => {
  if (box.classList.contains("auto")) box.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`;
  box._onload?.(im);
};

export function lens(box: LensBox, { tilt: withTilt = true, fallback = true, ...look }: LensOptions = {}): Lens {
  const P = { ...LENS, ...look };
  const c = document.createElement("canvas"), gl = c.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  box.appendChild(c);
  if (withTilt) tilt(box);
  const alt = box.getAttribute("aria-label") ?? "";
  // No WebGL, or image unreadable by WebGL: show a plain <img>, tilt still works
  const plain = (src: string) => {
    c.remove();
    if (!fallback) return;
    box.querySelector("img")?.remove();
    const im = new Image(); im.alt = alt;
    im.onload = () => fitAuto(box, im);
    im.src = src; box.appendChild(im);
  };
  if (!gl) { c.remove(); return (box._lens = { set: plain }); }

  const lodExt = !!gl.getExtension("EXT_shader_texture_lod");
  const prog = gl.createProgram()!;
  ([[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, lodExt ? FRAG_LOD : FRAG_BIAS]] as const).forEach(([type, src]) => {
    const sh = gl.createShader(type)!; gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
  });
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  gl.uniform1i(U("t0"), 0); gl.uniform1i(U("t1"), 1);
  const texs = [0, 1].map((i) => { gl.activeTexture(gl.TEXTURE0 + i); const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); return tx; });
  const ratios = [1, 1], sizes = [1, 1];   // per texture slot: image ratio, texture width
  let loaded = false, front = 0, mix = 0, last = 0, k = 1;
  let fade: { raf?: number } | null = null;

  const draw = () => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    const m = marginFor(P, w, h), cw = w + m * 2, ch = h + m * 2, dpr = DPR();
    if (c.dataset.m !== String(m)) {
      c.dataset.m = String(m);
      Object.assign(c.style, { left: `${-m}px`, top: `${-m}px`, width: `${cw}px`, height: `${ch}px` });
    } else { c.style.width = `${cw}px`; c.style.height = `${ch}px`; }
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    gl.viewport(0, 0, c.width, c.height);
    gl.uniform1f(U("amt"), k); gl.uniform1f(U("dist"), P.dist); gl.uniform1f(U("chrom"), P.chrom); gl.uniform1f(U("glow"), P.glow);
    gl.uniform2f(U("res"), cw, ch); gl.uniform1f(U("dpr"), dpr); gl.uniform2f(U("halfBox"), w / 2, h / 2);
    const tv = box._tv || [0, 0]; gl.uniform2f(U("tiltv"), tv[0], tv[1]);
    // object-fit: cover inside the box
    const cover = (r: number): [number, number] => (r > w / h ? [(w / h) / r, 1] : [1, r / (w / h)]);
    const slot = (i: number) => (front + i) % 2;
    gl.uniform2f(U("uvs0"), ...cover(ratios[slot(0)])); gl.uniform2f(U("uvs1"), ...cover(ratios[slot(1)]));
    gl.uniform1i(U("t0"), slot(0)); gl.uniform1i(U("t1"), slot(1));
    // mip level that matches the image's size on screen (texture pixels per screen pixel); 0 with the bias fallback
    const lod = (i: number) => (lodExt ? Math.max(0, Math.log2(sizes[slot(i)] * cover(ratios[slot(i)])[0] / (w * dpr))) : 0);
    gl.uniform1f(U("lod0"), lod(0)); gl.uniform1f(U("lod1"), lod(1));
    gl.uniform1f(U("a0"), loaded ? 1 - mix : 0); gl.uniform1f(U("a1"), mix);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (loaded) gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  new ResizeObserver(draw).observe(box);

  const upload = (i: number, im: HTMLImageElement | HTMLCanvasElement) => {
    const tier = tierFor(box.clientWidth, box.clientHeight);
    const iw = "naturalWidth" in im ? im.naturalWidth : im.width, ih = "naturalHeight" in im ? im.naturalHeight : im.height;
    const cv = document.createElement("canvas");
    cv.width = pot(Math.min(iw, tier)); cv.height = pot(Math.min(ih, tier));
    cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height);
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texs[i]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((w) => gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE));
    ratios[i] = iw / ih; sizes[i] = cv.width;
  };
  // An animated GIF: copied to WebGL, a GIF only ever gives its first frame. So its frames are decoded here (gifuct-js,
  // loaded only for a GIF) and sent to the lens one by one, at the GIF's own pace, while it is shown.
  let anim = 0, playing = 0;
  const animate = async (i: number, src: string) => {
    cancelAnimationFrame(anim); anim = 0;
    const id = ++playing;
    if (!/\.gif(\?|$)/i.test(src)) return;
    try {
      const [{ parseGIF, decompressFrames }, buf] = await Promise.all([import("gifuct-js"), fetch(src).then((r) => r.arrayBuffer())]);
      const gif = parseGIF(buf), frames = decompressFrames(gif, true);
      if (id !== playing || frames.length < 2) return;
      const full = document.createElement("canvas"), patch = document.createElement("canvas");
      full.width = gif.lsd.width; full.height = gif.lsd.height;
      const fx = full.getContext("2d")!, px = patch.getContext("2d")!;
      let k = 0, next = 0, clear: (typeof frames)[number]["dims"] | null = null;
      const tick = (now: number) => {
        if (now >= next) {
          const f = frames[k];
          if (clear) fx.clearRect(clear.left, clear.top, clear.width, clear.height);   // "restore to background"
          patch.width = f.dims.width; patch.height = f.dims.height;
          const data = px.createImageData(f.dims.width, f.dims.height); data.data.set(f.patch); px.putImageData(data, 0, 0);
          fx.drawImage(patch, f.dims.left, f.dims.top);
          clear = f.disposalType === 2 ? f.dims : null;
          upload(i, full); draw();
          next = now + Math.max(20, f.delay || 100); k = (k + 1) % frames.length;
        }
        anim = requestAnimationFrame(tick);
      };
      anim = requestAnimationFrame(tick);
    } catch { /* stays on its first frame */ }
  };
  const settle = () => { if (!fade) return; cancelAnimationFrame(fade.raf ?? 0); front = 1 - front; mix = 0; fade = null; draw(); };
  const set = (src: string) => {
    const n = ++last, im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => {
      if (n !== last) return;  // a newer image was requested meanwhile
      fitAuto(box, im);
      try {
        if (!loaded) { upload(front, im); animate(front, src); loaded = true; draw(); c.style.opacity = "1"; return; }
        settle();
        upload(1 - front, im); animate(1 - front, src);
        const t0 = performance.now();
        const f: { raf?: number } = (fade = {});
        const step = (now: number) => {   // dissolve to the next image
          const x = Math.min(1, (now - t0) / FADE);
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

// 3D tilt following the cursor with a spring (Rondo: stiffness 90, damping 14). The hero (data-follow-page)
// follows the cursor anywhere on screen, up to 18°; other boxes tilt up to 10° while hovered.
export function tilt(box: LensBox, followPage = false) {
  if (box._tilted) return; box._tilted = true;
  const page = followPage || box.dataset.followPage !== undefined, max = page ? 18 : 10;
  const clamp = (n: number) => Math.max(-1, Math.min(1, n));
  let gx = 0, gy = 0, tx = 0, ty = 0, vx = 0, vy = 0, raf = 0, prev = 0;
  const step = (now: number) => {
    raf = 0;
    const dt = Math.min((now - (prev || now)) / 1000, 0.05); prev = now;
    vx += ((gx - tx) * 90 - vx * 14) * dt; vy += ((gy - ty) * 90 - vy * 14) * dt;
    tx += vx * dt; ty += vy * dt;
    const still = Math.abs(gx - tx) + Math.abs(gy - ty) < 8e-4 && Math.abs(vx) + Math.abs(vy) < 0.002;
    if (still) { tx = gx; ty = gy; vx = vy = 0; }
    box.style.transform = tx || ty ? `perspective(1100px) rotateX(${(ty * max).toFixed(3)}deg) rotateY(${(-tx * max).toFixed(3)}deg)` : "";
    box._tv = tx || ty ? [tx, ty] : null; box._lens?.draw?.();
    if (still) prev = 0; else raf = requestAnimationFrame(step);
  };
  const aim = (x: number, y: number) => { gx = x; gy = y; if (!raf) raf = requestAnimationFrame(step); };
  // Centre of the box as laid out, ignoring its own tilt
  const centre = () => {
    const r = box.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: box.offsetWidth, h: box.offsetHeight };
  };
  if (page) {
    document.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const o = centre();
      aim(clamp((e.clientX - o.x) / (innerWidth / 2)), clamp((e.clientY - o.y) / (innerHeight / 2)));
    }, { passive: true });
    document.documentElement.addEventListener("mouseleave", () => aim(0, 0));
    addEventListener("blur", () => aim(0, 0));
    return;
  }
  box.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const o = centre();
    aim(clamp((e.clientX - o.x) / (o.w / 2)), clamp((e.clientY - o.y) / (o.h / 2)));
  }, { passive: true });
  box.addEventListener("pointerleave", () => aim(0, 0));
}
