// Les outils qui travaillent un PDF. Le reste du document est gardé tel quel : signets, liens, formulaires.
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream, StandardFonts, degrees } from './lib/pdf-lib.mjs';
import { zlibSync } from './lib/fflate.mjs';
import { Souci, mul, nb, rvb, toile, enOctets, lireImage } from './commun.js';
import { ouvrir, dessiner } from './lecture.js';
import { peindre, enPdf, FORCE } from './marque.js';

const N = PDFName.of, MARGE = 28, NOM_MARQUE = 'FarixGratuit';

export async function charger(octets) {
  try { return await PDFDocument.load(octets, { updateMetadata: false }); }
  catch (e) {
    if (/encrypt|password/i.test(e.message)) throw new Souci("Ce PDF est protégé. Ouvrez-le avec son mot de passe et enregistrez une copie sans protection, si vous en avez le droit.");
    throw new Souci("Ce fichier est abîmé, ou ce n'est pas un PDF.");
  }
}

/** Passe des coordonnées « écran » (y vers le bas, page déjà tournée) à celles du PDF. */
function repere(page) {
  const b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360, x2 = b.x + b.width, y2 = b.y + b.height;
  const m = r === 90 ? [0, 1, 1, 0, b.x, b.y] : r === 180 ? [-1, 0, 0, 1, x2, b.y] : r === 270 ? [0, -1, -1, 0, x2, y2] : [1, 0, 0, -1, b.x, y2];
  return { m, l: r % 180 ? b.height : b.width, h: r % 180 ? b.width : b.height };
}

/** Pose un dessin par-dessus la page. « faire » renvoie son contenu et ses ressources, ou null. */
async function estampiller(doc, nom, faire) {
  const cx = doc.context, faits = new Map(), pages = doc.getPages();
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i], noeud = page.node, anciennes = noeud.Resources(), objets0 = anciennes?.lookupMaybe(N('XObject'), PDFDict);
    if (nom === NOM_MARQUE && objets0?.has(N(NOM_MARQUE))) continue;
    const { m, l, h } = repere(page), d = await faire(i, pages.length, l, h);
    if (!d) continue;
    const cle = m.join(' ') + '|' + d.contenu;
    let forme = faits.get(cle);
    if (!forme) faits.set(cle, forme = cx.register(cx.flateStream(d.contenu, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, l, h], Matrix: m, Resources: d.ressources })));
    // On travaille sur une copie des ressources : d'autres pages peuvent partager les mêmes.
    const res = anciennes ? anciennes.clone(cx) : cx.obj({}), objets = objets0 ? objets0.clone(cx) : cx.obj({});
    let libre = nom;
    for (let n = 2; objets.has(N(libre)); n++) libre = nom + n;
    objets.set(N(libre), forme);
    res.set(N('XObject'), objets);
    noeud.set(N('Resources'), res);
    const brut = noeud.get(N('Contents')), vrai = brut && cx.lookup(brut);
    noeud.set(N('Contents'), cx.obj([cx.register(cx.stream('q\n')), ...(vrai instanceof PDFArray ? vrai.asArray() : brut ? [brut] : []), cx.register(cx.stream(`\nQ q /${libre} Do Q`))]));
  }
}

export const marquer = doc => estampiller(doc, NOM_MARQUE, (i, n, l, h) => ({ contenu: enPdf(l, h), ressources: { ExtGState: { E: { ca: FORCE } } } }));

/** Enregistre, avec le filigrane Farix si la licence manque. */
export async function finir(doc, marque) {
  if (marque) await marquer(doc);
  return doc.save({ updateFieldAppearances: false });
}

// ---- Texte ----

