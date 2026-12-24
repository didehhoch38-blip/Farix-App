// Modifier un PDF : écrire, signer, surligner, poser une image, couvrir, ranger les pages. À la souris ou au doigt.
import { ouvrir, dessiner } from './lecture.js';
import { lireImage } from './commun.js';

const $ = id => document.getElementById(id);
const AIDES = { main: 'Touchez un ajout pour le déplacer ou le retirer.', texte: 'Touchez la page à l\'endroit voulu, puis tapez.', dessiner: 'Signez avec le doigt, un stylet ou la souris.', surligner: 'Glissez sur le passage.', couvrir: 'Glissez pour poser un rectangle blanc. Le texte reste dans le fichier.' };
const OUTILS = [['main', 'Déplacer'], ['texte', 'Écrire'], ['dessiner', 'Signer'], ['surligner', 'Surligner'], ['image', 'Image'], ['couvrir', 'Couvrir']];
let doc, pages, ici, outil, couleur, k, choisi, passe, tour = 0, finir = null, pret = false;

const page = () => pages[ici], couche = $('edCouche');
const copie = () => pages.map(p => ({ ...p, ajouts: p.ajouts.map(a => ({ ...a })) }));
const noter = () => { passe.push(copie()); $('edAnnuler').disabled = false; };

function preparer() {
  pret = true;
  for (const [id, nom] of OUTILS) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: nom });
    b.setAttribute('role', 'radio');
    b.dataset.outil = id;
    b.onclick = () => id === 'image' ? choisirImage() : prendre(id);
    $('edOutils').append(b);
  }
  for (const [c, nom] of [['#141b2b', 'Noir'], ['#1d3fbf', 'Bleu'], ['#c62828', 'Rouge']]) {
    const b = Object.assign(document.createElement('button'), { type: 'button' }), i = document.createElement('i');
    i.style.background = c;
    b.append(i);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', nom);
    b.dataset.couleur = c;
    b.onclick = () => { couleur = c; if (choisi?.couleur) { noter(); choisi.couleur = c; poser(); } etats(); };
    $('edCouleurs').append(b);
  }
  $('edTaille').onchange = () => { if (choisi?.genre === 'texte') { noter(); choisi.taille = +$('edTaille').value; poser(); } };
  $('edFermer').onclick = () => { if (!passe.length || confirm('Fermer sans enregistrer ?')) fermer(null); };
  $('edFinir').onclick = () => { valider(); fermer(pages); };
  $('edAvant').onclick = () => aller(ici - 1);
  $('edApres').onclick = () => aller(ici + 1);
  $('edTourner').onclick = () => { if (page().ajouts.length) { $('edAide').textContent = 'Tournez la page avant d\'y ajouter quelque chose.'; return; } noter(); page().tour = (page().tour + 90) % 360; aller(ici); };
  const deplacer = n => { if (ici + n < 0 || ici + n >= pages.length) return; noter(); const [p] = pages.splice(ici, 1); pages.splice(ici + n, 0, p); aller(ici + n); };
  $('edMonter').onclick = () => deplacer(-1);
  $('edDescendre').onclick = () => deplacer(1);
  $('edRetirer').onclick = () => { if (pages.length < 2) { $('edAide').textContent = 'Il faut garder au moins une page.'; return; } noter(); pages.splice(ici, 1); aller(Math.min(ici, pages.length - 1)); };
  $('edAnnuler').onclick = annuler;
  $('edZone').addEventListener('pointerdown', debut);
  addEventListener('keydown', e => {
    if ($('edition').hidden) return;
    const tape = document.activeElement?.isContentEditable;
    if (e.key === 'Escape') { document.activeElement.blur(); choisir(null); }
    else if (!tape && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); annuler(); }
    else if (!tape && e.key === 'PageUp') aller(ici - 1);
    else if (!tape && e.key === 'PageDown') aller(ici + 1);
    else if (!tape && choisi && (e.key === 'Delete' || e.key === 'Backspace')) jeter();
  });
  addEventListener('resize', () => { if (!$('edition').hidden && !document.activeElement?.isContentEditable) aller(ici); });
}

function annuler() { if (!passe.length) return; pages = passe.pop(); choisi = null; aller(Math.min(ici, pages.length - 1)); }

/** Renvoie les pages modifiées, ou null si on ferme sans rien garder. */
export async function editer(octets) {
  if (!pret) preparer();
  doc = await ouvrir(octets);
  pages = Array.from({ length: doc.numPages }, (_, i) => ({ source: i, tour: 0, ajouts: [] }));
  passe = [];
  ici = 0;
  couleur = '#141b2b';
  return new Promise(ok => { finir = ok; prendre('main'); requestAnimationFrame(() => aller(0)); });
}

