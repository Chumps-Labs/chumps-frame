import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createFur, type Fur } from "./furShader";
import type { Look } from "./looks";
import { dents } from "./suits/build";
import { hatch, INK, marker } from "./suits/draw";
import { steelLines } from "./suits/machine";
import { chrome, drum, flat, glossy, paper, rough, slab, thread, turned } from "./suits/parts";
import { wet } from "./suits/pour";
import { halftone, ink } from "./suits/print";
import { BUTTON } from "./suits/sew";

/** The four things that float round the mascot, made of the same stuff as it is. */
export interface PropSet {
  /** Big one front left, small one top right, heavy one front right, and the spring top left. */
  items: [THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D];
  /** Slow turning, in radians a second. */
  turns?: (THREE.Vector3 | undefined)[];
  fur?: (Fur | undefined)[];
  tick?: (time: number) => void;
}

class Helix extends THREE.Curve<THREE.Vector3> {
  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const a = t * Math.PI * 2 * 5.5;
    return target.set(Math.cos(a) * 0.2, (t - 0.5) * 0.78, Math.sin(a) * 0.2);
  }
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const wire = (radius = 0.04) => new THREE.TubeGeometry(new Helix(), 176, radius, 10);
const ball = (radius: number) => new THREE.SphereGeometry(radius, 48, 34);

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], at?: THREE.Vector3, parent?: THREE.Object3D): THREE.Mesh {
  const made = new THREE.Mesh(geometry, material);
  if (at) made.position.copy(at);
  parent?.add(made);
  return made;
}

/** Put parts together, tipped to a good angle. */
function pile(parts: THREE.Object3D[], x = 0, y = 0, z = 0): THREE.Group {
  const inner = new THREE.Group();
  inner.add(...parts);
  inner.rotation.set(x, y, z);
  const outer = new THREE.Group();
  outer.add(inner);
  return outer;
}

function star(points: number, outer: number, inner: number): THREE.Shape {
  return new THREE.Shape(
    Array.from({ length: points * 2 }, (_, i) => {
      const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? inner : outer;
      return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    }),
  );
}

/** A pen line along the edge of a shape. */
const penned = (shape: THREE.Shape, z: number, width: number) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shape.getPoints().map((p) => v(p.x, p.y, z)), true, "catmullrom", 0.05), 120, width, 7, true);

function fur(light: boolean): PropSet {
  const puff = (radius: number, root: string, mid: string, tip: string) =>
    createFur(new THREE.SphereGeometry(radius, 28, 20), { root, mid, tip, length: radius * 0.36, density: 66, shells: light ? 16 : 26 });
  const orange = puff(0.31, "#8a2703", "#ff7420", "#ffcf97");
  const blue = puff(0.17, "#0b1a66", "#3560f7", "#a9c1ff");
  return { items: [orange.mesh, blue.mesh, mesh(new THREE.SphereGeometry(0.29, 48, 32), chrome()), mesh(wire(), chrome())], fur: [orange, blue] };
}

/** A shaded ball, a star, a red pencil and a scribbled spring. */
function draw(): PropSet {
  const seed = { value: 0 };
  const pen = marker(seed);
  const white = flat("#ffffff");
  const behind = flat(INK, { side: THREE.BackSide });
  // Pen strokes that follow the curve of the ball, on its shaded side.
  const strokes = Array.from({ length: 9 }, (_, i) => {
    const y = 0.17 - i * 0.05;
    const r = Math.sqrt(0.315 ** 2 - y * y);
    const span = 0.55 + i * 0.13;
    return new THREE.TorusGeometry(r, 0.0075, 6, 24, span).rotateX(Math.PI / 2).rotateY(span / 2 - 0.85).translate(0, y, 0);
  });
  const sphere = pile([mesh(ball(0.31), white), mesh(ball(0.332), behind), mesh(mergeGeometries(strokes), pen)], 0.2, 0, -0.45);

  const shape = star(5, 0.2, 0.09);
  const yellow = flat("#ffffff", { map: hatch(1, 1, "#e0402f", 40, 13) });
  const twinkle = pile([mesh(slab(shape, 0.06), yellow, v(0, 0, 0.03)), mesh(mergeGeometries([penned(shape, 0.032, 0.011), penned(shape, -0.032, 0.011)]), pen)]);

  const pencil = pile(
    [
      mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.46, 6), flat("#ffffff", { map: hatch(0.7, 0.46, "#e0402f", 17, 10) })),
      mesh(new THREE.ConeGeometry(0.1, 0.2, 6), white, v(0, 0.33, 0)),
      mesh(new THREE.ConeGeometry(0.036, 0.07, 6), flat(INK), v(0, 0.398, 0)),
      mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 6), white, v(0, -0.28, 0)),
      mesh(new THREE.CylinderGeometry(0.119, 0.119, 0.6, 6), behind, v(0, -0.05, 0)),
      mesh(new THREE.ConeGeometry(0.119, 0.235, 6), behind, v(0, 0.36, 0)),
      mesh(mergeGeometries([-0.23, 0.23].map((y) => new THREE.TorusGeometry(0.102, 0.009, 6, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6).translate(0, y, 0))), pen),
    ],
    0.25,
    0.3,
    0.5,
  );
  return {
    items: [sphere, twinkle, pencil, mesh(wire(0.021), pen)],
    turns: [undefined, v(0, 0, 0.35), undefined],
    tick: (time) => {
      seed.value = Math.floor(time * 7) * 1.37;
    },
  };
}

