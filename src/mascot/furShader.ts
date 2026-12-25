import * as THREE from "three";

/**
 * Shell fur. The base geometry is drawn once per shell as an instance. Each
 * shell sits a little further out and keeps only the pixels that belong to a
 * strand at that height, so the stack reads as hair.
 */

interface FaceMask {
  eyes: THREE.Vector3; // x offset, y, radius
  bars: THREE.Vector4[]; // centre x, centre y, half width, half height
}

interface FurOptions {
  root: string;
  mid: string;
  tip: string;
  length: number;
  density: number;
  shells: number;
  face?: FaceMask;
}

const NOISE = /* glsl */ `
  float hash13(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  vec3 hash33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
  float vnoise(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
    return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
`;

const VERTEX = /* glsl */ `
  attribute float aShell;
  uniform float uLength;
  uniform vec3 uSway;
  varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying float vH; varying float vTuft;
  ${NOISE}
  void main(){
    vH = aShell;
    vP = position;
    vTuft = vnoise(position*4.6);
    vec3 wob = vec3(vnoise(position*3.3), vnoise(position*3.3+17.), vnoise(position*3.3+41.)) - .5;
    vW = wob;
    float len = uLength*(.72+.56*vnoise(position*2.6+7.));
    vec3 dir = normalize(normal + wob*1.05);
    // Movement turns a strand but never makes it longer, so the shells stay close and the fur stays dense.
    vec3 sway = uSway*(.8/(.8+length(uSway)));
    vec3 bent = dir + (sway + vec3(0.,-.34,0.))*aShell;
    vec3 p = position + normalize(bent)*len*aShell;
    vec4 world = modelMatrix*vec4(p,1.);
    vN = normalize(mat3(modelMatrix)*normalize(normal + wob*.9));
    vV = normalize(cameraPosition-world.xyz);
    gl_Position = projectionMatrix*viewMatrix*world;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uRoot; uniform vec3 uMid; uniform vec3 uTip;
  uniform float uDensity; uniform float uFace;
  uniform vec3 uEyes; uniform vec4 uBars[4];
  varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying float vH; varying float vTuft;
  ${NOISE}
  float trim(vec3 p){
    float d = length(vec2(abs(p.x)-uEyes.x, p.y-uEyes.y)) - uEyes.z;
    for(int i=0;i<4;i++){
      vec2 q = abs(p.xy-uBars[i].xy)-uBars[i].zw;
      d = min(d, length(max(q,0.))+min(max(q.x,q.y),0.));
    }
    return mix(1., mix(.12,1.,smoothstep(-.01,.17,d)), smoothstep(.1,.5,p.z));
  }
  void main(){
    float cap = uFace > .5 ? trim(vP) : 1.;
    if (vH > cap+.002) discard;
    // Bend the strand grid a little so rows never line up.
    vec3 q = vP*uDensity + vW*4.;
    vec3 cell = floor(q);
    vec3 r = hash33(cell);
    vec3 o = fract(q)-.5-(r-.5)*.5;
    float reach = (.5+.5*r.y)*cap;
    float k = vH/reach;
    if (vH > .001 && length(o) > .62*(1.-k*k)) discard;

    vec3 N = normalize(vN);
    vec3 L = normalize(vec3(-.42,.78,.62));
    float wrap = dot(N,L)*.5+.5;
    float light = wrap*wrap*1.18+.13;
    float depth = mix(.3,1.,smoothstep(0.,.85,vH/max(cap,.2)));
    vec3 col = mix(uRoot,uMid,smoothstep(.0,.55,vH));
    col = mix(col,uTip,smoothstep(.4,1.,vH)*(.3+.6*r.z));
    col *= light*depth*mix(.72,1.2,vTuft)*(.86+.28*r.x);
    float rim = pow(1.-max(dot(N,normalize(vV)),0.),2.6);
    col += uTip*rim*(.16+.5*max(dot(N,vec3(0.,.7,-.2)),0.))*vH;
    gl_FragColor = vec4(col,1.);
    #include <colorspace_fragment>
  }
`;

export interface Fur {
  mesh: THREE.Mesh;
  sway: THREE.Vector3;
}

export function createFur(base: THREE.BufferGeometry, options: FurOptions): Fur {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(base.index);
  geometry.setAttribute("position", base.getAttribute("position"));
  geometry.setAttribute("normal", base.getAttribute("normal"));
  // Outer shells first, so the depth test can skip hidden inner pixels.
  const heights = new Float32Array(options.shells);
  for (let i = 0; i < options.shells; i++) heights[i] = 1 - i / (options.shells - 1);
  geometry.setAttribute("aShell", new THREE.InstancedBufferAttribute(heights, 1));
  geometry.instanceCount = options.shells;

  const sway = new THREE.Vector3();
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uRoot: { value: new THREE.Color(options.root) },
      uMid: { value: new THREE.Color(options.mid) },
      uTip: { value: new THREE.Color(options.tip) },
      uLength: { value: options.length },
      uDensity: { value: options.density },
      uSway: { value: sway },
      uFace: { value: options.face ? 1 : 0 },
      uEyes: { value: options.face?.eyes ?? new THREE.Vector3() },
      uBars: {
        value: options.face?.bars ?? [0, 1, 2, 3].map(() => new THREE.Vector4()),
      },
    },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, sway };
}
