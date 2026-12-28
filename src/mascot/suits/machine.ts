import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { addFins, BARS, BOX, drum, EYE, eyeSpots, flat, FRONT, glossy, paint, pillars, roundedRect, slab, stretch, type Suit } from "./parts";

const LIME = "#c9f73a";

/** Soft light on black glass: one upright beam near the right edge, and a dim floor. */
const beam = () =>
  paint(
    512,
    312,
    (c) => {
      c.fillStyle = "#000000";
      c.fillRect(0, 0, 512, 312);
      const floor = c.createLinearGradient(0, 0, 0, 312);
      floor.addColorStop(0, "rgba(90,96,92,0)");
      floor.addColorStop(1, "rgba(90,96,92,0.22)");
      c.fillStyle = floor;
      c.fillRect(0, 0, 512, 312);
      const light = c.createLinearGradient(444, 0, 490, 0);
      light.addColorStop(0, "rgba(255,255,255,0)");
      light.addColorStop(0.35, "rgba(214,216,212,0.62)");
      light.addColorStop(0.7, "rgba(170,172,170,0.4)");
      light.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = light;
      c.fillRect(444, 0, 46, 312);
    },
    true,
  );

const halo = () =>
  paint(
    128,
    128,
    (c) => {
      const glow = c.createRadialGradient(64, 64, 26, 64, 64, 64);
      glow.addColorStop(0, "rgba(190,240,60,0.55)");
      glow.addColorStop(1, "rgba(190,240,60,0)");
      c.fillStyle = glow;
      c.fillRect(0, 0, 128, 128);
    },
    true,
  );

export const steelLines = () => {
  const map = paint(256, 256, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) {
      const g = Math.random() > 0.5 ? 255 : 0;
      c.fillStyle = `rgba(${g},${g},${g},${Math.random() * 0.16})`;
      c.fillRect(Math.random() * 256, 0, 1, 256);
    }
  });
  map.repeat.set(2, 2);
  return map;
};