/** La police standard d'un PDF n'a que les lettres latines courantes. */
const LATIN = /^[\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

/** Une ligne de texte : dans la police standard si elle a toutes les lettres, sinon dessinée (arabe, par exemple). */
async function ligneDeTexte(doc, police, t, x, base, taille, couleur, nom) {
  if (LATIN.test(t)) return { contenu: `${rvb(couleur)} rg BT /T ${nb(taille)} Tf 1 0 0 -1 ${nb(x)} ${nb(base)} Tm ${police.encodeText(t)} Tj ET\n`, large: police.widthOfTextAtSize(t, taille) };
  const k = 4, m = toile(1, 1).getContext('2d'), f = `${taille * k}px Arial, "Noto Sans", sans-serif`;
  m.font = f;
  const large = Math.ceil(m.measureText(t).width) + 4, haut = Math.ceil(taille * k * 1.5), c = toile(large, haut), d = c.getContext('2d');
  d.font = f;
  d.fillStyle = couleur;
  d.textBaseline = 'alphabetic';
  d.direction = /[\u0590-\u08FF]/.test(t) ? 'rtl' : 'ltr';
  d.textAlign = 'left';
  d.fillText(t, 2, haut * 0.72);
  const im = await doc.embedPng(await enOctets(c));
  return { contenu: `q ${nb(large / k)} 0 0 ${nb(-haut / k)} ${nb(x)} ${nb(base + haut * 0.28 / k)} cm /${nom} Do Q\n`, large: large / k, image: im.ref };
}

const largeurDe = (police, t) => {
  if (LATIN.test(t)) return Math.max(0.1, police.widthOfTextAtSize(t, 1));
  const d = toile(1, 1).getContext('2d');
  d.font = '100px Arial, sans-serif';
  return Math.max(0.1, d.measureText(t).width / 100);
};

async function petit(doc, police, t, taille, ou, l, h) {
  const large = largeurDe(police, t);
  taille = Math.min(taille, (l - 2 * MARGE) / large);
  const x = ou === 'bas-centre' ? (l - large * taille) / 2 : l - MARGE - large * taille, y = ou === 'haut-droite' ? MARGE * 0.7 : h - MARGE * 0.7 - taille;
  return ligneDeTexte(doc, police, t, x, y + taille * 0.905, taille, '#333333', 'I');
}

const ressourcesTexte = (police, r) => ({ Font: { T: police.ref }, ...(r.image ? { XObject: { I: r.image } } : {}) });

// ---- Outils ----

/** o : { texte, image, place: 'milieu' | 'haut-droite' | 'bas-droite', visible } */
export async function filigrane(octets, o, marque) {
  const doc = await charger(octets), police = await doc.embedFont(StandardFonts.Helvetica), image = o.image && await integrer(doc, o.image);
  const force = o.place !== 'milieu' ? 1 : o.visible ? 0.32 : 0.13, memo = new Map();
  await estampiller(doc, 'Tampon', async (i, n, l, h) => {
    const cle = l + 'x' + h;
    if (memo.has(cle)) return memo.get(cle);
    let r;
    if (image) {
      const grand = o.place === 'milieu', k = Math.min((grand ? l * 0.6 : Math.min(110, l * 0.3)) / image.width, (grand ? h * 0.6 : Math.min(42, h * 0.15)) / image.height), il = image.width * k, ih = image.height * k;
      const x = grand ? (l - il) / 2 : l - MARGE - il, y = grand ? (h - ih) / 2 : o.place === 'haut-droite' ? MARGE * 0.7 : h - MARGE * 0.7 - ih;
      r = { contenu: `/E gs ${nb(il)} 0 0 ${nb(-ih)} ${nb(x)} ${nb(y + ih)} cm /I Do\n`, ressources: { ExtGState: { E: { ca: force } }, XObject: { I: image.ref } } };
    } else {
      let t;
      if (o.place === 'milieu') { // en diagonale, du bas à gauche vers le haut à droite
        const a = -Math.atan2(h, l), large = largeurDe(police, o.texte), taille = Math.min(Math.hypot(l, h) * 0.72 / large, Math.min(l, h) * 0.24);
        t = await ligneDeTexte(doc, police, o.texte, -large * taille / 2, 0.358 * taille, taille, '#000000', 'I');
        t.contenu = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), l / 2, h / 2].map(v => v.toFixed(6)).join(' ') + ' cm ' + t.contenu;
      } else t = await petit(doc, police, o.texte, 11, o.place, l, h);
      r = { contenu: '/E gs ' + t.contenu, ressources: { ExtGState: { E: { ca: force } }, ...ressourcesTexte(police, t) } };
    }
    memo.set(cle, r);
    return r;
  });
  return finir(doc, marque);
}

