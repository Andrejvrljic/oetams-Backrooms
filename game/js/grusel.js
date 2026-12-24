// Der Regisseur: entscheidet, wann etwas Unheimliches passiert. Je mehr Sicherungen, desto oefter.
import * as THREE from '../lib/three.module.js';
import { naechst, mod, L, C, N } from './welt.js';
const V = THREE.Vector3, zz = (a, b) => a + Math.random() * (b - a);
export class Grusel {
  constructor(S) { this.S = S; this.zurueck(); }
  zurueck() { this.t = 22; this.letzte = ''; this.schritte = null; this.ersch = null; this.f = 0; this.pingT = 12; this.S.Z.finale = 0; }
  _hinten(ab) { const { sp, welt } = this.S; for (let i = 0; i < 12; i++) { const g = sp.gier + (Math.random() - .5) * 1.8, x = sp.x + Math.sin(g) * ab, z = sp.z + Math.cos(g) * ab; if (welt.code(Math.floor(x / C), Math.floor(z / C)) !== 1) return [x, z]; } return [sp.x + Math.sin(sp.gier) * ab, sp.z + Math.cos(sp.gier) * ab]; }
  _imBlick(x, z) { const { sp } = this.S, dx = naechst(x - sp.x), dz = naechst(z - sp.z), l = Math.hypot(dx, dz) || 1; return (-dx * Math.sin(sp.gier) - dz * Math.cos(sp.gier)) / l; }
  _nah(f, r) { return this.S.dinge.liste.filter(d => d.da && f(d) && d.dist < r).sort(() => Math.random() - .5)[0]; }
  update(dt) {
    const { sp, ki, Z, ton } = this.S; this._laufend(dt); if (Z.finale) return this._finale(dt); if (this.ersch) return;
    this.t -= dt; if (this.t > 0 || ki.zustand === 'jagen' || sp.schutz > 0) return; const E = { schritte: 1.2, fluestern: 1, fernseher: 1.1, telefon: 1, stuhl: 1.1, schlag: .9, schrei: .5, erscheinung: sp.sicher > 0 ? 1.7 : .7, licht: 1 }; delete E[this.letzte]; let w = Math.random() * Object.values(E).reduce((a, b) => a + b), n = ''; for (n in E) if ((w -= E[n]) < 0) break;
    if (this['_' + n]()) { this.letzte = n; this.t = zz(17, 34) * (1 - .11 * sp.sicher); } else this.t = 1.2;
  }
  // Schritte hinter dir, die eine Spur zu spaet aufhoeren
  _schritte() { if ((this.S.sp.tempo || 0) < .8) return false; this.schritte = { n: 7 + Math.floor(Math.random() * 5), t: .3, ab: 5.5 }; return true; }
  _fluestern() { const [x, z] = this._hinten(.8); this.S.ton.fluestern(this.S.rel(x, z, 1.6), zz(1.2, 2.4)); return true; }
  _fernseher() { const d = this._nah(d => d.name === 'Television_01' && !d.an, 14); if (!d) return false; this.S.aktion.fernseher(d, true); return true; }
  _telefon() { const d = this._nah(d => d.name === 'korean_public_payphone_01', 24); if (!d || this.S.aktion.klingelt) return false; this.S.aktion.klingeln(d); return true; }
  _stuhl() { const d = this._nah(d => d.bew && !d.bew.an, 11); if (!d) return false; const a = Math.random() * 6.3, k = d.name === 'wheelchair_01' ? 1.5 : 3; this.S.dinge.stoss(d, Math.sin(a) * k, Math.cos(a) * k, zz(-2, 2)); this.S.ton.schub(this.S.rel(d.x, d.z, .3), .9); return true; }
  _schlag() { const [x, z] = this._hinten(zz(3, 6)); const o = this.S.rel(x, z, Math.random() < .4 ? 2.7 : 1.4), n = Math.random() < .4 ? 3 : 1; for (let i = 0; i < n; i++) setTimeout(() => this.S.ton.schlag(o, 1), i * 420); this.S.Z.beben = .7; return true; }
  _schrei() { this.S.ton.fern(); return true; }
  _licht() { this.S.Z.zuck = zz(1.2, 2.4); return true; }
  // Licht aus. Licht an: Es steht am Ende des Gangs und schaut. Licht aus. Weg.
  _ort(a, b) { const { sp, welt } = this.S; let best = null, bw = 0; for (let i = 0; i < 90; i++) { const g = sp.gier + (Math.random() - .5) * .8, r = zz(a, b), x = sp.x - Math.sin(g) * r, z = sp.z - Math.cos(g) * r; if (!welt.frei[mod(Math.floor(z / C), N) * N + mod(Math.floor(x / C), N)] || !welt.sicht(sp.x, sp.z, x, z)) continue; const w = this._imBlick(x, z); if (w > bw) { bw = w; best = [x, z]; } } return bw > .86 ? best : null; }
  _erscheinung() { const { ki, sp, Z } = this.S; if (ki.dist < 9 || sp.versteckt || Z.imAus) return false; const o = this._ort(5.5, 11); if (!o) return false; this.ersch = { t: 0, o, alt: [ki.p.x, ki.p.z], s: 0 }; return true; }
  _laufend(dt) {
    const { sp, ki, Z, ton } = this.S; const s = this.schritte; if (s) { s.t -= dt; if (s.t < 0) { s.n--; s.ab = Math.max(1.6, s.ab - .45); const g = sp.gier; const o = this.S.rel(sp.x + Math.sin(g) * s.ab, sp.z + Math.cos(g) * s.ab, .1); ton.c && ton._bum2(ton.bei(o, 1.4, 20), ton.c.currentTime, .9, 88); s.t = sp.tempo > 3 ? .33 : sp.tempo > .6 ? .52 : .60; if (sp.tempo < .5) s.n = Math.min(s.n, 2); if (s.n <= 0) this.schritte = null; } }
    const e = this.ersch; if (!e) return; e.t += dt; if (Z.modus !== 'spiel') return;
    if (e.s === 0) { Z.strZw = e.t < .5 ? (Math.random() < .5 ? .15 : .8) : 0; if (e.t > .5 && !e.k) { e.k = 1; ton.stromaus(); } if (e.t > 1.5) { const o = this._ort(4.5, 9) || (this._imBlick(...e.o) > .5 ? e.o : null); if (!o) { Z.strZw = null; this.ersch = null; return; } e.s = 1; e.t = 0; ki.setz(...o); ki.starr = 9; ki.dreh = Math.atan2(naechst(sp.x - o[0]), naechst(sp.z - o[1])); Z.strZw = null; Z.stromSprung = 1; ton.stich(); Z.beben = .6; } }
    else if (e.s === 1) { const d = Math.hypot(naechst(ki.p.x - sp.x), naechst(ki.p.z - sp.z)); if (e.t > 1.5 + sp.sicher * .12 || d < 3.4) { e.s = 2; e.t = 0; Z.strZw = 0; ton.stromaus(); } }
    else { Z.strZw = e.t < .75 ? 0 : null; if (e.t > .3 && !e.w) { e.w = 1; const q = this._fern(); ki.setz(...q); ki.starr = 0; } if (e.t > .75) { this.ersch = null; } }
  }
  _fern() { const { sp, welt } = this.S; let b = null; for (let i = 0; i < 60; i++) { const k = Math.floor(Math.random() * N * N); if (!welt.frei[k]) continue; const x = (k % N + .5) * C, z = (Math.floor(k / N) + .5) * C, d = Math.hypot(naechst(x - sp.x), naechst(z - sp.z)); if (d > 14 && d < 26 && !welt.sicht(sp.x, sp.z, x, z)) return [x, z]; if (!b || d > b[2]) b = [x, z, d]; } return b; }
  // Alle fuenf Sicherungen: Alarm, rotes Licht, und es weiss ungefaehr, wo du bist
  starteFinale() { const { Z, ton } = this.S; if (this.ersch) { this.ersch = null; Z.strZw = null; this.S.ki.starr = 0; } Z.finale = .001; ton.stromaus(); this.pingT = 7; setTimeout(() => Z.finale && ton.schrei(false), 1700); }
  _finale(dt) {
    const { Z, sp, ki, U, ton, welt } = this.S; Z.finale += dt; ton.sirene(Z.modus === 'spiel'); const t = Z.finale; Z.strZw = t < 1.4 ? 0 : Math.sin(t * 1.7) + Math.sin(t * 5.1) > 1.1 ? .05 : .16 + .05 * Math.sin(t * 21);
    const p = Math.max(0, Math.sin(t * 2.6)) ** 1.5 * (t > 1.4 ? 1 : 0); if (!this.al || Math.hypot(naechst(this.al[0] - sp.x), naechst(this.al[1] - sp.z)) > 7 || !welt.sicht(sp.x, sp.z, ...this.al)) { let b = null; for (const [x, z] of welt.J.lampen) { const d = Math.hypot(naechst(x + .6 - sp.x), naechst(z + .3 - sp.z)); if (d > 1.5 && d < 7 && (!b || this._imBlick(x + .6, z + .3) > b[2]) && welt.sicht(sp.x, sp.z, x + .6, z + .3)) b = [x + .6, z + .3, this._imBlick(x + .6, z + .3)]; } if (b) this.al = b; } if (this.al) { const o = this.S.rel(this.al[0], this.al[1], 2.45); U.uPL.value.set(o.x, o.y, o.z, 11); U.uPLc.value.set(15 * p, .7 * p, .35 * p); }
    this.pingT -= dt; if (this.pingT < 0) { this.pingT = zz(12, 18); if (ki.zustand !== 'jagen') this.S.laut(sp.x + zz(-6, 6), sp.z + zz(-6, 6), 99); }
  }
}
