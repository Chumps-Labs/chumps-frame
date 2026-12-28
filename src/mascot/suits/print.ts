import * as THREE from "three";
import { addFins, BARS, BOX, drum, EYE, eyeSpots, finPoints, flat, FRONT, paint, pillars, roundedRect, slab, slidingLook, smile, stretch, type Suit } from "./parts";

const YELLOW = "#f6bb0c";
const PINK = "#f04a72";
const BLUE = "#2a3fae";
const OVERPRINT = "#1b2a20";
const RED = "#ff4b12";
const PAPER = "#fbf4e4";

/** Dry ink: a fine tooth everywhere, and a few worn clouds where the roller missed. */
function wear(c: CanvasRenderingContext2D, clouds: number, tint = "255,240,190") {
  const { width, height } = c.canvas;
  for (let i = 0; i < clouds; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    for (let k = 0; k < 7; k++) {
      const px = x + (Math.random() - 0.5) * 90;
      const py = y + (Math.random() - 0.5) * 26;
      const r = 10 + Math.random() * 26;
      const soft = c.createRadialGradient(px, py, 0, px, py, r);
      soft.addColorStop(0, `rgba(${tint},0.2)`);
      soft.addColorStop(1, `rgba(${tint},0)`);
      c.fillStyle = soft;
      c.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }
  const picture = c.getImageData(0, 0, width, height);
  for (let i = 0; i < picture.data.length; i += 4) {
    const g = (Math.random() - 0.5) * 30 + (Math.random() > 0.985 ? 44 : 0);
    for (let k = 0; k < 3; k++) picture.data[i + k] += g;
  }
  c.putImageData(picture, 0, 0);
}

export const ink = (w: number, h: number, colour: string, clouds: number, draw?: (c: CanvasRenderingContext2D) => void) =>
  flat("#ffffff", {
    map: paint(
      w,
      h,
      (c) => {
        c.fillStyle = colour;
        c.fillRect(0, 0, w, h);
        draw?.(c);
        wear(c, clouds);
      },
      true,
    ),
  });

/** The third ink on the sides: dots that grow from the front edge until they close up at the back. */
export function halftone(under: string, dots: string, depth: number): THREE.MeshBasicMaterial {
  const across = 16;
  const cell = 32;
  const down = Math.max(4, Math.round(depth * across));
  const map = paint(
    across * cell,
    down * cell,
    (c) => {
      c.fillStyle = under;
      c.fillRect(0, 0, across * cell, down * cell);
      c.fillStyle = dots;
      for (let row = 0; row <= down * 2; row++) {
        const back = 1 - row / (down * 2);
        for (let i = 0; i <= across; i++) {
          c.beginPath();
          c.arc((i + (row % 2) / 2) * cell, (row * cell) / 2, cell * (0.13 + back * 0.44), 0, 7);
          c.fill();
        }
      }
      wear(c, 8);
    },
    true,
  );
  // The side of a cut sheet runs from 1 at the back to 1 - depth at the front.
  map.repeat.set(1, 1 / depth);
  map.offset.y = 1 - 1 / depth;
  return flat("#ffffff", { map });
}

export function print(): Suit {
  const group = new THREE.Group();
  const px = 512;
  const wide = Math.round(BOX.w * px);
  const tall = Math.round(BOX.h * px);
  const sheet = ink(wide, tall, YELLOW, 26, (c) => {
    const frame = (inset: number, dx: number, dy: number, line: number, colour: string) => {
      c.strokeStyle = colour;
      c.lineWidth = line;
      c.beginPath();
      c.roundRect(inset + dx, inset + dy, wide - inset * 2, tall - inset * 2, BOX.r * px - inset);
      c.stroke();
    };
    frame(18, 5, -4, 40, BLUE);
    frame(16, 0, 0, 38, OVERPRINT);
  });
  const side = halftone(YELLOW, RED, BOX.d);
  const card = new THREE.Mesh(slab(roundedRect(BOX.w, BOX.h, BOX.r), BOX.d, 0, BOX), [sheet, side]);
  card.position.set(0, BOX.y, FRONT);
  // The blue plate slipped, and shows past the edge.
  const slip = new THREE.Mesh(slab(roundedRect(BOX.w, BOX.h, BOX.r), BOX.d + 0.02), flat(BLUE, { side: THREE.BackSide }));
  slip.position.set(0.045, BOX.y - 0.035, FRONT - 0.03);
  group.add(card, slip);

  const red = flat(RED);
  // Three inks for every bar, two of them a little off register.
  const bars = pillars(group).map((pillar, i) => {
    const bar = BARS[i];
    const pink = ink(128, Math.round((128 * bar.h) / bar.w), PINK, 4);
    const plate = (material: THREE.Material | THREE.Material[], depth: number, dx: number) => {
      const mesh = new THREE.Mesh(slab(roundedRect(bar.w, bar.h, 0.028), depth, 0, bar), material);
      mesh.position.set(dx, bar.h / 2, depth);
      pillar.add(mesh);
    };
    plate(flat(RED), 0.006, 0.026);
    plate(flat(PAPER), 0.008, -0.03);
    plate([pink, red], 0.1, 0);
    return { pillar, map: pink.map };
  });

  const fin = ink(256, 256, RED, 6);
  addFins(group, fin, halftone(RED, BLUE, 0.24), 0.24, 0);
  for (const s of [-1, 1]) {
    // The fin's outline: a larger dark fin just behind it.
    const points = finPoints(s);
    const middle = points.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(3);
    const line = new THREE.Mesh(slab(new THREE.Shape(points.map((p) => p.clone().sub(middle).multiplyScalar(1.2).add(middle))), 0.2), flat(BLUE));
    line.position.z = 0.1;
    group.add(line);
  }

  const size = 320;
  const white = ink(size, size, PAPER, 0, (c) => {
    const ring = (dx: number, r: number, line: number, colour: string) => {
      c.strokeStyle = colour;
      c.lineWidth = line;
      c.beginPath();
      c.arc(size / 2 + dx, size / 2, r, 0, 7);
      c.stroke();
    };
    ring(6, 140, 22, BLUE);
    ring(0, 148, 24, OVERPRINT);
  });
  const blue = ink(160, 160, BLUE, 2, (c) => {
    c.fillStyle = PAPER;
    c.beginPath();
    c.arc(54, 52, 17, 0, 7);
    c.fill();
  });
  const rim = flat(OVERPRINT);
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Group();
    eye.position.set(EYE.x * s, EYE.y, FRONT + 0.06 + (s > 0 ? 0.014 : 0));
    eye.add(new THREE.Mesh(drum(EYE.r, 0.3), rim));
    const face = new THREE.Mesh(new THREE.CircleGeometry(EYE.r, 56), white);
    face.position.z = 0.151;
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.188, 44), blue);
    pupil.position.z = 0.155;
    const shut = smile(flat(BLUE));
    shut.position.z = 0.155;
    eye.add(face, pupil, shut);
    group.add(eye);
    return { eye, pupil, shut };
  });

  return {
    group,
    eyes: eyeSpots(FRONT + 0.21),
    look: slidingLook(eyes, 0.105),
    pulse: (levels, lively) => {
      bars.forEach(({ pillar, map }, i) => {
        pillar.scale.y = stretch(BARS[i].h, levels[i], lively);
        if (map) map.repeat.y = pillar.scale.y;
      });
    },
  };
}