/** A ball of yarn, a button, a reel of thread and a spring of cord. */
function sew(): PropSet {
  const twist = (across: number) => {
    const map = thread();
    map.repeat.set(across, 1);
    return map;
  };
  const yarn = (colour: string, across: number) => {
    const map = twist(across);
    const material = rough(colour, { map, bumpMap: map, bumpScale: 1.4, roughness: 0.75, envMapIntensity: 0.55 });
    material.color.multiplyScalar(1.45);
    return material;
  };
  const loops: THREE.BufferGeometry[] = [];
  for (const [x, y] of [
    [0.2, 0.1],
    [1.2, 0.7],
    [0.7, 2],
    [1.7, 2.6],
    [2.4, 1.3],
  ]) {
    for (let i = -3; i <= 3; i++) {
      const off = i * 0.043;
      loops.push(new THREE.TorusGeometry(Math.sqrt(0.295 ** 2 - off * off), 0.024, 7, 52).translate(0, 0, off).rotateX(x).rotateY(y));
    }
  }
  const yarnBall = pile([mesh(ball(0.28), rough("#55720a")), mesh(mergeGeometries(loops), yarn("#8fbb14", 46))]);
  const knot = new THREE.CapsuleGeometry(0.014, 0.1, 4, 8);
  const button = pile([mesh(turned(BUTTON, 0.19), glossy({ color: "#2a6750", roughness: 0.3, clearcoat: 0.5 })), mesh(knot, rough("#c4ee3a"), v(0, 0, 0.03))], 0.2, -0.35, 0.5);
  const reel = Array.from({ length: 11 }, (_, i) => new THREE.TorusGeometry(0.17, 0.021, 7, 44).rotateX(Math.PI / 2).translate(0, (i - 5) * 0.036, 0));
  const wood = rough("#e2c796", { bumpMap: dents(), bumpScale: 1.5 });
  const cap = new THREE.CylinderGeometry(0.235, 0.235, 0.055, 40);
  const spool = pile(
    [mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.42, 32), rough("#12382b")), mesh(mergeGeometries(reel), yarn("#2a6750", 30)), mesh(cap, wood, v(0, 0.23, 0)), mesh(cap, wood, v(0, -0.23, 0))],
    0.35,
    0,
    -0.35,
  );
  return { items: [yarnBall, button, spool, mesh(wire(0.045), yarn("#efe9da", 170))], turns: [v(0.05, 0.25, 0)] };
}

/** A planet, a sparkle, an ink roller and a spring that slipped on the press. */
function print(): PropSet {
  const dots = halftone("#f6bb0c", "#ff4b12", 1);
  if (dots.map) {
    dots.map.repeat.set(3, 1.4);
    dots.map.offset.y = 0;
  }
  const blue = flat("#2a3fae");
  const slip = flat("#2a3fae", { side: THREE.BackSide });
  const planet = pile([mesh(ball(0.31), dots), mesh(ball(0.325), slip, v(0.028, -0.018, -0.02)), mesh(new THREE.TorusGeometry(0.395, 0.014, 6, 80).rotateX(1.45), blue)], 0.15, 0, -0.35);
  const spark = star(4, 0.23, 0.07);
  const sparkle = pile([mesh(slab(spark, 0.07), [ink(96, 96, "#f04a72", 1), flat("#ff4b12")]), mesh(slab(spark, 0.05), blue, v(0.022, -0.02, -0.06))]);
  const roll = new THREE.CylinderGeometry(0.19, 0.19, 0.5, 44, 1, true);
  const roller = pile(
    [
      mesh(roll, ink(512, 200, "#f04a72", 14)),
      mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.04, 44), blue, v(0, 0.265, 0)),
      mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.04, 44), blue, v(0, -0.265, 0)),
      mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 16), flat("#1b2a20")),
      mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 32), flat("#fbf4e4"), v(0, 0.267, 0)),
    ],
    0.5,
    0,
    0.75,
  );
  return { items: [planet, sparkle, roller, pile([mesh(wire(0.036), blue), mesh(wire(0.036), flat("#f04a72"), v(0.03, -0.02, -0.04))])], turns: [undefined, v(0, 0, 0.4)] };
}

