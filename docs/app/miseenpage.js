// Un PDF ne connaît que des lettres posées sur la page. Ici on retrouve les lignes,
// les paragraphes, les colonnes et les tableaux, avec les mêmes règles que Farix pour Windows.

const PUCE = /^\s*([\u2022\u25CF\u25CB\u25AA\u25A0\u2013\u2014\u2212\u27A2\u2713o\-*]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])\s*$/;
const PUCE_COLLEE = /^\s*([\u2022\u25CF\u25CB\u25AA\u25A0\u27A2\u2713]|[\u2013-]\s|\d{1,2}[.)]\s)/;

export const texte = s => s.morceaux.map(m => m.t).join('');
const min = (l, f) => l.reduce((a, x) => Math.min(a, f(x)), Infinity), max = (l, f) => l.reduce((a, x) => Math.max(a, f(x)), -Infinity);
export const x1 = l => l.segments[0].x1, x2 = l => l.segments[l.segments.length - 1].x2;
const pareil = (m, g) => m.gras === g.gras && m.italique === g.italique && m.couleur === g.couleur && m.police === g.police && Math.abs(m.taille - g.taille) < 0.3;

// ---- Lignes ----

export function lignes(glyphes, ecart) {
  const rangs = [];
  let rang = null, y = 0, taille = 0;
  for (const g of glyphes.filter(q => !q.tourne).sort((a, b) => a.y - b.y)) {
    if (!rang || g.y - y > 0.45 * Math.max(Math.min(taille, g.taille), 0.6 * Math.max(taille, g.taille))) { rangs.push(rang = []); y = g.y; taille = g.taille; }
    if (g.taille > taille) { taille = g.taille; y = g.y; }
    rang.push(g);
  }
  const r = rangs.map(q => ligne(q, ecart)).filter(Boolean), tournes = new Map();
  // Le texte vertical est rare : on le garde, à la suite.
  for (const g of glyphes) if (g.tourne) { const k = Math.round(g.x / 3); tournes.has(k) ? tournes.get(k).push(g) : tournes.set(k, [g]); }
  for (const t of tournes.values()) {
    const g = t[0], s = { x1: g.x, x2: g.x + g.taille, y: max(t, q => q.y), taille: g.taille, morceaux: [{ t: t.map(q => q.t).join(''), police: g.police, taille: g.taille, gras: g.gras, italique: false, couleur: g.couleur }] };
    if (texte(s).trim()) r.push({ segments: [s], y: s.y, taille: s.taille });
  }
  return r.sort((a, b) => a.y - b.y);
}

function ligne(rang, ecart) {
  const l = { segments: [], y: 0, taille: 0 };
  let s = null, avant = null, espace = false;
  for (const g of rang.sort((a, b) => a.x - b.x)) {
    if (!g.t.trim()) { espace = true; continue; }
    if (avant && avant.t === g.t && g.x - avant.x < 0.15 * g.taille) continue; // faux gras : lettre dessinée deux fois
    const trou = avant ? g.x - avant.x - avant.l : 0, t = avant ? Math.max(avant.taille, g.taille) : g.taille;
    const apresPuce = s && PUCE.test(texte(s)) && trou > 0.6 * t && !l.segments.length;
    if (!s || trou > ecart * t || apresPuce) {
      if (s) l.segments.push(s);
      s = { x1: g.x, x2: 0, y: g.y, taille: 0, morceaux: [] };
      espace = false;
    } else if (espace || trou > 0.18 * t) { s.morceaux[s.morceaux.length - 1].t += ' '; espace = false; }
    let m = s.morceaux[s.morceaux.length - 1];
    if (!m || !pareil(m, g)) s.morceaux.push(m = { t: '', police: g.police, taille: g.taille, gras: g.gras, italique: g.italique, couleur: g.couleur });
    m.t += g.t;
    s.x2 = Math.max(s.x2, g.x + g.l);
    s.taille = Math.max(s.taille, g.taille);
    if (g.taille >= l.taille) { l.taille = g.taille; l.y = g.y; }
    avant = g;
  }
  if (!s) return null;
  l.segments.push(s);
  return l;
}

// ---- Page ----

export function blocs(page) {
  const r = [], libres = new Set(page.glyphes);
  for (const t of tableaux(page.traits)) {
    repartir(t, libres);
    for (const c of t.rangees.flat()) c.contenu = paragraphes(lignes(c.glyphes, 1.8), c.x1 + 2, c.x2 - 2);
    r.push(t);
  }
  r.push(...colonnes(lignes([...libres], 1.8), page.largeur, 0));
  for (const i of page.images) if (i.l > 4 && i.h > 4 && i.x < page.largeur && i.y < page.hauteur && i.x + i.l > 0 && i.y + i.h > 0) r.push({ genre: 'image', image: i, haut: i.y, bas: i.y + i.h });
  return r.sort((a, b) => a.haut - b.haut);
}

