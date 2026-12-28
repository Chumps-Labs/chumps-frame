import * as THREE from "three";

/** Shared parts for the suits. A suit is the whole creature made of one material. */

export interface Suit {
  group: THREE.Group;
  /** Where the eyes sit on the body, left first, and how big they are. */
  eyes: { at: THREE.Vector3[]; radius: number };
  /** Turn the eyes (in radians) and close the lids (0 to 1). `blank` hides the pupils. */
  look: (x: number, y: number, lids: number, blank: boolean) => void;
  /** Move the bars like a live chart. Levels run from 0 to 1; `lively` fades it in from rest. */
  pulse: (levels: number[], lively: number, time: number) => void;
  sway?: THREE.Vector3;
  tick?: (time: number) => void;
}

/** The box every house style is built on: as big and deep as the fur cube, eyes over its top edge, six rising bars. */
export const BOX = { w: 2.06, h: 1.64, d: 1.5, y: -0.13, r: 0.2 };
export const FRONT = BOX.d / 2;
export const EYE = { x: 0.365, y: 0.74, r: 0.37 };
const FLOOR = BOX.y - BOX.h / 2;
export const BARS = [0.4, 0.62, 0.5, 0.87, 0.73, 1.03].map((h, i) => ({ x: (i - 2.5) * 0.294 + 0.045, w: 0.195, h, y: FLOOR + 0.12 + h / 2 }));

const LOW = 0.16;
const HIGH = 1.05;
/** How tall a bar stands now, next to its resting height. */
export const stretch = (rest: number, level: number, lively: number, low = LOW, high = HIGH) =>
  1 + (lively * (low + level * (Math.min(high, rest * 1.9) - low) - rest)) / rest;

/** Some worlds move a few drawings a second, not smoothly. */
export function stepped(rate: number, pulse: Suit["pulse"]): Suit["pulse"] {
  let drawn = -1;
  return (levels, lively, time) => {
    const now = Math.floor(time * rate);
    if (now === drawn) return;
    drawn = now;
    pulse(levels, lively, time);
  };
}

/** One group for each bar with its origin on the floor of the bar, so it grows upwards. */
export const pillars = (group: THREE.Group, z = FRONT) =>
  BARS.map((bar) => {
    const pillar = new THREE.Group();
    pillar.position.set(bar.x, bar.y - bar.h / 2, z);
    group.add(pillar);
    return pillar;
  });

export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, colour = false): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Fine noise for bump maps. */
export const speckle = (strength: number) =>
  paint(256, 256, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const g = Math.random() > 0.5 ? 255 : 0;
      c.fillStyle = `rgba(${g},${g},${g},${Math.random() * strength})`;
      const s = 1 + Math.random() * 7;
      c.fillRect(Math.random() * 256, Math.random() * 256, s, s * (0.4 + Math.random()));
    }
  });

/** The twist in a piece of yarn. */
export const thread = () =>
  paint(32, 32, (c) => {
    c.fillStyle = "#3a3a3a";
    c.fillRect(0, 0, 32, 32);
    c.strokeStyle = "#ffffff";
    c.lineWidth = 4.6;
    for (let x = -32; x < 64; x += 8) {
      c.beginPath();
      c.moveTo(x, 34);
      c.lineTo(x + 14, -2);
      c.stroke();
    }
  });

export function flat(color: string, extra: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false, ...extra });
}

/** Matte stock with almost no shine, so paper, felt and yarn keep their colour. */
export function rough(color: string, extra: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.95, metalness: 0, specularIntensity: 0.12, envMapIntensity: 0.34, ...extra });
}

/** Cut card in any colour, all from one kind of paper. */
export const paper = (bumpMap: THREE.Texture) => (colour: string) => rough(colour, { bumpMap, bumpScale: 2.4 });

export function glossy(extra: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, ...extra });
}

export function chrome(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#f4f7fb", metalness: 1, roughness: 0.05 });
}

