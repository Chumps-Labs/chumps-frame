import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createFur } from "../furShader";
import { flat, glossy, paint, rough, speckle, stretch, superbox, thread, type Suit } from "./parts";

/** The original Chumps: a soft blue cube with glass eyes and sewn on bars. */

const HALF = { x: 1, y: 0.95, z: 0.82 };
const EYE = { x: 0.41, y: 0.29, r: 0.275 };
const BAR = { w: 0.185, base: -0.64, xs: [-0.465, -0.155, 0.155, 0.465], hs: [0.21, 0.48, 0.34, 0.21] };
const ARC = 0.72;
/** How far the face stands out of the fur. */
const DEPTH = 0.045;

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

interface FaceMaterials {
  ball: THREE.Material;
  lid: THREE.Material;
  rim: THREE.Material;
  socket: THREE.Material;
  bar: THREE.Material;
}

function addFace(group: THREE.Group, m: FaceMaterials) {
  const balls: THREE.Object3D[] = [];
  const lids: THREE.Object3D[] = [];
  const arcs: THREE.Object3D[] = [];
  const front = HALF.z + (DEPTH);
  const ballGeometry = new THREE.SphereGeometry(EYE.r, 48, 40).rotateX(Math.PI / 2);
  const lidGeometry = new THREE.SphereGeometry(EYE.r * 1.055, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  const rimGeometry = new THREE.TorusGeometry(EYE.r * 1.055, 0.016, 10, 48).rotateX(Math.PI / 2);
  const socketGeometry = new THREE.TorusGeometry(EYE.r * 1.04, 0.036, 14, 56);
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
    balls.push(ball);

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
    arcs.push(arc);

    const lid = new THREE.Group();
    const cap = new THREE.Mesh(lidGeometry, m.lid);
    const rim = new THREE.Mesh(rimGeometry, m.rim);
    lid.add(cap, rim);
    eye.add(lid);
    lids.push(lid);

    const socket = new THREE.Mesh(socketGeometry, m.socket);
    socket.position.z = 0.03;
    eye.add(socket);
    group.add(eye);
  }

  const bars = BAR.xs.map((x, i) => {
    const pillar = new THREE.Group();
    pillar.position.set(x, BAR.base, 0);
    group.add(pillar);
    const geometry = new RoundedBoxGeometry(BAR.w, BAR.hs[i], 0.17, 4, 0.062);
    const bar = new THREE.Mesh(geometry, m.bar);
    bar.position.set(0, BAR.hs[i] / 2, front + 0.02);
    bar.castShadow = true;
    pillar.add(bar);
    return pillar;
  });
  return { balls, lids, arcs, bars };
}

/** A running stitch just inside the edge of a bar, as if it had been sewn on. */
function addStitches(pillar: THREE.Group, i: number, front: number) {
  const spots: { x: number; y: number; turn: number }[] = [];
    const w = BAR.w / 2 - 0.03;
    const h = BAR.hs[i] / 2 - 0.03;
    const cy = BAR.hs[i] / 2;
    const across = Math.max(2, Math.round((w * 2) / 0.056));
    const down = Math.max(2, Math.round((h * 2) / 0.056));
    for (let k = 0; k < across; k++) {
      const px = -w + ((k + 0.5) / across) * w * 2;
      spots.push({ x: px, y: cy + h, turn: 0 }, { x: px, y: cy - h, turn: 0 });
    }
    for (let k = 0; k < down; k++) {
      const py = cy - h + ((k + 0.5) / down) * h * 2;
      spots.push({ x: -w, y: py, turn: Math.PI / 2 }, { x: w, y: py, turn: Math.PI / 2 });
    }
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
  pillar.add(mesh);
}

export function fur(light: boolean): Suit {
  const group = new THREE.Group();
  const spots = BAR.xs.map((x, i) => new THREE.Vector4(x, BAR.base + BAR.hs[i] / 2, BAR.w / 2, BAR.hs[i] / 2));
  const coat = createFur(superbox(5.2, HALF, light ? 18 : 24), {
    root: "#0b1a66",
    mid: "#3560f7",
    tip: "#a9c1ff",
    length: 0.19,
    density: 60,
    shells: light ? 20 : 30,
    face: {
      eyes: new THREE.Vector3(EYE.x, EYE.y, EYE.r),
      bars: spots,
    },
  });
  group.add(coat.mesh);
  const weave = thread();
  weave.repeat.set(2.2, 2.2);
  const { balls, lids, arcs, bars } = addFace(group, {
    ball: glossy({ map: eyeTexture("#ffffff", "#0a0f18") }),
    lid: rough("#2f56ee", { bumpMap: speckle(0.5), bumpScale: 1.4 }),
    rim: rough("#0f1f66"),
    socket: rough("#14267e", { bumpMap: weave, bumpScale: 1.2 }),
    bar: rough("#ffffff", { roughness: 0.62, bumpMap: weave, bumpScale: 3.2, envMapIntensity: 0.4 }),
  });
  bars.forEach((bar, i) => addStitches(bar, i, HALF.z + 0.152));
  return {
    group,
    eyes: { at: [-EYE.x, EYE.x].map((x) => new THREE.Vector3(x, EYE.y, HALF.z + EYE.r * 0.8)), radius: EYE.r },
    look: (x, y, lid, blank) => {
      // The pupils are painted on, so turning the eyes right round hides them.
      for (const ball of balls) ball.rotation.set(blank ? Math.PI : y, x, 0);
      for (const cap of lids) cap.rotation.x = THREE.MathUtils.lerp(-1.18, 1.3, lid);
      for (const arc of arcs) arc.visible = lid > 0.86;
    },
    pulse: (levels, lively) => {
      bars.forEach((bar, i) => {
        const h = BAR.hs[i];
        bar.scale.y = stretch(h, levels[i], lively, 0.12, 0.52);
        // The fur parts for the bar as it grows.
        spots[i].w = (h * bar.scale.y) / 2;
        spots[i].y = BAR.base + spots[i].w;
      });
    },
    sway: coat.sway,
  };
}