/** A paper moon, a layered star, a tree and a folded paper spring. */
function build(): PropSet {
  const card = paper(dents());
  const red = card("#e0492a");
  const cream = card("#f0dcb8");
  const moon = card("#efbd4a");
  moon.flatShading = true;
  const five = star(5, 0.22, 0.1);
  const leaf = new THREE.Shape();
  leaf.moveTo(0, -0.24);
  leaf.bezierCurveTo(0.25, -0.2, 0.2, 0.14, 0, 0.34);
  leaf.bezierCurveTo(-0.2, 0.14, -0.25, -0.2, 0, -0.24);
  const leaves = slab(leaf, 0.045, 0.006).translate(0, 0, 0.022);
  const tree = pile(
    [
      mesh(leaves, card("#2a8a66"), v(0, 0.1, 0)),
      mesh(leaves.clone().rotateY(Math.PI / 2), card("#1d6654"), v(0, 0.1, 0)),
      mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.3, 14), card("#7a4a2a"), v(0, -0.22, 0)),
      mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.045, 36), cream, v(0, -0.36, 0)),
    ],
    0.12,
    0.55,
    -0.08,
  );
  const fold = new THREE.BoxGeometry(0.3, 0.022, 0.3);
  const folds = Array.from({ length: 11 }, (_, i) => {
    const sheet = mesh(fold, i % 2 ? cream : red, v(0, (i - 5) * 0.074, 0));
    sheet.rotation.set(i % 2 ? 0.17 : -0.17, i * 0.12, 0);
    return sheet;
  });
  return {
    items: [mesh(new THREE.IcosahedronGeometry(0.33, 1), moon), pile([mesh(slab(five, 0.05, 0.006), red), mesh(slab(star(5, 0.15, 0.068), 0.04, 0.005), cream, v(0, 0, 0.04))]), tree, pile(folds)],
    turns: [v(0.06, 0.16, 0), v(0, 0, 0.3), v(0, 0.35, 0)],
  };
}

/** A bubble, a drop, a jelly ring and a candy spring. */
function pour(): PropSet {
  const drop = turned(
    Array.from({ length: 25 }, (_, i): [number, number] => {
      const a = (i / 24) * Math.PI;
      return [Math.sin(a) * Math.sin(a / 2) ** 1.4, Math.cos(a) * 1.25];
    }),
    0.17,
  ).rotateX(-Math.PI / 2);
  return {
    items: [
      mesh(ball(0.32), wet("#ff62ab", "#b3126f", 0.75)),
      pile([mesh(drop, glossy({ color: "#7c0f56", roughness: 0.04, side: THREE.DoubleSide }))], 0, 0, -0.2),
      pile([mesh(new THREE.TorusGeometry(0.19, 0.105, 28, 60), wet("#ff5548", "#ff9a5c", 0.5))], -0.6, 0.35, 0),
      mesh(wire(0.05), wet("#ff8fbf", "#ff3f9a", 0.8)),
    ],
    turns: [undefined, undefined, v(0, 0.4, 0)],
  };
}

/** A gear, a lit bulb, a hex nut and a black steel spring. */
function machine(): PropSet {
  const bumpMap = steelLines();
  const steel = (color: string, roughness = 0.3) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.95, roughness, bumpMap, bumpScale: 0.4 });
  const hole = (r: number) => new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true);
  const teeth = 11;
  const gear = new THREE.Shape(
    Array.from({ length: teeth * 4 }, (_, i) => {
      const a = ((i + (i % 4 === 1 ? 0.25 : i % 4 === 2 ? -0.25 : 0)) / (teeth * 4)) * Math.PI * 2;
      const r = i % 4 === 1 || i % 4 === 2 ? 0.335 : 0.26;
      return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    }),
  );
  gear.holes.push(hole(0.1));
  const lime = flat("#c9f73a");
  const wheel = new THREE.Group();
  wheel.add(mesh(slab(gear, 0.17, 0.016), steel("#a9aebe"), v(0, 0, 0.085)), mesh(new THREE.TorusGeometry(0.165, 0.016, 8, 56), lime, v(0, 0, 0.088)));
  const nut = new THREE.Shape(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 3) * 0.3, Math.sin((i * Math.PI) / 3) * 0.3)));
  nut.holes.push(hole(0.145));
  const bulb = pile(
    [
      mesh(ball(0.15), glossy({ color: "#c9f73a", emissive: "#a5e000", emissiveIntensity: 0.65 }), v(0, 0.04, 0)),
      mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 32), steel("#3a3f4a"), v(0, -0.13, 0)),
      mesh(mergeGeometries([0, 1, 2].map((i) => new THREE.TorusGeometry(0.08, 0.014, 8, 32).rotateX(Math.PI / 2).translate(0, -0.19 - i * 0.026, 0))), steel("#c5c9d4")),
    ],
    0.15,
    0,
    -0.4,
  );
  return {
    items: [pile([wheel], 0.1, 0.45, 0), bulb, pile([mesh(slab(nut, 0.2, 0.022), chrome(), v(0, 0, 0.1)), mesh(drum(0.15, 0.17), flat("#0a0b0d"))], -0.5, -0.45, 0.2), mesh(wire(), steel("#3b404c", 0.22))],
    turns: [undefined, undefined, v(0, 0, 0)],
    tick: (time) => {
      wheel.rotation.z = time * 0.6;
    },
  };
}

const BUILDERS: Record<Look, (light: boolean) => PropSet> = { fur, draw, sew, print, build, pour, machine };

export const buildProps = (look: Look, light = false): PropSet => BUILDERS[look](light);
