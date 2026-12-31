import * as THREE from "three";
import { BARS, BOX, drum, EYE, eyeSpots, flat, FRONT, glossy, pillars, rough, roundedRect, slab, slidingLook, smile, stretch, thread, turned, type Suit } from "./parts";

const LIME = "#8fbb14";
const CREAM = "#efe9da";
const GREEN = "#2a6750";
const DARK = "#12382b";

const Z = new THREE.Vector3(0, 0, 1);
const X = new THREE.Vector3(1, 0, 0);
/** The profile of a button, from its middle out: [radius, height]. */
export const BUTTON: [number, number][] = [
  [0, 0.1],
  [0.66, 0.1],
  [0.7, 0.08],
  [0.74, 0.1],
  [0.88, 0.15],
  [0.97, 0.12],
  [1, 0.05],
  [1, -0.3],
];
const wobble = (size: number) => (Math.random() - 0.5) * size;

/** One piece of yarn lying on a surface: its middle, the way it runs, and the way the surface faces. */
function stitch(at: THREE.Vector3, along: THREE.Vector3, facing: THREE.Vector3, length: number): THREE.Matrix4 {
  const across = facing.clone().cross(along).normalize();
  const run = across.clone().cross(facing).normalize();
  return new THREE.Matrix4().makeBasis(run.multiplyScalar(length), across, facing).setPosition(at.x + wobble(0.004), at.y + wobble(0.004), at.z + wobble(0.004));
}

/** Many short pieces of yarn, each one real, in a single draw call. */
function yarn(stitches: THREE.Matrix4[], radius: number, colour: string, weave: THREE.Texture, uneven = 0.18): THREE.InstancedMesh {
  const material = rough(colour, { map: weave, bumpMap: weave, bumpScale: 1.6, roughness: 0.72, specularIntensity: 0.3, envMapIntensity: 0.55 });
  // The dark gaps in the twist would dull the colour, so it is lifted to match.
  material.color.multiplyScalar(1.45);
  const mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(radius, 1 - radius * 2, 1, 6).rotateZ(Math.PI / 2), material, stitches.length);
  const tint = new THREE.Color();
  stitches.forEach((matrix, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, tint.setScalar(1 - Math.random() * uneven));
  });
  mesh.receiveShadow = true;
  return mesh;
}

/** Stitches end to end along a line, each row starting at a different place, like bricks. */
function bricks(row: number, from: number, to: number, length: number, place: (middle: number, length: number) => void) {
  for (let x = from - ((row * 0.37) % 1) * length; x < to - 0.01; x += length) {
    const a = Math.max(from, x);
    const b = Math.min(to, x + length);
    if (b - a > 0.03) place((a + b) / 2, b - a + 0.014);
  }
}

/** Places round the edge of the box, with the way out at each one. */
function around(inset: number, count: number) {
  const r = BOX.r - inset / 2;
  const a = BOX.w / 2 - inset - r;
  const b = BOX.h / 2 - inset - r;
  const path = new THREE.Path();
  path.absarc(a, BOX.y + b, r, 0, Math.PI / 2);
  path.absarc(-a, BOX.y + b, r, Math.PI / 2, Math.PI);
  path.absarc(-a, BOX.y - b, r, Math.PI, Math.PI * 1.5);
  path.absarc(a, BOX.y - b, r, Math.PI * 1.5, Math.PI * 2);
  path.closePath();
  return Array.from({ length: count }, (_, i) => {
    const p = path.getPointAt(i / count);
    const t = path.getTangentAt(i / count);
    return { at: new THREE.Vector3(p.x, p.y, 0), tangent: new THREE.Vector3(t.x, t.y, 0), out: new THREE.Vector3(t.y, -t.x, 0) };
  });
}

/** A thick cord along an edge of the box, wrapped in slanted satin stitches. */
function cord(z: number, angles: number[]): THREE.Matrix4[] {
  const thick = 0.095;
  return around(0.075, 205).flatMap(({ at, tangent, out }) =>
    angles.map((angle) => {
      const facing = out.clone().multiplyScalar(Math.cos(angle)).addScaledVector(Z, Math.sin(angle));
      const over = Z.clone().multiplyScalar(Math.cos(angle)).addScaledVector(out, -Math.sin(angle)).addScaledVector(tangent, 0.4);
      return stitch(at.clone().setZ(z).addScaledVector(facing, thick), over, facing, 0.088);
    }),
  );
}