/** o : { place, modele: '{0}' …, depuis, premier } */
export async function numeroter(octets, o, marque) {
  const doc = await charger(octets), police = await doc.embedFont(StandardFonts.Helvetica), total = doc.getPageCount();
  if (o.depuis > total) throw new Souci(`Ce PDF n'a que ${total} page${total > 1 ? 's' : ''}.`);
  await estampiller(doc, 'Tampon', async (i, n, l, h) => {
    const rang = i + 1 - o.depuis;
    if (rang < 0) return null;
    const t = await petit(doc, police, o.modele.replace('{0}', o.premier + rang).replace('{1}', o.premier + n - o.depuis), 10, o.place, l, h);
    return { contenu: t.contenu, ressources: ressourcesTexte(police, t) };
  });
  return finir(doc, marque);
}

const JPG = o => o[0] === 0xFF && o[1] === 0xD8, PNG = o => o[0] === 0x89 && o[1] === 0x50;

/** Un JPG pris avec un téléphone porte souvent une rotation que le PDF ignorerait. */
function tourne(o) {
  for (let i = 2; i + 10 < o.length && o[i] === 0xFF;) {
    const n = (o[i + 2] << 8) | o[i + 3];
    if (o[i + 1] === 0xE1 && o[i + 4] === 0x45 && o[i + 5] === 0x78) {
      const b = i + 10, le = o[b] === 0x49, u16 = p => le ? o[p] | (o[p + 1] << 8) : (o[p] << 8) | o[p + 1], ifd = b + (le ? u16(b + 4) : u16(b + 6));
      for (let k = 0, m = u16(ifd); k < m; k++) if (u16(ifd + 2 + 12 * k) === 0x112) return u16(ifd + 10 + 12 * k) > 1;
      return false;
    }
    if (o[i + 1] === 0xDA) break;
    i += 2 + n;
  }
  return false;
}

async function integrer(doc, octets) {
  try {
    if (JPG(octets) && !tourne(octets)) return await doc.embedJpg(octets);
    if (PNG(octets)) return await doc.embedPng(octets);
  } catch { /* variante rare : on la redessine */ }
  const b = await lireImage(octets), c = toile(b.width, b.height), d = c.getContext('2d'), jpg = JPG(octets);
  d.drawImage(b, 0, 0);
  const o = await enOctets(c, jpg ? 'image/jpeg' : 'image/png', 0.92);
  return jpg ? doc.embedJpg(o) : doc.embedPng(o);
}

async function pageImage(doc, octets) {
  const im = await integrer(doc, octets), k = Math.min(1, 842 / Math.max(im.width, im.height)), l = Math.max(3, im.width * k), h = Math.max(3, im.height * k);
  doc.addPage([l, h]).drawImage(im, { x: 0, y: 0, width: l, height: h }); // la page épouse l'image
}

/** fichiers : [{ octets, pdf }] */
export async function reunir(fichiers, suivi, marque) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (let i = 0; i < fichiers.length; i++) {
    await suivi(i + 1, fichiers.length);
    if (!fichiers[i].pdf) { await pageImage(doc, fichiers[i].octets); continue; }
    const s = await charger(fichiers[i].octets);
    for (const p of await doc.copyPages(s, s.getPageIndices())) doc.addPage(p);
  }
  return finir(doc, marque);
}

