import type { Kit, Role } from "./kits";
import { clamp, ease, type Stage } from "./stage";
import type { PropId } from "./types";

/** Simple objects in a -1 to 1 box. The style kit decides what they are made of. */

interface Piece {
  path: Path2D;
  role: Role;
  /** Turn around the middle, in radians. */
  turn?: number;
}

const rect = (x: number, y: number, w: number, h: number, r = 0.06) => {
  const path = new Path2D();
  path.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  return path;
};
const circle = (x: number, y: number, r: number) => {
  const path = new Path2D();
  path.arc(x, y, r, 0, Math.PI * 2);
  return path;
};
const shape = (...points: [number, number][]) => {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
};
const svg = (d: string) => new Path2D(d);

const TICK = "M-.2 .02L-.06 .17L.24 -.16L.15 -.24L-.07 0L-.12 -.05Z";

type Draw = (t: number, beat: number) => Piece[];

const DRAWINGS: Record<PropId, Draw> = {
  chart: (t, beat) => {
    const heights = [0.55, 1.6, 1.15, 0.7];
    const bars = heights.map((height, i): Piece => {
      const grown = height * (0.12 + 0.88 * ease.back(clamp((t - 0.15 - i * beat * 0.25) / 0.45)));
      return { path: rect(-0.92 + i * 0.48, 0.8 - grown, 0.38, grown, 0.09), role: i % 2 ? "main" : "second" };
    });
    return [...bars, { path: rect(-1, 0.84, 2, 0.09, 0.04), role: "ink" }];
  },
  doc: () => [
    { path: rect(-0.68, -0.92, 1.36, 1.8, 0.14), role: "paper" },
    { path: rect(-0.44, -0.62, 0.7, 0.13), role: "main" },
    { path: rect(-0.44, -0.32, 0.88, 0.1), role: "ink" },
    { path: rect(-0.44, -0.06, 0.88, 0.1), role: "ink" },
    { path: rect(-0.44, 0.2, 0.5, 0.1), role: "ink" },
    { path: circle(0.5, 0.62, 0.36), role: "second" },
    { path: (() => { const p = new Path2D(); p.addPath(svg(TICK), new DOMMatrix([1, 0, 0, 1, 0.5, 0.64])); return p; })(), role: "ink" },
  ],
  bubble: () => [
    { path: svg("M-.8 -.86H.32Q.56 -.86 .56 -.62V-.24Q.56 0 .32 0H-.42L-.72 .28V0H-.8Q-1.02 0 -1.02 -.24V-.62Q-1.02 -.86 -.8 -.86Z"), role: "main" },
    { path: rect(-0.76, -0.62, 0.98, 0.1), role: "paper" },
    { path: rect(-0.76, -0.36, 0.62, 0.1), role: "paper" },
    { path: svg("M-.2 .12H.78Q1.02 .12 1.02 .36V.62Q1.02 .86 .78 .86H.74V1.1L.46 .86H-.2Q-.44 .86 -.44 .62V.36Q-.44 .12 -.2 .12Z"), role: "second" },
    { path: rect(-0.16, 0.42, 0.88, 0.1), role: "ink" },
  ],
  clock: (t, beat) => [
    { path: circle(0, 0, 0.92), role: "main" },
    { path: circle(0, 0, 0.7), role: "paper" },
    { path: rect(-0.05, -0.56, 0.1, 0.62, 0.05), role: "ink", turn: (Math.floor(t / (beat / 2)) * Math.PI) / 6 },
    { path: rect(-0.05, -0.38, 0.1, 0.44, 0.05), role: "ink", turn: 2.1 + t * 0.16 },
    { path: circle(0, 0, 0.1), role: "second" },
  ],
  box: () => [
    { path: rect(-0.84, -0.34, 1.68, 1.2, 0.08), role: "main" },
    { path: rect(-0.96, -0.66, 1.92, 0.44, 0.08), role: "second" },
    { path: rect(-0.17, -0.66, 0.34, 0.74, 0.03), role: "paper" },
    { path: rect(0.3, 0.5, 0.36, 0.1), role: "ink" },
    { path: rect(0.3, 0.32, 0.22, 0.08), role: "ink" },
  ],
  phone: () => [
    { path: rect(-0.56, -1, 1.12, 2, 0.2), role: "ink" },
    { path: rect(-0.46, -0.84, 0.92, 1.66, 0.1), role: "paper" },
    { path: rect(-0.34, -0.7, 0.68, 0.56, 0.08), role: "main" },
    { path: rect(-0.34, 0, 0.68, 0.12), role: "ink" },
    { path: rect(-0.34, 0.22, 0.46, 0.1), role: "ink" },
    { path: rect(-0.34, 0.48, 0.68, 0.22, 0.09), role: "second" },
  ],
  lock: () => [
    { path: svg("M-.52 -.06V-.36A.52 .52 0 0 1 .52 -.36V-.06H.28V-.36A.28 .28 0 0 0 -.28 -.36V-.06Z"), role: "second" },
    { path: rect(-0.76, -0.12, 1.52, 1.04, 0.16), role: "main" },
    { path: svg("M0 .16A.15 .15 0 0 1 .08 .44L.12 .66H-.12L-.08 .44A.15 .15 0 0 1 0 .16Z"), role: "ink" },
  ],
  coin: () => [
    { path: circle(0.12, 0.1, 0.84), role: "second" },
    { path: circle(-0.06, -0.04, 0.84), role: "main" },
    { path: circle(-0.06, -0.04, 0.58), role: "paper" },
    { path: rect(-0.16, -0.4, 0.2, 0.72, 0.08), role: "ink" },
  ],
  heart: () => [
    { path: svg("M0 .86C-.5 .5 -.98 .12 -.98 -.34C-.98 -.68 -.72 -.86 -.46 -.86C-.24 -.86 -.08 -.74 0 -.56C.08 -.74 .24 -.86 .46 -.86C.72 -.86 .98 -.68 .98 -.34C.98 .12 .5 .5 0 .86Z"), role: "main" },
  ],
  bolt: () => [{ path: svg("M.24 -1L-.66 .16H-.08L-.24 1L.68 -.24H.08Z"), role: "main" }],
  pin: () => [
    { path: svg("M0 1C-.3 .56 -.72 .2 -.72 -.28A.72 .72 0 0 1 .72 -.28C.72 .2 .3 .56 0 1Z"), role: "main" },
    { path: circle(0, -0.28, 0.3), role: "paper" },
    { path: circle(0, -0.28, 0.13), role: "ink" },
  ],
  search: () => [
    { path: shape([0.32, 0.46], [0.46, 0.32], [1, 0.86], [0.86, 1]), role: "ink" },
    { path: circle(-0.14, -0.14, 0.76), role: "main" },
    { path: circle(-0.14, -0.14, 0.52), role: "paper" },
    { path: rect(-0.42, -0.2, 0.5, 0.12), role: "second" },
  ],
  calendar: (t, beat) => {
    const lit = Math.floor(t / beat) % 6;
    const days = Array.from({ length: 6 }, (_, i): Piece => ({
      path: rect(-0.62 + (i % 3) * 0.46, -0.06 + Math.floor(i / 3) * 0.44, 0.32, 0.3, 0.06),
      role: i === lit ? "ink" : "second",
    }));
    return [
      { path: rect(-0.86, -0.78, 1.72, 1.66, 0.14), role: "paper" },
      { path: rect(-0.86, -0.78, 1.72, 0.48, 0.14), role: "main" },
      { path: rect(-0.5, -0.94, 0.13, 0.32, 0.05), role: "ink" },
      { path: rect(0.37, -0.94, 0.13, 0.32, 0.05), role: "ink" },
      ...days,
    ];
  },
  people: () => [
    { path: svg("M.06 .82V.5A.44 .44 0 0 1 .94 .5V.82Z"), role: "second" },
    { path: circle(0.5, -0.24, 0.3), role: "second" },
    { path: svg("M-.96 .82V.42A.54 .54 0 0 1 .12 .42V.82Z"), role: "main" },
    { path: circle(-0.42, -0.46, 0.38), role: "main" },
  ],
  photo: () => [
    { path: rect(-0.96, -0.72, 1.92, 1.44, 0.1), role: "paper" },
    { path: rect(-0.8, -0.56, 1.6, 1.12, 0.05), role: "second" },
    { path: shape([-0.8, 0.56], [-0.8, 0.3], [-0.3, -0.22], [0.12, 0.2], [0.34, 0], [0.8, 0.44], [0.8, 0.56]), role: "main" },
    { path: circle(0.42, -0.28, 0.16), role: "paper" },
  ],
  cursor: (t, beat) => {
    const press = 1 - Math.min(1, ((t / beat) % 2) * 2.4);
    return [
      { path: circle(-0.36, -0.42, 0.3 + (1 - press) * 0.16), role: "second" },
      { path: svg("M-.4 -.46L-.4 .72L-.1 .46L.1 .94L.36 .82L.16 .36L.54 .34Z"), role: "main" },
    ];
  },
};

export function drawProp(s: Stage, kit: Kit, id: PropId, x: number, y: number, size: number) {
  const { c } = s;
  const step = Math.min(0.09, s.beat * 0.2);
  c.save();
  c.translate(x, y + Math.sin(s.t * 1.8) * size * 0.025);
  c.scale(size, size);
  DRAWINGS[id](s.t, s.beat).forEach((piece, i) => {
    const p = clamp((s.t - 0.16 - i * step) / 0.32);
    if (p <= 0) return;
    const k = ease.back(p);
    c.save();
    c.scale(k, k);
    if (piece.turn) c.rotate(piece.turn);
    kit.piece(s, piece.path, piece.role, size);
    c.restore();
  });
  c.restore();
}
