// Gegenstaende: Sicherungen, Mandelwasser, Batterien, Ausgang mit Sicherungskasten
import * as THREE from '../lib/three.module.js';
import { DING_VS, DING_FS } from './shaders.js';
import { naechst, C } from './welt.js';
const V = THREE.Vector3;
export class Dinge {
  constructor(tex, U, welt, J) {
    this.U = U; this.welt = welt; this.gruppe = new THREE.Group(); this.liste = []; this.t = tex; this.licht = () => ({ S: [new V(), new V(), new V()], D: [new V(), new V(), new V()] }); this.dyn = [];
    const m = (t, farbe, mat = [1, 1, 1, 0], metall = 0, o = {}) => ({ t, farbe, mat, metall, ...o });
    const K = this.K = { blech: m(tex.metall, [.80, .80, .78], [2, .6, .55, 0], 1), messing: m(tex.metall, [.95, .70, .32], [3, .5, .5, 0], 1), dunkel: m(tex.metall, [.10, .10, .10], [2, .8, 1.1, 0], 0), lack: m(tex.tuer, [.62, .66, .60], [1, 1, 1, 0], .0), keramik: m(tex.leiste, [.85, .82, .74], [1, .3, .35, 0], 0), glas: m(tex.leiste, [.55, .62, .60], [1, .1, .12, 0], 0, { alpha: .30 }), wasser: m(tex.leiste, [.86, .88, .84], [1, .1, .10, 0], 0, { alpha: .42 }), rot: m(tex.leiste, [.62, .05, .04], [1, .3, .4, 0], 0), gelb: m(tex.leiste, [.75, .55, .08], [1, .3, .5, 0], 0), gluehen: m(tex.leiste, [.2, .1, .02], [1, 0, 1, 0], 0, { glow: [9, 3.6, .7] }), gruen: m(tex.leiste, [.02, .2, .06], [1, 0, 1, 0], 0, { glow: [.25, 4.2, 1.1] }), aus: m(tex.leiste, [.10, .02, .02], [1, 0, .5, 0], 0, { glow: [.7, .02, .02] }), hell: m(tex.leiste, [1, 1, 1], [1, 0, 1, 0], 0, { glow: [26, 27, 25] }) };
    const cyl = (r, h, s = 28, r2 = r) => new THREE.CylinderGeometry(r2, r, h, s), box = (a, b, c) => new THREE.BoxGeometry(a, b, c); this.box = box; this.cyl = cyl;
    this._laden(tex.moebel); const kisten = [];
    for (const [i, [x, z]] of J.sicherungen.entries()) { // Umzugskarton mit Industriesicherung
      const g = new THREE.Group(), w = [0, .12, -.1, 3.2, .06][i % 5]; { const n = 'cardboard_box_01', m = new THREE.Mesh(this.geo[n], this._mat({ t: tex.moebel[n].t, farbe: [1, 1, 1], mat: [1, 1, 1, 0], metall: 0, ao: .8 })); g.add(m); } const s = new THREE.Group(); s.position.y = .335 + .083; s.rotation.z = .0;
      this._teil(s, cyl(.034, .11), K.glas, 0, .025, 0); this._teil(s, cyl(.005, .10, 8), K.gluehen, 0, .025, 0); this._teil(s, cyl(.038, .035), K.messing, 0, -.045, 0); this._teil(s, cyl(.038, .035), K.messing, 0, .095, 0); this._teil(s, cyl(.012, .025, 16), K.messing, 0, .125, 0); this._teil(s, cyl(.020, .02), K.blech, 0, -.072, 0);
      this._setz(g, x, z, w, 'karton', null); const f = new THREE.Group(); f.add(s); this._setz(f, x, z, w, 'sicherung', s); kisten.push({ x, z, hx: .17, hz: .22 });
    }
    for (const [i, [x, z]] of J.wasser.entries()) { const g = new THREE.Group(), P = [[0, 0], [.034, 0], [.037, .006], [.037, .15], [.034, .165], [.016, .195], [.015, .21], [0, .21]].map(q => new THREE.Vector2(...q)); this._teil(g, new THREE.LatheGeometry(P, 32), K.wasser, 0, 0, 0); this._teil(g, cyl(.0175, .018), K.keramik, 0, .218, 0); this._teil(g, new THREE.CylinderGeometry(.0375, .0375, .06, 32, 1, true), K.gelb, 0, .085, 0); this._setz(g, x, z, i, 'wasser', g); }
    for (const [i, [x, z]] of J.batterien.entries()) { const g = new THREE.Group(); for (const q of [-.022, .022]) { this._teil(g, cyl(.0165, .056), K.dunkel, q, .030, 0); this._teil(g, cyl(.0168, .018), K.messing, q, .049, 0); this._teil(g, cyl(.005, .006, 12), K.blech, q, .061, 0); } g.scale.setScalar(1.5); this._setz(g, x, z, i * 2, 'batterie', g); }
    this._ausgang(J.ausgang); this._moebel(tex.moebel, J.moebel); this.stuecke.push(...kisten);
  }
  _laden(M) { const geo = this.geo = {}; for (const n in M) { const b = M[n].b, d = new DataView(b), v = d.getUint32(0, true), i = d.getUint32(4, true), g = geo[n] = new THREE.BufferGeometry(); let o = 8; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, o, v * 3), 3)); o += v * 12; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b, o, v * 2), 2)); o += v * 8; g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o, v * 4), 4, true)); o += v * 4; g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, o, i), 1)); g.computeBoundingBox(); } }
  _moebel(M, L) { // gescannte Gegenstaende von Poly Haven
    this.stuecke = []; const geo = this.geo;
    for (const [n, x, y, z, r] of L) { const g = new THREE.Group(), m = new THREE.Mesh(geo[n], this._mat({ t: M[n].t, farbe: [1, 1, 1], mat: [1, 1, 1, 0], metall: 0, ao: y > 0 ? 0 : .8 })); m.position.y = y; g.add(m); this._setz(g, x, z, r, 'moebel', null); const bb = geo[n].boundingBox, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), hx = bb.max.x * c + bb.max.z * s, hz = bb.max.x * s + bb.max.z * c; if (y === 0) this.stuecke.push({ x, z, hx: hx * .92, hz: hz * .92 }); }
  }
  schieben(p, r) { for (const s of this.stuecke) { const dx = naechst(p.x - s.x), dz = naechst(p.z - s.z); if (Math.abs(dx) > s.hx + r || Math.abs(dz) > s.hz + r) continue; const qx = Math.max(-s.hx, Math.min(s.hx, dx)), qz = Math.max(-s.hz, Math.min(s.hz, dz)); let ex = dx - qx, ez = dz - qz; const e = Math.hypot(ex, ez); if (e >= r) continue; if (e < 1e-4) { if (s.hx - Math.abs(dx) < s.hz - Math.abs(dz)) p.x += Math.sign(dx || 1) * (s.hx - Math.abs(dx) + r); else p.z += Math.sign(dz || 1) * (s.hz - Math.abs(dz) + r); } else { p.x += ex / e * (r - e); p.z += ez / e * (r - e); } } }
  _mat(k) { const u = this.U, v = x => ({ value: x }); return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DING_VS, fragmentShader: DING_FS, transparent: !!k.alpha, depthWrite: !k.alpha, side: k.alpha ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...u, uPC: v(null), uPD: v(null), tA: v(k.t.farbe), tNo: v(k.t.normal), tR: v(k.t.rau), uMat: v(new THREE.Vector4(...k.mat)), uFarbe: v(new V(...k.farbe)), uGlow: v(new V(...(k.glow || [0, 0, 0]))), uMetall: v(k.metall), uAlpha: v(k.alpha || 1), uAO: v(k.ao || 0) } }); }
  _teil(g, geo, k, x = 0, y = 0, z = 0, r) { const m = new THREE.Mesh(geo, this._mat(k)); m.position.set(x, y, z); if (r) m.rotation.set(...r); g.add(m); return m; }
  _setz(g, x, z, dreh, art, dreht) { g.userData = { x, z }; g.rotation.y = dreh; this.gruppe.add(g); const l = this.licht(); g.traverse(o => { if (o.isMesh) { o.material.uniforms.uPC.value = l.S; o.material.uniforms.uPD.value = l.D; } }); const d = { g, x, z, art, l, dreht, da: true }; this.liste.push(d); return d; }
  _ausgang([x, z]) {
    const g = new THREE.Group(), K = this.K, box = this.box; this.tuerOrt = { x, z: z + .15 + .9 }; const d = .02;
    // Zarge
    for (const s of [-1, 1]) this._teil(g, box(.07, 2.14, .07), K.lack, s * .535, 1.07, d); this._teil(g, box(1.14, .07, .07), K.lack, 0, 2.135, d);
    // heller Raum dahinter (erst bei offener Tuer sichtbar)
    this.hell = this._teil(g, new THREE.PlaneGeometry(1.0, 2.1), K.hell, 0, 1.05, d - .012); this.hell.visible = false;
    const bl = this.blatt = new THREE.Group(); bl.position.set(-.5, 0, d + .01); this._teil(bl, box(1.0, 2.1, .045), K.lack, .5, 1.05, 0); this._teil(bl, box(.86, .20, .006), K.blech, .5, .16, .025); 
    this._teil(bl, box(.66, .055, .05), K.blech, .5, 1.04, .06); for (const s of [.22, .78]) this._teil(bl, box(.07, .10, .075), K.dunkel, s, 1.04, .05); for (const y of [.25, 1.05, 1.85]) this._teil(g, this.cyl(.012, .12, 14), K.blech, -.512, y, d + .035);
    this._teil(bl, box(.24, .55, .008), K.dunkel, .5, 1.58, .023); g.add(bl);
    // EXIT-Schild aus echter Geometrie
    const sch = new THREE.Group(); sch.position.set(0, 2.36, .06); this._teil(sch, box(.52, .20, .06), K.keramik); const F = { E: ['0,0,1,5', '0,0,3,1', '0,2,3,1', '0,4,3,1'], X: null, I: ['1,0,1,5'], T: ['0,4,3,1', '1,0,1,5'] }, u = .024; [...'EXIT'].forEach((b, i) => { const ox = -.185 + i * .098; if (b === 'X') { for (const r of [.52, -.52]) this._teil(sch, box(u, u * 5.4, .01), K.gruen, ox + .036, 0, .034, [0, 0, r]); } else for (const r of F[b]) { const [a, c, w, h] = r.split(',').map(Number); this._teil(sch, box(w * u, h * u, .01), K.gruen, ox + (a + w / 2) * u, (c + h / 2 - 2.5) * u, .034); } }); g.add(sch);
    // Sicherungskasten rechts neben der Tuer
    const k = new THREE.Group(); k.position.set(.98, 1.38, .06); this._teil(k, box(.40, .52, .10), K.lack, 0, 0, 0); this._teil(k, box(.35, .46, .012), K.dunkel, 0, 0, .052); this._teil(k, box(.02, .52, .36), K.lack, .20, 0, .22, [0, .25, 0]); this.faecher = []; for (let i = 0; i < 5; i++) { const y = .17 - i * .085; this._teil(k, box(.17, .05, .02), K.keramik, -.05, y, .064); const s = new THREE.Group(); this._teil(s, this.cyl(.016, .08), K.glas, 0, 0, 0, [0, 0, 1.571]); this._teil(s, this.cyl(.003, .08, 6), K.gluehen, 0, 0, 0, [0, 0, 1.571]); for (const q of [-.05, .05]) this._teil(s, this.cyl(.018, .025), K.messing, q, 0, 0, [0, 0, 1.571]); s.position.set(-.05, y, .088); s.visible = false; k.add(s); const an = this._teil(k, this.cyl(.009, .012, 14), K.gruen, .10, y, .062, [1.571, 0, 0]), aus = this._teil(k, this.cyl(.009, .012, 14), K.aus, .10, y, .062, [1.571, 0, 0]); an.visible = false; this.faecher.push({ s, an, aus }); } this._teil(k, this.cyl(.02, 1.0, 14), K.blech, 0, .76, 0); g.add(k);
    const q = this._setz(g, x, z + .15, 0, 'ausgang', null); this.ausgang = q; this.offen = 0;
  }
  kasten(n) { this.faecher.forEach((f, i) => { f.s.visible = i < n; f.an.visible = i < n; f.aus.visible = i >= n; }); }
  zurueck(start) { // jede Runde liegen die 5 Sicherungen auf anderen Kartons, mit Abstand zueinander und zum Start
    for (const d of this.liste) d.da = d.art !== 'sicherung'; const frei = this.liste.filter(d => d.art === 'sicherung'), weg = [{ ...start, k: .7 }], ab = (a, b) => Math.hypot(naechst(a.x - b.x), naechst(a.z - b.z));
    for (let n = 0; n < 5; n++) { let best = null, bw = -1; for (const d of frei) { const w = Math.min(...weg.map(q => ab(q, d) * (q.k || 1))) * (.55 + .9 * Math.random()); if (!d.da && w > bw) { bw = w; best = d; } } best.da = true; weg.push(best); }
    this.offen = 0; this.kasten(0);
  }
  update(dt, p, strom, flick, zeit) {
    for (const d of this.liste) { const dx = naechst(d.x - p.x), dz = naechst(d.z - p.z), e = Math.hypot(dx, dz); d.dist = e; d.g.visible = d.da && e < 34; if (!d.g.visible) continue; d.g.position.set(p.x + dx, 0, p.z + dz); this.welt.probe(d.x, d.z + (d.art === 'ausgang' ? .6 : 0), d.l, strom, flick); }
    this.blatt.rotation.y = -this.offen * 1.75; this.hell.visible = this.offen > .01;
  }
}