/** Les pages photographiées, allégées, dans un PDF. Jamais de filigrane : le scanner est gratuit. */
export async function enScan(photos, suivi) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (let i = 0; i < photos.length; i++) {
    await suivi(i + 1, photos.length);
    const b = await lireImage(photos[i]), k = Math.min(1, 2200 / Math.max(b.width, b.height)), c = toile(b.width * k, b.height * k), d = c.getContext('2d');
    d.imageSmoothingQuality = 'high';
    d.drawImage(b, 0, 0, c.width, c.height);
    b.close?.();
    await pageImage(doc, await enOctets(c, 'image/jpeg', 0.78));
  }
  return finir(doc, false);
}

/** « 1-3, 5 » devient deux groupes : pages 1 à 3, puis page 5. */
export function lirePages(t, total) {
  const r = [];
  for (const bout of t.split(/[,;]/).map(b => b.trim()).filter(Boolean)) {
    const m = /^(\d{1,6})\s*(?:(?:-|\u2013|à)\s*(\d{1,6}))?$/.exec(bout);
    if (!m) throw new Souci(`Je n'ai pas compris « ${bout} ». Écrivez par exemple : 1-3, 5`);
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (a < 1 || b < a || b > total) throw new Souci(`Les pages « ${bout} » n'existent pas : ce PDF a ${total} page${total > 1 ? 's' : ''}.`);
    r.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
  }
  if (!r.length) throw new Souci('Indiquez les pages à garder, par exemple : 1-3, 5');
  return r;
}

export async function decouper(octets, choix, suivi, marque) {
  const s = await charger(octets), total = s.getPageCount(), groupes = choix ? lirePages(choix, total) : s.getPageIndices().map(i => [i]), r = [];
  for (let i = 0; i < groupes.length; i++) {
    await suivi(i + 1, groupes.length);
    const doc = await PDFDocument.create({ updateMetadata: false }), g = groupes[i];
    for (const p of await doc.copyPages(s, g)) doc.addPage(p);
    r.push({ suffixe: g.length > 1 ? ` (pages ${g[0] + 1}-${g[g.length - 1] + 1})` : ` (page ${g[0] + 1})`, octets: await finir(doc, marque) });
  }
  return r;
}

export async function proteger(octets, motDePasse, marque) {
  const doc = await charger(octets);
  if (marque) await marquer(doc);
  doc.encrypt({ userPassword: motDePasse, ownerPassword: motDePasse, algorithm: 'AES-256', permissions: { printing: 'highResolution', modifying: true, copying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true } });
  return doc.save({ updateFieldAppearances: false });
}

// ---- Compresser ----

/** Remet à plat les lignes d'une image rangée « à la PNG ». */
function deplier(d, n, colonnes) {
  const rang = n * colonnes, r = new Uint8Array(Math.floor(d.length / (rang + 1)) * rang);
  for (let y = 0, i = 0, o = 0; o < r.length; y++) {
    const f = d[i++];
    for (let x = 0; x < rang; x++, i++, o++) {
      const a = x >= n ? r[o - n] : 0, b = y ? r[o - rang] : 0, c = x >= n && y ? r[o - rang - n] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, da = Math.abs(q - a), db = Math.abs(q - b), dc = Math.abs(q - c); p = da <= db && da <= dc ? a : db <= dc ? b : c; }
      r[o] = d[i] + p;
    }
  }
  return r;
}