/** A box with soft, slightly swollen sides and exact normals. */
export function superbox(n: number, half: { x: number; y: number; z: number }, segments = 28): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(2, 2, 2, segments, segments, segments);
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const slope = (q: number, size: number) => (Math.sign(q) * Math.abs(q) ** (n - 1)) / size;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const k = (Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (-1 / n);
    v.multiplyScalar(k);
    position.setXYZ(i, v.x * half.x, v.y * half.y, v.z * half.z);
    v.set(slope(v.x, half.x), slope(v.y, half.y), slope(v.z, half.z)).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return geometry;
}

export function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const x = w / 2;
  const y = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  shape.lineTo(x, y - r);
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2);
  shape.lineTo(-x + r, y);
  shape.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-x, -y + r);
  shape.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}

/** Cut a shape from a sheet. Its front lies at z = 0. With `fit`, one picture covers a front of that size. */
export function slab(shape: THREE.Shape, depth: number, bevel = 0, fit?: { w: number; h: number }): THREE.ExtrudeGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  }).translate(0, 0, bevel - depth);
  if (fit) {
    const position = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    const front = geometry.groups[0].count;
    for (let i = 0; i < front; i++) uv.setXY(i, position.getX(i) / fit.w + 0.5, position.getY(i) / fit.h + 0.5);
  }
  return geometry;
}

const FIN = { top: -0.12, w: 0.27 };
/** One rocket fin, for the right (1) or left (-1) side. */
export const finPoints = (side: number) =>
  [
    [BOX.w / 2 - 0.02, FIN.top],
    [BOX.w / 2 - 0.02, FLOOR + 0.08],
    [BOX.w / 2 + FIN.w, FLOOR],
  ].map(([x, y]) => new THREE.Vector2(x * side, y));

export function addFins(group: THREE.Group, front: THREE.Material, edge = front, depth = 0.24, bevel = 0.016) {
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(slab(new THREE.Shape(finPoints(side)), depth, bevel), [front, edge]);
    fin.position.z = depth / 2;
    fin.castShadow = true;
    group.add(fin);
  }
}

/** A round part that faces forward. Points are [radius, height], from the middle out. */
export const turned = (points: [number, number][], size = 1) =>
  new THREE.LatheGeometry(
    points.map(([r, z]) => new THREE.Vector2(r * size, z * size)).reverse(),
    56,
  ).rotateX(Math.PI / 2);

export const drum = (radius: number, depth: number) => new THREE.CylinderGeometry(radius, radius, depth, 56).rotateX(Math.PI / 2);

/** The curve a flat eye shows when it is shut. */
export function smile(material: THREE.Material, radius = EYE.r): THREE.Mesh {
  const span = Math.PI * 0.42;
  const size = radius * 0.95;
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(size, radius * 0.055, 8, 32, span).rotateZ(-Math.PI / 2 - span / 2), material);
  mesh.position.y = size * 0.72;
  return mesh;
}

interface FlatEye {
  eye: THREE.Object3D;
  pupil: THREE.Object3D;
  /** Shown in place of the pupil when the eye is shut. */
  shut: THREE.Object3D;
}

/** Eyes with a flat face: the pupil slides, squeezes shut, and leaves a curve behind. */
export function slidingLook(eyes: FlatEye[], reach: number): Suit["look"] {
  return (x, y, lids, blank) => {
    const dx = Math.sin(x) * 1.5;
    const dy = -Math.sin(y) * 1.7;
    const far = Math.max(1, Math.hypot(dx, dy));
    for (const { pupil, shut } of eyes) {
      pupil.position.x = (dx / far) * reach;
      pupil.position.y = (dy / far) * reach;
      pupil.scale.y = Math.max(0.05, 1 - lids * 0.95);
      pupil.visible = !blank && lids <= 0.8;
      shut.visible = lids > 0.8;
    }
  };
}

export const eyeSpots = (z: number) => ({ at: [-1, 1].map((side) => new THREE.Vector3(EYE.x * side, EYE.y, z)), radius: EYE.r });
