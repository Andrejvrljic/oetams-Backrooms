// Renderer: HDR mit MSAA -> Bloom -> AgX, Taschenlampen-Schattenkarte
import * as THREE from '../lib/three.module.js';
import { VOLL_VS, DOWN_FS, UP_FS, ENDE_FS } from './shaders.js';
export const STUFEN = {
  niedrig: { skala: .75, msaa: 2, schatten: 512, schichten: 9, borsten: 24000, bloom: 5 },
  mittel: { skala: 1, msaa: 4, schatten: 1024, schichten: 16, borsten: 52000, bloom: 6 },
  hoch: { skala: 1.5, msaa: 4, schatten: 1536, schichten: 26, borsten: 110000, bloom: 6 },
};
export function uniformen() {
  const v = (x) => ({ value: x }); return { uCam: v(new THREE.Vector3()), uTime: v(0), uMax: v(1), uPower: v(1), uFlick: v(new THREE.Vector3(1, 1, 1)), uDim: v(new THREE.Vector4(0, 0, 7, 0)), uFPos: v(new THREE.Vector3()), uFDir: v(new THREE.Vector3(0, 0, -1)), uFCol: v(new THREE.Vector3()), uFMat: v(new THREE.Matrix4()), tFSh: v(null), tLampen: v(null),
    uOcc: v(Array.from({ length: 12 }, () => new THREE.Vector4())), uFog: v(new THREE.Vector3()), uTint: v(new THREE.Vector3(1, .93, .76)), tLM: v(null), tFl: v(null), tDi: v(null), tDreck: v(null), uPL: v(new THREE.Vector4(0, 0, 0, 1)), uPLc: v(new THREE.Vector3()) };
}
export class Bild {
  constructor(canvas, q) {
    this.q = q; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.kamera = new THREE.PerspectiveCamera(74, 1, .05, 60); this.szene = new THREE.Scene(); this.szene.matrixWorldAutoUpdate = true;
    this.lk = new THREE.PerspectiveCamera(64, 1, .05, 40); this.sRT = new THREE.WebGLRenderTarget(q.schatten, q.schatten, { depthTexture: new THREE.DepthTexture(q.schatten, q.schatten, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.ps = new THREE.Scene(); this.ps.add(this.tri); this.pk = new THREE.Camera();
    const m = (fs, u, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VOLL_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o }), v = x => ({ value: x });
    this.mD = m(DOWN_FS, { t: v(null), px: v(new THREE.Vector2()), erst: v(0) }); this.mU = m(UP_FS, { t: v(null), px: v(new THREE.Vector2()), k: v(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.mE = m(ENDE_FS, { t: v(null), tB: v(null), uRes: v(new THREE.Vector2()), uZeit: v(0), uBel: v(1), uKorn: v(1), uAb: v(0), uRot: v(0), uBlende: v(0), uStoer: v(0), uKam: v(1), tLauf: v(null), uBlut: v(0), uBlutT: v(0) }); this.E = this.mE.uniforms; this.dyn = 1; this.groesse();
  }
  groesse() {
    const w = innerWidth, h = innerHeight; let s = Math.min(devicePixelRatio || 1, this.q.skala) * this.dyn; if (this.fest) s = this.fest; this.r.setPixelRatio(s); this.r.setSize(w, h, false); const W = Math.max(2, Math.floor(w * s)), Hh = Math.max(2, Math.floor(h * s)); this.W = W; this.H = Hh;
    this.kamera.aspect = w / h; this.kamera.fov = w < h ? 86 : 72; this.kamera.updateProjectionMatrix(); this.rt?.dispose(); this.bl?.forEach(b => b.dispose());
    this.rt = new THREE.WebGLRenderTarget(W, Hh, { type: THREE.HalfFloatType, samples: this.q.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.bl = []; let a = W, b = Hh; for (let i = 0; i < this.q.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); }
    this.E.uRes.value.set(W, Hh);
  }
  _voll(mat, ziel) { this.tri.material = mat; this.r.setRenderTarget(ziel); this.r.render(this.ps, this.pk); }
  schatten(U, welt, monster, extra) { // Tiefenbild aus Sicht der Taschenlampe
    const l = this.lk; l.position.copy(U.uFPos.value); l.lookAt(U.uFPos.value.x + U.uFDir.value.x, U.uFPos.value.y + U.uFDir.value.y, U.uFPos.value.z + U.uFDir.value.z); l.updateMatrixWorld(); U.uFMat.value.multiplyMatrices(l.projectionMatrix, l.matrixWorldInverse);
    const tex = U.tFSh.value; U.tFSh.value = null; for (const n of welt.netze) n.material = welt.tiefe; const sicht = []; monster.gruppe.children.forEach(n => { sicht.push(n.visible); n.visible = false; }); for (const [n, , s] of monster.schatten) { n.visible = true; n.material = s; } const ex = extra.visible; extra.visible = false;
    this.r.setRenderTarget(this.sRT); this.r.clear(true, true, false); this.r.render(this.szene, l); for (const n of welt.netze) n.material = n.userData.mat; monster.gruppe.children.forEach((n, i) => n.visible = sicht[i]); for (const [n, m] of monster.schatten) n.material = m; extra.visible = ex; U.tFSh.value = this.sRT.depthTexture;
  }
  zeichnen(U) {
    const r = this.r; r.info.reset(); const f = U.uFog.value; r.setClearColor(new THREE.Color().setRGB(f.x * .55, f.y * .55, f.z * .55), 1); r.setRenderTarget(this.rt); r.clear(); r.render(this.szene, this.kamera);
    let q = this.rt.texture, w = this.W, h = this.H; this.bl.forEach((b, i) => { this.mD.uniforms.t.value = q; this.mD.uniforms.px.value.set(1 / w, 1 / h); this.mD.uniforms.erst.value = i === 0 ? 1 : 0; this._voll(this.mD, b); q = b.texture; w = b.width; h = b.height; });
    for (let i = this.bl.length - 1; i > 0; i--) { const b = this.bl[i]; this.mU.uniforms.t.value = b.texture; this.mU.uniforms.px.value.set(1 / b.width, 1 / b.height); this.mU.uniforms.k.value = .55; this._voll(this.mU, this.bl[i - 1]); }
    this.E.t.value = this.rt.texture; this.E.tB.value = this.bl[0].texture; this._voll(this.mE, null);
  }
}
