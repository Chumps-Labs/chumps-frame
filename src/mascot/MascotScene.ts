import * as THREE from "three";
import { drained, roomLight } from "./environment";
import type { Look } from "./looks";
import { buildProps, type PropSet } from "./props";
import { buildSuit } from "./suits";
import type { Suit } from "./suits/parts";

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

interface Prop {
  object: THREE.Object3D;
  home: THREE.Vector3;
  radius: number;
  phase: number;
  spin: number;
  x: Spring;
  y: Spring;
  /** Only the spring: how far it is stretched. */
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
  style: Look;
  props?: boolean;
  zoom?: number;
  /** Fewer hairs and smaller shadows, for phones and small machines. */
  light?: boolean;
  /** Accept a software renderer. Only for making the poster images. */
  slow?: boolean;
}

/** The space the whole group needs, in scene units. Posters are drawn at this ratio. */
const FRAME = { width: 3.96, height: 3.12 };

/** Where the big front prop lies. The boxes have bars out to the edge, so it makes room for them. */
const BALL = { fur: -1.2, box: -1.33 };
const REST = { yaw: -0.36, pitch: 0.11, roll: 0.085 };
const LEAN = THREE.MathUtils.degToRad(8);
const IDLE_AFTER = 20;
const SHADOW_BLOBS = 6;
/** How near the pointer must be to set the spring off, in scene units. */
const COIL_REACH = 0.46;