export function machine(): Suit {
  const group = new THREE.Group();
  const bumpMap = steelLines();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const frame = new THREE.MeshPhysicalMaterial({ color: "#3a3f4a", metalness: 1, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const glass = glossy({ color: "#07080a", roughness: 0.16, emissive: "#ffffff", emissiveMap: beam(), emissiveIntensity: 0.75, envMapIntensity: 0.5 });
  const pane = { w: BOX.w - 0.17, h: BOX.h - 0.17 };
  add(slab(roundedRect(BOX.w, BOX.h, BOX.r), BOX.d, 0.07), frame, 0, BOX.y, FRONT);
  add(slab(roundedRect(pane.w, pane.h, BOX.r - 0.085), 0.03, 0, pane), glass, 0, BOX.y, FRONT + 0.004);
  // A hairline of light where the pane meets the frame.
  const edge = roundedRect(pane.w, pane.h, BOX.r - 0.085)
    .getPoints(12)
    .map((p) => new THREE.Vector3(p.x, p.y, 0));
  const hairline = new THREE.CatmullRomCurve3(edge, true, "catmullrom", 0.01);
  add(new THREE.TubeGeometry(hairline, 260, 0.0045, 6, true), flat("#c4c9d4"), 0, BOX.y, FRONT + 0.006).castShadow = false;

  const bright = new THREE.MeshStandardMaterial({ color: "#e8ebf1", metalness: 0.8, roughness: 0.25 });
  const dark = flat("#1a1c22");
  for (const [sx, sy, turn] of [
    [-1, 1, 0.5],
    [1, 1, 1.25],
    [-1, -1, -0.8],
    [1, -1, 0],
  ]) {
    const screw = new THREE.Group();
    screw.position.set(sx * (BOX.w / 2 - 0.13), BOX.y + sy * (BOX.h / 2 - 0.13), FRONT + 0.012);
    screw.rotation.z = turn;
    add(drum(0.03, 0.02), bright, 0, 0, 0, screw);
    add(new THREE.BoxGeometry(0.044, 0.009, 0.006), dark, 0, 0, 0.01, screw);
    group.add(screw);
  }

  // Cooling slots down both sides, and a lamp that shows it is running.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) add(new RoundedBoxGeometry(0.02, 0.52, 0.05, 2, 0.008), dark, side * (BOX.w / 2), 0.2, -0.5 + i * 0.12);
    add(new RoundedBoxGeometry(0.02, 0.05, 0.22, 2, 0.008), flat(LIME), side * (BOX.w / 2), 0.34, 0.45).castShadow = false;
  }

  const steel = new THREE.MeshPhysicalMaterial({ color: "#a9aebe", metalness: 0.9, roughness: 0.3, bumpMap, bumpScale: 0.5 });
  const lit = new THREE.MeshPhysicalMaterial({ color: "#f3f5ff", metalness: 0.2, roughness: 0.3, emissive: "#dfe5ff", emissiveIntensity: 0.5 });
  const lime = flat(LIME);
  const shine = flat("#eef0f8");
  const bars = pillars(group).map((pillar, i) => {
    const { w, h } = BARS[i];
    const metal = (i === BARS.length - 1 ? lit : steel).clone();
    add(new RoundedBoxGeometry(w, h, 0.15, 3, 0.024), metal, 0, h / 2 - 0.02, 0.075, pillar);
    const rim = shine.clone();
    add(slab(roundedRect(w + 0.008, h + 0.008, 0.024), 0.02), rim, 0, h / 2 - 0.02, 0.022, pillar).castShadow = false;
    add(new THREE.BoxGeometry(w * 0.86, 0.012, 0.03), lime, BARS[i].x, BARS[i].y - h / 2 - 0.024, FRONT + 0.03).castShadow = false;
    return { pillar, metal, rim, cold: metal.color.clone(), dim: metal.emissive.clone(), glow: metal.emissiveIntensity };
  });
  const neon = { skin: new THREE.Color("#b6ee1e"), light: new THREE.Color("#9fe000"), rim: new THREE.Color("#eaffa0"), steel: shine.color.clone() };
  addFins(group, new THREE.MeshPhysicalMaterial({ color: "#7d828f", metalness: 0.9, roughness: 0.34, bumpMap, bumpScale: 0.5 }), undefined, 0.2, 0.014);

  const black = glossy({ color: "#030304", roughness: 0.25, envMapIntensity: 0.4 });
  const glow = new THREE.MeshBasicMaterial({ map: halo(), transparent: true, depthWrite: false, toneMapped: false });
  const lens = new THREE.MeshPhysicalMaterial({ color: "#000000", transparent: true, opacity: 0.12, roughness: 0.02, clearcoat: 1, depthWrite: false });
  const glint = flat("#ffffff", { transparent: true, opacity: 0.55, depthWrite: false });
  const tick = new THREE.BoxGeometry(0.024, 0.018, 0.3);
  const grip = new THREE.MeshStandardMaterial({ color: "#5b606c", metalness: 0.8, roughness: 0.4 });
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.set(EYE.x * side, EYE.y, FRONT + 0.06);
    group.add(eye);
    const light = add(new THREE.PlaneGeometry(EYE.r * 3.1, EYE.r * 3.1), glow, 0, 0, -0.05, eye);
    light.castShadow = light.receiveShadow = false;
    add(drum(EYE.r + 0.004, 0.4), black, 0, 0, 0, eye);
    const ticks = new THREE.InstancedMesh(tick, grip, 22);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (EYE.r + 0.014), Math.sin(a) * (EYE.r + 0.014), 0);
      dummy.rotation.z = a;
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    eye.add(ticks);
    // The lit ring and its hole. Shut, they thin to a line of light.
    const iris = new THREE.Group();
    iris.position.z = 0.202;
    add(new THREE.CircleGeometry(EYE.r - 0.008, 56), lime, 0, 0, 0, iris).castShadow = false;
    const pupil = add(new THREE.CircleGeometry(0.205, 48), black, 0, 0, 0.004, iris);
    pupil.castShadow = false;
    eye.add(iris);
    const dome = add(new THREE.SphereGeometry(EYE.r - 0.004, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), lens, 0, 0, 0.205, eye);
    dome.scale.z = 0.26;
    dome.castShadow = false;
    const arc = add(new THREE.RingGeometry(EYE.r * 0.72, EYE.r * 0.78, 28, 1, -0.75, 1.35), glint, 0, 0, 0.285, eye);
    arc.castShadow = arc.receiveShadow = false;
    return { iris, pupil, light };
  });

  return {
    group,
    eyes: eyeSpots(FRONT + 0.26),
    // The taller a bar gets, the brighter its lamp burns.
    pulse: (levels, lively) => {
      bars.forEach(({ pillar, metal, rim, cold, dim, glow }, i) => {
        const on = lively * (0.3 + 0.7 * levels[i]);
        pillar.scale.y = stretch(BARS[i].h, levels[i], lively);
        metal.color.lerpColors(cold, neon.skin, on);
        metal.emissive.lerpColors(dim, neon.light, lively);
        metal.emissiveIntensity = glow + (on * 0.95 - glow) * lively;
        rim.color.lerpColors(neon.steel, neon.rim, on);
      });
    },
    look: (x, y, lids, blank) => {
      const dx = Math.sin(x) * 1.5;
      const dy = -Math.sin(y) * 1.7;
      const far = Math.max(1, Math.hypot(dx, dy));
      for (const { iris, pupil, light } of eyes) {
        pupil.position.set((dx / far) * 0.105, (dy / far) * 0.105, 0.004);
        pupil.visible = !blank;
        iris.scale.y = Math.max(0.07, 1 - lids);
        light.visible = !blank && lids < 0.8;
      }
    },
  };
}
