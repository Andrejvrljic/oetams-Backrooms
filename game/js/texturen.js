// Laedt alle Bilder. Raumtexturen: Fototexturen aus dem Internet (Quellen: assets/tex/QUELLEN.md). Monster: eigene Textur nach der Zeichnung.
import * as THREE from '../lib/three.module.js';
export const KONFIG = {
  boden: { mat: [1 / 1.15, 1, 1, 0], farbe: [.62, .56, .60] }, decke: { mat: [1, 1.2, 1, 6], farbe: [.66, .61, .47] }, wand: { mat: [1 / 1.9, 1.5, 1, 1.9], farbe: [.76, .635, .30] }, leiste: { mat: [1.5, 1, 1, 0], farbe: [1.12, .90, .46] },
};
export async function ladeAlles(basis, r, fort) {
  let n = 0, ges = 0; const an = r.capabilities.getMaxAnisotropy(), tl = new THREE.ImageBitmapLoader(); tl.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const schritt = p => { ges++; return p.then(v => { n++; fort(n / ges); return v; }); };
  const bild = (pfad, o = {}) => schritt(new Promise((ok, fehl) => tl.load(basis + pfad, b => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = o.farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (o.wdh !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.an === 0 ? 1 : Math.min(an, 8); if (o.mip === false) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; ok(t); }, undefined, () => fehl(new Error('Textur fehlt: ' + pfad)))));
  const json = p => schritt(fetch(basis + p).then(q => q.json())), bin = p => schritt(fetch(basis + p + '.b64.json').then(q => q.json()).then(s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer)); // Binaerdaten als Base64-JSON, damit jeder Webserver sie ausliefert
  const satz = async n => { const [farbe, normal, rau] = await Promise.all([bild(`tex/${n}_farbe.webp`, { farbe: 1 }), bild(`tex/${n}_normal.webp`), bild(`tex/${n}_rau.webp`)]); return { farbe, normal, rau }; };
  const lm = { wdh: false, mip: false, an: 0 };
  const [boden, decke, wand, leiste, metall, tuer, dreck, licht, flacker, richtung, J, F, proben, mb, mf, mn, ma, me] = await Promise.all([satz('boden'), satz('decke'), satz('wand'), satz('leiste'), satz('metall'), satz('tuer'), bild('tex/dreck.webp'),
    bild('level/licht.webp', lm), bild('level/flacker.webp', lm), bild('level/richtung.webp', lm), json('level/level.json'), json('level/flaechen.json'), bin('level/proben'), bin('monster/monster'), bild('monster/monster_farbe.webp', { wdh: false }), bild('monster/monster_normal.webp', { wdh: false }), bild('monster/monster_aorf.webp', { wdh: false }), bild('monster/monster_auge.webp', { wdh: false })]); const [laeufer, index] = await Promise.all([bild('tex/laeufer.webp'), json('dinge/index.json')]);
  const MT = [...new Set(J.moebel.map(m => m[0]))], moebel = {}; await Promise.all(MT.map(async n => { const [b, farbe, normal, rau] = await Promise.all([bin(`dinge/${n}`), bild(`dinge/${n}_farbe.webp`, { farbe: 1 }), bild(`dinge/${n}_normal.webp`), bild(`dinge/${n}_rau.webp`)]); moebel[n] = { b, t: { farbe, normal, rau } }; if (index[n]?.angel) moebel[n].tuer = { b: await bin(`dinge/${n}_tuer`), angel: index[n].angel }; }));
  return { boden, decke, wand, leiste, metall, tuer, dreck, laeufer, licht, flacker, richtung, moebel, J, F, proben: new Uint8Array(proben), mb, monster: { farbe: mf, normal: mn, aorf: ma, auge: me }, konfig: KONFIG };
}
