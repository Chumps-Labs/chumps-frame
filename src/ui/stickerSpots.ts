/** Where a sticker was pasted: a part of the page, and a place in it as fractions of its size. */
export interface Spot {
  part: number;
  x: number;
  y: number;
}

const KEY = "chumps-stickers";
const PARTS = "header, main > section, footer";

const parts = () => [...document.querySelectorAll<HTMLElement>(PARTS)];
const boxOf = (part: number) => (parts()[part] ?? document.body).getBoundingClientRect();

/** Tied to the part of the page under it, so it stays with that part on any screen size. */
export function spotAt(x: number, y: number): Spot {
  const part = parts().findIndex((el) => {
    const box = el.getBoundingClientRect();
    return y >= box.top && y < box.bottom;
  });
  const box = boxOf(part);
  return { part, x: x / document.documentElement.clientWidth, y: (y - box.top) / (box.height || 1) };
}

/** The place on screen right now, in px of the window. */
export function placeOf(spot: Spot): { x: number; y: number } {
  const box = boxOf(spot.part);
  return { x: spot.x * document.documentElement.clientWidth, y: box.top + spot.y * box.height };
}

function readAll(): Record<string, Spot> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return saved && typeof saved === "object" ? (saved as Record<string, Spot>) : {};
  } catch {
    return {};
  }
}

export function findSpot(id: string): Spot | null {
  const spot = readAll()[id];
  return spot && [spot.part, spot.x, spot.y].every(Number.isFinite) ? spot : null;
}

/** Null forgets it: the sticker is back where it belongs. */
export function keepSpot(id: string, spot: Spot | null) {
  const all = readAll();
  if (spot) all[id] = spot;
  else delete all[id];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage can be blocked. The sticker still stays for this visit.
  }
}
