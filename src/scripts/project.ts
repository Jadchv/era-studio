// Project page: images are plain, sharp <img>. Like the Rondo template, the lens only appears on the
// image under the mouse: the distortion eases in from a flat image on hover and eases back out on leave
// (no tilt, nothing on touch screens).
import { lens, SOFT_LENS, type LensBox } from "./lens";

const track = document.getElementById("track")!;
const desktop = () => innerWidth > 809;
const IN = 700, OUT = 550; // ms
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

type Box = LensBox & { _k?: number; _raf?: number };

// Animate the lens strength of a box from its current value to `to`; `done` runs at the end
function animate(box: Box, to: number, ms: number, ease: (x: number) => number, done?: () => void) {
  cancelAnimationFrame(box._raf ?? 0);
  const from = box._k ?? 0, t0 = performance.now(), dur = ms * Math.abs(to - from);
  const step = (now: number) => {
    const x = dur ? Math.min(1, (now - t0) / dur) : 1;
    box._k = from + (to - from) * ease(x);
    box._lens?.strength?.(box._k);
    if (x < 1) box._raf = requestAnimationFrame(step); else done?.();
  };
  box._raf = requestAnimationFrame(step);
}

track.querySelectorAll<Box>(".shot").forEach((box) => {
  const img = box.querySelector("img")!;
  box.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" || !img.complete || !img.naturalWidth) return;
    if (box.dataset.fit && box.dataset.fit !== "crop") return; // "fit" / "original": the lens only knows how to fill the frame
    if (!box._lens) {
      const l = lens(box, { ...SOFT_LENS, tilt: false, fallback: false });
      if (!l.c) return; // no WebGL: keep the sharp image
      box._k = 0; l.strength?.(0);   // starts identical to the sharp image underneath
      box._onload = () => animate(box, 1, IN, easeOut);
      l.set(img.currentSrc || img.src);  // same file as the <img>, already in cache
    } else {
      animate(box, 1, IN, easeOut);
    }
  });
  box.addEventListener("pointerleave", () => {
    box._onload = undefined;
    if (!box._lens?.c) return;
    animate(box, 0, OUT, easeInOut, () => {
      // Flat again: release the WebGL context (browsers only allow ~16 at once)
      const l = box._lens;
      l?.gl?.getExtension("WEBGL_lose_context")?.loseContext();
      l?.c?.remove(); box._lens = null;
    });
  });
});

// Vertical wheel scrolls the track horizontally
track.addEventListener("wheel", (e) => {
  if (!desktop()) return;
  e.preventDefault();
  track.scrollLeft += e.deltaY + e.deltaX;
}, { passive: false });