function fermer(r) { const f = finir; finir = null; couche.replaceChildren(); doc.loadingTask.destroy(); f?.(r); }

function prendre(o) { valider(); outil = o; choisir(null); etats(); }

function etats() {
  for (const b of $('edOutils').children) b.setAttribute('aria-checked', b.dataset.outil === outil);
  for (const b of $('edCouleurs').children) b.setAttribute('aria-checked', b.dataset.couleur === couleur);
  $('edAide').textContent = AIDES[outil] || '';
  couche.className = outil === 'main' ? '' : outil === 'texte' ? 'ecrit' : 'trace';
  if (!pages) return;
  $('edNumero').textContent = `${ici + 1} / ${pages.length}`;
  $('edAvant').disabled = $('edMonter').disabled = ici === 0;
  $('edApres').disabled = $('edDescendre').disabled = ici === pages.length - 1;
  $('edAnnuler').disabled = !passe.length;
}

async function aller(n) {
  if (n < 0 || n >= pages.length) return;
  valider();
  ici = n;
  choisi = null;
  const moi = ++tour, p = await doc.getPage(page().source + 1), rotation = (p.rotate + page().tour) % 360, v = p.getViewport({ scale: 1, rotation });
  if (moi !== tour || !finir) return;
  const z = $('edZone'), large = z.clientWidth - 28, haut = z.clientHeight - 28;
  k = innerWidth > 700 ? Math.min(large / v.width, Math.max(haut / v.height, 0.9)) : large / v.width;
  const f = $('edFeuille');
  f.style.width = v.width * k + 'px';
  f.style.height = v.height * k + 'px';
  page().l = v.width;
  page().h = v.height;
  poser();
  etats();
  const c = $('edPage'), e = Math.min(devicePixelRatio || 1, 3), vue = p.getViewport({ scale: Math.min(k * e, 4000 / Math.max(v.width, v.height)), rotation });
  c.width = vue.width;
  c.height = vue.height;
  await p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vue }).promise.catch(() => {});
}

// ---- Les ajouts ----

function poser() {
  couche.replaceChildren(...page().ajouts.map(a => {
    const d = document.createElement('div');
    d.className = 'aj ' + a.genre + (a === choisi ? ' choisi' : '');
    d.a = a;
    d.style.left = a.x * k + 'px';
    d.style.top = a.y * k + 'px';
    if (a.genre === 'texte') { d.textContent = a.texte; d.style.fontSize = a.taille * k + 'px'; d.style.color = a.couleur; d.dir = 'auto'; }
    else { d.style.width = a.l * k + 'px'; d.style.height = a.h * k + 'px'; }
    if (a.genre === 'couvrir') { d.style.background = '#fff'; d.style.boxShadow = 'inset 0 0 0 1px #c8ccd4'; }
    if (a.genre === 'surligner') { d.style.background = '#ffeb4d'; d.style.mixBlendMode = 'multiply'; }
    if (a.genre === 'image') { const i = new Image(); i.src = a.url; i.alt = ''; d.append(i); }
    if (a.genre === 'dessiner') d.append(dessin(a));
    if (a === choisi) {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: '×', className: 'jeter', contentEditable: 'false' });
      b.setAttribute('aria-label', 'Retirer cet ajout');
      b.onpointerdown = e => { e.stopPropagation(); e.preventDefault(); jeter(); };
      d.append(b);
      if (a.genre !== 'texte' && a.genre !== 'dessiner') d.append(Object.assign(document.createElement('span'), { className: 'tirer' }));
    }
    return d;
  }));
}

function dessin(a) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', `${a.x} ${a.y} ${Math.max(a.l, 1)} ${Math.max(a.h, 1)}`);
  p.setAttribute('d', a.points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(''));
  for (const [n, v] of [['fill', 'none'], ['stroke', a.couleur], ['stroke-width', 1.6], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]) p.setAttribute(n, v);
  s.append(p);
  return s;
}

function choisir(a) { choisi = a; if (a?.genre === 'texte') $('edTaille').value = a.taille; if (pages) poser(); }
function jeter() { noter(); page().ajouts = page().ajouts.filter(a => a !== choisi); choisi = null; poser(); etats(); }

/** Range ce qui est en train d'être tapé. */
function valider() { if (document.activeElement?.isContentEditable) document.activeElement.blur(); }

