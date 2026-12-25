import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { HouseStyleId } from "@/presets/styles";
import { createFur } from "./furShader";

/** One creature, six suits. The face never moves; only what it is made of changes. */

export interface Suit {
  group: THREE.Group;
  balls: THREE.Object3D[];
  lids: THREE.Object3D[];
  arcs: THREE.Object3D[];
  sway?: THREE.Vector3;
  tick?: (time: number, pixelRatio: number) => void;
}

const HALF = { x: 1, y: 0.95, z: 0.82 };
const EYE = { x: 0.41, y: 0.29, r: 0.275 };
const BAR = { w: 0.185, base: -0.64, xs: [-0.465, -0.155, 0.155, 0.465], hs: [0.21, 0.48, 0.34, 0.21] };

export const EYE_CENTRES = [-EYE.x, EYE.x].map((x) => new THREE.Vector3(x, EYE.y, HALF.z + EYE.r * 0.8));
export const EYE_RADIUS = EYE.r;
const ARC = 0.72;

/** A cube with soft, slightly swollen sides and exact normals. */
function superbox(n: number, segments = 28): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(2, 2, 2, segments, segments, segments);
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const slope = (q: number, half: number) => (Math.sign(q) * Math.abs(q) ** (n - 1)) / half;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const k = (Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (-1 / n);
    v.multiplyScalar(k);
    position.setXYZ(i, v.x * HALF.x, v.y * HALF.y, v.z * HALF.z);
    v.set(slope(v.x, HALF.x), slope(v.y, HALF.y), slope(v.z, HALF.z)).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return geometry;
}

function paint(
  width: number,
  height: number,
  draw: (c: CanvasRenderingContext2D) => void,
  colour = false,
): THREE.CanvasTexture {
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

/** The pupil is painted at the pole of the eyeball, so turning the ball moves the gaze. */
function eyeTexture(white: string, pupil: string, size = 0.245): THREE.CanvasTexture {
  const texture = paint(
    8,
    512,
    (c) => {
      c.fillStyle = white;
      c.fillRect(0, 0, 8, 512);
      c.fillStyle = pupil;
      c.fillRect(0, 0, 8, 512 * size);
    },
    true,
  );
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

const speckle = (strength: number) =>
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

const brushed = () =>
  paint(512, 512, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      const g = Math.random() > 0.5 ? 255 : 0;
      c.fillStyle = `rgba(${g},${g},${g},${Math.random() * 0.2})`;
      c.fillRect(Math.random() * 512 - 90, Math.random() * 512, 60 + Math.random() * 320, 1);
    }
  });

const thread = () =>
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

function flat(color: string): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}

/** Matte stock with almost no shine, so card, felt and clay keep their colour. */
function rough(color: string, extra: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.95,
    metalness: 0,
    specularIntensity: 0.12,
    envMapIntensity: 0.34,
    ...extra,
  });
}

function glossy(extra: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, ...extra });
}

/** Ink outline: the shape again, pushed out along its normals and seen from behind. */
function inkMaterial(width: number, seed: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uWidth: { value: width }, uSeed: seed, uInk: { value: new THREE.Color("#111822") } },
    vertexShader: /* glsl */ `
      uniform float uWidth; uniform float uSeed;
      void main(){
        float w = sin(position.x*5.1+uSeed*2.3)*sin(position.y*4.3+uSeed*1.7)*sin(position.z*4.7+uSeed);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position+normal*uWidth*(1.+.55*w),1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main(){ gl_FragColor = vec4(uInk,1.); 
        #include <colorspace_fragment>
      }`,
  });
}

