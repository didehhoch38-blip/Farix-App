// Suit les instructions de dessin d'une page pour en relever les lettres, les traits et les images.
import * as pdfjs from './lib/pdf.min.mjs';
import { Souci, mul, point, boite, toile, enOctets } from './commun.js';

const ici = f => new URL(f, import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = ici('./lib/pdf.worker.min.mjs');
const O = pdfjs.OPS;

export async function ouvrir(octets) {
  try {
    return await pdfjs.getDocument({ data: octets.slice(), cMapUrl: ici('./lib/cmaps/'), cMapPacked: true, standardFontDataUrl: ici('./lib/standard_fonts/'), wasmUrl: ici('./lib/wasm/'), iccUrl: ici('./lib/iccs/'), isEvalSupported: false, enableXfa: false, verbosity: 0 }).promise;
  } catch (e) {
    if (e.name === 'PasswordException') throw new Souci("Ce PDF est protégé. Ouvrez-le avec son mot de passe et enregistrez une copie sans protection, si vous en avez le droit.");
    if (/^(InvalidPDF|MissingPDF|Format)/.test(e.name)) throw new Souci("Ce fichier est abîmé, ou ce n'est pas un PDF.");
    throw e;
  }
}

/** Dessine une page. « cote » : la taille du plus grand côté, en pixels. */
export async function dessiner(page, cote) {
  const v = page.getViewport({ scale: 1 }), vue = page.getViewport({ scale: cote / Math.max(v.width, v.height) });
  const c = toile(vue.width, vue.height), d = c.getContext('2d');
  d.fillStyle = '#fff';
  d.fillRect(0, 0, c.width, c.height);
  await page.render({ canvas: c, canvasContext: d, viewport: vue }).promise;
  return c;
}

const CONNUES = [['timesnewroman', 'Times New Roman'], ['times', 'Times New Roman'], ['arialnarrow', 'Arial Narrow'], ['arial', 'Arial'], ['helvetica', 'Arial'], ['couriernew', 'Courier New'], ['courier', 'Courier New'], ['symbol', 'Symbol'], ['liberationsans', 'Arial'], ['liberationserif', 'Times New Roman']];

function police(f) {
  let n = (f.name || '').replace(/^[A-Z]{6}\+/, '');
  const bas = n.toLowerCase(), gras = !!f.bold || !!f.black || /bold|black|heavy|-demi/.test(bas), italique = !!f.italic || /italic|oblique/.test(bas);
  const c = CONNUES.find(([d]) => bas.replace(/ /g, '').startsWith(d));
  if (c) n = c[1];
  else {
    n = n.replace(/[-,].*$/, '').replace(/(PSMT|MT|PS)$/, '').replace(/(?<=[a-z])(?=[A-Z])/g, ' ').trim();
    if (n.length < 2 || /^[A-Z]?\d+$/.test(n) || /^g_d/.test(n)) n = 'Calibri';
  }
  return { nom: n, gras, italique, echelle: f.fontMatrix ? Math.abs(f.fontMatrix[0]) || 0.001 : 0.001, vertical: !!f.vertical };
}

const attendre = (objets, id) => new Promise(ok => { try { objets.get(id, ok); } catch { ok(null); } });

export async function lirePage(page) {
  const v = page.getViewport({ scale: 1 }), ops = await page.getOperatorList(), polices = new Map();
  const r = { largeur: v.width, hauteur: v.height, glyphes: [], traits: [], images: [], page };
  for (let i = 0; i < ops.fnArray.length; i++) if (ops.fnArray[i] === O.setFont && !polices.has(ops.argsArray[i][0])) {
    const f = await attendre(page.commonObjs, ops.argsArray[i][0]);
    if (f) polices.set(ops.argsArray[i][0], police(f));
  }

  let e = { m: v.transform, couleur: '#000000', taille: 0, espace: 0, mot: 0, etire: 1, interligne: 0, monte: 0, mode: 0, police: null }, tm = [1, 0, 0, 1, 0, 0], tl = tm, note = 0;
  const pile = [], base = v.transform;

  const tracer = (a, b) => {
    const t = { x1: Math.min(a[0], b[0]), x2: Math.max(a[0], b[0]), y1: Math.min(a[1], b[1]), y2: Math.max(a[1], b[1]) }, l = t.x2 - t.x1, h = t.y2 - t.y1;
    if (note || Math.max(l, h) < 4 || Math.min(l, h) > 1) return; // point, diagonale, ou cadre d'un champ
    t.horizontal = l > h;
    r.traits.push(t);
  };

  const ecrire = signes => {
    if (!e.police || !Array.isArray(signes)) return;
    for (const s of signes) {
      if (typeof s === 'number') { tm = mul([1, 0, 0, 1, -s / 1000 * e.taille * e.etire, 0], tm); continue; }
      if (!s) continue;
      const largeur = (s.width || 0) * e.police.echelle, m = mul([e.taille * e.etire, 0, 0, e.taille, 0, e.monte], mul(tm, e.m));
      const haut = Math.hypot(m[2], m[3]), tourne = m[0] <= 0 || Math.abs(m[1]) > Math.abs(m[0]) * 0.2;
      let t = s.unicode || '';
      if (t === '\uF0B7' || t === '\uF0A7') t = '\u2022'; // puces de Word
      if (haut > 0.5 && t) r.glyphes.push({ t, x: m[4], y: m[5], l: largeur * Math.hypot(m[0], m[1]), taille: haut, police: e.police.nom, gras: e.police.gras || e.mode === 2, italique: e.police.italique || (!tourne && Math.abs(m[2]) > haut * 0.15), tourne, couleur: e.couleur });
      tm = mul([1, 0, 0, 1, (largeur * e.taille + e.espace + (s.isSpace ? e.mot : 0)) * e.etire, 0], tm);
    }
  };

  const chemin = (genre, donnees) => {
    const contour = [O.stroke, O.closeStroke, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(genre);
    if (genre === O.endPath || !donnees || !donnees.length) return;
    // Chaque sous-chemin fermé à quatre côtés droits est un rectangle.
    let i = 0, sous = null;
    const finir = () => {
      if (!sous || sous.p.length < 2) return;
      const x = sous.p.map(q => q[0]), y = sous.p.map(q => q[1]), g = Math.min(...x), d = Math.max(...x), h = Math.min(...y), b = Math.max(...y);
      const droits = !sous.courbe && sous.p.every((q, k) => { const n = sous.p[(k + 1) % sous.p.length]; return Math.abs(q[0] - n[0]) < 0.1 || Math.abs(q[1] - n[1]) < 0.1; });
      if (droits && sous.p.length >= 4 && (b - h < 2.5 || d - g < 2.5)) b - h < 2.5 ? tracer([g, (h + b) / 2], [d, (h + b) / 2]) : tracer([(g + d) / 2, h], [(g + d) / 2, b]);
      else if (contour) for (let k = 0; k + 1 < sous.p.length || (sous.ferme && k < sous.p.length); k++) if (!sous.sauts.has(k)) tracer(sous.p[k], sous.p[(k + 1) % sous.p.length]);
    };
    while (i < donnees.length) {
      const o = donnees[i++];
      if (o === 0) { finir(); sous = { p: [point(e.m, donnees[i], donnees[i + 1])], sauts: new Set() }; i += 2; }
      else if (o === 1) { sous?.p.push(point(e.m, donnees[i], donnees[i + 1])); i += 2; }
      else if (o === 2 || o === 3) { const n = o === 2 ? 6 : 4; if (sous) { sous.sauts.add(sous.p.length - 1); sous.courbe = true; sous.p.push(point(e.m, donnees[i + n - 2], donnees[i + n - 1])); } i += n; }
      else if (o === 4) { if (sous) sous.ferme = true; }
      else break;
    }
    finir();
  };

  for (let i = 0; i < ops.fnArray.length; i++) {
    const a = ops.argsArray[i];
    switch (ops.fnArray[i]) {
      case O.save: case O.beginGroup: pile.push({ ...e }); break;
      case O.restore: case O.endGroup: if (pile.length) e = pile.pop(); break;
      case O.transform: e.m = mul(a, e.m); break;
      case O.paintFormXObjectBegin: pile.push({ ...e }); if (a[0]) e.m = mul(a[0], e.m); break;
      case O.paintFormXObjectEnd: if (pile.length) e = pile.pop(); break;
      case O.beginAnnotation: pile.push({ ...e }); note++; e.m = mul(a[3] || [1, 0, 0, 1, 0, 0], mul(a[2] || [1, 0, 0, 1, 0, 0], base)); break;
      case O.endAnnotation: note--; if (pile.length) e = pile.pop(); break;
      case O.setFillRGBColor: e.couleur = typeof a[0] === 'string' ? a[0] : '#' + [...a].map(x => Math.round(x).toString(16).padStart(2, '0')).join(''); break;
      case O.setFillColorN: case O.setFillTransparent: e.couleur = '#000000'; break;
      case O.beginText: tm = tl = [1, 0, 0, 1, 0, 0]; break;
      case O.setFont: e.police = polices.get(a[0]) || null; e.taille = a[1]; break;
      case O.setCharSpacing: e.espace = a[0]; break;
      case O.setWordSpacing: e.mot = a[0]; break;
      case O.setHScale: e.etire = a[0] / 100; break;
      case O.setLeading: e.interligne = a[0]; break;
      case O.setTextRise: e.monte = a[0]; break;
      case O.setTextRenderingMode: e.mode = a[0]; break;
      case O.setLeadingMoveText: e.interligne = -a[1]; // puis comme moveText
      case O.moveText: tm = tl = mul([1, 0, 0, 1, a[0], a[1]], tl); break;
      case O.setTextMatrix: tm = tl = Array.from(a.length === 1 ? a[0] : a); break;
      case O.nextLine: tm = tl = mul([1, 0, 0, 1, 0, -e.interligne], tl); break;
      case O.showText: case O.showSpacedText: ecrire(a[0]); break;
      case O.nextLineShowText: tm = tl = mul([1, 0, 0, 1, 0, -e.interligne], tl); ecrire(a[0]); break;
      case O.nextLineSetSpacingShowText: e.mot = a[0]; e.espace = a[1]; tm = tl = mul([1, 0, 0, 1, 0, -e.interligne], tl); ecrire(a[2]); break;
      case O.paintImageXObject: r.images.push({ id: a[0], ...boite(e.m, 0, 0, 1, 1) }); break;
      case O.paintInlineImageXObject: r.images.push({ image: a[0], ...boite(e.m, 0, 0, 1, 1) }); break;
      case O.constructPath: chemin(a[0], a[1]?.[0]); break;
    }
  }
  const lisibles = r.glyphes.filter(g => g.t.trim() && g.t !== '\uFFFD').length;
  r.scannee = !lisibles && r.images.length > 0;
  // Derrière un texte déjà reconnu, l'image de la page entière ferait doublon.
  if (lisibles) r.images = r.images.filter(m => !(m.l > r.largeur * 0.85 && m.h > r.hauteur * 0.85));
  return r;
}

/** Le contenu d'une image de la page, en PNG ou en JPG. */
export async function extraire(r, im) {
  const o = im.image || await attendre(im.id.startsWith('g_') ? r.page.commonObjs : r.page.objs, im.id);
  if (!o || !o.width) return null;
  const c = toile(o.width, o.height), d = c.getContext('2d', { willReadFrequently: true });
  if (o.bitmap) d.drawImage(o.bitmap, 0, 0);
  else {
    const p = d.createImageData(o.width, o.height), s = o.data, n = o.width * o.height;
    if (o.kind === 3) p.data.set(s.subarray(0, n * 4));
    else if (o.kind === 2) for (let i = 0; i < n; i++) { p.data[i * 4] = s[i * 3]; p.data[i * 4 + 1] = s[i * 3 + 1]; p.data[i * 4 + 2] = s[i * 3 + 2]; p.data[i * 4 + 3] = 255; }
    else { const rang = (o.width + 7) >> 3; for (let i = 0; i < n; i++) { const y = (i / o.width) | 0, x = i % o.width, b = (s[y * rang + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; p.data.fill(b, i * 4, i * 4 + 3); p.data[i * 4 + 3] = 255; } }
    d.putImageData(p, 0, 0);
  }
  // Une grande image sans transparence est une photo : le JPG la garde légère.
  let photo = o.width * o.height > 250000;
  if (photo) { const x = d.getImageData(0, 0, c.width, Math.min(c.height, 400)).data; for (let i = 3; i < x.length; i += 40) if (x[i] < 250) { photo = false; break; } }
  return { ext: photo ? 'jpg' : 'png', octets: await enOctets(c, photo ? 'image/jpeg' : 'image/png', 0.9) };
}
