// Alles, was man in Ebene 0 anfassen kann: durchsuchen, verstecken, schubsen, werfen, einschalten, telefonieren
import * as THREE from '../lib/three.module.js';
import { naechst, mod, L } from './welt.js';
const V = THREE.Vector3, klemm = (x, a, b) => Math.min(b, Math.max(a, x)), wahl = a => a[Math.floor(Math.random() * a.length)];
export const ZETTEL = [
  'Tag 3.\n\nDer Teppich ist nass, aber es regnet hier nicht. Ich habe aufgehört, die Räume zu zählen.',
  'Es kann nicht unter Tische sehen.\n\nEs kann auch nicht in Schränke sehen. Aber es bleibt davor stehen und hört, ob du atmest.\n\nHalte die Luft an.',
  'Wenn das Licht ausgeht: nicht rennen.\n\nEs rennt schneller.',
  'Ich habe eine Flasche in den Gang geworfen. Es ist hingegangen. Es ist wirklich hingegangen!\n\nSo komme ich zur Tür.',
  'Fünf Sicherungen. Fünf. Dann geht die Tür auf.\n\nDu musst sie selbst einsetzen. Es wartet, bis du die fünfte hast.',
  'Das ist kein Fell.\n\nIch habe mich an die Wand gedrückt und es ist vorbeigegangen, und ich habe es gesehen. Das Rote an den Händen ist nicht seine Farbe.',
  'Wenn die Telefone klingeln, ist es nicht für dich.\n\nGeh nicht ran.\n\nGeh nicht ran.\n\nGeh nicht ran.',
];
const ANRUF = ['„… ich kann dich atmen hören …“', '„Dreh dich nicht um.“', '„Es steht nicht hinter dir. Es steht hinter der Wand.“', '„Mama? Hier ist alles gelb.“', '„… drei … zwei … eins …“', '„Das bist du. Du rufst dich gerade an.“'];
export class Aktion {
  constructor(S) { this.S = S; this.ziel = null; this.f = 0; this.v = new V(); this.klingelt = null; }
  zurueck() { const s = this.S.sp; this.ziel = null; this.f = 0; this.klingelt = null; this.zettelNr = [...ZETTEL.keys()].sort(() => Math.random() - .5); Object.assign(s, { versteckt: null, gesehen: false, flaschen: 1, muenzen: 0, ein: 0 }); this.S.hud(); }
  // ---- moegliche Handgriffe an einem Ding: h Hoehe, x/z Versatz, text, tun, dauer (Sekunden), laerm (Hoerweite)
  _punkte(d) {
    const { sp, dinge, ton, text, Z } = this.S, y = d.y || 0, P = [], not = sp.hocke || this.S.ki.zustand === 'jagen' ? .6 : 0; // auf der Flucht geht Verstecken vor
    if (d.art === 'sicherung') P.push({ h: .42, vor: .5, text: 'Sicherung nehmen', tun: () => this._sicherung(d) });
    else if (d.art === 'wasser') P.push({ h: .12, vor: .1, text: 'Mandelwasser trinken', tun: () => { d.da = false; this._wasser(); } });
    else if (d.art === 'batterie') P.push({ h: .06, vor: .1, text: 'Batterien nehmen', tun: () => { d.da = false; this._batterie(); } });
    else if (d.art === 'ausgang') {
      if (sp.sicher > sp.ein) P.push({ h: 1.38, x: .98, z: .2, vor: .3, text: `Sicherung einsetzen (${sp.ein + 1} von 5)`, dauer: .55, folge: true, tun: () => { sp.ein++; dinge.kasten(sp.ein); ton.klick(.45); ton.piep(sp.ein * 110 + 330, .16, .06); this.S.hud(); text(sp.ein < 5 ? `${sp.ein} von 5 leuchten.` : 'Die Tür hat Strom!', 2.4); } });
      if (!Z.ende) P.push(sp.ein >= 5 ? { h: 1.05, z: .1, vor: .2, text: 'Tür öffnen', dauer: 1.1, tun: () => { Z.ende = .001; ton.tuer(); text('Lauf!', 2.5); this.S.laut(d.x, d.z, 40); } } : { h: 1.2, z: .1, text: 'An der Tür horchen', dauer: .8, tun: () => { const o = this.S.rel(d.x, d.z - .4, 1.2); if (Math.random() < .5) { ton.klopfen(o, 3); setTimeout(() => text('Jemand klopft zurück.', 3), 900); } else { ton.fluestern(o, 2.2); text(`Kein Strom. ${sp.ein} von 5 Sicherungen stecken.`, 3); } } });
    } else if (d.name === 'cardboard_box_01') { if (!d.leer) P.push({ h: y + .22, text: 'Karton durchsuchen', dauer: 1.2, laerm: 4, tun: () => this._fund(d) }); }
    else if (d.name === 'metal_office_desk') { if (not || d.leer) P.push({ h: .45, vor: .12 + not, weit: 1.75, text: 'Unter den Tisch kriechen', dauer: .25, tun: () => this._verstecken(d, 'tisch') }); else P.push({ h: .6, weit: 1.7, text: 'Schubladen durchsuchen', dauer: 1.5, laerm: 5, tun: () => this._fund(d) }); }
    else if (d.name === 'painted_wooden_cabinet_02') { const c = Math.cos(d.dreh), s = Math.sin(d.dreh), vx = s * .3, vz = c * .3; P.push({ h: .5, x: vx, z: vz, vor: .15 + not, text: 'Im Schrank verstecken', dauer: .3, tun: () => this._verstecken(d, 'schrank') }); if (!d.leer) P.push({ h: 1.3, x: vx, z: vz, text: 'Fächer durchsuchen', dauer: 1.2, laerm: 4, tun: () => this._fund(d) }); }
    else if (d.name === 'Television_01') P.push({ h: y + .25, vor: .1, text: d.an ? 'Fernseher ausschalten' : 'Fernseher einschalten', tun: () => this.fernseher(d, !d.an) });
    else if (d.name === 'boombox') P.push({ h: y + .2, vor: .1, text: d.an ? 'Radio ausschalten' : 'Radio einschalten', tun: () => { d.an = !d.an; d.anT = 0; ton.klick(.8); if (d.an) this.S.laut(d.x, d.z, 22); } });
    else if (d.name === 'marble_bust_01') P.push({ h: y + .3, vor: .1, text: 'Büste berühren', dauer: .6, tun: () => { ton.fluestern(null, 1.4); text(wahl(['Sie ist warm.', 'Sie hat eben noch woanders hingesehen.', 'Die Augen sind nass.']), 3.2); for (let i = 0; i < 6; i++) this.S.blut.tropfen(...this.S.rel(d.x + (Math.random() - .5) * .1, d.z + (Math.random() - .5) * .1, y + .1).toArray(), .004); } });
    else if (d.name === 'korean_public_payphone_01') { if (this.klingelt === d) P.push({ h: y + .35, vor: .3, text: 'Abheben', tun: () => this._abheben(d) }); else P.push({ h: y + .35, text: sp.muenzen ? 'Münze einwerfen und anrufen' : 'Hörer abnehmen', dauer: .5, tun: () => this._telefon(d) }); }
    else if (d.bew) P.push({ h: .5, text: { wheelchair_01: 'Rollstuhl anschieben', WetFloorSign_01: 'Schild umstoßen' }[d.name] || 'Stuhl wegstoßen', tun: () => this._stoss(d) });
    return P;
  }
  suche() { // was liegt am naechsten an der Blickrichtung?
    const { sp, dinge, welt } = this.S, ey = sp.y + (sp.h || 0), cg = Math.sin(sp.gier), cz = Math.cos(sp.gier), cn = Math.cos(sp.nick), sn = Math.sin(sp.nick); let best = null, bw = 1.25;
    for (const d of dinge.liste) { if (!d.da || d.dist > 2.9) continue; for (const p of this._punkte(d)) { const x = naechst(d.x + (p.x || 0) - sp.x), z = naechst(d.z + (p.z || 0) - sp.z), e = Math.hypot(x, z); if (e > (p.weit || 1.55)) continue; const y = p.h - ey, l = Math.hypot(e, y) || 1, flach = (-x * cg - z * cz) / (e || 1); if (e > .45 && flach < .62) continue; const dot = (-x * cg * cn - z * cz * cn + y * sn) / l, w = Math.acos(klemm(dot, -1, 1)) * .62 + e * .30 - (p.vor || 0); if (w < bw && welt.sicht(sp.x, sp.z, d.x + (p.x || 0) * .9, d.z + (d.art === 'ausgang' ? .4 : (p.z || 0) * .9))) { bw = w; best = { d, p }; } } }
    return best;
  }
  update(dt, haelt) { // haelt: Taste E wird gedrueckt
    const { sp } = this.S; if (sp.versteckt) { this.ziel = { p: { text: 'Herauskommen' } }; this.f = 0; if (haelt && !this._alt) this.heraus(); this._alt = haelt; return this.ziel; }
    const z = sp.klettert ? null : this.suche(); if (!z || !this.ziel || z.d !== this.ziel.d || z.p.text !== this.ziel.p.text) this.f = 0; this.ziel = z; if (z && haelt && (!this._alt || this.f > 0 || z.p.folge)) { if (!z.p.dauer) { if (!this._alt) z.p.tun(); } else { if (!this.f) { if (z.p.laerm) { this.S.ton.rascheln(z.p.dauer); this.S.laut(z.d.x, z.d.z, z.p.laerm); } } this.f += dt / z.p.dauer; if (this.f >= 1) { this.f = 0; z.p.tun(); } } } else this.f = 0;
    this._alt = haelt; return z;
  }
  _sicherung(d) { const { sp, ton, text, Z } = this.S; d.da = false; sp.sicher++; ton.aufheben(); this.S.hud(); text(sp.sicher < 5 ? `Sicherung ${sp.sicher} von 5` : 'Das war die letzte. Es weiß das. Zum grünen EXIT-Schild!', sp.sicher < 5 ? 2.6 : 5); this.S.sicherungGenommen(sp.sicher); if (sp.sicher === 2 || sp.sicher === 4) Z.ausfall = Math.min(Z.ausfall, 6); }
  _wasser() { const { sp, ton, text } = this.S; sp.aus = 1; sp.ersch = false; sp.flaschen = Math.min(4, sp.flaschen + 1); ton.aufheben(); this.S.hud(); text('Mandelwasser. Du bist wieder wach und behältst die leere Flasche.', 3); }
  _batterie() { const { sp, ton, text } = this.S; sp.akku = Math.min(1, sp.akku + .6); ton.aufheben(); text('Neue Batterien für die Taschenlampe.', 2.2); }
  _fund(d) { const { sp, ton, text } = this.S; d.leer = true; const k = d.inhalt; if (k === 'zettel') { const n = this.zettelNr.pop() ?? 0; ton.klick(.3); this.S.zettel(ZETTEL[n]); } else if (k === 'muenze') { sp.muenzen++; ton.piep(1900, .05, .05); ton.piep(2400, .07, .04); this.S.hud(); text('Eine Münze. Damit kannst du telefonieren.', 3); } else if (k === 'flasche') { sp.flaschen = Math.min(4, sp.flaschen + 1); ton.klick(1.4); this.S.hud(); text('Eine leere Flasche. Wirf sie, um es wegzulocken.', 3); } else if (k === 'batterie') this._batterie(); else if (k === 'wasser') this._wasser(); else if (k === 'schreck') { ton.stich(); this.S.Z.beben = 1; const o = this.S.rel(d.x, d.z, (d.y || 0) + .35); for (let i = 0; i < 26; i++) this.S.blut.tropfen(o.x, o.y, o.z, .003 + Math.random() * .005, this.v.set((Math.random() - .5) * 2.2, 1.2 + Math.random() * 2, (Math.random() - .5) * 2.2)); text('Alles voller Blut. Es ist noch warm.', 3.2); this.S.laut(d.x, d.z, 14); } else text(wahl(['Leer.', 'Nur feuchte Pappe und Staub.', 'Nichts. Aber etwas hat hier drin gewühlt.', 'Leere Akten. Alle mit deinem Namen.']), 2.2); }
  fernseher(d, an) { const { ton } = this.S; d.an = an; d.anT = 0; if (d.schirm) d.schirm.visible = an; ton.klick(an ? 1.2 : .7); if (an) this.S.laut(d.x, d.z, 20); }
  _stoss(d) { const { sp } = this.S, k = d.name === 'wheelchair_01' ? 3.3 : d.name === 'WetFloorSign_01' ? 3 : 3.6; this.S.dinge.stoss(d, -Math.sin(sp.gier) * k, -Math.cos(sp.gier) * k, (Math.random() - .5) * 3); this.S.ton.schub(this.S.rel(d.x, d.z, .4), .8); this.S.laut(d.x, d.z, d.name === 'wheelchair_01' ? 9 : 12); }
  werfen() { const { sp, dinge, ton, text } = this.S; if (sp.versteckt || sp.klettert) return; if (!sp.flaschen) { text('Du hast keine Flasche. Such in Kartons und Schubladen.', 2.4); return; } sp.flaschen--; this.S.hud(); ton.wurf(); const c = Math.cos(sp.nick + .16), g = sp.gier; dinge.werfen(sp.x - Math.sin(g) * .2, sp.y + (sp.h || 0) - .08, sp.z - Math.cos(g) * .2, this.v.set(-Math.sin(g) * c * 10.5 + sp.vx, Math.sin(sp.nick + .16) * 10.5, -Math.cos(g) * c * 10.5 + sp.vz)); }
  // ---- Telefone
  klingeln(d) { this.klingelt = d; this.kt = 0; this.kn = 0; }
  _abheben(d) { const { ton, text } = this.S; this.klingelt = null; ton.hoerer_(true); setTimeout(() => ton.fluestern(null, 2.4), 500); setTimeout(() => text(wahl(ANRUF), 4), 900); setTimeout(() => ton.hoerer_(false), 4200); }
  _telefon(d) { const { sp, ton, text, dinge } = this.S; ton.hoerer_(true); if (!sp.muenzen) { ton.freiton(); text('Nur ein Freizeichen. Du brauchst eine Münze.', 2.8); return; } sp.muenzen--; this.S.hud(); ton.freiton(); let b = null; for (const t of dinge.liste) if (t !== d && t.name === d.name) { const e = Math.hypot(naechst(t.x - sp.x), naechst(t.z - sp.z)); if (!b || e > b.e) b = { t, e }; } if (b) { text('Es klingelt. Weit weg, am anderen Ende der Gänge.', 3.6); this.klingeln(b.t); this.kn = -8; this.S.laut(b.t.x, b.t.z, 99); } }
  // ---- Verstecken
  _verstecken(d, art) { const { sp, ton, ki, text } = this.S, c = Math.cos(d.dreh), s = Math.sin(d.dreh), vor = art === 'tisch' ? .02 : .06; sp.gesehen = ki.zustand === 'jagen' && ki.sieht && ki.dist < 9; sp.versteckt = { d, art, x: d.x + s * vor, z: d.z + c * vor, g: d.dreh + Math.PI - (art === 'schrank' ? .38 : 0), y: art === 'tisch' ? .53 : .56, zx: d.x + s * .95, zz: d.z + c * .95, t: 0, atem: 0 }; sp.h = 0; sp.vh = 0; sp.vx = sp.vz = 0; if (art === 'schrank') { ton.schrank(true); d.aufSoll = 1.5; } else ton.rascheln(.5); if (sp.gesehen) text('Es hat dich gesehen!', 2); }
  heraus() { const { sp, ton, welt, dinge } = this.S, v = sp.versteckt; if (!v) return; sp.versteckt = null; sp.gesehen = false; const p = { x: v.zx, z: v.zz }; dinge.schieben(p, .24); welt.schieben(p, .27); sp.x = mod(p.x, L); sp.z = mod(p.z, L); sp.y = .8; if (v.art === 'schrank') { ton.schrank(true); v.d.aufSoll = 1.5; setTimeout(() => { if (sp.versteckt?.d !== v.d) v.d.aufSoll = 0; }, 900); } }
  versteckt(dt, haltLuft) { // im Versteck: Kamera hineinfahren, Atem kontrollieren
    const { sp, ki, ton } = this.S, v = sp.versteckt; v.t += dt; const k = 1 - Math.exp(-dt * 7), dx = naechst(v.x - sp.x), dz = naechst(v.z - sp.z); sp.x = mod(sp.x + dx * k, L); sp.z = mod(sp.z + dz * k, L); sp.y += (v.y - sp.y) * k; const dg = Math.atan2(Math.sin(sp.gier - v.g), Math.cos(sp.gier - v.g)), gr = v.art === 'tisch' ? .95 : .55; if (v.t < .7) { sp.gier -= dg * k; sp.nick -= sp.nick * k; } else { sp.gier = v.g + klemm(dg, -gr, gr); sp.nick = klemm(sp.nick, -.3, .45); } sp.tempo = 0; if (v.art === 'schrank' && v.t > .75) v.d.aufSoll = .30;
    const nah = ki.dist < 4.2 && !sp.gesehen; sp.luft = haltLuft && sp.aus > 0; if (sp.luft) { sp.aus = Math.max(0, sp.aus - dt / 9); if (sp.aus <= 0) { sp.luft = false; ton.atemzug(3, true); sp.keucht = 1.5; } } else sp.aus = Math.min(1, sp.aus + dt / 9);
    sp.keucht = Math.max(0, (sp.keucht || 0) - dt); v.atem -= dt; if (v.atem < 0 && !sp.luft) { v.atem = 1.5; v.ein = !v.ein; ton.atemzug(nah ? 1.6 : .8, v.ein); }
    // atmen, waehrend es direkt davorsteht, ist gefaehrlich
    if (nah && ki.dist < 2.6 && !sp.luft && v.t > 1.5 && !this.S.stufe().harmlos) { v.gef = (v.gef || 0) + dt * (sp.keucht ? 2.5 : 1); if (v.gef > 2.6) { sp.gesehen = true; ki.zustand = 'jagen'; ki.verlust = 6; ki.schreck = .3; ton.schrei(false); } } else v.gef = Math.max(0, (v.gef || 0) - dt * .4); sp.laerm = 0; return nah;
  }
  // ---- laufende Dinge: Telefon klingelt, Fernseher und Radio halten die Aufmerksamkeit
  dauer(dt) {
    const { ton, dinge, sp, U, Z } = this.S; let tv = null, ra = null; for (const d of dinge.liste) { if (!d.an) continue; d.anT = (d.anT || 0) + dt; if (d.name === 'Television_01') { if (!tv || d.dist < tv.dist) tv = d; if (d.anT > 40) { this.fernseher(d, false); continue; } } else if (!ra || d.dist < ra.dist) ra = d; if (d.name === 'boombox' && d.anT > 45) { d.an = false; continue; } d.lt = (d.lt || 0) - dt; if (d.lt < 0) { d.lt = 6; this.S.laut(d.x, d.z, d.name === 'boombox' ? 20 : 16); } }
    ton.apparate(tv && tv.dist < 26 ? this.S.rel(tv.x, tv.z, (tv.y || 0) + .25) : null, ra && ra.dist < 28 ? this.S.rel(ra.x, ra.z, (ra.y || 0) + .2) : null, dt);
    if (!Z.finale) { if (tv && tv.dist < 18) { const s = Math.sin(tv.dreh), c = Math.cos(tv.dreh), o = this.S.rel(tv.x + s * .42, tv.z + c * .42, (tv.y || 0) + .3), f = 1.5 + .5 * Math.sin(Z.zeit * 17) * Math.sin(Z.zeit * 5.3) + .35 * Math.random(); U.uPL.value.set(o.x, o.y, o.z, 6.5); U.uPLc.value.set(.62 * f, .82 * f, 1.12 * f); } else U.uPLc.value.set(0, 0, 0); }
    if (this.klingelt) { const d = this.klingelt; this.kt -= dt; if (this.kt < 0) { this.kt = 3; this.kn++; ton.klingel(this.S.rel(d.x, d.z, 1.3)); if (this.kn > 2 || this.kn < 0) this.S.laut(d.x, d.z, this.kn < 0 ? 99 : 24); if (this.kn > 5) this.klingelt = null; } }
    // Buesten drehen sich, wenn man nicht hinsieht
    for (const d of dinge.liste) if (d.name === 'marble_bust_01' && d.dist < 14) { const x = naechst(d.x - sp.x), z = naechst(d.z - sp.z), b = (-x * Math.sin(sp.gier) - z * Math.cos(sp.gier)) / (d.dist || 1); if (b < .35) d.g.rotation.y = Math.atan2(-x, -z); }
  }
}