/** Flat tone with a grainy or hatched shade side, for the two drawn styles. */
function tone(kind: "hatch" | "riso", light: string, shade: string, ratio: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLight: { value: new THREE.Color(light) },
      uShade: { value: new THREE.Color(shade) },
      uRatio: ratio,
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      void main(){ vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:
      /* glsl */ `
      uniform vec3 uLight; uniform vec3 uShade; uniform float uRatio; varying vec3 vN;
      float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        float l = dot(normalize(vN),normalize(vec3(-.5,.62,.62)));
        vec2 px = gl_FragCoord.xy/uRatio;
        vec3 col;` +
      (kind === "hatch"
        ? /* glsl */ `
        float wave = sin(px.y*.09)*1.4;
        float line = abs(fract((px.x+px.y*.9+wave)/7.)-.5)*2.;
        float ink = smoothstep(.66,.84,line)*smoothstep(.5,.2,l);
        col = mix(uLight,uShade,ink);`
        : /* glsl */ `
        float g = h21(floor(px*1.35));
        float s = smoothstep(.46,.3,l+(g-.5)*.42);
        col = mix(uLight,uShade,s);
        col = mix(col,vec3(1.,.93,.88),step(.965,g)*.5);`) +
      /* glsl */ `
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
}

interface FaceMaterials {
  ball: THREE.Material;
  lid: THREE.Material;
  rim: THREE.Material;
  socket: THREE.Material | null;
  bar: THREE.Material;
  outline?: THREE.Material;
  plate?: THREE.Material;
  socketTube?: number;
  depth?: number;
}

function addFace(suit: Suit, m: FaceMaterials) {
  const front = HALF.z + (m.depth ?? 0);
  const ballGeometry = new THREE.SphereGeometry(EYE.r, 48, 40).rotateX(Math.PI / 2);
  const lidGeometry = new THREE.SphereGeometry(EYE.r * 1.055, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  const rimGeometry = new THREE.TorusGeometry(EYE.r * 1.055, 0.016, 10, 48).rotateX(Math.PI / 2);
  const socketGeometry = new THREE.TorusGeometry(EYE.r * 1.04, m.socketTube ?? 0.036, 14, 56);
  const arcSpan = Math.PI * 0.78;
  const arcGeometry = new THREE.TorusGeometry(EYE.r * 1.06 * Math.sin(ARC), 0.021, 10, 40, arcSpan).rotateZ(
    -Math.PI / 2 - arcSpan / 2,
  );
  const shine = new THREE.CircleGeometry(0.052, 24);
  const shineSmall = new THREE.CircleGeometry(0.024, 20);

  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(EYE.x * side, EYE.y, front - 0.03);
    const ball = new THREE.Mesh(ballGeometry, m.ball);
    ball.castShadow = true;
    eye.add(ball);
    suit.balls.push(ball);

    const spots: [THREE.CircleGeometry, number, number][] = [
      [shine, -0.32, 0.42],
      [shineSmall, 0.3, -0.24],
    ];
    for (const [geometry, x, y] of spots) {
      const spot = new THREE.Mesh(geometry, flat("#ffffff"));
      const at = new THREE.Vector3(x, y, Math.sqrt(1 - x * x - y * y)).multiplyScalar(EYE.r * 1.012);
      spot.position.copy(at);
      spot.lookAt(at.clone().multiplyScalar(2));
      eye.add(spot);
    }

    // Only seen with the lids shut: a curve that lies on the lid, like a sleeping smile.
    const arc = new THREE.Mesh(arcGeometry, m.rim);
    arc.position.z = EYE.r * 1.06 * Math.cos(ARC);
    arc.visible = false;
    eye.add(arc);
    suit.arcs.push(arc);

    const lid = new THREE.Group();
    const cap = new THREE.Mesh(lidGeometry, m.lid);
    const rim = new THREE.Mesh(rimGeometry, m.rim);
    lid.add(cap, rim);
    eye.add(lid);
    suit.lids.push(lid);

    if (m.socket) {
      const socket = new THREE.Mesh(socketGeometry, m.socket);
      socket.position.z = 0.03;
      eye.add(socket);
    }
    if (m.outline) eye.add(new THREE.Mesh(ballGeometry, m.outline));
    suit.group.add(eye);
  }

  BAR.xs.forEach((x, i) => {
    const geometry = new RoundedBoxGeometry(BAR.w, BAR.hs[i], 0.17, 4, 0.062);
    const bar = new THREE.Mesh(geometry, m.bar);
    bar.position.set(x, BAR.base + BAR.hs[i] / 2, front + 0.02);
    bar.castShadow = true;
    suit.group.add(bar);
    if (m.outline) {
      const line = new THREE.Mesh(geometry, m.outline);
      line.position.copy(bar.position);
      suit.group.add(line);
    }
    if (m.plate) {
      const plate = new THREE.Mesh(new RoundedBoxGeometry(BAR.w + 0.062, BAR.hs[i] + 0.062, 0.1, 4, 0.049), m.plate);
      plate.position.set(x, bar.position.y, front + 0.012);
      suit.group.add(plate);
    }
  });
}

/** A running stitch just inside the edge of each bar, as if it had been sewn on. */
function addStitches(group: THREE.Group, front: number) {
  const spots: { x: number; y: number; turn: number }[] = [];
  BAR.xs.forEach((x, i) => {
    const w = BAR.w / 2 - 0.03;
    const h = BAR.hs[i] / 2 - 0.03;
    const cy = BAR.base + BAR.hs[i] / 2;
    const across = Math.max(2, Math.round((w * 2) / 0.056));
    const down = Math.max(2, Math.round((h * 2) / 0.056));
    for (let k = 0; k < across; k++) {
      const px = x - w + ((k + 0.5) / across) * w * 2;
      spots.push({ x: px, y: cy + h, turn: 0 }, { x: px, y: cy - h, turn: 0 });
    }
    for (let k = 0; k < down; k++) {
      const py = cy - h + ((k + 0.5) / down) * h * 2;
      spots.push({ x: x - w, y: py, turn: Math.PI / 2 }, { x: x + w, y: py, turn: Math.PI / 2 });
    }
  });
  const mesh = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.0085, 0.022, 3, 8).rotateZ(Math.PI / 2),
    rough("#3f69ff", { roughness: 0.6 }),
    spots.length,
  );
  const dummy = new THREE.Object3D();
  spots.forEach((s, i) => {
    dummy.position.set(s.x, s.y, front);
    dummy.rotation.set(0, 0, s.turn);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(mesh);
}

function sew(): Suit {
  const suit: Suit = { group: new THREE.Group(), balls: [], lids: [], arcs: [] };
  const fur = createFur(superbox(5.2), {
    root: "#0b1a66",
    mid: "#3560f7",
    tip: "#a9c1ff",
    length: 0.19,
    density: 60,
    shells: 30,
    face: {
      eyes: new THREE.Vector3(EYE.x, EYE.y, EYE.r),
      bars: BAR.xs.map((x, i) => new THREE.Vector4(x, BAR.base + BAR.hs[i] / 2, BAR.w / 2, BAR.hs[i] / 2)),
    },
  });
  suit.group.add(fur.mesh);
  suit.sway = fur.sway;
  const weave = thread();
  weave.repeat.set(2.2, 2.2);
  addFace(suit, {
    ball: glossy({ map: eyeTexture("#ffffff", "#0a0f18") }),
    lid: rough("#2f56ee", { bumpMap: speckle(0.5), bumpScale: 1.4 }),
    rim: rough("#0f1f66"),
    socket: rough("#14267e", { bumpMap: weave, bumpScale: 1.2 }),
    bar: rough("#ffffff", { roughness: 0.62, bumpMap: weave, bumpScale: 3.2, envMapIntensity: 0.4 }),
    depth: 0.045,
  });
  addStitches(suit.group, HALF.z + 0.152);
  return suit;
}

function draw(): Suit {
  const suit: Suit = { group: new THREE.Group(), balls: [], lids: [], arcs: [] };
  const seed = { value: 0 };
  const ratio = { value: 1 };
  const geometry = superbox(5.6);
  const paper = tone("hatch", "#ffffff", "#111822", ratio);
  suit.group.add(new THREE.Mesh(geometry, paper), new THREE.Mesh(geometry, inkMaterial(0.042, seed)));
  addFace(suit, {
    ball: new THREE.MeshBasicMaterial({ map: eyeTexture("#ffffff", "#111822"), toneMapped: false }),
    lid: flat("#ffffff"),
    rim: flat("#111822"),
    socket: flat("#111822"),
    socketTube: 0.021,
    bar: flat("#ffffff"),
    outline: inkMaterial(0.028, seed),
    plate: flat("#111822"),
    depth: 0.01,
  });
  suit.tick = (time, pixelRatio) => {
    seed.value = Math.floor(time * 7) * 1.37;
    ratio.value = pixelRatio;
  };
  return suit;
}

function print(): Suit {
  const suit: Suit = { group: new THREE.Group(), balls: [], lids: [], arcs: [] };
  const ratio = { value: 1 };
  const geometry = superbox(5.6);
  const orange = tone("riso", "#ff6a2b", "#d93a1c", ratio);
  suit.group.add(new THREE.Mesh(geometry, orange));
  // A second plate, slightly out of register.
  const plate = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: "#2746d8", side: THREE.BackSide, toneMapped: false }));
  plate.position.set(0.085, -0.05, -0.12);
  suit.group.add(plate);
  addFace(suit, {
    ball: new THREE.MeshBasicMaterial({ map: eyeTexture("#fffaf5", "#1c2a78"), toneMapped: false }),
    lid: orange,
    rim: flat("#1c2a78"),
    socket: flat("#1c2a78"),
    bar: tone("riso", "#fffaf5", "#ffd9c4", ratio),
    depth: 0.005,
  });
  suit.tick = (_time, pixelRatio) => {
    ratio.value = pixelRatio;
  };
  return suit;
}

function build(): Suit {
  const suit: Suit = { group: new THREE.Group(), balls: [], lids: [], arcs: [] };
  const fibre = speckle(0.34);
  fibre.repeat.set(1.4, 1.4);
  const r = 0.34;
  const w = HALF.x;
  const h = HALF.y;
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  const layers = 6;
  const depth = (HALF.z * 2) / layers;
  const card = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 0.05,
    bevelEnabled: true,
    bevelSize: 0.018,
    bevelThickness: 0.018,
    bevelSegments: 2,
    curveSegments: 14,
  });
  const colours = ["#f29a00", "#ffb700", "#f5a300", "#ffbe0a", "#f29d00", "#ffb300"];
  colours.forEach((colour, i) => {
    const slab = new THREE.Mesh(card, rough(colour, { bumpMap: fibre, bumpScale: 0.9 }));
    const last = i === layers - 1;
    slab.position.set(last ? 0 : Math.sin(i * 2.4) * 0.03, last ? 0 : Math.cos(i * 3.1) * 0.022, -HALF.z + i * depth);
    slab.rotation.z = last ? 0 : Math.sin(i * 4.7) * 0.022;
    slab.castShadow = slab.receiveShadow = true;
    suit.group.add(slab);
  });
  const clay = speckle(0.6);
  clay.repeat.set(1, 1);
  addFace(suit, {
    ball: rough("#ffffff", { map: eyeTexture("#fbf6ee", "#20242d"), bumpMap: clay, bumpScale: 1.6, roughness: 0.82 }),
    lid: rough("#f2a81d", { bumpMap: fibre, bumpScale: 0.9 }),
    rim: rough("#8f5a08"),
    socket: rough("#ee7f35", { bumpMap: clay, bumpScale: 1.6 }),
    bar: rough("#fbf6ee", { bumpMap: clay, bumpScale: 2.2 }),
    depth: 0,
  });
  return suit;
}

function pour(): Suit {
  const suit: Suit = { group: new THREE.Group(), balls: [], lids: [], arcs: [] };
  const jelly = new THREE.MeshPhysicalMaterial({
    color: "#e2fff4",
    roughness: 0.07,
    transmission: 0.94,
    thickness: 1.25,
    ior: 1.24,
    attenuationColor: new THREE.Color("#5ff0bf"),
    attenuationDistance: 1.35,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  });
  const body = new THREE.Mesh(superbox(4.2), jelly);
  body.renderOrder = 1;
  suit.group.add(body);
  const bubble = new THREE.SphereGeometry(1, 20, 16);
  for (const [x, y, z, s] of [
    [-0.62, 0.62, 0.1, 0.06],
    [0.7, -0.1, 0.2, 0.08],
    [0.12, 0.72, 0, 0.045],
    [-0.7, -0.5, 0.1, 0.05],
  ]) {
    const mesh = new THREE.Mesh(bubble, flat("#ffffff"));
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(s);
    suit.group.add(mesh);
  }
  addFace(suit, {
    ball: glossy({ map: eyeTexture("#ffffff", "#0b2a24") }),
    lid: glossy({ color: "#5fe0b6", roughness: 0.14 }),
    rim: rough("#0f6b51", { roughness: 0.4 }),
    socket: glossy({ color: "#2fbf93", roughness: 0.16 }),
    bar: glossy({ color: "#ffffff", roughness: 0.12 }),
    depth: 0.01,
  });
  return suit;
}

function machine(): Suit {
  const suit: Suit = { group: new THREE.Group(), balls: [], lids: [], arcs: [] };
  const lines = brushed();
  const steel = new THREE.MeshPhysicalMaterial({
    color: "#cfd6e0",
    metalness: 1,
    roughness: 0.33,
    anisotropy: 0.8,
    bumpMap: lines,
    bumpScale: 1.1,
  });
  const body = new THREE.Mesh(superbox(6.6), steel);
  body.castShadow = body.receiveShadow = true;
  suit.group.add(body);
  const dark = rough("#1a212c", { roughness: 0.4, metalness: 0.6 });
  const head = new THREE.CylinderGeometry(0.062, 0.07, 0.05, 24).rotateX(Math.PI / 2);
  const slot = new THREE.BoxGeometry(0.088, 0.018, 0.02);
  for (const [x, y, turn] of [
    [-0.8, 0.75, 0.4],
    [0.8, 0.75, -0.7],
    [-0.8, -0.75, 1.1],
    [0.8, -0.75, 0.1],
  ]) {
    const screw = new THREE.Group();
    const top = new THREE.Mesh(head, new THREE.MeshStandardMaterial({ color: "#eef2f7", metalness: 1, roughness: 0.18 }));
    const cut = new THREE.Mesh(slot, dark);
    cut.position.z = 0.02;
    screw.add(top, cut);
    screw.position.set(x * 0.94, y * 0.94, HALF.z - 0.03);
    screw.rotation.z = turn;
    suit.group.add(screw);
  }
  addFace(suit, {
    ball: glossy({ map: eyeTexture("#ffffff", "#0a0f18") }),
    lid: new THREE.MeshStandardMaterial({ color: "#aab3c0", metalness: 1, roughness: 0.3 }),
    rim: dark,
    socket: new THREE.MeshStandardMaterial({ color: "#5b6574", metalness: 1, roughness: 0.22 }),
    bar: glossy({ color: "#ffffff", roughness: 0.2 }),
    depth: 0.005,
  });
  return suit;
}

const BUILDERS: Record<HouseStyleId, () => Suit> = { draw, sew, print, build, pour, machine };

export function buildSuit(id: HouseStyleId): Suit {
  return BUILDERS[id]();
}

export function chrome(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#f4f7fb", metalness: 1, roughness: 0.05 });
}