/** Deux colonnes de texte côte à côte deviennent un tableau sans bordures. */
function colonnes(l, largeur, prof) {
  if (!l.length) return [];
  const g = min(l, x1), d = max(l, x2);
  let de = 0, a = -1, coupe = 0;
  if (prof < 2) {
    const departs = new Map();
    for (const s of l.flatMap(q => q.segments)) { const k = Math.round(s.x1 / 2), v = departs.get(k) || [0, Infinity]; departs.set(k, [v[0] + 1, Math.min(v[1], s.x1)]); }
    for (const [n, x0] of departs.values()) {
      const x = x0 - 1;
      if (n < 4 || x < g + (d - g) * 0.15) continue;
      for (let i = 0; i < l.length;) {
        let j = i, gauche = 0, droite = 0, lg = 0, ld = 0;
        for (; j < l.length && l[j].segments.every(s => s.x2 < x - 6 || s.x1 >= x); j++) for (const s of l[j].segments) if (s.x1 >= x) { droite++; ld += s.x2 - s.x1; } else { gauche++; lg += s.x2 - s.x1; }
        // De vraies colonnes de texte, pas une liste alignée avec des tabulations.
        if (gauche >= 4 && droite >= 4 && lg / gauche > largeur * 0.14 && ld / droite > largeur * 0.14 && j - i > a - de) { de = i; a = j; coupe = x; }
        i = Math.max(j, i + 1);
      }
    }
  }
  if (a < 0) return paragraphes(l, g, d);

  const milieu = l.slice(de, a), fin = max(milieu.flatMap(q => q.segments).filter(s => s.x1 < coupe), s => s.x2) + 1;
  const t = { genre: 'tableau', bordures: false, haut: min(milieu, q => q.y - 0.8 * q.taille), bas: max(milieu, q => q.y + 0.2 * q.taille), x: [g, fin, coupe, Math.max(d + 1, coupe + 20)], y: [], rangees: [[]] };
  for (let k = 0; k < 2; k++) {
    const moitie = [];
    for (const q of milieu) { const s = q.segments.filter(z => (z.x1 >= coupe) === (k === 1)); if (s.length) moitie.push({ segments: s, y: q.y, taille: max(s, z => z.taille) }); }
    if (k) t.rangees[0].push(cellule(1, fin, coupe)); // l'espace entre les deux
    t.rangees[0].push({ ...cellule(2 * k, t.x[2 * k], t.x[2 * k + 1]), contenu: colonnes(moitie, largeur, prof + 1) });
  }
  return [...colonnes(l.slice(0, de), largeur, prof + 1), t, ...colonnes(l.slice(a), largeur, prof + 1)];
}

const cellule = (colonne, a, b) => ({ colonne, largeur: 1, debut: true, suite: false, x1: a, x2: b, glyphes: [], contenu: [] });
const toutGras = l => l.segments.every(s => s.morceaux.every(m => m.gras || !m.t.trim()));

function premierMot(l) {
  const s = l.segments[0], t = texte(s), i = t.indexOf(' ');
  return i < 0 ? s.x2 - s.x1 : (s.x2 - s.x1) * i / t.length;
}

