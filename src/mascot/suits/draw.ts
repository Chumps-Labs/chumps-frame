import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BARS, BOX, drum, EYE, eyeSpots, finPoints, flat, FRONT, paint, pillars, slab, slidingLook, smile, stepped, stretch, type Suit } from "./parts";

export const INK = "#14151c";

/** Marker ink. The line shivers a few times a second, like drawings on twos. */
export function marker(seed: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uSeed: seed, uInk: { value: new THREE.Color(INK) } },
    vertexShader: /* glsl */ `
      uniform float uSeed;
      void main(){
        vec3 p = position;
        float w = sin(p.x*7.1+p.y*5.3+uSeed*2.3)+sin(p.y*11.3-p.x*3.7+p.z*6.+uSeed*1.7);
        p += normal*w*.0032;
        p.xy += vec2(sin(p.y*4.7+uSeed),cos(p.x*4.1+uSeed*1.3))*.0045;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main(){ gl_FragColor = vec4(uInk,1.);
        #include <colorspace_fragment>
      }`,
  });
}

/** Diagonal pen strokes on white, a little uneven. */
export const hatch = (w: number, h: number, colour: string, gap: number, thick: number) =>
  paint(
    Math.round(w * 460),
    Math.round(h * 460),
    (c) => {
      const { width, height } = c.canvas;
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, width, height);
      c.strokeStyle = colour;
      c.lineCap = "round";
      for (let x = -height; x < width + height; x += gap) {
        const off = () => (Math.random() - 0.5) * gap * 0.28;
        c.lineWidth = thick * (0.85 + Math.random() * 0.3);
        c.beginPath();
        c.moveTo(x + off(), height + 6);
        c.quadraticCurveTo(x + height / 2 + off() * 1.6, height / 2, x + height * 0.92 + off(), -6);
        c.stroke();
      }
    },
    true,
  );

type Point = [number, number, number];

/** A pen stroke between two points, running a touch past both ends. */
function stroke(from: Point, to: Point, width: number, over = 0.022): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const along = b.clone().sub(a).normalize().multiplyScalar(over);
  a.sub(along);
  b.add(along);
  const points = [0, 0.33, 0.66, 1].map((t) => {
    const p = a.clone().lerp(b, t);
    if (t > 0 && t < 1) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.014, (Math.random() - 0.5) * 0.014, 0));
    return p;
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, width, 7);
}

export function draw(): Suit {
  const group = new THREE.Group();
  const seed = { value: 0 };
  const ink = marker(seed);
  const white = flat("#ffffff");
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  };
  /** A box drawn by hand: white faces, then its twelve edges. */
  const crate = (x: number, y: number, w: number, h: number, front: number, depth: number, pen: number, faces: THREE.Material | THREE.Material[], skew = 0, parent: THREE.Object3D = group) => {
    add(new THREE.BoxGeometry(w, h, depth), faces, parent).position.set(x, y, front - depth / 2);
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sy]) => [x + (sx * w) / 2, y + (sy * h) / 2 + sx * sy * skew] as const);
    const lines = corners.flatMap(([ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % 4];
      return [
        stroke([ax, ay, front], [bx, by, front], pen),
        stroke([ax, ay, front - depth], [bx, by, front - depth], pen * 0.8),
        stroke([ax, ay, front], [ax, ay, front - depth], pen * 0.8, 0.008),
      ];
    });
    add(mergeGeometries(lines), ink, parent);
  };

  const shade = flat("#ffffff", { map: hatch(BOX.d, BOX.h, INK, 52, 5) });
  crate(0, BOX.y, BOX.w, BOX.h, FRONT, BOX.d, 0.02, [shade, shade, white, white, white, white], 0.008);
  const lines = BARS.map((bar) => hatch(bar.w, bar.h, INK, 19, 9.5));
  const bars = pillars(group);
  BARS.forEach((bar, i) => crate(0, bar.h / 2, bar.w, bar.h, 0.09, 0.085, 0.0105, flat("#ffffff", { map: lines[i] }), 0, bars[i]));

  const red = flat("#ffffff", { map: hatch(1, 1, "#e0402f", 40, 13) });
  for (const side of [-1, 1]) {
    const points = finPoints(side);
    add(slab(new THREE.Shape(points), 0.24), red).position.z = 0.12;
    points.forEach((a, i) => {
      const b = points[(i + 1) % 3];
      for (const z of [0.12, -0.12]) add(stroke([a.x, a.y, z], [b.x, b.y, z], 0.014, 0.01), ink);
    });
  }

  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.set(EYE.x * side, EYE.y, FRONT + (side > 0 ? 0.012 : 0));
    add(drum(EYE.r, 0.34), white, eye);
    // The dark hull behind it draws the outline of the drum's far side.
    add(drum(EYE.r + 0.022, 0.355), flat(INK, { side: THREE.BackSide }), eye);
    add(new THREE.TorusGeometry(EYE.r, 0.021, 8, 64), ink, eye).position.z = 0.17;
    const pupil = new THREE.Group();
    pupil.position.z = 0.176;
    add(new THREE.CircleGeometry(0.177, 40), flat(INK), pupil);
    const shut = smile(ink);
    shut.position.z = 0.176;
    eye.add(pupil, shut);
    group.add(eye);
    return { eye, pupil, shut };
  });

  let drawing = -1;
  return {
    group,
    eyes: eyeSpots(FRONT + 0.17),
    look: slidingLook(eyes, 0.15),
    // The strokes keep their size: a taller bar gets more of them.
    pulse: stepped(9, (levels, lively) =>
      BARS.forEach((bar, i) => {
        bars[i].scale.y = lines[i].repeat.y = stretch(bar.h, levels[i], lively);
      }),
    ),
    tick: (time) => {
      const now = Math.floor(time * 7);
      if (now === drawing) return;
      drawing = now;
      seed.value = now * 1.37;
      lines.forEach((map, i) => map.offset.set(Math.sin(now * 2.1 + i) * 0.012, Math.cos(now * 1.7 + i) * 0.008));
    },
  };
}