function taper(a, neuf) {
  choisi = null;
  poser();
  const d = [...couche.children].find(x => x.a === a), avant = a.texte;
  d.contentEditable = 'true';
  d.focus();
  if (!neuf) { const s = getSelection(); s.selectAllChildren(d); s.collapseToEnd(); }
  d.onblur = () => {
    a.texte = d.innerText.replace(/\r/g, '').replace(/\u00A0/g, ' ').replace(/\n$/, '');
    d.contentEditable = 'false';
    if (!a.texte.trim()) { page().ajouts = page().ajouts.filter(x => x !== a); if (neuf) passe.pop(); }
    else if (!neuf && a.texte !== avant) { const t = a.texte; a.texte = avant; noter(); a.texte = t; }
    poser();
    etats();
  };
}

async function choisirImage() {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
  i.onchange = async () => {
    try {
      const f = i.files[0], octets = new Uint8Array(await f.arrayBuffer()), b = await lireImage(octets), l = Math.min(page().l * 0.4, b.width), h = l * b.height / b.width;
      noter();
      const a = { genre: 'image', x: (page().l - l) / 2, y: (page().h - h) / 2, l, h, octets, url: URL.createObjectURL(f) };
      page().ajouts.push(a);
      outil = 'main';
      choisir(a);
      etats();
    } catch (e) { $('edAide').textContent = e.message; }
  };
  i.click();
}

function debut(e) {
  if (e.button) return;
  const cible = e.target.closest('.aj'), r = couche.getBoundingClientRect(), ou = q => [(q.clientX - r.left) / k, (q.clientY - r.top) / k], [x0, y0] = ou(e);
  if (cible?.isContentEditable) return;
  if (document.activeElement?.isContentEditable) { valider(); if (outil === 'texte') return; }
  if (cible && (outil === 'main' || (outil === 'texte' && cible.a.genre === 'texte'))) return saisir(e, cible.a, e.target.classList.contains('tirer'), ou);
  if (outil === 'main' || !couche.contains(e.target) && e.target !== couche) { if (choisi) choisir(null); return; }
  e.preventDefault();
  if (outil === 'texte') {
    noter();
    const t = +$('edTaille').value, a = { genre: 'texte', texte: '', x: x0, y: Math.max(0, y0 - t * 0.6), taille: t, couleur };
    page().ajouts.push(a);
    return taper(a, true);
  }
  noter();
  const a = { genre: outil, x: x0, y: y0, l: 0, h: 0, ...(outil === 'dessiner' ? { couleur, points: [[x0, y0]] } : {}) };
  page().ajouts.push(a);
  suivre(e, q => {
    const [x, y] = ou(q);
    if (a.points) {
      for (const c of q.getCoalescedEvents?.() ?? [q]) a.points.push(ou(c));
      const X = a.points.map(p => p[0]), Y = a.points.map(p => p[1]);
      a.x = Math.min(...X); a.y = Math.min(...Y); a.l = Math.max(...X) - a.x; a.h = Math.max(...Y) - a.y;
    } else { a.x = Math.min(x, x0); a.y = Math.min(y, y0); a.l = Math.abs(x - x0); a.h = Math.abs(y - y0); }
    poser();
  }, () => { if (a.l < 3 && a.h < 3) { page().ajouts.pop(); passe.pop(); } poser(); etats(); });
}

function saisir(e, a, tirer, ou) {
  e.preventDefault();
  const [x0, y0] = ou(e), d = { ...a };
  let bouge = false;
  suivre(e, q => {
    const [x, y] = ou(q), dx = x - x0, dy = y - y0;
    if (!bouge) { if (Math.hypot(dx, dy) * k < 5) return; noter(); bouge = true; choisi = a; }
    if (tirer) { a.l = Math.max(8, d.l + dx); a.h = a.genre === 'image' ? a.l * d.h / d.l : Math.max(6, d.h + dy); }
    else { a.x = d.x + dx; a.y = d.y + dy; if (a.points) a.points = d.points.map(p => [p[0] + dx, p[1] + dy]); }
    poser();
  }, () => { if (!bouge && a.genre === 'texte' && (outil === 'texte' || choisi === a)) taper(a, false); else { choisir(a); etats(); } });
}

function suivre(e, bouger, fin) {
  const id = e.pointerId, m = q => { if (q.pointerId === id) bouger(q); }, f = q => { if (q.pointerId !== id) return; removeEventListener('pointermove', m); removeEventListener('pointerup', f); removeEventListener('pointercancel', f); fin(); };
  addEventListener('pointermove', m);
  addEventListener('pointerup', f);
  addEventListener('pointercancel', f);
}
