import * as THREE from "three";
import { addFins, BARS, BOX, EYE, eyeSpots, FRONT, glossy, superbox, type Suit } from "./parts";

const CORAL = "#ff5548";
const PLUM = "#7c0f56";
const HALF = { x: BOX.w / 2 + 0.03, y: BOX.h / 2 + 0.01, z: FRONT + 0.04 };
const SOFT = 6;
/** How far forward the swollen front is at a point. */
const bulge = (x: number, y: number) => HALF.z * Math.max(0.1, 1 - Math.abs(x / HALF.x) ** SOFT - Math.abs((y - BOX.y) / HALF.y) ** SOFT) ** (1 / SOFT);
const LIDS = { open: -1.45, shut: 1.3 };

/** Wet candy: deep shine, and a hot pink glow where the surface turns away. */
export function wet(colour: string, rim: string, strength: number, extra: THREE.MeshPhysicalMaterialParameters = {}) {
  const material = glossy({ color: colour, ...extra });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: new THREE.Color(rim) };
    shader.fragmentShader = `uniform vec3 uRim;\n${shader.fragmentShader}`.replace(
      "#include <opaque_fragment>",
      `float turn = pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.2);
       outgoingLight = mix(outgoingLight,uRim,clamp(turn*${strength.toFixed(2)},0.,1.));
       #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => `wet${strength}`;
  return material;
}

/** A glass tube with coral inside. The surface tips and swings when the mascot moves. */
function tube(half: number, level: { value: number }, tip: { value: number }) {
  const material = glossy({ color: "#ffffff", envMapIntensity: 0.9 });
  const uniforms = { uHalf: { value: half }, uLevel: level, uTip: tip, uCoral: { value: new THREE.Color(CORAL) }, uPlum: { value: new THREE.Color(PLUM) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vAt;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position;");
    shader.fragmentShader = `uniform float uHalf; uniform float uLevel; uniform float uTip; uniform vec3 uCoral; uniform vec3 uPlum; varying vec3 vAt;\n${shader.fragmentShader}`
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         float facing = abs(dot(normalize(vNormal),normalize(vViewPosition)));
         float top = uLevel+vAt.x*uTip-vAt.x*vAt.x*4.;
         float wet = smoothstep(.008,-.008,vAt.y-top)*smoothstep(.5,.7,facing);
         diffuseColor.rgb = mix(uPlum*mix(.55,1.,facing),uCoral*mix(.82,1.08,facing),wet);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `float streak = smoothstep(.014,.006,abs(vAt.x+.034))*smoothstep(uHalf-.07,uHalf-.1,abs(vAt.y));
         outgoingLight = mix(outgoingLight,vec3(1.,.93,.95),streak*.85);
         #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => "tube";
  return material;
}

export function pour(): Suit {
  const group = new THREE.Group();
  const pink = wet("#ffd3e1", "#ff4fa6", 0.95, { envMapIntensity: 0.75 });
  const body = new THREE.Mesh(superbox(SOFT, HALF, 32), pink);
  body.position.y = BOX.y;
  body.castShadow = body.receiveShadow = true;
  group.add(body);

  const tip = { value: 0 };
  const levels = BARS.map((bar, i) => {
    // Full, but only just, so the first move shows at once.
    const rest = i < 4 ? bar.h / 2 + 0.05 : bar.h * (i === 4 ? 0.02 : 0.1);
    const level = { value: rest };
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(bar.w / 2, bar.h - bar.w, 12, 28), tube(bar.h / 2, level, tip));
    mesh.position.set(bar.x, bar.y + 0.02, (bulge(bar.x, bar.y) + bulge(bar.x, bar.y - bar.h / 2 + 0.05)) / 2 - 0.02);
    mesh.scale.z = 0.9;
    group.add(mesh);
    return { level, rest, half: bar.h / 2, wavy: i > 3 };
  });
  addFins(group, wet(CORAL, "#ff9a5c", 0.5), undefined, 0.3, 0.06);

  const drop = new THREE.SphereGeometry(1, 28, 20);
  const candy = wet("#ff8fbf", "#ff3f9a", 0.9);
  const drops = [
    [-1.2, 0.36, 0.5, 0.1],
    [-1.24, 0.06, 0.62, 0.05],
    [1.2, 0.62, 0.3, 0.08],
    [0.98, 0.86, 0.2, 0.05],
    [-0.9, 0.86, 0.4, 0.065],
  ].map(([x, y, z, r]) => {
    const mesh = new THREE.Mesh(drop, candy);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(r);
    group.add(mesh);
    return { mesh, y };
  });

  const ball = new THREE.SphereGeometry(EYE.r, 48, 36);
  const cap = new THREE.SphereGeometry(EYE.r * 1.04, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  const white = wet("#fff0f5", "#ff6fb4", 0.8, { envMapIntensity: 0.7 });
  const lid = wet("#ff9cc8", "#ff4fa3", 0.7, { side: THREE.DoubleSide });
  const plum = glossy({ color: "#5c0a45", roughness: 0.04 });
  const z = HALF.z - 0.12;
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.set(EYE.x * side, EYE.y - 0.01, z + (side > 0 ? 0.02 : 0));
    const white3d = new THREE.Mesh(ball, white);
    white3d.castShadow = true;
    // The pupil is a drop of its own, half sunk into the eye.
    const gaze = new THREE.Group();
    const pupil = new THREE.Mesh(drop, plum);
    pupil.scale.set(0.175, 0.175, 0.085);
    pupil.position.z = EYE.r - 0.022;
    gaze.add(pupil);
    const cover = new THREE.Group();
    cover.add(new THREE.Mesh(cap, lid));
    eye.add(white3d, gaze, cover);
    group.add(eye);
    return { gaze, cover };
  });

  const sway = new THREE.Vector3();
  let stir = 0;
  return {
    group,
    eyes: eyeSpots(z + EYE.r * 0.7),
    look: (x, y, lids, blank) => {
      for (const { gaze, cover } of eyes) {
        gaze.rotation.set(y * 1.1 + 0.12, x * 0.9, 0);
        gaze.visible = !blank && lids < 0.95;
        cover.rotation.x = THREE.MathUtils.lerp(LIDS.open, LIDS.shut, lids);
        cover.visible = lids > 0.02;
      }
    },
    // The glass stays as it is. The liquid inside rises and falls.
    pulse: (pulse, lively) => {
      stir = lively;
      levels.forEach(({ level, rest, half }, i) => {
        level.value += lively * (half * (pulse[i] * 1.9 - 0.85) - rest);
      });
    },
    sway,
    tick: (time) => {
      tip.value = sway.x * 0.35 + Math.sin(time * 2.1) * 0.12 + Math.sin(time * 6.5) * 0.28 * stir;
      levels.forEach(({ level, rest, wavy }, i) => {
        level.value = rest + (wavy ? Math.sin(time * 1.3 + i * 2) * 0.035 + sway.y * 0.04 : 0);
      });
      drops.forEach(({ mesh, y }, i) => {
        mesh.position.y = y + Math.sin(time * 1.6 + i * 1.7) * 0.035;
      });
    },
  };
}
