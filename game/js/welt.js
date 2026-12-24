// Aufbau von Ebene 0: Geometrie aus dem Raster, Lightmap-Koordinaten, Kollision, Sichtlinien, Wegfindung, Lichtproben
import * as THREE from '../lib/three.module.js';
import { RAUM_VS, RAUM_FS, LAMPE_FS, TIEFE_FS } from './shaders.js';
export const L = 72, H = 2.7, C = .3, N = 240, TX = .075, S = 2048, KN = 8, KL = L / KN, UE = .0012;
export const naechst = (d) => d - L * Math.round(d / L);           // kuerzester Abstand auf dem Torus
export const mod = (a, n) => ((a % n) + n) % n;

class Bauer { // sammelt Vierecke
  constructor() { this.p = []; this.n = []; this.t = []; this.u = []; this.l = []; this.a = []; this.i = []; }
  viereck(P, n, t, uv, lm, a = 0) { // P: 4 Punkte gegen den Uhrzeigersinn
    const b = this.p.length / 3;
    for (let k = 0; k < 4; k++) { this.p.push(...P[k]); this.n.push(...n); this.t.push(...t); this.u.push(...uv[k]); this.l.push(...lm[k]); this.a.push(a); }
    const e1 = P[1].map((v, i) => v - P[0][i]), e2 = P[2].map((v, i) => v - P[0][i]);
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0) this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else this.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  geo() {
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('tangent', f(this.t, 4)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('uv2', f(this.l, 2)); g.setAttribute('aT', f(this.a, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

export class Welt {
  constructor(J, F, proben, tex, U) {
    this.J = J; this.U = U; this.max = F.max; this.proben = proben; U.uMax.value = F.max;
    this.G = Uint8Array.from(J.grid, c => +c); this.frei = Uint8Array.from(J.frei, c => +c);
    this.gruppe = new THREE.Group(); this.kacheln = []; this.mats = {}; this.netze = [];
    this.lampe = new Int8Array(N * N).fill(-1);
    J.lampen.forEach(([x, z, s]) => { const a = Math.round(x / C), b = Math.round(z / C); for (let q = 0; q < 2; q++) for (let w = 0; w < 4; w++) this.lampe[mod(b + q, N) * N + mod(a + w, N)] = s; });
    this._materialien(tex); this._geometrie(F.flaechen); this._lampenkarte();
  }
  code(x, z) { return this.G[mod(z, N) * N + mod(x, N)]; }
  _materialien(t) {
    const U = this.U, m = (typ, a, no, r, mat, farbe) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RAUM_VS, fragmentShader: RAUM_FS, defines: { TYP: typ },
      uniforms: { ...U, tA: { value: a }, tNo: { value: no }, tR: { value: r }, uMat: { value: new THREE.Vector4(...mat) }, uFarbe: { value: new THREE.Vector3(...farbe) }, uMittel: { value: new THREE.Vector3() } } });
    const K = t.konfig;
    this.mats.boden = m(0, t.boden.farbe, t.boden.normal, t.boden.rau, K.boden.mat, K.boden.farbe);
    this.mats.decke = m(1, t.decke.farbe, t.decke.normal, t.decke.rau, K.decke.mat, K.decke.farbe);
    this.mats.wand = m(2, t.wand.farbe, t.wand.normal, t.wand.rau, K.wand.mat, K.wand.farbe);
    this.mats.leiste = m(3, t.leiste.farbe, t.leiste.normal, t.leiste.rau, K.leiste.mat, K.leiste.farbe);
    this.mats.lampe = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RAUM_VS, fragmentShader: LAMPE_FS, uniforms: { ...U, tA: { value: t.decke.farbe } } });
    this.tiefe = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RAUM_VS, fragmentShader: TIEFE_FS, side: THREE.DoubleSide });
  }
  _geometrie(flaechen) {
    const K = Array.from({ length: KN * KN }, () => ({ boden: new Bauer(), decke: new Bauer(), wand: new Bauer(), leiste: new Bauer(), lampe: new Bauer() }));
    const kz = N / KN, lmB = (x, z) => [(32 + x / TX) / S, (32 + z / TX) / S], lmD = (x, z) => [(1056 + x / TX) / S, (32 + z / TX) / S];
    // Boden + Decke: gleiche Zellen zeilenweise zusammenfassen
    for (let z = 0; z < N; z++) for (let kx = 0; kx < KN; kx++) {
      const k = K[Math.floor(z / kz) * KN + kx]; let x = kx * kz; const ende = x + kz;
      const art = (x) => { const c = this.G[z * N + x]; return c === 1 ? -1 : c * 2 + (c !== 2 && this.lampe[z * N + x] >= 0 ? 1 : 0); };
      while (x < ende) {
        const a = art(x); let e = x + 1; while (e < ende && art(e) === a) e++;
        if (a >= 0) {
          const c = a >> 1, x0 = x * C, x1 = e * C, z0 = z * C, z1 = z0 + C, y0 = c === 3 ? 1.05 : 0, y1 = c === 2 ? 2.25 : H;
          const uv = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([a, b]) => [a + (a === x0 ? -UE : UE), b + (b === z0 ? -UE : UE)]), pk = (q, y) => [q[0], y, q[1]]; // winziger Ueberstand gegen Haarrisse
          (c === 3 ? k.leiste : k.boden).viereck(uv.map(q => pk(q, y0)), [0, 1, 0], [1, 0, 0, -1], uv, uv.map(q => lmB(...q)));
          if (!(a & 1)) (c === 2 ? k.wand : k.decke).viereck([uv[0], uv[3], uv[2], uv[1]].map(q => pk(q, y1)), [0, -1, 0], [1, 0, 0, 1], [uv[0], uv[3], uv[2], uv[1]], [uv[0], uv[3], uv[2], uv[1]].map(q => lmD(...q)));
        }
        x = e;
      }
    }
    // Lampen: Scheibe leicht versenkt, darunter Rahmen
    for (const [x, z, s] of this.J.lampen) {
      const k = K[Math.min(KN - 1, Math.floor(z / KL)) * KN + Math.min(KN - 1, Math.floor(x / KL))], x1 = x + 1.2, z1 = z + .6, r = .022, y = H + .006;
      const uv = [[x, z], [x1, z], [x1, z1], [x, z1]];
      k.lampe.viereck([[x + r, y, z + r], [x1 - r, y, z + r], [x1 - r, y, z1 - r], [x + r, y, z1 - r]], [0, -1, 0], [1, 0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], uv.map(q => lmD(...q)), s);
      const R = (a, b, c, d, n, q) => k.leiste.viereck([a, b, c, d], n, [1, 0, 0, 1], [[0, 0], [0, .3], [.02, .3], [.02, 0]], [a, b, c, d].map(() => lmD(...q)));
      for (const [ax, az, bx, bz, ix, iz, jx, jz, q] of [[x, z, x1, z, x1 - r, z + r, x + r, z + r, [x + .6, z - .08]], [x1, z, x1, z1, x1 - r, z1 - r, x1 - r, z + r, [x1 + .08, z + .3]], [x1, z1, x, z1, x + r, z1 - r, x1 - r, z1 - r, [x + .6, z1 + .08]], [x, z1, x, z, x + r, z + r, x + r, z1 - r, [x - .08, z + .3]]])
        R([ax, H - .003, az], [bx, H - .003, bz], [ix, H - .003, iz], [jx, H - .003, jz], [0, -1, 0], q);
    }
    // Waende (auf 9-m-Kacheln geschnitten) + Sockelleisten
    const NO = [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]];
    for (const [cx, cz, sd, len, y0, y1, u, v, w, h] of flaechen) {
      const lx = sd >= 2, n = NO[sd], st = lx ? cx : cz, eb = sd === 0 ? (cx + 1) * C : sd === 1 ? cx * C : sd === 2 ? (cz + 1) * C : cz * C;
      const T = lx ? [1, 0, 0] : [0, 0, 1], cr = lx ? -(n[2]) * -1 : 0; // Bitangente = hoch
      const by = n[2] * T[0] - n[0] * T[2]; const tan = [...T, by > 0 ? 1 : -1]; const id = (sd * 31 + Math.round(eb / C) * 7) % 97;
      const gegen = this.code(cx + (sd === 0) - (sd === 1), cz + (sd === 2) - (sd === 3));
      for (let a = 0; a < len;) {
        const e = Math.min(len, a + kz - ((st + a) % kz)); const s0 = (st + a) * C, s1 = (st + e) * C, k = K[Math.floor((lx ? cz : st + a) / kz) * KN + Math.floor((lx ? st + a : cx) / kz)];
        const P = (s, y, o = 0) => lx ? [s, y, eb + n[2] * o] : [eb + n[0] * o, y, s];
        const lm = (s, y) => [(u + (s / C - st) * 4) / S, (v + Math.min(h, Math.max(0, (y - y0) / TX))) / S];
        k.wand.viereck([P(s0 - UE, y0 - UE), P(s1 + UE, y0 - UE), P(s1 + UE, y1 + UE), P(s0 - UE, y1 + UE)], n, tan, [[s0, y0], [s1, y0], [s1, y1], [s0, y1]], [lm(s0, y0), lm(s1, y0), lm(s1, y1), lm(s0, y1)], id);
        if (y0 < .01 && (gegen === 1 || gegen === 3)) { // Sockelleiste 7 cm mit Fase
          const d = .013, hh = .072, f = .009, a0 = a === 0 ? s0 - (this._ecke(cx, cz, sd, -1) ? d : 0) : s0, a1 = e === len ? s1 + (this._ecke(cx, cz, sd, len) ? d : 0) : s1; const q = (s, y) => [s, y * 1.0];
          const lk = (s, y) => lm(Math.min(s1, Math.max(s0, s)), y);
          k.leiste.viereck([P(a0, 0, d), P(a1, 0, d), P(a1, hh - f, d), P(a0, hh - f, d)], n, tan, [q(a0, 0), q(a1, 0), q(a1, hh), q(a0, hh)], [lk(a0, 0.02), lk(a1, .02), lk(a1, .1), lk(a0, .1)]);
          const nn = [n[0] * .6, .8, n[2] * .6]; k.leiste.viereck([P(a0, hh - f, d), P(a1, hh - f, d), P(a1, hh, 0), P(a0, hh, 0)], nn, tan, [q(a0, .1), q(a1, .1), q(a1, .115), q(a0, .115)], [lk(a0, .15), lk(a1, .15), lk(a1, .2), lk(a0, .2)]);
          for (const [on, s, r] of [[a === 0 && a0 < s0, a0, -1], [e === len && a1 > s1, a1, 1]]) if (on) k.leiste.viereck([P(s, 0, 0), P(s, 0, d), P(s, hh - f, d), P(s, hh - f, 0)], lx ? [r, 0, 0] : [0, 0, r], [0, 1, 0, 1], [[0, 0], [.01, 0], [.01, .07], [0, .07]], [lk(s, .02), lk(s, .02), lk(s, .1), lk(s, .1)]);
        }
        a = e;
      }
    }
    K.forEach((k, i) => {
      const g = new THREE.Group(); g.userData = { x: (i % KN + .5) * KL, z: (Math.floor(i / KN) + .5) * KL };
      for (const n in k) if (k[n].i.length) { const m = new THREE.Mesh(k[n].geo(), this.mats[n]); m.userData.mat = this.mats[n]; m.matrixAutoUpdate = true; g.add(m); this.netze.push(m); }
      this.kacheln.push(g); this.gruppe.add(g);
    });
  }
  _ecke(cx, cz, sd, a) { // konvexe Ecke am Flaechenende?
    const lx = sd >= 2, s = (lx ? cx : cz) + (a < 0 ? -1 : a), n = [[1, 0], [-1, 0], [0, 1], [0, -1]][sd]; const x = lx ? s : cx, z = lx ? cz : s;
    const o = c => c !== 1 && c !== 3; return o(this.code(x, z)) && o(this.code(x + n[0], z + n[1]));
  }
  _lampenkarte() { // Deckenkarte mit allen Lampen fuer Spiegelungen
    const M = 512, d = new Uint8Array(M * M * 4);
    for (const [x, z, s] of this.J.lampen) if (s > 0) for (let a = Math.round(z / L * M); a < Math.round((z + .6) / L * M); a++) for (let b = Math.round(x / L * M); b < Math.round((x + 1.2) / L * M); b++) d[(mod(a, M) * M + mod(b, M)) * 4 + s - 1] = 255;
    const t = new THREE.DataTexture(d, M, M, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.U.tLampen.value = t;
  }
  zentrieren(x, z) { for (const g of this.kacheln) { const u = g.userData; g.position.set(L * Math.round((x - u.x) / L), 0, L * Math.round((z - u.z) / L)); g.visible = Math.hypot(u.x + g.position.x - x, u.z + g.position.z - z) < 42; } }

  // ---------- Lichtprobe (3 Hoehen) an Position x,z
  probe(x, z, aus, strom, flick) {
    const P = this.proben, M = 120, fx = x / .6 - .5, fz = z / .6 - .5, ix = Math.floor(fx), iz = Math.floor(fz), a = fx - ix, b = fz - iz, mx = this.max * 4, T = this.U.uTint.value;
    for (let h = 0; h < 3; h++) {
      const s = [0, 0, 0, 0, 0, 0], d = [0, 0, 0]; let W = 0;
      for (let q = 0; q < 2; q++) for (let w = 0; w < 2; w++) {
        const k = (h * M * M + mod(iz + q, M) * M + mod(ix + w, M)) * 9; const g = (q ? b : 1 - b) * (w ? a : 1 - a) * (P[k] + P[k + 3] + P[k + 4] + P[k + 5] > 6 ? 1 : .001); W += g;
        for (let c = 0; c < 3; c++) { s[c] += g * (P[k + c] / 255) ** 2 * mx; s[c + 3] += g * (P[k + 3 + c] / 255) ** 2 * mx * .6; d[c] += g * (P[k + 6 + c] / 255 * 2 - 1); }
      }
      const f = (s[3] * flick.x + s[4] * flick.y + s[5] * flick.z) / W;
      aus.S[h].set(s[0] / W * strom + T.x * f, s[1] / W * strom + T.y * f, s[2] / W * strom + T.z * f); aus.D[h].set(d[0] / W, d[1] / W, d[2] / W);
    } return aus;
  }
  // ---------- Kollision: Kreis gegen Raster
  schieben(p, r, h = 0) { // h: Fusshoehe; ueber halbhohe Mauern (1,05 m) kommt man oben hinweg
    for (let it = 0; it < 3; it++) { const x0 = Math.floor((p.x - r) / C), x1 = Math.floor((p.x + r) / C), z0 = Math.floor((p.z - r) / C), z1 = Math.floor((p.z + r) / C);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const c = this.code(x, z); if (c !== 1 && (c !== 3 || h > .93)) continue;
        const qx = Math.min((x + 1) * C, Math.max(x * C, p.x)), qz = Math.min((z + 1) * C, Math.max(z * C, p.z)); let dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
        if (d >= r) continue; if (d < 1e-5) { dx = p.x - (x + .5) * C; dz = p.z - (z + .5) * C; d = Math.hypot(dx, dz) || 1; p.x += dx / d * .05; p.z += dz / d * .05; continue; }
        p.x += dx / d * (r - d); p.z += dz / d * (r - d); } }
    return p;
  }
  // ---------- Sichtlinie (Augenhoehe; halbhohe Mauern verdecken nicht)
  sicht(ax, az, bx, bz) { const dx = naechst(bx - ax), dz = naechst(bz - az), n = Math.ceil(Math.hypot(dx, dz) / .12); for (let i = 1; i < n; i++) if (this.code(Math.floor((ax + dx * i / n) / C), Math.floor((az + dz * i / n) / C)) === 1) return false; return true; }
  gang(ax, az, bx, bz) { const dx = naechst(bx - ax), dz = naechst(bz - az), n = Math.ceil(Math.hypot(dx, dz) / .2); for (let i = 1; i <= n; i++) if (!this.frei[mod(Math.floor((az + dz * i / n) / C), N) * N + mod(Math.floor((ax + dx * i / n) / C), N)]) return false; return true; }
  strahl(x, z, dx, dz, max) { for (let t = 0; t < max; t += .1) { const c = this.code(Math.floor((x + dx * t) / C), Math.floor((z + dz * t) / C)); if (c === 1 || c === 3) return t; } return max; }
  sturzNah(x, z) { for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (a * a + b * b < 17 && this.code(Math.floor(x / C) + a, Math.floor(z / C) + b) === 2) return true; return false; }
  naechsteFreie(x, z) { const cx = Math.floor(x / C), cz = Math.floor(z / C); for (let r = 0; r < 60; r++) { let best = -1, bd = 1e9; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const i = mod(cz + a, N) * N + mod(cx + b, N); const d = a * a + b * b; if (this.frei[i] && d < bd) { bd = d; best = i; } } if (best >= 0) return best; } return 0; }
  // ---------- Entfernungsfeld zum Ziel (Breitensuche auf dem Torus)
  feld(x, z, F) { F ||= new Uint16Array(N * N); F.fill(65535); const q = this._q ||= new Int32Array(N * N); let a = 0, b = 0; const s = this.naechsteFreie(x, z); F[s] = 0; q[b++] = s; const f = this.frei;
    while (a < b) { const i = q[a++], X = i % N, Z = (i - X) / N, d = F[i] + 1; for (let k = 0; k < 4; k++) { const j = k === 0 ? Z * N + (X + 1) % N : k === 1 ? Z * N + (X + N - 1) % N : k === 2 ? ((Z + 1) % N) * N + X : ((Z + N - 1) % N) * N + X; if (f[j] && F[j] === 65535) { F[j] = d; q[b++] = j; } } } return F; }
  // naechster Wegpunkt: Feld absteigen und Kurven schneiden
  wegpunkt(x, z, F, aus) { let i = this.naechsteFreie(x, z), X = i % N, Z = (i - X) / N, bx = (X + .5) * C, bz = (Z + .5) * C, gx = bx, gz = bz;
    for (let s = 0; s < 22; s++) { let m = F[mod(Z, N) * N + mod(X, N)], nx = X, nz = Z; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const j = mod(Z + a, N) * N + mod(X + b, N); if (!this.frei[j] || (a && b && (!this.frei[mod(Z, N) * N + mod(X + b, N)] || !this.frei[mod(Z + a, N) * N + mod(X, N)]))) continue; if (F[j] < m) { m = F[j]; nx = X + b; nz = Z + a; } }
      if (nx === X && nz === Z) break; X = nx; Z = nz; const px = (X + .5) * C, pz = (Z + .5) * C; if (s < 2 || this.gang(x, z, px, pz)) { gx = px; gz = pz; } else break; }
    aus.x = gx; aus.z = gz; return aus; }
}