export class MascotScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);
  private body = new THREE.Group();
  private squash = new THREE.Group();
  private suits = new Map<Look, Suit>();
  private warming = new Map<Look, Promise<void>>();
  private suit!: Suit;
  look: Look = "fur";
  private props: Prop[] = [];
  private sets = new Map<Look, PropSet>();
  private set: PropSet | undefined;
  private blobs: THREE.Vector4[] = [];
  private hit: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private zoom: number;
  private readonly light: boolean;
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
  /** The pointer is on the body. */
  pointed = false;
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
  /** 1 while someone points at the body: the bars come alive. */
  private lively = new Spring(46, 13);
  private levels = [0, 0, 0, 0, 0, 0];
  private pulsing = true;
  /** Whether this suit shows shadows at all, and the pose they were last drawn in. */
  private shadowed = false;
  private shaded = new THREE.Vector4();
  private pose = new THREE.Vector4();
  private change = new THREE.Vector4();
  private swayX = new Spring(80, 7);
  private swayY = new Spring(80, 7);

  private frameTimes: number[] = [];

  /**
   * Build the scene in short steps with a rest after each, so the page never freezes while it starts.
   * The shaders are compiled in the background before the first frame.
   */
  static async create(options: MascotOptions, rest: () => Promise<void>): Promise<MascotScene> {
    const lab = new MascotScene(options);
    try {
      await rest();
      lab.scene.environment = await roomLight(lab.renderer, rest);
      lab.addLight();
      await rest();
      lab.suit = lab.wear(options.style);
      await rest();
      if (options.props !== false) {
        lab.addShadow();
        lab.addProps();
      }
      lab.show(options.style);
      await rest();
      await lab.renderer.compileAsync(lab.scene, lab.camera);
      // Asking a shader for its inputs waits for the graphics card, so first let it finish, then ask one by one.
      await drained(lab.renderer);
      for (const program of lab.renderer.info.programs ?? []) {
        program.getUniforms();
        await rest();
      }
      return lab;
    } catch (error) {
      lab.dispose();
      throw error;
    }
  }

  private constructor(options: MascotOptions) {
    this.zoom = options.zoom ?? 1;
    this.light = options.light ?? false;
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
    // Shadows are drawn again only when the body has turned, see `shade`.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setClearColor(0x000000, 0);

    // Scaling happens from the feet, so a squash stays on the floor.
    this.squash.position.y = -0.95;
    this.body.position.y = 0.95;
    this.squash.add(this.body);
    this.scene.add(this.squash);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 1.8), new THREE.MeshBasicMaterial());
    this.hit.visible = false;
    this.body.add(this.hit);
  }

  private addLight() {
    const key = new THREE.DirectionalLight("#ffffff", 2.5);
    key.position.set(-3, 5, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(this.light ? 512 : 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -1.8;
    key.shadow.camera.right = key.shadow.camera.top = 1.8;
    key.shadow.radius = 5;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    const fill = new THREE.DirectionalLight("#cfe0ff", 0.9);
    fill.position.set(4, 1, 2);
    this.scene.add(key, fill);
  }

  /** Per-material light levels only count when the environment is set on the material itself. */
  private lit(object: THREE.Object3D) {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.envMap = this.scene.environment;
      }
    });
  }

  private makeSuit(id: Look): Suit {
    const suit = buildSuit(id, this.light);
    suit.group.visible = false;
    this.lit(suit.group);
    this.suits.set(id, suit);
    this.body.add(suit.group);
    return suit;
  }

  private wear(id: Look): Suit {
    const suit = this.suits.get(id) ?? this.makeSuit(id);
    this.dress(id);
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
    const place = (x: number, y: number, z: number, radius: number, spin = 0) => {
      const object = new THREE.Group();
      this.scene.add(object);
      this.props.push({ object, home: new THREE.Vector3(x, y, z), radius, phase: this.props.length * 1.9, spin, x: new Spring(46, 7), y: new Spring(46, 7) });
    };
    place(BALL.fur, -0.63, 0.98, 0.38);
    place(1.32, 1.02, 0.1, 0.2);
    place(1.3, -0.68, 0.86, 0.29);
    place(-1.32, 0.92, -0.25, 0.24, 0.5);
    const coil = this.props[3];
    coil.object.rotation.set(0.35, 0.2, 0.55);
    coil.coil = new Spring(310, 4.4);
    coil.y = new Spring(150, 5);
  }

  /** Make the four props of a look. They wait, hidden, in the places the props float in. */
  private dress(id: Look) {
    if (!this.props.length || this.sets.has(id)) return;
    const set = buildProps(id, this.light);
    this.sets.set(id, set);
    set.items.forEach((item, i) => {
      item.visible = false;
      this.lit(item);
      this.props[i].object.add(item);
    });
  }

  /** Pointer distance from a prop, at the depth of that prop. */
  private apart(prop: Prop, x: number, y: number) {
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(13)) * (this.camera.position.z - prop.home.z);
    const dx = prop.object.position.x - x * halfHeight * this.aspect;
    const dy = prop.object.position.y - y * halfHeight;
    return { dx, dy, d: Math.hypot(dx, dy) || 0.001 };
  }

  /** Squash the spring and let go. */
  private boing(prop: Prop, force: number) {
    if (!prop.coil) return;
    prop.coil.v -= force;
    prop.y.v += force * 0.16;
  }

  /** True when the point is on the spring. */
  onSpring(x: number, y: number): boolean {
    return this.props.some((prop) => prop.coil && this.apart(prop, x, y).d < COIL_REACH);
  }

  /** A tap on the spring. */
  pluck() {
    this.lastActive = this.time;
    for (const prop of this.props) this.boing(prop, 11);
  }

  /** Fit the mascot to a box. `bleed` is extra canvas on every side, so nothing is cut off when it moves. */
  resize(width: number, height: number, ratio: number, bleed = 0) {
    if (width < 2 || height < 2) return;
    const full = { width: width + bleed * 2, height: height + bleed * 2 };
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
    this.pointed = inside && this.touches(x, y);
    this.lively.target = this.pointed ? 1 : 0;
  }

  /** A finger has no hover. When it lifts, nothing is pointed at any more. */
  leave() {
    this.pointerInside = this.pointed = false;
    this.lively.target = 0;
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
  setStyle(id: Look, bounce = false) {
    this.lastActive = this.time;
    this.show(id);
    if (!bounce) return;
    this.squish.v += 7;
    this.hop.v = 2.6;
    this.props.forEach((prop, i) => {
      prop.y.v += 1.6 + i * 0.35;
      this.boing(prop, 7);
    });
    this.blink();
  }

  private show(id: Look) {
    this.look = id;
    this.suit.group.visible = false;
    this.set?.items.forEach((item) => (item.visible = false));
    this.suit = this.wear(id);
    this.set = this.sets.get(id);
    this.suit.group.visible = true;
    this.set?.items.forEach((item) => (item.visible = true));
    this.pulsing = true;
    this.shadowed = false;
    this.suit.group.traverse((part) => (this.shadowed ||= part.receiveShadow));
    this.shaded.set(9, 9, 9, 9);
    if (this.props.length) this.props[0].home.x = id === "fur" ? BALL.fur : BALL.box;
  }

  /** Build the other suits ahead of time so the first switch does not stall. */
  warm(id: Look, rest?: () => Promise<void>): Promise<void> {
    let ready = this.warming.get(id);
    if (!ready) {
      ready = this.suits.has(id) ? Promise.resolve() : this.ready(id, rest);
      this.warming.set(id, ready);
    }
    return ready;
  }

  private async ready(id: Look, rest?: () => Promise<void>) {
    const suit = this.makeSuit(id);
    await rest?.();
    this.dress(id);
    // They stay hidden. Compiling reaches hidden meshes too.
    await Promise.all([suit.group, ...(this.sets.get(id)?.items ?? [])].map((part) => this.renderer.compileAsync(part, this.camera, this.scene)));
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

    for (const s of [this.leanX, this.leanY, this.turnX, this.turnY, this.gazeX, this.gazeY, this.squish, this.hop, this.lids, this.lively]) {
      s.step(dt);
    }
    const drift = (v: number) => THREE.MathUtils.clamp(v, -2.2, 2.2);
    this.swayX.target = drift(-(this.leanY.v + this.turnY.v) * 0.9);
    this.swayY.target = drift((this.leanX.v + this.turnX.v) * 0.5 - this.hop.v * 0.28);
    this.swayX.step(dt);
    this.swayY.step(dt);

    this.props.forEach((_, i) => {
      const turn = this.set?.turns?.[i];
      const item = this.set?.items[i];
      if (!turn || !item) return;
      item.rotation.x += turn.x * dt;
      item.rotation.y += turn.y * dt;
      item.rotation.z += turn.z * dt;
    });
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
    this.suit.look(this.gazeX.x, this.gazeY.x, THREE.MathUtils.clamp(this.lids.x, 0, 1), false);
    this.suit.sway?.set(this.swayX.x, this.swayY.x, 0);
    this.suit.tick?.(this.time);
    this.set?.tick?.(this.time);
    const lively = THREE.MathUtils.clamp(this.lively.x, 0, 1);
    // One more call after it fades, to put the bars back at rest.
    if (lively > 0.002 || this.pulsing) {
      const t = this.time;
      this.levels = this.levels.map((_, i) => THREE.MathUtils.clamp(0.5 + 0.36 * Math.sin(t * (3 + ((i * 5) % 4) * 0.55) + i * 1.9) + 0.2 * Math.sin(t * 5.3 + i * 2.7), 0, 1));
      this.suit.pulse(this.levels, lively > 0.002 ? lively : 0, t);
      this.pulsing = lively > 0.002;
    }

    this.props.forEach((prop, i) => {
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
      this.set?.fur?.[i]?.sway.set(-prop.x.v * 0.5, -prop.y.v * 0.5 - Math.cos(this.time * 1.25 + prop.phase) * 0.12, 0);
    });
    this.castShadow();
  }

  /** Ask for new shadows, but only for suits that show them and only when something moved enough to see. */
  private shade() {
    if (!this.shadowed) return;
    const { x, y } = this.body.rotation;
    this.pose.set(x, y, this.squish.x * 0.2 + this.lids.x * 0.1, this.gazeX.x + this.gazeY.x);
    if (!this.pulsing && this.change.subVectors(this.pose, this.shaded).lengthSq() < 4e-6) return;
    this.shaded.copy(this.pose);
    this.renderer.shadowMap.needsUpdate = true;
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

  /** Advance by real time and draw one frame. */
  frame(seconds: number) {
    const dt = Math.min(seconds, 1 / 20);
    this.time += dt;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) this.step(dt / steps);
    this.place();
    this.shade();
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
    this.suit.look(pose.gazeX ?? 0.2, pose.gazeY ?? 0, pose.lids ?? 0, pose.blank ?? false);
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  /** Where the eyes land in the canvas, and how big they are, as 0 to 1 fractions of its width. */
  eyes(): { centres: { x: number; y: number }[]; radius: number } {
    this.scene.updateMatrixWorld(true);
    const { at, radius } = this.suit.eyes;
    const land = (point: THREE.Vector3) => {
      const v = this.body.localToWorld(point.clone()).project(this.camera);
      return { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2 };
    };
    const side = land(at[0].clone().setX(at[0].x - radius));
    return { centres: at.map(land), radius: Math.abs(land(at[0]).x - side.x) };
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
