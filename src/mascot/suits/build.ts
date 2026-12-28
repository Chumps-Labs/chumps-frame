import * as THREE from "three";
import { addFins, BARS, BOX, drum, EYE, eyeSpots, flat, FRONT, paint, paper as card, pillars, roundedRect, slab, slidingLook, smile, stepped, stretch, type Suit } from "./parts";

const CREAM = "#ecd5ae";
const RED = "#e0492a";

/** Cold pressed paper: soft dents of all sizes. */
export const dents = () => {
  const map = paint(512, 512, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i++) {
      const g = Math.random() > 0.5 ? 255 : 0;
      const r = 3 + Math.random() ** 2 * 15;
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      for (const ox of [0, x < r ? 512 : -512]) {
        const soft = c.createRadialGradient(x + ox, y, 0, x + ox, y, r);
        soft.addColorStop(0, `rgba(${g},${g},${g},0.17)`);
        soft.addColorStop(1, `rgba(${g},${g},${g},0)`);
        c.fillStyle = soft;
        c.fillRect(x + ox - r, y - r, r * 2, r * 2);
      }
    }
  });
  map.repeat.set(1.1, 1.1);
  return map;
};

/** A strip with its two top corners snipped off. */
function strip(w: number, h: number): THREE.Shape {
  const x = w / 2;
  const y = h / 2;
  const cut = 0.026;
  return new THREE.Shape([
    new THREE.Vector2(-x, -y),
    new THREE.Vector2(x, -y),
    new THREE.Vector2(x, y - cut),
    new THREE.Vector2(x - cut, y),
    new THREE.Vector2(-x + cut, y),
    new THREE.Vector2(-x, y - cut),
  ]);
}

export function build(): Suit {
  const group = new THREE.Group();
  const paper = card(dents());
  const cream = paper(CREAM);
  const red = paper(RED);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // A thick stack of card, glued a little unevenly. Every second sheet is red and shows all the way round.
  const tan = paper("#d8b98a");
  const sheets = 6;
  const pitch = BOX.d / sheets;
  for (let i = 0; i < sheets; i++) {
    const last = i === sheets - 1;
    const wide = i % 2 ? 0 : 0.055;
    const sheet = add(slab(roundedRect(BOX.w + wide, BOX.h + wide, BOX.r + wide / 2), pitch + 0.004, 0.02), i % 2 ? (last ? cream : tan) : red, 0, BOX.y, FRONT - (sheets - 1 - i) * pitch);
    if (last || i === sheets - 2) continue;
    sheet.position.x = Math.sin(i * 2.4) * 0.025;
    sheet.rotation.z = Math.sin(i * 4.7) * 0.012;
  }

  const tones = [paper("#17564a"), paper("#22755b")];
  const slot = flat("#33241d");
  const bars = pillars(group);
  BARS.forEach((bar, i) => {
    add(slab(strip(bar.w, bar.h), 0.14, 0.01), tones[i % 2], 0, bar.h / 2, 0.14, bars[i]);
    add(new THREE.BoxGeometry(bar.w + 0.03, 0.02, 0.03), slot, bar.x, bar.y - bar.h / 2, FRONT + 0.01);
  });
  addFins(group, red);

  const pale = paper("#f6e4cc");
  const brown = paper("#35251e");
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.set(EYE.x * side, EYE.y, FRONT + 0.12 + (side > 0 ? 0.035 : 0));
    group.add(eye);
    add(drum(EYE.r + 0.026, 0.16), red, 0, 0, -0.05, eye);
    add(drum(EYE.r, 0.07), pale, 0, 0, 0.02, eye);
    const pupil = new THREE.Group();
    add(drum(0.188, 0.036), brown, 0, 0, 0.07, pupil);
    add(drum(0.042, 0.014), pale, -0.062, 0.074, 0.093, pupil);
    const shut = smile(brown);
    shut.position.z = 0.06;
    eye.add(pupil, shut);
    return { eye, pupil, shut };
  });

  return {
    group,
    eyes: eyeSpots(FRONT + 0.2),
    look: slidingLook(eyes, 0.145),
    // Stop motion, like the rest of the paper world.
    pulse: stepped(12, (levels, lively) =>
      BARS.forEach((bar, i) => {
        bars[i].scale.y = stretch(bar.h, levels[i], lively);
      }),
    ),
  };
}