function paragraphes(l, g, d) {
  const r = [];
  let p = null;
  l.forEach((q, i) => {
    const av = p && p.lignes[p.lignes.length - 1], t0 = texte(q.segments[0]), n = q.segments.length;
    const puce = (n > 1 && PUCE.test(t0)) || PUCE_COLLEE.test(t0);
    if (p && !puce && n === 1 && (av.segments.length === 1 || (p.puce && p.lignes.length === 1 && av.segments.length === 2))) {
      const dy = q.y - av.y, t = Math.max(q.taille, av.taille);
      let bord = Math.abs(x1(q) - p.gauche) < 3;
      if (!bord && p.lignes.length === 1 && !p.puce && x1(q) < p.gauche && p.gauche - x1(q) < 60 && x1(q) <= g + 3) bord = true; // alinéa : la première ligne est en retrait
      if (bord && dy < 1.8 * t && dy > 0.5 * t && Math.abs(q.taille - av.taille) < 0.12 * t && toutGras(q) === toutGras(av) && (p.lignes.length < 2 || dy < p.pas * 1.15)
        && x2(av) + premierMot(q) + 0.2 * t > d - 2) { // le mot suivant ne tenait pas sur la ligne
        if (p.lignes.length === 1) { p.pas = dy; if (x1(q) < p.gauche - 3) { p.retrait = p.gauche - x1(q); p.gauche = x1(q); } }
        p.lignes.push(q);
        return;
      }
    }
    p = { genre: 'paragraphe', puce, gauche: x1(q), retrait: 0, pas: q.taille * 1.2, align: 'left', lignes: [q] };
    const s = l[i + 1];
    if (puce && n > 1) { p.gauche = q.segments[1].x1; p.retrait = x1(q) - p.gauche; }
    else if (puce && s && x1(s) > x1(q) + 4 && x1(s) < x1(q) + 40 && s.y - q.y < 1.8 * q.taille) { p.gauche = x1(s); p.retrait = x1(q) - p.gauche; }
    r.push(p);
  });
  for (const q of r) {
    const a = q.lignes[0], n = q.lignes.length;
    q.haut = a.y - 0.8 * q.pas;
    q.bas = q.lignes[n - 1].y + 0.2 * q.pas;
    if (n === 1 && a.segments.length === 1 && !q.puce) {
      if (Math.abs(x1(a) + x2(a) - g - d) < 6 && x1(a) > g + 8 && !l.some(k => k !== a && Math.abs(x1(k) - x1(a)) < 4)) q.align = 'center';
      else if (d - x2(a) < 3 && x1(a) > g + (d - g) * 0.3) q.align = 'right';
    } else if (n > 1 && q.lignes.slice(0, -1).every(k => d - x2(k) < 2.5) && (n > 2 || r.some(k => k.align === 'both') || d - x2(a) < 0.7)) q.align = 'both';
  }
  return r;
}

// ---- Tableaux tracés ----

function paliers(v) {
  const r = [];
  for (const x of v.sort((a, b) => a - b)) if (!r.length || x - r[r.length - 1] > 3) r.push(x);
  return r;
}

export function tableaux(traits) {
  const r = [], reste = [...traits];
  if (reste.length > 6000) return r; // un dessin, pas un tableau
  while (reste.length) {
    // Tous les traits qui se touchent forment un même tableau.
    const groupe = [reste.shift()];
    for (let i = 0; i < groupe.length; i++) {
      const a = groupe[i];
      for (let j = reste.length - 1; j >= 0; j--) { const b = reste[j]; if (a.x1 - 2.5 < b.x2 && b.x1 - 2.5 < a.x2 && a.y1 - 2.5 < b.y2 && b.y1 - 2.5 < a.y2) { groupe.push(b); reste.splice(j, 1); } }
    }
    const h = groupe.filter(t => t.horizontal), v = groupe.filter(t => !t.horizontal), X = paliers(v.map(t => t.x1)), Y = paliers(h.map(t => t.y1)), nx = X.length - 1, ny = Y.length - 1;
    if (nx < 1 || ny < 1 || nx * ny < 2 || nx > 60) continue;
    const t = { genre: 'tableau', bordures: true, x: X, y: Y, haut: Y[0], bas: Y[ny], rangees: [] };
    const murGauche = (c, l) => { const m = (Y[l] + Y[l + 1]) / 2; return v.some(q => Math.abs(q.x1 - X[c]) < 3 && q.y1 < m && q.y2 > m); };
    const murHaut = (c, l) => { const m = (X[c] + X[c + 1]) / 2; return h.some(q => Math.abs(q.y1 - Y[l]) < 3 && q.x1 < m && q.x2 > m); };
    let n = 0;
    for (let l = 0; l < ny; l++) {
      const rangee = [];
      for (let c = 0; c < nx; c++) if (rangee.length && !murGauche(c, l)) rangee[rangee.length - 1].largeur++; else rangee.push(cellule(c, 0, 0));
      for (const c of rangee) {
        c.x1 = X[c.colonne];
        c.x2 = X[c.colonne + c.largeur];
        const dessus = l && t.rangees[l - 1].find(q => q.colonne === c.colonne && q.largeur === c.largeur);
        if (dessus && !murHaut(c.colonne, l)) { c.debut = false; dessus.suite = true; } else n++;
      }
      t.rangees.push(rangee);
    }
    if (n >= 2) r.push(t);
  }
  return r;
}

/** Range chaque lettre dans sa cellule et la retire du texte libre. */
export function repartir(t, libres) {
  for (const g of [...libres]) {
    const x = g.x + g.l / 2, y = g.y - 0.3 * g.taille;
    if (x < t.x[0] || x > t.x[t.x.length - 1] || y < t.haut || y > t.bas) continue;
    let l = 0;
    while (l + 1 < t.rangees.length && y > t.y[l + 1]) l++;
    let c = t.rangees[l].filter(q => q.x1 <= x).pop();
    if (!c) continue;
    while (!c.debut && l > 0) { l--; c = t.rangees[l].find(q => q.colonne === c.colonne); }
    c.glyphes.push(g);
    libres.delete(g);
  }
}
