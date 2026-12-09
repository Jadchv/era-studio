import { lazyLenses } from "./lens";

const track = document.getElementById("track")!;
const desktop = () => innerWidth > 809;
lazyLenses(track, desktop() ? track : null);
// Vertical wheel scrolls the track horizontally
track.addEventListener("wheel", (e) => {
  if (!desktop()) return;
  e.preventDefault();
  track.scrollLeft += e.deltaY + e.deltaX;
}, { passive: false });