async function alleger(cx, f, fort) {
  const d = f.dict, v = n => { const o = d.lookup(N(n)); return o?.asNumber ? o.asNumber() : o; };
  // Un masque de couleur repose sur des valeurs exactes, qu'un JPEG abîmerait.
  if (f.contents.length < 15000 || d.lookup(N('Mask')) instanceof PDFArray || d.has(N('Decode')) || v('ImageMask')?.asBoolean?.()) return null;
  const filtre = d.lookup(N('Filter')), seul = filtre instanceof PDFArray ? (filtre.size() === 1 ? filtre.lookup(0) : null) : filtre, l = v('Width'), h = v('Height');
  let cs = d.lookup(N('ColorSpace')), n = 0;
  if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) n = cs.lookup(1).dict.lookup(N('N')).asNumber();
  else if (cs === N('DeviceRGB')) n = 3; else if (cs === N('DeviceGray')) n = 1; else if (cs instanceof PDFArray && cs.lookup(0) === N('CalRGB')) n = 3; else if (cs instanceof PDFArray && cs.lookup(0) === N('CalGray')) n = 1;
  if ((n !== 1 && n !== 3) || v('BitsPerComponent') !== 8) return null;
  let source;
  if (seul === N('DCTDecode')) source = await createImageBitmap(new Blob([f.contents]), { imageOrientation: 'none', colorSpaceConversion: 'none' });
  else if (seul === N('FlateDecode')) {
    let o = decodePDFRawStream(f).decode(), p = d.lookup(N('DecodeParms'));
    if (p instanceof PDFArray) p = p.lookup(0);
    const pr = p instanceof PDFDict ? p.lookup(N('Predictor'))?.asNumber() ?? 1 : 1;
    if (pr >= 10) o = deplier(o, n, l); else if (pr > 1) return null;
    if (o.length < l * h * n) return null;
    source = toile(l, h);
    const x = source.getContext('2d'), z = x.createImageData(l, h);
    for (let i = 0; i < l * h; i++) { z.data[i * 4] = o[i * n]; z.data[i * 4 + 1] = o[i * n + (n > 1 ? 1 : 0)]; z.data[i * 4 + 2] = o[i * n + (n > 1 ? 2 : 0)]; z.data[i * 4 + 3] = 255; }
    x.putImageData(z, 0, 0);
  } else return null;
  const k = Math.min(1, (fort ? 1240 : 1900) / Math.max(l, h)), c = toile(l * k, h * k), x = c.getContext('2d'), nl = c.width, nh = c.height;
  x.imageSmoothingQuality = 'high';
  x.drawImage(source, 0, 0, nl, nh);
  const jpg = await enOctets(c, 'image/jpeg', fort ? 0.6 : 0.8);
  if (jpg.length > f.contents.length * 0.85) return null;
  const neuf = d.clone(cx);
  neuf.delete(N('DecodeParms'));
  neuf.set(N('Filter'), N('DCTDecode'));
  neuf.set(N('ColorSpace'), N('DeviceRGB'));
  neuf.set(N('Width'), cx.obj(nl));
  neuf.set(N('Height'), cx.obj(nh));
  return PDFRawStream.of(neuf, jpg);
}

export async function compresser(octets, fort, suivi, marque) {
  const doc = await charger(octets), cx = doc.context, tous = cx.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream), masques = new Set();
  for (const [, o] of tous) for (const c of ['SMask', 'Mask']) { const m = o.dict.get(N(c)); if (m) masques.add(m.toString()); }
  let i = 0;
  for (const [ref, o] of tous) {
    if (++i % 20 === 0) await suivi(i, tous.length);
    if (o.dict.lookup(N('Subtype')) === N('Image')) {
      if (masques.has(ref.toString())) continue;
      const n = await alleger(cx, o, fort).catch(() => null);
      if (n) cx.assign(ref, n);
    } else if (!o.dict.has(N('Filter')) && o.contents.length > 100 && o.dict.lookup(N('Type')) !== N('Metadata')) {
      const d = o.dict.clone(cx);
      d.set(N('Filter'), N('FlateDecode'));
      cx.assign(ref, PDFRawStream.of(d, zlibSync(o.contents)));
    }
  }
  const r = await doc.save({ updateFieldAppearances: false });
  if (r.length > octets.length * 0.97) throw new Souci(`Ce PDF est déjà bien compressé, on ne peut pas gagner davantage${fort ? '.' : ' avec ce réglage.'}`);
  return marque ? finir(await charger(r), true) : r;
}

// ---- Images ----

