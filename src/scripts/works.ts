// Works hover preview: one floating visual per project. The hovered one follows the cursor (20px below it)
// and grows from 0.85 to 1 while fading in; the previous one shrinks and fades out where it was.
type Peek = HTMLDivElement & { _x: number; _y: number; _s: number; _o: number };

const list = document.getElementById("list")!;
const rows = [...list.querySelectorAll<HTMLAnchorElement>("a")];
const peeks: Peek[] = [], mouse = { x: 0, y: 0 };
let peekOn = -1, peekRaf = 0;

const peekEl = (i: number) => {
  if (peeks[i]) return peeks[i];
  const el = Object.assign(document.createElement("div"), { className: "peek", _x: 0, _y: 0, _s: 0.85, _o: 0 }) as Peek;
  const img = new Image(); img.src = rows[i].dataset.peek!; img.alt = "";
  el.append(img); document.body.append(el);
  return (peeks[i] = el);
};
function peekLoop() {
  let busy = false;
  peeks.forEach((el, i) => {
    if (!el) return;
    const on = i === peekOn;
    if (on) { el._x += (mouse.x - el._x) * 0.35; el._y += (mouse.y + 20 - el._y) * 0.35; }
    el._s += ((on ? 1 : 0.85) - el._s) * 0.16; el._o += ((on ? 1 : 0) - el._o) * 0.16;
    if (!on && el._o < 0.002) el._o = 0;
    el.style.opacity = el._o.toFixed(3);
    el.style.transform = `translate3d(${el._x}px, ${el._y}px, 0) scale(${el._s.toFixed(4)})`;
    busy ||= on || el._o > 0;
  });
  peekRaf = busy ? requestAnimationFrame(peekLoop) : 0;
}
function showPeek(i: number) {
  if (i === peekOn) return;
  if (i >= 0) { const el = peekEl(i); if (el._o === 0) { el._x = mouse.x; el._y = mouse.y + 20; el._s = 0.85; } }
  peekOn = i;
  peekRaf ||= requestAnimationFrame(peekLoop);
}
list.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  mouse.x = e.clientX; mouse.y = e.clientY;
  const row = (e.target as Element).closest("a");
  showPeek(row ? rows.indexOf(row) : -1);
});
list.addEventListener("pointerleave", () => showPeek(-1));
list.addEventListener("pointerenter", () => rows.forEach((_, i) => peekEl(i)), { once: true });  // preload visuals
addEventListener("pagehide", () => showPeek(-1));
