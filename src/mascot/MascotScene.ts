import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { HouseStyleId } from "@/presets/styles";
import { createFur, type Fur } from "./furShader";
import { buildSuit, chrome, type Suit } from "./materials";

/** A damped spring. Everything that moves in the scene is one of these. */
class Spring {
  x: number;
  v = 0;
  target: number;
  constructor(
    private stiffness: number,
    private damping: number,
    start = 0,
  ) {
    this.x = this.target = start;
  }
  step(dt: number): number {
    this.v += ((this.target - this.x) * this.stiffness - this.v * this.damping) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

class Helix extends THREE.Curve<THREE.Vector3> {
  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const a = t * Math.PI * 2 * 5.5;
    return target.set(Math.cos(a) * 0.2, (t - 0.5) * 0.78, Math.sin(a) * 0.2);
  }
}

interface Prop {
  object: THREE.Object3D;
  home: THREE.Vector3;
  radius: number;
  phase: number;
  spin: number;
  x: Spring;
  y: Spring;
  fur?: Fur;
  /** Only the metal spring: how far it is stretched. */
  coil?: Spring;
  touched?: boolean;
}

export interface Pose {
  yaw?: number;
  pitch?: number;
  roll?: number;
  lids?: number; // 0 open, 1 closed
  gazeX?: number;
  gazeY?: number;
  blank?: boolean; // turn the pupils away, for stickers that draw their own
}

interface MascotOptions {
  canvas: HTMLCanvasElement;
  style: HouseStyleId;
  props?: boolean;
  zoom?: number;
  /** Accept a software renderer. Only for making the poster images. */
  slow?: boolean;
}

/** The space the whole group needs, in scene units. Posters are drawn at this ratio. */
const FRAME = { width: 3.96, height: 3.12 };

const REST = { yaw: -0.36, pitch: 0.11, roll: 0.085 };
const LEAN = THREE.MathUtils.degToRad(8);
const IDLE_AFTER = 20;
const SHADOW_BLOBS = 6;
/** How near the pointer must be to set the metal spring off, in scene units. */
const COIL_REACH = 0.46;

export class MascotScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);
  private body = new THREE.Group();
  private squash = new THREE.Group();
  private suits = new Map<HouseStyleId, Suit>();
  private suit: Suit;
  private props: Prop[] = [];
  private blobs: THREE.Vector4[] = [];
  private hit: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private ratio = 1;
  private zoom: number;
  /** Width over height of the place the mascot fills. The canvas itself is larger. */
  private aspect = 1;
  /** That place as a share of the canvas. */
  private inner = new THREE.Vector2(1, 1);

  private time = 0;
  private lastActive = 0;
  private nextBlink = 2.4;
  private blinkUntil = 0;
  private pointer = new THREE.Vector2(0, 0);
  private pointerInside = false;
  private dragging = false;

  private leanX = new Spring(70, 9);
  private leanY = new Spring(70, 9);
  private turnX = new Spring(60, 6.5);
  private turnY = new Spring(60, 6.5);
  private gazeX = new Spring(170, 15);
  private gazeY = new Spring(170, 15);
  private squish = new Spring(260, 9);
  private hop = new Spring(190, 13);
  private lids = new Spring(420, 34);
  private swayX = new Spring(80, 7);
  private swayY = new Spring(80, 7);

  private frameTimes: number[] = [];

  constructor(options: MascotOptions) {
    this.zoom = options.zoom ?? 1;
    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: !options.slow,
    });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.setClearColor(0x000000, 0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();

    const key = new THREE.DirectionalLight("#ffffff", 2.5);
    key.position.set(-3, 5, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -1.8;
    key.shadow.camera.right = key.shadow.camera.top = 1.8;
    key.shadow.radius = 5;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    const fill = new THREE.DirectionalLight("#cfe0ff", 0.9);
    fill.position.set(4, 1, 2);
    this.scene.add(key, fill);

    // Scaling happens from the feet, so a squash stays on the floor.
    this.squash.position.y = -0.95;
    this.body.position.y = 0.95;
    this.squash.add(this.body);
    this.scene.add(this.squash);

    this.suit = this.wear(options.style);
    this.suit.group.visible = true;

    this.hit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 1.8), new THREE.MeshBasicMaterial());
    this.hit.visible = false;
    this.body.add(this.hit);

    if (options.props !== false) {
      this.addShadow();
      this.addProps();
    }
  }

  /** Per-material light levels only count when the environment is set on the material itself. */
  private light(object: THREE.Object3D) {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.envMap = this.scene.environment;
      }
    });
  }

  private wear(id: HouseStyleId): Suit {
    let suit = this.suits.get(id);
    if (!suit) {
      suit = buildSuit(id);
      suit.group.visible = false;
      this.light(suit.group);
      this.suits.set(id, suit);
      this.body.add(suit.group);
    }
    return suit;
  }

  private addShadow() {
    for (let i = 0; i < SHADOW_BLOBS; i++) this.blobs.push(new THREE.Vector4(0, 0, 1, 0));
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 6),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uBlobs: { value: this.blobs }, uColor: { value: new THREE.Color("#1d2f5c") } },
        vertexShader: /* glsl */ `varying vec2 vPos; void main(){ vPos = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          uniform vec4 uBlobs[${SHADOW_BLOBS}]; uniform vec3 uColor; varying vec2 vPos;
          void main(){
            float a = 0.;
            for(int i=0;i<${SHADOW_BLOBS};i++){
              vec2 d = (vPos-vec2(uBlobs[i].x,-uBlobs[i].y))/(uBlobs[i].z*vec2(1.,.8));
              a += uBlobs[i].w*exp(-dot(d,d)*2.);
            }
            a *= smoothstep(1.86,1.2,abs(vPos.x))*smoothstep(1.62,1.1,-vPos.y)*smoothstep(2.1,1.2,vPos.y);
            gl_FragColor = vec4(uColor,min(a,.62));
            #include <colorspace_fragment>
          }`,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.0;
    this.scene.add(shadow);
  }

  private addProps() {
    const furBall = (radius: number, root: string, mid: string, tip: string) =>
      createFur(new THREE.SphereGeometry(radius, 36, 26), {
        root,
        mid,
        tip,
        length: radius * 0.36,
        density: 66,
        shells: 26,
      });
    const orange = furBall(0.31, "#8a2703", "#ff7420", "#ffcf97");
    const blue = furBall(0.17, "#0b1a66", "#3560f7", "#a9c1ff");
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.29, 64, 44), chrome());
    const spring = new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 260, 0.04, 14), chrome());
    spring.rotation.set(0.35, 0.2, 0.55);

    const place = (object: THREE.Object3D, x: number, y: number, z: number, radius: number, spin: number, fur?: Fur) => {
      object.position.set(x, y, z);
      this.light(object);
      this.scene.add(object);
      this.props.push({
        object,
        home: new THREE.Vector3(x, y, z),
        radius,
        phase: this.props.length * 1.9,
        spin,
        x: new Spring(46, 7),
        y: new Spring(46, 7),
        fur,
      });
    };
    place(orange.mesh, -1.2, -0.63, 0.98, 0.38, 0, orange);
    place(blue.mesh, 1.32, 1.02, 0.1, 0.2, 0, blue);
    place(ball, 1.3, -0.68, 0.86, 0.29, 0);
    place(spring, -1.32, 0.92, -0.25, 0.24, 0.5);
    const metal = this.props[this.props.length - 1];
    metal.coil = new Spring(310, 4.4);
    metal.y = new Spring(150, 5);
  }

  /** Pointer distance from a prop, at the depth of that prop. */
  private apart(prop: Prop, x: number, y: number) {
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(13)) * (this.camera.position.z - prop.home.z);
    const dx = prop.object.position.x - x * halfHeight * this.aspect;
    const dy = prop.object.position.y - y * halfHeight;
    return { dx, dy, d: Math.hypot(dx, dy) || 0.001 };
  }

  /** Squash the metal spring and let go. */
  private boing(prop: Prop, force: number) {
    if (!prop.coil) return;
    prop.coil.v -= force;
    prop.y.v += force * 0.16;
  }

  /** True when the point is on the metal spring. */
  onSpring(x: number, y: number): boolean {
    return this.props.some((prop) => prop.coil && this.apart(prop, x, y).d < COIL_REACH);
  }

  /** A tap on the metal spring. */
  pluck() {
    this.lastActive = this.time;
    for (const prop of this.props) this.boing(prop, 11);
  }

  /** Fit the mascot to a box. `bleed` is extra canvas on every side, so nothing is cut off when it moves. */
  resize(width: number, height: number, ratio: number, bleed = 0) {
    if (width < 2 || height < 2) return;
    const full = { width: width + bleed * 2, height: height + bleed * 2 };
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(full.width, full.height, false);
    this.aspect = width / height;
    this.inner.set(width / full.width, height / full.height);
    this.camera.aspect = full.width / full.height;
    // A wider view for the extra canvas, with the mascot at the same size in the middle.
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(13)) / this.inner.y));
    // Keep both the height and the width of the group in frame.
    // Alone, the mascot is centred. With its props it needs room for the shadow below.
    const floor = this.props.length > 0;
    const tall = (floor ? FRAME.height : 3) / this.zoom;
    const wide = FRAME.width / this.zoom / this.aspect;
    const distance = Math.max(tall, wide) / 2 / Math.tan(THREE.MathUtils.degToRad(13));
    this.camera.position.set(0, distance * 0.13, distance);
    this.camera.lookAt(0, floor ? -0.07 : 0, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Pointer in canvas space: -1 to 1 inside, further when it is elsewhere on the page. */
  setPointer(x: number, y: number, inside: boolean) {
    if (this.time - this.lastActive > IDLE_AFTER) this.blink();
    this.lastActive = this.time;
    this.pointer.set(x, y);
    this.pointerInside = inside;
  }

  /** True when the point is on the body, so the page can show a grab cursor. */
  touches(x: number, y: number): boolean {
    this.raycaster.setFromCamera(new THREE.Vector2(x, y).multiply(this.inner), this.camera);
    this.hit.visible = true;
    const found = this.raycaster.intersectObject(this.hit, false).length > 0;
    this.hit.visible = false;
    return found;
  }

  press() {
    this.dragging = true;
    this.squish.target = 1;
    this.lastActive = this.time;
  }

  drag(dx: number, dy: number) {
    if (!this.dragging) return;
    this.squish.target = 0.35;
    this.turnY.target = THREE.MathUtils.clamp(this.turnY.target + dx * 0.009, -1.1, 1.1);
    this.turnX.target = THREE.MathUtils.clamp(this.turnX.target + dy * 0.007, -0.6, 0.6);
  }

  release() {
    this.dragging = false;
    this.squish.target = 0;
    this.turnX.target = this.turnY.target = 0;
  }

  private blink() {
    this.blinkUntil = this.time + 0.12;
  }

  /** Change material at once. With `bounce` the new one lands with a small hop. */
  setStyle(id: HouseStyleId, bounce = false) {
    this.lastActive = this.time;
    this.show(id);
    if (!bounce) return;
    this.squish.v += 7;
    this.hop.v = 2.6;
    this.blink();
  }

  private show(id: HouseStyleId) {
    this.suit.group.visible = false;
    this.suit = this.wear(id);
    this.suit.group.visible = true;
  }

  /** Build the other suits ahead of time so the first switch does not stall. */
  async warm(id: HouseStyleId) {
    if (this.suits.has(id)) return;
    // The new suit stays hidden. Compiling reaches hidden meshes too.
    await this.renderer.compileAsync(this.wear(id).group, this.camera, this.scene);
  }

  private step(dt: number) {
    const p = this.pointer;
    const limit = (v: number) => THREE.MathUtils.clamp(v, -1, 1);
    this.leanY.target = limit(p.x) * LEAN;
    this.leanX.target = -limit(p.y) * LEAN * 0.8;
    this.gazeX.target = THREE.MathUtils.clamp(p.x * 0.5, -0.62, 0.5) + 0.2;
    this.gazeY.target = THREE.MathUtils.clamp(-p.y * 0.4, -0.45, 0.45);

    const idle = this.time - this.lastActive > IDLE_AFTER;
    if (this.time > this.nextBlink) {
      this.blink();
      this.nextBlink = this.time + 2.6 + Math.random() * 3.4;
    }
    this.lids.target = this.time < this.blinkUntil ? 1 : idle ? 0.56 : this.squish.x > 0.5 ? 0.45 : 0;

    for (const s of [this.leanX, this.leanY, this.turnX, this.turnY, this.gazeX, this.gazeY, this.squish, this.hop, this.lids]) {
      s.step(dt);
    }
    const drift = (v: number) => THREE.MathUtils.clamp(v, -2.2, 2.2);
    this.swayX.target = drift(-(this.leanY.v + this.turnY.v) * 0.9);
    this.swayY.target = drift((this.leanX.v + this.turnX.v) * 0.5 - this.hop.v * 0.28);
    this.swayX.step(dt);
    this.swayY.step(dt);

    for (const prop of this.props) {
      // Where the pointer meets this prop's depth.
      const { dx, dy, d } = this.apart(prop, p.x, p.y);
      if (prop.coil) {
        // The spring stays put and bounces. The others shy away.
        const touched = this.pointerInside && d < COIL_REACH;
        if (touched && !prop.touched) this.boing(prop, 9);
        prop.touched = touched;
        prop.coil.step(dt);
        prop.y.step(dt);
        continue;
      }
      const reach = 1.05;
      const push = this.pointerInside && d < reach ? (1 - d / reach) * 0.62 : 0;
      prop.x.target = (dx / d) * push;
      prop.y.target = (dy / d) * push;
      prop.x.step(dt);
      prop.y.step(dt);
    }
  }

  private place() {
    const s = this.squish.x;
    this.squash.scale.set(1 + s * 0.1, 1 - s * 0.17, 1 + s * 0.1);
    this.squash.position.y = -0.95 + Math.max(0, this.hop.x) + Math.sin(this.time * 1.7) * 0.012;
    this.body.rotation.set(
      REST.pitch + this.leanX.x + this.turnX.x,
      REST.yaw + this.leanY.x + this.turnY.x,
      REST.roll - this.leanY.x * 0.35,
    );
    this.look(this.gazeX.x, this.gazeY.x, this.lids.x);
    this.suit.sway?.set(this.swayX.x, this.swayY.x, 0);
    this.suit.tick?.(this.time, this.ratio);

    this.props.forEach((prop) => {
      const bob = Math.sin(this.time * 1.25 + prop.phase) * 0.055;
      prop.object.position.set(prop.home.x + prop.x.x, prop.home.y + prop.y.x + bob, prop.home.z);
      if (prop.coil) {
        const s = THREE.MathUtils.clamp(1 + prop.coil.x, 0.42, 1.55);
        // Longer means thinner, so it reads as one piece of wire.
        const w = 1 - (s - 1) * 0.32;
        prop.object.scale.set(w, s, w);
        prop.object.rotation.z = 0.55 + prop.coil.x * 0.22;
      }
      if (prop.spin) prop.object.rotation.y = 0.2 + this.time * prop.spin + prop.x.x;
      prop.fur?.sway.set(-prop.x.v * 0.5, -prop.y.v * 0.5 - Math.cos(this.time * 1.25 + prop.phase) * 0.12, 0);
    });
    this.castShadow();
  }

  private castShadow() {
    if (!this.blobs.length) return;
    const lift = Math.max(0, this.hop.x);
    this.blobs[0].set(0.06, 0, 1.18 + lift * 0.3, 0.42 / (1 + lift * 2));
    this.blobs[1].set(0.12, 0.1, 1.75, 0.16);
    this.props.forEach((prop, i) => {
      const height = Math.max(0, prop.object.position.y - prop.radius + 1);
      this.blobs[i + 2].set(
        prop.object.position.x + 0.05,
        prop.object.position.z,
        prop.radius * (1.25 + height * 0.7),
        0.4 / (1 + height * height * 7),
      );
    });
  }

  private look(x: number, y: number, lids: number) {
    for (const ball of this.suit.balls) ball.rotation.set(y, x, 0);
    for (const lid of this.suit.lids) lid.rotation.x = THREE.MathUtils.lerp(-1.18, 1.3, lids);
    for (const arc of this.suit.arcs) arc.visible = lids > 0.86;
  }

  /** Advance by real time and draw one frame. */
  frame(seconds: number) {
    const dt = Math.min(seconds, 1 / 20);
    this.time += dt;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) this.step(dt / steps);
    this.place();
    this.renderer.render(this.scene, this.camera);
  }

  /** Average frame time in ms once there is enough history, otherwise 0. */
  measure(ms: number): number {
    this.frameTimes.push(ms);
    if (this.frameTimes.length < 50) return 0;
    const average = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    return average;
  }

  /** One still frame, used with reduced motion and for the poster renders. */
  still(pose: Pose = {}) {
    this.place();
    this.body.rotation.set(pose.pitch ?? REST.pitch, pose.yaw ?? REST.yaw, pose.roll ?? REST.roll);
    this.look(pose.gazeX ?? 0.2, pose.blank ? Math.PI : (pose.gazeY ?? 0), pose.lids ?? 0);
    this.renderer.render(this.scene, this.camera);
  }

  /** Where a point on the body lands in the canvas, as 0 to 1 fractions. */
  project(point: THREE.Vector3): { x: number; y: number } {
    this.scene.updateMatrixWorld(true);
    const v = this.body.localToWorld(point.clone()).project(this.camera);
    return { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2 };
  }

  dispose() {
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const list = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of list) material.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
