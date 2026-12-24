// Blut im Raum: Laeufe an Waenden, Lachen, Schleifspuren, Tatzenabdruecke, fallende Tropfen. Dazu weiche Schatten unter beweglichen Moebeln.
import * as THREE from '../lib/three.module.js';
import { FLECK_VS, FLECK_FS, TROPF_VS, TROPF_FS } from './shaders.js';
import { naechst, mod, L, C, N } from './welt.js';
const V = THREE.Vector3, MAXF = 420, RING0 = 130, RING1 = 370, MAXT = 90;
export const ART = { lauf: 0, lache: 1, tropfen: 2, schleif: 3, tatze: 4, hieb: 5, schatten: 6 };
const zufall = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export class Blut {
  constructor(U, tex, welt, flaechen) {
    this.U = U; this.welt = welt; this.gruppe = new THREE.Group(); this.n = 0; this.ring = RING0; this.schattenN = RING1; this.laeufe = [];
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = MAXF; g.boundingSphere = new THREE.Sphere(new V(), 99);
    const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a = { P: at('iP', 3), U: at('iU', 3), V: at('iV', 3), A: at('iA', 4) };
    const m = (gl, src, dst) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FLECK_VS, fragmentShader: FLECK_FS, uniforms: { ...U, tLauf: { value: tex.laeufer }, uGlanzP: { value: gl } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: src, blendDst: dst, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    for (const [i, ma] of [m(0, THREE.ZeroFactor, THREE.SrcColorFactor), m(1, THREE.OneFactor, THREE.OneFactor)].entries()) { const n = new THREE.Mesh(g, ma); n.frustumCulled = false; n.renderOrder = 1 + i; this.gruppe.add(n); }
    const t = this.tg = new THREE.InstancedBufferGeometry(); t.setAttribute('position', g.attributes.position); t.setIndex(g.index); t.instanceCount = MAXT; t.boundingSphere = g.boundingSphere; const bt = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXT * k), k); a.setUsage(THREE.DynamicDrawUsage); t.setAttribute(n, a); return a; }; this.t = { P: bt('iP', 3), V: bt('iV', 3), G: bt('iG', 1) };
    this.tropf = Array.from({ length: MAXT }, () => ({ an: false, p: new V(), v: new V(), g: 0 })); const tn = new THREE.Mesh(t, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: TROPF_VS, fragmentShader: TROPF_FS, uniforms: { ...U, uFarbe: { value: new V(.42, .012, .010) } }, side: THREE.DoubleSide })); tn.frustumCulled = false; this.gruppe.add(tn);
    this._verteilen(flaechen);
  }
  _setz(i, art, p, u, v, z, start, s) { const a = this.a; a.P.setXYZ(i, ...p); a.U.setXYZ(i, ...u); a.V.setXYZ(i, ...v); a.A.setXYZW(i, art, z, start, s); this.neu = true; }
  boden(art, x, z, dreh, bx, bz, staerke = 1, zuf = Math.random(), start = this.U.uTime.value, fest = false) { let i; if (fest) i = this.n++; else { i = this.ring++; if (this.ring >= RING1) this.ring = RING0; } const c = Math.cos(dreh), s = Math.sin(dreh); this._setz(i, art, [mod(x, L), .004 + (i % 9) * .0004, mod(z, L)], [c * bx, 0, -s * bx], [s * bz, 0, c * bz], zuf, start, staerke); return i; }
  wand(art, x, y, z, n, bx, by, zuf, start) { const i = this.n++; this._setz(i, art, [x + n[0] * (.004 + (i % 5) * .0005), y, z + n[2] * (.004 + (i % 5) * .0005)], [n[2] * bx, 0, -n[0] * bx], [0, by, 0], zuf, start, 1); return i; }
  // breite, freie Wandstuecke zum Bemalen
  plaetze(flaechen) { const NO = [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]], aus = []; for (const [cx, cz, sd, len, y0, y1] of flaechen) { if (len < 6 || y0 > .01 || y1 < 2.6) continue; const lx = sd >= 2, n = NO[sd], eb = sd === 0 ? (cx + 1) * C : sd === 1 ? cx * C : sd === 2 ? (cz + 1) * C : cz * C, eb2 = sd === 0 ? cx * C : sd === 1 ? (cx + 1) * C : sd === 2 ? cz * C : (cz + 1) * C; void eb2;
      for (let a = 3; a <= len - 3; a += 3) { const s = ((lx ? cx : cz) + a) * C, x = lx ? s : eb, z = lx ? eb : s; if (this.welt.frei[mod(Math.floor((z + n[2] * 1.05) / C), N) * N + mod(Math.floor((x + n[0] * 1.05) / C), N)]) aus.push({ x, z, n }); } } return aus; }
  _verteilen(flaechen) {
    const r = zufall(41), P = this.wandOrte = this.plaetze(flaechen); for (let i = P.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [P[i], P[k]] = [P[k], P[i]]; }
    const M = this.welt.J.moebel, nehmen = (ab, moebelAb = 1.1) => { for (let i = 0; i < P.length; i++) { const p = P[i]; if (this._weg.some(q => Math.hypot(naechst(q.x - p.x), naechst(q.z - p.z)) < ab) || M.some(m => Math.hypot(naechst(m[1] - p.x), naechst(m[3] - p.z)) < moebelAb)) continue; P.splice(i, 1); this._weg.push(p); return p; } return null; };
    this._weg = [{ x: this.welt.J.ausgang[0], z: this.welt.J.ausgang[1] }];
    for (let k = 0; k < 34; k++) { const p = nehmen(4.2); if (!p) break; const hieb = k % 3 === 1, y = hieb ? 1.05 : 1.12 + r() * .25; const i = this.wand(hieb ? ART.hieb : ART.lauf, p.x, y, p.z, p.n, hieb ? .55 : .60, hieb ? .95 : 1.05, r(), 1e9); this.laeufe.push({ i, x: p.x, z: p.z, n: p.n, los: false });
      if (k % 2 === 0) this.boden(ART.lache, p.x + p.n[0] * .30, p.z + p.n[2] * .30, r() * 6.3, .40 + r() * .2, .34 + r() * .16, .9, r(), -99, true); }
    // Schleifspuren: jemand wurde weggezogen
    this.tropfstellen = []; let g = 0; for (let k = 0; k < 400 && g < 9; k++) { const x = r() * L, z = r() * L, a = r() * 6.283, dx = Math.sin(a), dz = Math.cos(a), w = this.welt; if (w.strahl(x, z, dx, dz, 5) < 4.4 || w.strahl(x, z, -dx, -dz, 1) < .9 || !w.frei[Math.floor(z / C) * N + Math.floor(x / C)] || M.some(m => Math.hypot(naechst(m[1] - x), naechst(m[3] - z)) < 2)) continue; g++;
      for (let q = 0; q < 3; q++) this.boden(ART.schleif, x + dx * (q * 1.25 + .5), z + dz * (q * 1.25 + .5), a - Math.PI / 2 + (r() - .5) * .2, .85, .26 + r() * .06, .95 - q * .18, r(), -99, true); this.boden(ART.lache, x, z, r() * 6, .62, .5, 1.1, r(), -99, true); if (g < 7) this.tropfstellen.push({ x: x + .1, z, t: r() * 2 }); }
  }
  tropfen(x, y, z, g = .005, v) { const t = this.tropf.find(q => !q.an); if (!t) return; t.an = true; t.p.set(x, y, z); if (v) t.v.copy(v); else t.v.set(0, 0, 0); t.g = g; }
  schatten(k, x, z, r, s = .5) { const i = RING1 + k; if (i < MAXF) this._setz(i, ART.schatten, [mod(x, L), .003, mod(z, L)], [r, 0, 0], [0, 0, r], 0, 0, s); }
  alleZurueck() { for (let i = RING0; i < RING1; i++) this.a.A.setW(i, 0); for (const l of this.laeufe) { l.los = false; this.a.A.setZ(l.i, 1e9); } this.neu = true; }
  nass(x, z) { return this.tropfstellen.some(s => Math.hypot(naechst(s.x - x), naechst(s.z - z)) < .7); }
  loslaufen(l) { l.los = true; this.neu = true; this.a.A.setZ(l.i, this.U.uTime.value - .8); }
  // cam: Spieler; aufprall(d): Tropfen trifft in d Metern Entfernung auf
  update(dt, cam, aufprall) {
    for (const l of this.laeufe) { const dx = naechst(l.x - cam.x), dz = naechst(l.z - cam.z); if (!l.los) { if (Math.hypot(dx, dz) < 6.5 && dx * l.n[0] + dz * l.n[2] < 0) this.loslaufen(l); } }
    for (const s of this.tropfstellen) { s.t -= dt; if (s.t < 0) { s.t = .7 + Math.random() * 1.8; const x = cam.x + naechst(s.x - cam.x), z = cam.z + naechst(s.z - cam.z); if (Math.hypot(x - cam.x, z - cam.z) < 16) this.tropfen(x + (Math.random() - .5) * .05, 2.69, z + (Math.random() - .5) * .05, .006); } }
    let k = 0; for (const t of this.tropf) { if (t.an) { t.v.y -= 9.81 * dt; t.p.addScaledVector(t.v, dt); if (t.p.y < .01) { t.an = false; const d = Math.hypot(t.p.x - cam.x, t.p.z - cam.z), g = t.g * (3.2 + Math.random() * 2.6) * Math.min(1.6, .7 + Math.abs(t.v.y) * .16); this.boden(ART.tropfen, t.p.x, t.p.z, Math.random() * 6.3, g, g, 1); aufprall?.(d, t.p); if (Math.abs(t.v.y) > 4) for (let q = 0; q < 2; q++) this.tropfen(t.p.x, .02, t.p.z, .0022, new V((Math.random() - .5) * 1.1, 1 + Math.random(), (Math.random() - .5) * 1.1)); } }
      this.t.P.setXYZ(k, t.p.x, t.p.y, t.p.z); this.t.V.setXYZ(k, t.v.x, t.v.y, t.v.z); this.t.G.setX(k, t.an ? t.g : 0); k++; }
    for (const a of Object.values(this.t)) a.needsUpdate = true; if (this.neu) { for (const a of Object.values(this.a)) a.needsUpdate = true; this.neu = false; }
  }
}
