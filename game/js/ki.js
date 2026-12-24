// Verhalten des Monsters: umherstreifen, lauern, jagen, suchen
import * as THREE from '../lib/three.module.js';
import { naechst, mod, L, C, N } from './welt.js';
export const STUFE = {
  erkunden: { such: 1.0, jagd: 1.4, sicht: 0, hoer: 0, harmlos: true, name: 'Erkunden' },
  normal: { such: 1.35, jagd: 3.75, sicht: 17, hoer: 1, geduld: 5.5, name: 'Normal' },
  albtraum: { such: 1.8, jagd: 4.45, sicht: 26, hoer: 1.5, geduld: 9, name: 'Albtraum' },
};
export class KI {
  constructor(welt, monster) { this.w = welt; this.m = monster; this.F = null; this.wp = { x: 0, z: 0 }; this.p = new THREE.Vector3(); this.setz(0, 0); }
  setz(x, z) { this.p.set(mod(x, L), 0, mod(z, L)); this.zustand = 'streifen'; this.ziel = null; this.ft = 0; this.verlust = 0; this.v = 0; this.pause = 2; this.dreh = 0; this.starr = 0; this.fest = 0; this.fx = x; this.fz = z; }
  // Ziele in Waenden oder Moebeln (Telefon, Fernseher) auf die naechste begehbare Stelle legen, sonst kommt es nie an
  _ziel(x, z) { const cx = Math.floor(x / C), cz = Math.floor(z / C); let b = 1e9, nx = x, nz = z; if (!this.w.frei[mod(cz, N) * N + mod(cx, N)]) for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { if (!this.w.frei[mod(cz + j, N) * N + mod(cx + i, N)]) continue; const X = (cx + i + .5) * C, Z = (cz + j + .5) * C, d = Math.hypot(X - x, Z - z); if (d < b) { b = d; nx = X; nz = Z; } } this.ziel = { x: mod(nx, L), z: mod(nz, L) }; this.ft = 0; this.fest = 0; }
  _irgendwo(s, r0, r1) { for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0), x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; if (this.w.frei[mod(Math.floor(z / C), N) * N + mod(Math.floor(x / C), N)]) return this._ziel(x, z); } this._ziel(s.x, s.z); }
  // Ein Geraeusch im Raum: in Hoerweite geht es nachsehen
  geraeusch(x, z, weite, S, ereignis) { if (this.zustand === 'jagen' || this.starr > 0) return false; const d = Math.hypot(naechst(x - this.p.x), naechst(z - this.p.z)); if (d > weite * (S.harmlos ? .6 : S.hoer)) return false; if (this.zustand !== 'pruefen') ereignis?.('horcht'); this.zustand = 'pruefen'; this._ziel(x, z); this.pause = .8; return true; }
  update(dt, sp, S, ereignis) { // sp: Spieler {x,z,laerm,licht,versteckt}
    const p = this.p, dx = naechst(sp.x - p.x), dz = naechst(sp.z - p.z), dist = Math.hypot(dx, dz); this.dist = dist; const sieht = this.w.sicht(p.x, p.z, sp.x, sp.z); this.sieht = sieht;
    const vorn = (dx * Math.sin(this.dreh) + dz * Math.cos(this.dreh)) / (dist || 1); let bemerkt = false;
    if (this.starr > 0) { this.starr -= dt; this.v = 0; const dd = Math.atan2(Math.sin(Math.atan2(dx, dz) - this.dreh), Math.cos(Math.atan2(dx, dz) - this.dreh)); this.dreh += dd * Math.min(1, dt * 3); this.duck = 0; return dist; }
    const weg = sp.versteckt && !sp.gesehen, eile = (sp.sicher || 0) * (S.harmlos ? 0 : 1);
    if (!S.harmlos && sp.schutz <= 0 && !(weg && !sp.laerm)) { const r = S.sicht * (sp.hocke ? .55 : 1) * (sp.dunkel && !sp.licht ? .5 : 1) * (sp.licht && sp.dunkel ? 1.25 : 1); bemerkt = !weg && sieht && dist < r && (vorn > .15 || dist < 3.2); if (!bemerkt && sp.laerm * S.hoer > dist && this.zustand !== 'jagen') { if (this.zustand !== 'pruefen') ereignis('horcht'); this.zustand = 'pruefen'; this._ziel(sp.x, sp.z); this.verlust = 6; } }
    if (bemerkt && this.zustand !== 'jagen') { this.zustand = 'jagen'; this.schreck = .85; ereignis('entdeckt'); this.verlust = S.geduld; this.ft = 0; }
    let tempo = S.such + .07 * eile;
    if (this.zustand === 'jagen') { if (sieht && sp.schutz <= 0 && !weg) { this.verlust = S.geduld; this._letzt = { x: sp.x, z: sp.z }; } else this.verlust -= dt; if (!weg && this.verlust > S.geduld - 1.6) this.ziel = { x: sp.x, z: sp.z }; tempo = S.jagd + .05 * eile; if (weg) this.verlust = Math.min(this.verlust, 1.2); if (this.verlust <= 0 || sp.schutz > 0) { this.zustand = 'suchen'; this.pause = 0; this.sucht = 14; ereignis('verloren'); this._irgendwo(this._letzt || sp, 2, 7); } }
    else if (this.zustand === 'suchen') { this.sucht -= dt; tempo = S.such * 1.35; if (this.sucht <= 0) { this.zustand = 'streifen'; this.ziel = null; } }
    else if (this.zustand === 'pruefen') tempo = S.such * 1.6;
    if (this.schreck > 0) { this.schreck -= dt; tempo = 0; }
    if (!this.ziel || Math.hypot(naechst(this.ziel.x - p.x), naechst(this.ziel.z - p.z)) < .9) { if (this.zustand !== 'jagen') { this.pause -= dt; tempo = 0; if (this.pause <= 0) { this.pause = 1 + Math.random() * 3.5; if (this.zustand === 'pruefen') { this.zustand = 'suchen'; this.sucht = 9; } if (this.zustand === 'suchen') this._irgendwo(p, 3, 8); else this._irgendwo(sp, S.harmlos ? 6 : 5, dist > 26 ? 12 : 20); } } }
    // Kommt es drei Sekunden lang nicht voran, gilt das Ziel als erreicht
    if (tempo > 0 && this.zustand !== 'jagen') { if (Math.hypot(naechst(p.x - this.fx), naechst(p.z - this.fz)) > .5) { this.fx = p.x; this.fz = p.z; this.fest = 0; } else if ((this.fest += dt) > 3) { this.fest = 0; this.ziel = null; } }
    // Lauern: steht manchmal reglos am Ende eines Gangs und schaut
    if (this.zustand === 'streifen' && S.harmlos && dist < 2.4) tempo = 0;
    if (this.ziel && tempo > 0) { this.ft -= dt; if (this.ft <= 0 || !this.F) { this.F = this.w.feld(this.ziel.x, this.ziel.z, this.F); this.ft = this.zustand === 'jagen' ? .22 : 1.2; } this.w.wegpunkt(p.x, p.z, this.F, this.wp); }
    let wx = naechst(this.wp.x - p.x), wz = naechst(this.wp.z - p.z); if (this.zustand === 'jagen' && sieht && dist < 3 && !weg && this.w.gang(p.x, p.z, sp.x, sp.z)) { wx = dx; wz = dz; }
    const wl = Math.hypot(wx, wz); let soll = this.dreh; if (tempo > 0 && wl > .05) soll = Math.atan2(wx, wz); else if (sieht && dist < 14) soll = Math.atan2(dx, dz); let dd = Math.atan2(Math.sin(soll - this.dreh), Math.cos(soll - this.dreh)); const dr = this.zustand === 'jagen' ? 5.5 : 2.2; this.dreh += Math.sign(dd) * Math.min(Math.abs(dd), dr * dt * Math.min(1, .25 + Math.abs(dd) * 1.6));
    const soll_v = tempo * Math.max(0, Math.cos(dd)) ** 1.5; this.v += (soll_v - this.v) * (1 - Math.exp(-dt * (this.zustand === 'jagen' ? 3.2 : 2.4))); if (wl > .02) { const st = Math.min(this.v * dt, wl); const mx = Math.sin(this.dreh), mz = Math.cos(this.dreh), k = .55; p.x += (wx / wl * k + mx * (1 - k)) * st; p.z += (wz / wl * k + mz * (1 - k)) * st; }
    this.w.schieben(p, .55); p.x = mod(p.x, L); p.z = mod(p.z, L);
    this.duck = this.w.sturzNah(p.x + Math.sin(this.dreh) * .4, p.z + Math.cos(this.dreh) * .4) ? 1 : 0; return dist;
  }
}
