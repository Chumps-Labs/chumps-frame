import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** The parts of the generator that draw. Not public, so everything here copes without them. */
interface Internals {
  _cubeMapGenerator?: { render: (target: THREE.WebGLRenderTarget, level: number, material: THREE.Material) => void };
  _setSize?: (size: number) => void;
  _allocateTarget?: () => THREE.WebGLRenderTarget;
  _getSourceTarget?: (depth?: boolean) => THREE.WebGLRenderTarget;
  _applyPMREM?: (target: THREE.WebGLRenderTarget) => void;
  _blur?: (target: THREE.WebGLRenderTarget, sigma: number) => void;
}

const BLUR = 0.03;

/**
 * Compile the generator's own shaders in the background. Left alone it compiles them while the page
 * stands still, half a second on a plain laptop. Asked to draw with nothing to draw on, it hands over
 * its materials instead.
 */
async function prepare(renderer: THREE.WebGLRenderer, generator: THREE.PMREMGenerator, room: THREE.Scene) {
  const inside = generator as unknown as Internals;
  const drawing = inside._cubeMapGenerator;
  if (!drawing || !inside._setSize || !inside._allocateTarget || !inside._getSourceTarget || !inside._applyPMREM || !inside._blur) return;
  const materials = new Set<THREE.Material>();
  const render = drawing.render;
  let target: THREE.WebGLRenderTarget;
  drawing.render = (_target, _level, material) => void materials.add(material);
  try {
    inside._setSize(256);
    target = inside._allocateTarget();
    inside._getSourceTarget(true);
    inside._blur(target, BLUR);
    inside._applyPMREM(target);
  } finally {
    drawing.render = render;
  }
  const box = new THREE.BoxGeometry();
  const stage = new THREE.Scene();
  for (const material of materials) stage.add(new THREE.Mesh(box, material));
  const camera = new THREE.PerspectiveCamera();
  // Shaders differ between the screen and a texture, so they are compiled as if drawing into one.
  renderer.setRenderTarget(target);
  const ready = [renderer.compileAsync(room, camera), renderer.compileAsync(stage, camera)];
  renderer.setRenderTarget(null);
  await Promise.all(ready);
  box.dispose();
  target.dispose();
}

/** Resolves once the graphics card has done everything it was asked to, without holding up the page. */
export async function drained(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  gl.flush();
  for (let i = 0; i < 200 && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED; i++) {
    await new Promise((resolve) => window.setTimeout(resolve, 10));
  }
  gl.deleteSync(fence);
}

/** Soft light from a bright room, for everything that shines. */
export async function roomLight(renderer: THREE.WebGLRenderer, rest: () => Promise<void>): Promise<THREE.Texture> {
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  await prepare(renderer, generator, room).catch(() => undefined);
  await rest();
  const { texture } = generator.fromScene(room, BLUR);
  generator.dispose();
  room.dispose();
  await drained(renderer);
  return texture;
}