export async function convertirImage(octets, jpg, marque) {
  const b = await lireImage(octets), c = toile(b.width, b.height), d = c.getContext('2d');
  if (jpg) { d.fillStyle = '#fff'; d.fillRect(0, 0, c.width, c.height); } // le JPG ne connaît pas la transparence
  d.drawImage(b, 0, 0);
  return enOctets(marque ? peindre(c) : c, jpg ? 'image/jpeg' : 'image/png', 0.94);
}

export async function enImages(octets, suivi, marque) {
  const doc = await ouvrir(octets), r = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      await suivi(i, doc.numPages);
      const c = await dessiner(await doc.getPage(i), 2200);
      r.push({ suffixe: doc.numPages > 1 ? ` (page ${i})` : '', octets: await enOctets(marque ? peindre(c) : c, 'image/jpeg', 0.92) });
    }
  } finally { doc.loadingTask.destroy(); }
  return r;
}

// ---- Modifier ----

/** pages : [{ source, tour, ajouts: [...] }] dans le nouvel ordre. Les places sont en points, depuis le coin haut gauche de la page telle qu'affichée. */
export async function modifier(octets, pages, marque) {
  const doc = await charger(octets), police = await doc.embedFont(StandardFonts.Helvetica), toutes = doc.getPages(), parPage = new Map();
  for (const p of pages) if (p.ajouts.length) parPage.set(p.source, p.ajouts);
  // Les ajouts ont été placés sur la page déjà tournée.
  for (const p of pages) if (p.tour) toutes[p.source].setRotation(degrees((toutes[p.source].getRotation().angle + p.tour) % 360));
  await estampiller(doc, 'Ajouts', async i => {
    const l = parPage.get(i);
    if (!l) return null;
    const objets = {};
    let s = '', n = 0;
    for (const a of l) {
      const rect = `${nb(a.x)} ${nb(a.y)} ${nb(a.l || 0)} ${nb(a.h || 0)} re f\n`;
      s += 'q ';
      if (a.genre === 'couvrir') s += '1 g ' + rect;
      else if (a.genre === 'surligner') s += '/S gs 1 0.92 0.3 rg ' + rect;
      else if (a.genre === 'dessiner') s += rvb(a.couleur) + ' RG 1.6 w 1 J 1 j ' + a.points.map(([x, y], k) => `${nb(x)} ${nb(y)} ${k ? 'l' : 'm'}`).join(' ') + ' S\n';
      else if (a.genre === 'image') { const nom = 'I' + n++, im = await integrer(doc, a.octets); objets[nom] = im.ref; s += `${nb(a.l)} 0 0 ${nb(-a.h)} ${nb(a.x)} ${nb(a.y + a.h)} cm /${nom} Do\n`; }
      else for (const [k, t] of a.texte.split('\n').entries()) if (t.trim()) { const nom = 'I' + n++, r = await ligneDeTexte(doc, police, t, a.x, a.y + a.taille * (0.905 + 1.15 * k), a.taille, a.couleur, nom); if (r.image) objets[nom] = r.image; s += r.contenu; }
      s += 'Q\n';
    }
    return { contenu: s, ressources: { Font: { T: police.ref }, ExtGState: { S: { BM: 'Multiply' } }, XObject: objets } };
  });
  const change = pages.length !== toutes.length || pages.some((p, i) => p.source !== i);
  if (change) {
    // Toutes les pages directement sous la racine, dans le nouvel ordre, avec ce qu'elles tenaient de leurs parents.
    const racine = doc.catalog.Pages(), ref = doc.catalog.get(N('Pages'));
    for (const p of pages) {
      const n = toutes[p.source].node;
      for (const c of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) { const v = n.getInheritableAttribute(N(c)); if (v && !n.has(N(c))) n.set(N(c), v); }
      n.set(N('Parent'), ref);
    }
    for (const c of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) racine.delete(N(c));
    racine.set(N('Kids'), doc.context.obj(pages.map(p => toutes[p.source].ref)));
    racine.set(N('Count'), doc.context.obj(pages.length));
  }
  return finir(doc, marque);
}
