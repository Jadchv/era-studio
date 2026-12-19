// Home: 3D ring (same geometry as rondo.framer.ai) driving the big lens image.
// The ring always has at least 16 slots, like the Rondo template (22.5° apart, circumference
// 16 x (thumb width + 10px)), so it looks the same with fewer projects: each thumbnail is placed by its
// distance to the front, wrapped around the project count (the wrap happens behind the ring, out of sight).
// The front thumbnail grows to 1.18x and lifts, linearly with its distance.
import { lens, type LensBox } from "./lens";

type P = { href: string; title: string; hero: string; ratio: number };
const PROJECTS: P[] = JSON.parse(document.getElementById("projects-data")!.textContent || "[]");
const $ = (id: string) => document.getElementById(id)!;
const pad = (n: number) => String(n).padStart(2, "0");
const home = $("home"), hero = $("hero") as LensBox, ring = $("ring"), ringWrap = $("ringWrap");

if (PROJECTS.length) {
  const n = PROJECTS.length, SLOTS = Math.max(16, n), STEP = 360 / SLOTS, LOOP = n * STEP;
  const thumbs = [...document.querySelectorAll<HTMLElement>(".thumb")];
  let angle = 0, target = 0, active = -1, R = 0, TH = 0, lastSent: number | null = null;
  const snap = () => (target = Math.round(target / STEP) * STEP);
  const wrap = (deg: number) => ((deg % LOOP) + LOOP * 1.5) % LOOP - LOOP / 2;  // into [-LOOP/2, LOOP/2)
  const cssPx = (v: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v));
  const measure = () => { R = SLOTS * (cssPx("--tw") + 10) / (2 * Math.PI); TH = cssPx("--th"); lastSent = null; };
  measure(); addEventListener("resize", measure);

  const swapText = (el: HTMLElement, text: string) => {
    const inner = document.createElement("span"); inner.textContent = text;
    const clip = document.createElement("span"); clip.className = "clip"; clip.append(inner);
    el.replaceChildren(clip);
  };

  // Hero: Rondo's sizing. Width at most 49% of the gallery (84% on phones), height at most 64% (Rondo: 57%, raised for our square visuals; 78% on phones)
  // and clear of the ring; the frame takes the proportions of each visual, known before it loads, and the
  // size animates in CSS (.hero transition, 0.9s) while the lens dissolves to the new image.
  let heroRatio = 4 / 3;
  const fitHero = () => {
    const phone = innerWidth <= 809, W = home.clientWidth, H = innerHeight - cssPx("--head-h");
    const maxW = W * (phone ? 0.84 : 0.49);
    // ...and the bulge (about 7% past each edge) stays clear of the header and the ring
    const room = (hero.parentElement?.clientHeight ?? H) / 1.15;
    const maxH = Math.max(120, Math.min(H * (phone ? 0.78 : 0.64), H - (TH * 1.5 + 50) - (phone ? 60 : 24), phone ? Infinity : room));
    const w = Math.min(maxW, maxH * heroRatio), h = w / heroRatio;
    Object.assign(hero.style, { width: `${w}px`, height: `${h}px` });
    home.style.setProperty("--hero-w", `${w}px`);
  };
  addEventListener("resize", fitHero);
  fitHero();

  const heroLens = lens(hero);
  // Entrance after the entry screen: the bulge and fringes ease in from a flat image while the frame grows
  document.addEventListener("site:enter", () => {
    const t0 = performance.now();
    const step = (now: number) => {
      const x = Math.min(1, (now - t0) / 1400);
      heroLens.strength?.(1 - (1 - x) ** 3);
      if (x < 1) requestAnimationFrame(step);
    };
    heroLens.strength?.(0); requestAnimationFrame(step);
  });
  const setActive = (i: number) => {
    if (i === active) return;
    active = i;
    const p = PROJECTS[i];
    swapText($("counter"), `${pad(i + 1)} / ${PROJECTS.length}`);
    swapText($("heroName"), p.title);
    ($("heroName") as HTMLAnchorElement).href = hero.dataset.href = p.href;
    hero.setAttribute("aria-label", `${hero.dataset.open ?? "Open"} ${p.title}`);
    heroRatio = p.ratio || 4 / 3; fitHero();
    heroLens.set(p.hero);
  };

  const frame = () => {
    angle += (target - angle) * 0.13;
    if (Math.abs(target - angle) < 0.001) angle = target;
    if (angle !== lastSent) {
      lastSent = angle;
      ring.style.transform = `translateZ(${-R}px) rotateX(-6deg)`;
      thumbs.forEach((t, i) => {
        const d = wrap(i * STEP - angle);                         // signed distance to the front, in degrees
        const e = Math.max(0, 1 - Math.abs(d) / STEP);            // 1 at the front, 0 one step away
        const o = Math.min(1, Math.max(0, Math.cos(d * Math.PI / 180) / 0.52));
        t.style.opacity = String(o); t.style.visibility = o ? "visible" : "hidden";
        t.style.transform = `rotateY(${d}deg) translateZ(${R}px) translateY(${-0.18 * TH * e}px) scale(${1 + 0.18 * e})`;
      });
    }
    setActive(((Math.round(angle / STEP) % n) + n) % n);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Wheel / trackpad: one notch (or a short swipe) moves exactly one project
  let wheelAcc = 0, wheelLock = 0;
  home.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (performance.now() < wheelLock) return;
    wheelAcc += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(wheelAcc) < 30) return;
    snap(); target += Math.sign(wheelAcc) * STEP;
    wheelAcc = 0; wheelLock = performance.now() + 280;
  }, { passive: false });

  let dragX: number | null = null, vel = 0, moved = false;
  ringWrap.addEventListener("pointerdown", (e) => { dragX = e.clientX; vel = 0; moved = false; ringWrap.setPointerCapture(e.pointerId); });
  ringWrap.addEventListener("pointermove", (e) => {
    if (dragX === null) return;
    const dx = e.clientX - dragX; dragX = e.clientX;
    if (Math.abs(dx) > 2) moved = true;
    vel = -dx * 0.35; target += vel;
  });
  ringWrap.addEventListener("pointerup", (e) => {
    dragX = null;
    if (moved) { target += vel * 8; snap(); return; }
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".thumb");
    if (!el) return;
    target += wrap(+el.dataset.i! * STEP - target);
  });
  addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { target += STEP; snap(); }
    if (e.key === "ArrowLeft") { target -= STEP; snap(); }
    if (e.key === "Enter" && hero.dataset.href) location.href = hero.dataset.href;
  });
  hero.addEventListener("click", () => hero.dataset.href && (location.href = hero.dataset.href));
}
