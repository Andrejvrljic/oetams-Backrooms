// Das Monster: Skelett mit prozeduraler Animation (Bein-IK), Haut, Fellschichten, einzelne Borsten, Augen, Naehte
import * as THREE from '../lib/three.module.js';
import { MONSTER_VS, MONSTER_FS, STRAHN_VS, STRAHN_FS, AUGE_FS, TIEFE_FS } from './shaders.js';
const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const klemm = (x, a, b) => Math.min(b, Math.max(a, x)), glatt = (a, b, x) => { x = klemm((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function zufall(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function haarKarte() { // Querschnitt tausender Haare: R Hoehe, G Ton, B Bueschel, A Zufall (Teil der Monstertextur)
  const M = 512, d = new Uint8Array(M * M * 4), r = zufall(3), n = 9200, h = new Float32Array(M * M);
  const bn = 26, bu = Array.from({ length: bn * bn }, () => [r(), r(), r()]);
  for (let i = 0; i < n; i++) { const x = r() * M, y = r() * M, l = .45 + .55 * r(), R = 2.3 + 1.5 * r(), t = r(), z = r();
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const px = Math.floor(x) + a, py = Math.floor(y) + b, e = Math.hypot(px + .5 - x, py + .5 - y) / R; if (e >= 1) continue; const v = l * (1 - e * e * .85), k = ((py + M) % M) * M + (px + M) % M; if (v > h[k]) { h[k] = v; d[k * 4] = v * 255; d[k * 4 + 1] = t * 255; d[k * 4 + 3] = z * 255; } } }
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const fx = x / M * bn, fy = y / M * bn; let m = 9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const cx = Math.floor(fx) + b, cy = Math.floor(fy) + a, q = bu[((cy + bn) % bn) * bn + (cx + bn) % bn]; m = Math.min(m, Math.hypot(cx + q[0] - fx, cy + q[1] - fy)); } d[(y * M + x) * 4 + 2] = 255 * klemm(1.15 - m * 1.1, 0, 1); }
  const t = new THREE.DataTexture(d, M, M, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export class Monster {
  constructor(buf, tex, U, qual) {
    const dv = new DataView(buf), hl = dv.getUint32(0, true), Hd = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); this.H = Hd;
    const TY = { u2: Uint16Array, i1: Int8Array, u1: Uint8Array, u4: Uint32Array }, A = {}; for (const p of Hd.parts) { const o = 4 + hl + p.o, n = p.c * p.k, T = TY[p.t]; A[p.n] = new T(buf.slice(o, o + n * T.BYTES_PER_ELEMENT)); }
    const dec = q => { const o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = q[i] / 65535 * Hd.sc[i % 3] + Hd.lo[i % 3]; return o; };
    const pos = dec(A.pos); this.A = A; this.pos = pos;
    this.knochen = Hd.bones.map(([n, p, q]) => ({ n, p, r: new V(...q), rot: new Q(), w: new V(), wq: new Q() })); this.ki = Object.fromEntries(this.knochen.map((b, i) => [b.n, i]));
    this.skin = this.knochen.map(() => new M4());
    this.U = { ...U, uB: { value: this.skin }, uPC: { value: [new V(), new V(), new V()] }, uPD: { value: [new V(), new V(), new V()] }, uVel: { value: new V() }, uShells: { value: 20 }, uFurL: { value: .080 }, uHT: { value: 21 }, uWut: { value: 0 }, uPx: { value: .001 }, tA: { value: tex.farbe }, tNo: { value: tex.normal }, tR: { value: tex.aorf }, tHaar: { value: haarKarte() }, tLauf: { value: tex.laeufer }, uAuge: { value: new V(...Hd.eye) }, uWunde: { value: new THREE.Vector4(Hd.lid[0], Hd.lid[1], .265, .965) } };
    this.gruppe = new THREE.Group(); this.schatten = [];
    const g = new THREE.BufferGeometry(), at = (n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
    at('position', pos, 3); at('normal', A.nrm, 3, true); at('fdir', A.dir, 3, true); at('uv', A.uv, 2, true); at('bi', A.bi, 4); at('bw', A.bw, 4, true);
    const fur = new Float32Array(A.fur.length); for (let i = 0; i < fur.length; i++) fur[i] = i % 4 === 3 ? A.fur[i] / 64 : A.fur[i] / 255; at('fur', fur, 4); this.fur = fur; g.setIndex(new THREE.BufferAttribute(A.idx, 1));
    const mat = (vs, fs, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: this.U, ...o });
    const netz = (geo, m, sch) => { const n = new THREE.Mesh(geo, m); n.frustumCulled = false; this.gruppe.add(n); if (sch) this.schatten.push([n, m, sch]); return n; };
    const tief = mat(MONSTER_VS, TIEFE_FS, { side: THREE.DoubleSide });
    this.haut = netz(g, mat(MONSTER_VS, MONSTER_FS), tief);
    // Fellschichten
    const fg = new THREE.InstancedBufferGeometry(); for (const n in g.attributes) fg.setAttribute(n, g.attributes[n]);
    { const ix = []; for (let i = 0; i < A.idx.length; i += 3) if (fur[A.idx[i] * 4] > .04 || fur[A.idx[i + 1] * 4] > .04 || fur[A.idx[i + 2] * 4] > .04) ix.push(A.idx[i], A.idx[i + 1], A.idx[i + 2]); fg.setIndex(ix); }
    fg.instanceCount = qual.schichten; this.fell = netz(fg, mat(MONSTER_VS, MONSTER_FS, { defines: { SHELL: 1 }, alphaToCoverage: true, side: THREE.DoubleSide }));
    this._haare = n => { if (this.borsten) { this.gruppe.remove(this.borsten); this.borsten.geometry.dispose(); this.borsten.material.dispose(); } this._borsten(g, n, mat, netz); this.vorrat = n; }; this._haare(qual.borsten);
    this._extras(A, Hd, dec, mat, netz, tex);
    this.phase = 0; this.v = 0; this.lauf = 0; this.duck = 0; this.angriff = 0; this.zuck = 0; this.zeit = 0; this.traeg = new V(); this.ort = new V(); this.dreh = 0; this.blick = new V(0, 1.6, 5); this.kopfY = 0; this.kopfX = 0; this.auge = new V(0, 0, 1); this.maxSch = qual.schichten; this.maxB = qual.borsten; this.zuckZ = 3; this.zq = new V();
    this.verd = [[1, [0, .86, 0], .42], [2, [0, 1.12, .04], .45], [3, [0, 1.6, 0], .42], [5, [0, 2.22, .09], .19], [7, [-.80, 1.42, -.03], .16], [11, [.89, 1.34, -.01], .19], [8, [-.82, 1.06, .09], .10], [12, [.92, .96, .11], .12], [15, [-.5, .46, .06], .20], [18, [.5, .46, .06], .20], [16, [-.56, .09, .1], .16], [19, [.56, .09, .1], .16]].map(([b, p, r]) => ({ b, p: new V(...p), r }));
  }
  _borsten(g, n, mat, netz) {
    const A = this.A, r = zufall(11), F = A.idx.length / 3, ar = new Float32Array(F), rand = (i, j, k) => { const x = this.fur[i * 4], y = this.fur[j * 4], z = this.fur[k * 4]; return Math.min(x, y, z) < .42 && Math.max(x, y, z) > .20; }, a = new V(), b = new V(), c = new V(), p = this.pos; let s = 0; const nn = new V(), gg = new V();
    for (let f = 0; f < F; f++) { const i = A.idx[f * 3], j = A.idx[f * 3 + 1], k = A.idx[f * 3 + 2]; a.fromArray(p, i * 3); b.fromArray(p, j * 3).sub(a); c.fromArray(p, k * 3).sub(a); const l = (this.fur[i * 4] + this.fur[j * 4] + this.fur[k * 4]) / 3; s += b.cross(c).length() * (l > .07 ? 1 : 0) * (a.y > 2 ? 1.7 : 1) * (rand(i, j, k) ? 3.4 : 1); ar[f] = s; }
    const W = this._wimpern(), T = n + W.length, iP = new Float32Array(T * 3), iN = new Float32Array(T * 3), iD = new Float32Array(T * 3), iBi = new Uint8Array(T * 4), iBw = new Uint8Array(T * 4), iK = new Float32Array(T * 4), iUV = new Float32Array(T * 2);
    for (let q = 0; q < T; q++) {
      if (q < W.length) { const w = W[q]; iP.set(w.p, q * 3); iN.set(w.n, q * 3); iD.set(w.d, q * 3); iBi.set([3, 0, 0, 0], q * 4); iBw.set([255, 0, 0, 0], q * 4); iK.set([w.l, w.a, r(), 2], q * 4); continue; }
      const z = r() * s; let lo = 0, hi = F - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (ar[m] < z) lo = m + 1; else hi = m; }
      let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, I = [A.idx[lo * 3], A.idx[lo * 3 + 1], A.idx[lo * 3 + 2]], G = [w, u, v]; let gl = 0, li = 0;
      for (let k = 0; k < 3; k++) { for (let e = 0; e < 3; e++) { iP[q * 3 + e] += p[I[k] * 3 + e] * G[k]; iN[q * 3 + e] += A.nrm[I[k] * 3 + e] / 127 * G[k]; iD[q * 3 + e] += A.dir[I[k] * 3 + e] / 127 * G[k]; } iUV[q * 2] += A.uv[I[k] * 2] / 65535 * G[k]; iUV[q * 2 + 1] += A.uv[I[k] * 2 + 1] / 65535 * G[k]; gl += this.fur[I[k] * 4] * G[k]; li += this.fur[I[k] * 4 + 1] * G[k]; }
      const h = I[G.indexOf(Math.max(...G))]; iBi.set(A.bi.subarray(h * 4, h * 4 + 4), q * 4); iBw.set(A.bw.subarray(h * 4, h * 4 + 4), q * 4);
      const typ = r() < .17 ? 1 : 0, spiess = r() < (iP[q * 3 + 1] > 1.95 ? .16 : .045) ? 1 : 0; // Spiesse: abstehende Striche wie in der Zeichnung
      iK.set([gl * (.072 + .085 * r() + spiess * (.035 + .05 * r())), klemm(li * (.75 + .5 * r()) + spiess * .55, .1, 1), r(), typ], q * 4);
      if (rand(...I) && r() < .8) { // Haaransatz: feine Haare fallen ueber den Rand auf die nackte Haut
        const f = I.map(e => this.fur[e * 4]); a.fromArray(p, I[0] * 3); b.fromArray(p, I[1] * 3).sub(a); c.fromArray(p, I[2] * 3).sub(a); const n2 = nn.copy(b).cross(c), nl = n2.lengthSq() || 1, gr = gg.copy(c).cross(n2).multiplyScalar(f[1] - f[0]).add(b.cross(n2).multiplyScalar(-(f[2] - f[0]))).multiplyScalar(1 / nl), m = gr.length();
        if (m > 1.5) { const k = -.9 / m, e = q * 3, s = .55 + .7 * r(), t = .5 * (r() - .5); iD[e] = iD[e] * s + gr.x * k + t * n2.x / Math.sqrt(nl); iD[e + 1] = iD[e + 1] * s + gr.y * k; iD[e + 2] = iD[e + 2] * s + gr.z * k; iK[q * 4] = Math.max(iK[q * 4] * .8, (.008 + .024 * r() * r() + .03 * gl) * (gl < .12 ? (r() < .35 ? .8 : 0) : 1)); iK[q * 4 + 1] = .18 + .30 * r(); }
      }
    }
    // Bueschel: Haare derselben (verrauschten) Zelle neigen sich zu ihrer gemeinsamen Mitte
    const iC = new Float32Array(T * 3), mitte = new Map(), zelle = new Array(T); for (let q = W.length; q < T; q++) { const x = iP[q * 3], y = iP[q * 3 + 1], z = iP[q * 3 + 2], s = .034, w = (a, b, c) => .009 * Math.sin(a * 71 + b * 53 + c * 37), key = Math.floor((x + w(y, z, x)) / s) + '_' + Math.floor((y + w(z, x, y)) / (s * 1.25)) + '_' + Math.floor((z + w(x, y, z)) / s); zelle[q] = key; let m = mitte.get(key); if (!m) mitte.set(key, m = [0, 0, 0, 0, r(), r()]); m[0] += x; m[1] += y; m[2] += z; m[3]++; }
    for (let q = W.length; q < T; q++) { const m = mitte.get(zelle[q]), st = iK[q * 4 + 1] > .62 ? .15 : 1; for (let e = 0; e < 3; e++) iC[q * 3 + e] = (m[e] / m[3] - iP[q * 3 + e]) * st; iK[q * 4] *= .62 + .72 * m[4]; iK[q * 4 + 3] += .49 * m[5]; }
    const B = new THREE.InstancedBufferGeometry(), sg = 6, P = [], ix = []; for (let i = 0; i <= sg; i++) P.push(-1, i / sg, 1, i / sg); for (let i = 0; i < sg; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    B.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 2)); B.setIndex(ix); const I = (n, a, k, z) => B.setAttribute(n, new THREE.InstancedBufferAttribute(a, k, z)); I('iP', iP, 3); I('iN', iN, 3); I('iD', iD, 3); I('iC', iC, 3); I('iBi', iBi, 4); I('iBw', iBw, 4, true); I('iK', iK, 4); I('iUV', iUV, 2);
    B.boundingSphere = new THREE.Sphere(new V(), 99); B.instanceCount = T; this.nW = W.length; this.borsten = netz(B, mat(STRAHN_VS, STRAHN_FS, { alphaToCoverage: true, side: THREE.DoubleSide }));
  }
  _wimpern() { // wie gezeichnet: Haarkranz um das rote Auge, Striche ueber und unter dem Schlitz
    const r = zufall(21), W = [], [ex, ey, ez] = this.H.eye; 
    for (let i = 0; i < 74; i++) { const a = i / 74 * 6.283 + (r() - .5) * .10, oben = .55 + .45 * Math.sin(a), k = 1 + (r() - .5) * .12, rx = .060 * k, ry = .077 * k, c = Math.cos(a), s = Math.sin(a), kn = (Math.abs(c) ** 1.55 + Math.abs(s) ** 1.55) ** (-1 / 1.55); W.push({ p: [ex + c * kn * rx, ey + s * kn * ry, ez + .050 + .006 * r()], n: [0, 0, 1], d: [c, s, 0], l: .030 + .050 * oben * (.7 + .5 * r()), a: .38 + .2 * r() }); }
    const S = this.H.slit; for (const u of [1, -1]) for (let i = 0; i < 30; i++) { const t = (i + r()) / 30 * (S.length - 1), k = Math.min(Math.floor(t), S.length - 2), f = t - k, q = [0, 1, 2].map(e => S[k][e] * (1 - f) + S[k + 1][e] * f), m = 1 - Math.abs(t / (S.length - 1) * 2 - 1) ** 3; W.push({ p: [q[0], q[1] + u * .008, q[2] + .030 * Math.sqrt(Math.max(.1, m))], n: [0, 0, 1], d: [(t / (S.length - 1) - .5) * .7, u, 0], l: (.040 + .040 * r()) * (.5 + .5 * m), a: .36 + .2 * r() }); }
    return W;
  }
  _extras(A, Hd, dec, mat, netz, tex) {
    // Naehte
    const n = A.tpos.length / 3, tg = new THREE.BufferGeometry(), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { bi[i * 4] = A.tbone[i]; bw[i * 4] = 255; }
    const fuell = (g, n, bi, bw) => { g.setAttribute('bi', new THREE.BufferAttribute(bi, 4)); g.setAttribute('bw', new THREE.BufferAttribute(bw, 4, true)); g.setAttribute('fdir', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('fur', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); };
    tg.setAttribute('position', new THREE.BufferAttribute(dec(A.tpos), 3)); tg.setAttribute('normal', new THREE.BufferAttribute(A.tnrm, 3, true)); tg.setIndex(new THREE.BufferAttribute(A.tidx, 1)); fuell(tg, n, bi, bw);
    const mu = (o) => ({ ...this.U, ...o }), M = (o, d) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: MONSTER_VS, fragmentShader: AUGE_FS, uniforms: mu(o), defines: d || {} });
    netz(tg, M({ uCol: { value: new V(.010, .008, .007) }, uGlanz: { value: .07 }, uGlut: { value: 0 } }));
    // Augapfel: Kugel im Ursprung, eigene Matrix fuer den Blick
    const kugel = (R) => { const k = new THREE.SphereGeometry(R, 40, 28), p = k.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / R, l = Math.hypot(p.getX(i), p.getY(i)) || 1, w = Math.acos(klemm(z, -1, 1)) / 1.75; uv[i * 2] = .5 + .5 * p.getX(i) / l * Math.min(1, w); uv[i * 2 + 1] = .5 - .5 * p.getY(i) / l * Math.min(1, w); } k.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); const c = p.count, b = new Uint8Array(c * 4), w = new Uint8Array(c * 4); for (let i = 0; i < c; i++) w[i * 4] = 255; fuell(k, c, b, w); return k; };
    this.augeM = new M4(); const nurM = m => Array.from({ length: 20 }, () => m);
    this.augeU = { value: .012 }; netz(kugel(.064), M({ uB: { value: nurM(this.augeM) }, tA: { value: tex.auge }, uCol: { value: new V() }, uGlanz: { value: 1.25 }, uGlut: this.augeU }, { AUGE: 1 }));
    // nasse schwarze Augen tief in den Gesichtsschlitzen
    this.kopfM = [new M4(), new M4()]; this.kopfAug = [Hd.eyeL, Hd.eyeR].map(q => new V(...q[3]).add(new V(0, 0, -.052))); this.kopfAug.forEach((p, i) => { const m = netz(kugel(.022), M({ uB: { value: nurM(this.kopfM[i]) }, uCol: { value: new V(.002, .0015, .0015) }, uGlanz: { value: .30 }, uGlut: { value: 0 } })); m.userData.k = i; });
  }
  setzeKnochen(n, x = 0, y = 0, z = 0) { this.knochen[this.ki[n]].rot.setFromEuler(E0.set(x, y, z, 'YXZ')); }
  // dt, Weltposition, Drehung, Tempo; blick = Weltpunkt, den es ansieht
  update(dt, probe, stark = 1) {
    this.zeit += dt; const t = this.zeit, K = this.knochen, k = this.ki, v = this.v, amp = klemm(v / .7, 0, 1), R = this.lauf, a = this.angriff, d = this.duck;
    const schritt = .62 + .75 * R; this.phase = (this.phase + v * dt / (schritt / .6)) % 1; const ph = this.phase * 6.2832, s = Math.sin(ph), c = Math.cos(ph), atem = Math.sin(t * (1.5 + 2.6 * R));
    this.zuckZ -= dt; if (this.zuckZ < 0) { this.zuckZ = .05 + Math.random() * (Math.random() < .7 ? .12 : 4.5); this.zq.set((Math.random() - .5) * .5, (Math.random() - .5) * .7, (Math.random() - .5) * .7); } if (this.zuckZ > .2) this.zq.multiplyScalar(Math.exp(-dt * 9)); this._z ||= new V(); this._z.lerp(this.zq, 1 - Math.exp(-dt * 38));
    const beck = K[k.pelvis]; beck.off = new V(s * .045 * amp, -.045 - .05 * R - .23 * d + Math.abs(c) * .035 * amp * (1 + R) - .012 * atem - a * .02, -.02 - .10 * R); this.setzeKnochen('pelvis', .05 + .16 * R + .16 * d, s * .10 * amp, s * .045 * amp);
    this.setzeKnochen('spine', .06 + .14 * R + .22 * d + .010 * atem - a * .10, -s * .07 * amp, -s * .03 * amp); this.setzeKnochen('chest', .05 + .12 * R + .22 * d - .018 * atem - a * .12, -s * .12 * amp + this._z.y * .10, -s * .04 * amp + .02 * Math.sin(t * .7));
    // Arme
    const sw = (.32 + .30 * R) * amp, arm = (seite, sg, ph2) => { const f = Math.sin(ph + ph2); this.setzeKnochen('uarm' + seite, -.10 - .75 * R + f * sw - a * 1.15 - .14 * d, sg * (.15 * R + .25 * a), sg * (-.04 - .10 * a + .02 * Math.sin(t * .9 + sg)) + this._z.z * .06); this.setzeKnochen('farm' + seite, -.16 - .62 * R - Math.max(0, -f) * .35 * amp - a * .75 - .15 * d, 0, sg * (.05 + .10 * R)); this.setzeKnochen('hand' + seite, .10 + .30 * R + .15 * f * amp + a * .9, 0, this._z.x * .12); this.setzeKnochen('fing' + seite, -.10 + .22 * Math.sin(t * 1.9 + sg * 2) * .5 - .25 * R + a * .35, 0, 0); };
    arm('L', 1, 0); arm('R', -1, Math.PI);
    // Kopf folgt dem Spieler
    const dx = this.blick.x - this.ort.x, dz = this.blick.z - this.ort.z, ry = Math.atan2(dx, dz) - this.dreh, wy = klemm(Math.atan2(Math.sin(ry), Math.cos(ry)), -1.05, 1.05), wx = klemm(-(this.blick.y - 2.1) / Math.max(1, Math.hypot(dx, dz)), -.4, .55), lg = 1 - Math.exp(-dt * 5);
    this.kopfY += (wy - this.kopfY) * lg; this.kopfX += (wx - this.kopfX) * lg; const vor = .11 + .42 * R + .55 * d - a * .2;
    this.setzeKnochen('neck', -vor * .45 + this.kopfX * .4 + .10 * d, this.kopfY * .45, 0); this.setzeKnochen('head', -vor * .55 + this.kopfX * .6 + this._z.x * .35, this.kopfY * .55 + this._z.y * .45, this._z.z * .55 + .09 * Math.sin(t * .43));
    // Vorwaertskinematik im Koerperraum
    for (let i = 0; i < K.length; i++) { const b = K[i]; if (b.p < 0) { b.w.copy(b.r); b.wq.copy(b.rot); continue; } const p = K[b.p]; b.wq.copy(p.wq).multiply(b.rot); b.w.copy(b.r).sub(p.r).applyQuaternion(p.wq).add(p.w); if (b.off) b.w.add(b.off); }
    // Beine: Fussziele + 2-Knochen-IK
    for (const [S, sg, o] of [['L', -1, 0], ['R', 1, .5]]) {
      const p = (this.phase + o) % 1, st = .6; let z, hoch = 0, kipp = 0; if (p < st) { z = schritt * (.5 - p / st); kipp = Math.max(0, p / st - .75) * 1.5; } else { const u = (p - st) / (1 - st); z = schritt * (-.5 + glatt(0, 1, u)); hoch = Math.sin(u * Math.PI) * (.13 + .15 * R); kipp = (1 - u) * .55 - u * .22; }
      const H = K[k['thigh' + S]], Kn = K[k['shin' + S]], F = K[k['foot' + S]], ziel = new V(sg * (.43 + .10 * (1 - amp) + .04 * a), F.r.y + (hoch + Math.max(0, kipp) * .10) * amp, -.02 + (z + .04) * amp + (1 - amp) * sg * .05);
      const l1 = Kn.r.distanceTo(H.r), l2 = F.r.distanceTo(Kn.r), dir = ziel.clone().sub(H.w); let l = dir.length(); const lm = (l1 + l2) * .998; if (l > lm) { dir.multiplyScalar(lm / l); l = lm; ziel.copy(H.w).add(dir); } dir.normalize();
      const pol = new V(sg * .42, 0, 1), ca = klemm((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), sa = Math.sqrt(1 - ca * ca), po = pol.clone().addScaledVector(dir, -pol.dot(dir)).normalize(); const knie = H.w.clone().addScaledVector(dir, ca * l1).addScaledVector(po, sa * l1);
      const rp = pol; dreh(H.wq, Kn.r, H.r, rp, knie, H.w, pol); Kn.w.copy(knie); dreh(Kn.wq, F.r, Kn.r, rp, ziel, knie, pol); F.w.copy(ziel); F.wq.setFromEuler(E0.set(kipp * amp, sg * .06, 0, 'YXZ'));
    }
    // in die Welt
    const W = new M4().makeRotationY(this.dreh).setPosition(this.ort), T = new M4(), E = new V(1, 1, 1); this.W = W;
    K.forEach((b, i) => { T.compose(b.w, b.wq, E); this.skin[i].multiplyMatrices(W, T).multiply(T.makeTranslation(-b.r.x, -b.r.y, -b.r.z)); });
    // Auge: Blickrichtung im Brustkorb
    const br = this.skin[3], ep = new V(...this.H.eye), eW = ep.clone().applyMatrix4(br), q = new Q().setFromRotationMatrix(br), dir = this.blick.clone().sub(eW).normalize().applyQuaternion(q.clone().invert()); dir.x = klemm(dir.x, -.42, .42); dir.y = klemm(dir.y, -.42, .42); dir.z = Math.max(.6, dir.z); dir.x += this._z.y * .14; dir.normalize(); this.auge.lerp(dir, 1 - Math.exp(-dt * 16)).normalize();
    this.augeM.compose(eW, q.multiply(new Q().setFromUnitVectors(new V(0, 0, 1), this.auge)), E); this.kopfAug.forEach((p, i) => this.kopfM[i].copy(this.skin[5]).multiply(T.makeTranslation(p.x, p.y, p.z)));
    // Fell traegt der Bewegung nach
    this._alt ||= this.ort.clone(); const bew = new V().subVectors(this.ort, this._alt); if (bew.length() > 2 || dt <= 0) bew.set(0, 0, 0); this._alt.copy(this.ort); const zv = bew.multiplyScalar(-.012 / Math.max(dt, .004)); zv.y = -Math.abs(c) * .02 * amp + .006 * atem; this.U.uVel.value.lerp(zv, 1 - Math.exp(-dt * 7));
    if (probe) for (let i = 0; i < 3; i++) { this.U.uPC.value[i].copy(probe.S[i]); this.U.uPD.value[i].copy(probe.D[i]); }
    this.fusstritt = false; const h2 = Math.floor(this.phase * 2 + .02); if (h2 !== this._h2 && amp > .3) this.fusstritt = true; this._h2 = h2;
  }
  verdeckung(ziel) { this.verd.forEach((o, i) => { const p = o.p.clone().applyMatrix4(this.skin[o.b]); ziel[i].set(p.x, p.y, p.z, o.r); }); }
  punkt(knochen, p) { return p.clone().applyMatrix4(this.skin[this.ki[knochen]]); }
  qualitaet(q) { this.maxSch = q.schichten; this.maxB = q.borsten; if (q.borsten > this.vorrat) this._haare(q.borsten); }
  detail(dist, px) { this.U.uPx.value = px; const s = Math.round(this.maxSch * (dist < 5 ? 1 : dist < 11 ? .6 : .34)); this.fell.geometry.instanceCount = s; this.U.uShells.value = s; this.borsten.geometry.instanceCount = this.nW + Math.round(this.maxB * klemm(1.25 - dist / 22, .15, 1)); }
}
const E0 = new THREE.Euler();
const b1 = new M4(), b2 = new M4(), x1 = new V(), y1 = new V(), z1 = new V();
function dreh(q, rZiel, rVon, rPol, ziel, von, pol) { // Rotation, die Ruheknochen (von->ziel) mit Pol auf die neue Lage bringt
  const B = (m, a, b, p) => { y1.subVectors(a, b).normalize(); x1.crossVectors(y1, p).normalize(); z1.crossVectors(x1, y1); m.makeBasis(x1, y1, z1); };
  B(b1, rZiel, rVon, rPol); B(b2, ziel, von, pol); q.setFromRotationMatrix(b2.multiply(b1.transpose()));
}
