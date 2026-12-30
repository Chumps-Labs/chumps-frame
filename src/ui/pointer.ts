/** One pointer listener for the whole page. Whoever follows it is told at most once a frame, and only while on screen. */
const followers = new Set<() => void>();
const at = { x: 0, y: 0 };
let frame = 0;

function moved(event: PointerEvent) {
  at.x = event.clientX;
  at.y = event.clientY;
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    followers.forEach((tell) => tell());
  });
}

export function followPointer(el: Element, follow: (x: number, y: number) => void): () => void {
  let visible = false;
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  seen.observe(el);
  const tell = () => {
    if (visible) follow(at.x, at.y);
  };
  if (!followers.size) window.addEventListener("pointermove", moved, { passive: true });
  followers.add(tell);
  return () => {
    seen.disconnect();
    followers.delete(tell);
    if (!followers.size) window.removeEventListener("pointermove", moved);
  };
}