export function sew(): Suit {
  const group = new THREE.Group();
  const weave = thread();
  weave.repeat.set(1, 3);
  const add = (mesh: THREE.Mesh, casts = false) => {
    mesh.castShadow = casts;
    group.add(mesh);
  };

  const felt = new THREE.Mesh(slab(roundedRect(BOX.w - 0.05, BOX.h - 0.05, BOX.r), BOX.d - 0.02, 0.05), rough(DARK));
  felt.position.set(0, BOX.y, FRONT - 0.012);
  felt.receiveShadow = true;
  add(felt, true);

  // Green rows run from front to back, all the way round.
  const sides: THREE.Matrix4[] = [];
  around(0.018, 214).forEach(({ at, out }, row) => {
    // Nobody sees the underside.
    if (out.y > -0.95) bricks(row, -FRONT + 0.05, FRONT - 0.1, 0.23, (z, length) => sides.push(stitch(at.clone().setZ(z), Z, out, length)));
  });
  add(yarn(sides, 0.018, GREEN, weave, 0.26));

  // The face: cream rows from left to right.
  const face: THREE.Matrix4[] = [];
  const pitch = 0.0305;
  const half = { x: BOX.w / 2 - 0.09, y: BOX.h / 2 - 0.09 };
  for (let row = 0; row * pitch < half.y * 2; row++) {
    const y = BOX.y - half.y + row * pitch;
    bricks(row, -half.x, half.x, 0.25, (x, length) => face.push(stitch(new THREE.Vector3(x, y, FRONT), X, Z, length)));
  }
  add(yarn(face, 0.0172, CREAM, weave, 0.14));
  add(yarn([...cord(FRONT - 0.055, [-0.5, 0.25, 1, 1.75, 2.4]), ...cord(-FRONT + 0.06, [0.5, -0.25, -1])], 0.019, LIME, weave, 0.22), true);

  // White stars scattered over the green.
  const stars: THREE.Matrix4[] = [];
  const ring = around(-0.006, 400);
  for (const [u, z] of [
    [0.07, 0.36],
    [0.075, -0.3],
    [0.13, 0.02],
    [0.19, 0.4],
    [0.2, -0.35],
    [0.25, 0.08],
    [0.35, 0.3],
    [0.39, -0.3],
    [0.45, 0.25],
    [0.83, 0.32],
    [0.85, -0.28],
    [0.89, 0.06],
    [0.93, 0.38],
    [0.95, -0.34],
    [0.985, 0.08],
  ]) {
    const { at, tangent, out } = ring[Math.round(u * 400) % 400];
    for (let k = 0; k < 4; k++) {
      const angle = (k * Math.PI) / 4 + u * 9;
      const along = tangent.clone().multiplyScalar(Math.cos(angle)).addScaledVector(Z, Math.sin(angle));
      stars.push(stitch(at.clone().setZ(z).addScaledVector(out, 0.012 + k * 0.002), along, out, k % 2 ? 0.12 : 0.16));
    }
  }
  add(yarn(stars, 0.0125, "#f4f0e4", weave, 0.05));

  // Every bar has spare rows above it. Growing means sewing more of them.
  const row = 0.034;
  const green = "#17513e";
  const bars = pillars(group).map((pillar, i) => {
    const { w, h } = BARS[i];
    const stitches = Array.from({ length: Math.ceil((h * 1.9) / row) }, (_, k) =>
      [0, 1].map((layer) => stitch(new THREE.Vector3(wobble(0.01), (k + 0.5) * row, 0.03 + layer * 0.032), X.clone().setY(wobble(0.04)), Z, w * (1.02 + Math.random() * 0.07))),
    ).flat();
    const mesh = yarn(stitches, 0.0205, green, weave, 0.24);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 2 * Math.round(h / row);
    pillar.add(mesh);
    return mesh;
  });

  const white = glossy({ color: "#f3eee0", roughness: 0.3, clearcoat: 0.5, envMapIntensity: 0.7 });
  const black = glossy({ color: "#0e2d23", roughness: 0.28, envMapIntensity: 0.8 });
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.set(EYE.x * side, EYE.y, FRONT + 0.15 + (side > 0 ? 0.02 : 0));
    const back = new THREE.Mesh(drum(EYE.r + 0.018, 0.16), rough("#0c2119"));
    back.position.z = -0.1;
    const plate = new THREE.Mesh(turned(BUTTON, EYE.r), white);
    plate.castShadow = back.castShadow = plate.receiveShadow = true;
    const pupil = new THREE.Group();
    pupil.position.z = 0.075;
    const small = new THREE.Mesh(turned(BUTTON, 0.185), black);
    small.castShadow = true;
    const knot = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.08, 4, 10), rough("#b4e01c", { map: weave }));
    knot.position.z = 0.025;
    knot.rotation.z = side < 0 ? 0.95 : 0;
    pupil.add(small, knot);
    const shut = smile(flat("#0e2d23"));
    shut.position.z = 0.05;
    eye.add(back, plate, pupil, shut);
    group.add(eye);
    return { eye, pupil, shut };
  });

  return {
    group,
    eyes: eyeSpots(FRONT + 0.18),
    look: slidingLook(eyes, 0.14),
    pulse: (levels, lively) => {
      BARS.forEach(({ h }, i) => {
        bars[i].count = 2 * Math.max(1, Math.round((h * stretch(h, levels[i], lively)) / row));
      });
    },
  };
}
