import { Souci } from './commun.js';
import * as maj from './maj.js';
import * as licence from './licence.js';
import * as compteur from './compteur.js';
import { natif } from './natif.js';

const $ = id => document.getElementById(id);
const el = (nom, props = {}, ...enfants) => { const e = Object.assign(document.createElement(nom), props); e.append(...enfants); return e; };
const estPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name), estImage = f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|heic|avif)$/i.test(f.name);
const lire = async f => new Uint8Array(await f.arrayBuffer());
const TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', jpg: 'image/jpeg', png: 'image/png', zip: 'application/zip' };

// Les gros morceaux ne se chargent qu'au premier besoin.
const outils = () => import('./outils.js'), office = () => import('./office.js');

// ---- Les outils ----

const un = (ext, faire, suffixe = '') => async (f, o, suivi, marque) => [{ suffixe, ext, octets: await faire(await lire(f), o, suivi, marque) }];
const OUTILS = [
  { nom: 'PDF en Word', faire: un('docx', async (b, o, s, m) => (await office()).enWord(b, s, m)) },
  { nom: 'PDF en Excel', faire: un('xlsx', async (b, o, s, m) => (await office()).enExcel(b, s, m)) },
  { nom: 'PDF en PowerPoint', faire: un('pptx', async (b, o, s, m) => (await office()).enPowerPoint(b, s, m)) },
  { nom: 'PDF en images', faire: async (f, o, s, m) => (await (await outils()).enImages(await lire(f), s, m)).map(r => ({ ...r, ext: 'jpg' })) },
  { nom: 'Images en PDF', image: true, ensemble: 'Images réunies', options: o => o.choix('separe', 'Résultat', [['non', 'Un seul PDF'], ['oui', 'Un PDF par image']], 'non') },
  { nom: 'JPG en PNG', image: true, faire: un('png', async (b, o, s, m) => (await outils()).convertirImage(b, false, m)) },
  { nom: 'PNG en JPG', image: true, faire: un('jpg', async (b, o, s, m) => (await outils()).convertirImage(b, true, m)) },
  { nom: 'Réunir', aide: 'Plusieurs fichiers dans un seul PDF', pdf: true, image: true, avecPdf: true, ensemble: 'Fichiers réunis', minimum: 2, verbe: 'Réunir' },
  { nom: 'Découper', aide: 'Garder ou séparer des pages', pdf: true, verbe: 'Découper', options: o => { o.choix('comment', 'Faire', [['toutes', 'Un fichier par page'], ['choix', 'Garder ces pages :']], 'toutes'); o.champ('pages', 'Pages, par exemple 1-3, 5', '', 'text', () => o.valeurs.comment = 'choix'); }, faire: async (f, o, s, m) => (await (await outils()).decouper(await lire(f), o.comment === 'choix' ? o.pages || ' ' : null, s, m)).map(r => ({ ...r, ext: 'pdf' })) },
  { nom: 'Compresser', aide: 'Plus léger à envoyer', pdf: true, verbe: 'Compresser', options: o => o.choix('fort', 'Réglage', [['non', 'Garder une bonne qualité'], ['oui', 'Le plus petit possible']], 'non'), faire: un('pdf', async (b, o, s, m) => (await outils()).compresser(b, o.fort === 'oui', s, m), ' (compressé)') },
  { nom: 'Modifier', aide: 'Écrire, signer, surligner, ranger les pages', pdf: true, editeur: true },
  { nom: 'Protéger', aide: "Demander un mot de passe à l'ouverture", pdf: true, verbe: 'Protéger', options: o => { o.champ('mdp', 'Mot de passe', '', 'password'); o.champ('encore', 'Le même mot de passe', '', 'password'); }, verifier: o => !o.mdp ? 'Choisissez un mot de passe.' : o.mdp !== o.encore ? 'Les deux mots de passe sont différents.' : null, faire: un('pdf', async (b, o, s, m) => (await outils()).proteger(b, o.mdp, m), ' (protégé)') },
  { nom: 'Filigrane', aide: 'Votre texte ou votre logo sur toutes les pages', pdf: true, verbe: 'Appliquer', options: o => { o.choix('quoi', 'Filigrane', [['texte', 'Un texte'], ['image', 'Une image']], 'texte'); o.champ('texte', 'Texte', 'BROUILLON', 'text', () => o.valeurs.quoi = 'texte'); o.fichier('image', 'Image', () => o.valeurs.quoi = 'image'); o.choix('place', 'Place', [['milieu', 'En grand'], ['haut-droite', 'En haut à droite'], ['bas-droite', 'En bas à droite']], 'milieu'); o.choix('visible', 'Aspect, en grand', [['non', 'Léger'], ['oui', 'Bien visible']], 'non'); }, verifier: o => o.quoi === 'image' ? (o.image ? null : "Choisissez d'abord une image.") : o.texte.trim() ? null : "Écrivez d'abord le texte du filigrane.", faire: un('pdf', async (b, o, s, m) => (await outils()).filigrane(b, { texte: o.texte.trim(), image: o.quoi === 'image' ? await lire(o.image) : null, place: o.place, visible: o.visible === 'oui' }, m), ' (filigrane)') },
  { nom: 'Numéroter', aide: 'Des numéros sur les pages', pdf: true, verbe: 'Numéroter', options: o => { o.choix('place', 'Place', [['bas-centre', 'En bas au centre'], ['bas-droite', 'En bas à droite'], ['haut-droite', 'En haut à droite']], 'bas-centre'); o.choix('modele', 'Aspect', [['{0}', '1'], ['{0} / {1}', '1 / 12'], ['Page {0} sur {1}', 'Page 1 sur 12']], '{0}'); o.champ('depuis', 'Commencer à la page', '1', 'number'); o.champ('premier', 'Avec le numéro', '1', 'number'); }, verifier: o => +o.depuis >= 1 && Number.isInteger(+o.depuis) && +o.premier >= 0 && Number.isInteger(+o.premier) && o.premier !== '' ? null : 'Indiquez la première page et le premier numéro, par exemple 1 et 1.', faire: un('pdf', async (b, o, s, m) => (await outils()).numeroter(b, { place: o.place, modele: o.modele, depuis: +o.depuis, premier: +o.premier }, m), ' (numéroté)') }
];

let outil = null, fichiers = [], valeurs = {}, arret = false, travailEnCours = false, adresses = [];

// ---- Écrans ----

const VUES = ['accueil', 'travail', 'encours', 'bilan', 'edition'];
function montrer(v) { for (const x of VUES) $(x).hidden = x !== v; scrollTo(0, 0); }

function accueil() {
  outil = null;
  fichiers = [];
  for (const a of adresses.splice(0)) URL.revokeObjectURL(a);
  afficherLicence();
  montrer('accueil');
}

for (const o of OUTILS) {
  const b = el('button', { type: 'button', className: 'outil', textContent: o.nom });
  if (o.aide) b.append(el('small', { textContent: o.aide }));
  b.onclick = () => { history.pushState({ outil: o.nom }, ''); ouvrirOutil(o); };
  $(o.pdf ? 'travailler' : 'convertir').append(b);
}

addEventListener('popstate', () => { if (travailEnCours) arret = true; if ($('edition').hidden) accueil(); else history.pushState({}, ''); });
for (const b of document.querySelectorAll('[data-retour]')) b.onclick = () => history.state ? history.back() : accueil();

function ouvrirOutil(o) {
  outil = o;
  fichiers = [];
  $('titre').textContent = o.nom;
  const c = $('choix'), veutPdf = !o.image || o.avecPdf;
  c.accept = [veutPdf ? 'application/pdf,.pdf' : '', o.image ? 'image/*' : ''].filter(Boolean).join(',');
  c.multiple = !o.editeur;
  $('invite').textContent = !o.image ? (o.editeur ? 'Votre PDF' : 'Vos PDF') : o.avecPdf ? 'Vos PDF et vos images' : 'Vos images';
  $('lancer').textContent = o.verbe || 'Convertir';
  options(o);
  lister();
  montrer('travail');
}

function options(o) {
  const d = $('options');
  valeurs = {};
  d.replaceChildren();
  o.options?.({
    valeurs: new Proxy(valeurs, { set(t, n, v) { t[n] = v; const r = d.querySelector(`input[name="${n}"][value="${v}"]`); if (r) r.checked = true; return true; } }),
    choix(nom, titre, l, defaut) {
      valeurs[nom] = defaut;
      d.append(el('fieldset', {}, el('legend', { textContent: titre }), ...l.map(([v, t]) => el('label', {}, el('input', { type: 'radio', name: nom, value: v, checked: v === defaut, onchange: () => { valeurs[nom] = v; } }), t))));
    },
    champ(nom, titre, defaut, type, touche) {
      valeurs[nom] = defaut;
      const i = el('input', { type, value: defaut, autocomplete: type === 'password' ? 'new-password' : 'off', oninput: () => { valeurs[nom] = i.value; touche?.(); } });
      if (type === 'number') { i.min = 0; i.inputMode = 'numeric'; }
      d.append(el('label', { className: 'champ' }, titre, i));
    },
    fichier(nom, titre, touche) {
      const i = el('input', { type: 'file', accept: 'image/*', onchange: () => { valeurs[nom] = i.files[0]; touche?.(); } });
      d.append(el('label', { className: 'champ' }, titre, i));
    }
  });
}

const taille = n => n < 1e6 ? Math.max(1, Math.round(n / 1024)) + ' Ko' : (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';

function lister() {
  $('depot').hidden = fichiers.length > 0;
  $('reglages').hidden = $('ajouter').hidden = !fichiers.length;
  $('souci').textContent = '';
  const ordre = outil.ensemble && fichiers.length > 1, petit = (t, nom, f) => { const b = el('button', { type: 'button', textContent: t, onclick: f }); b.setAttribute('aria-label', nom); return b; };
  $('liste').replaceChildren(...fichiers.map((f, i) => {
    const li = el('li', {}, el('span', { textContent: f.name }), el('small', { textContent: taille(f.size) }));
    const bouger = n => { fichiers.splice(i, 1); fichiers.splice(i + n, 0, f); lister(); };
    if (ordre) { const h = petit('↑', 'Monter ' + f.name, () => bouger(-1)), b = petit('↓', 'Descendre ' + f.name, () => bouger(1)); h.disabled = !i; b.disabled = i === fichiers.length - 1; li.append(h, b); }
    li.append(petit('×', 'Retirer ' + f.name, () => { fichiers.splice(i, 1); lister(); }));
    return li;
  }));
}

async function recevoir(l) {
  const bons = [...l].filter(f => outil.image && estImage(f) || (!outil.image || outil.avecPdf) && estPdf(f));
  if (!bons.length) { if (l.length) $('invite').textContent = "Cet outil ne prend pas ce type de fichier."; return; }
  if (outil.editeur) return modifier(bons[0]);
  fichiers.push(...bons);
  lister();
}
$('choix').onchange = () => { recevoir($('choix').files); $('choix').value = ''; };
$('ajouter').onclick = () => $('choix').click();
addEventListener('dragover', e => { e.preventDefault(); $('depot').classList.add('survole'); });
addEventListener('dragleave', () => $('depot').classList.remove('survole'));
addEventListener('drop', e => { e.preventDefault(); $('depot').classList.remove('survole'); if (outil && !$('travail').hidden) recevoir(e.dataTransfer.files); });

// ---- Travailler ----

const raison = e => {
  if (e instanceof Souci) return e.message;
  console.error(e);
  if (/memory|allocation|Array buffer/i.test(e?.message)) return 'Ce fichier est trop gros pour cet appareil. Essayez sur un ordinateur.';
  if (/import|fetch|module/i.test(e?.message)) return "Farix n'a pas pu se charger en entier. Ouvrez-le une fois avec internet, puis réessayez.";
  if (/is not a (function|constructor)|undefined is not/.test(e?.message)) return natif?.plateforme === 'Android' ? 'Ce téléphone a besoin d\'une mise à jour. Dans le Play Store, mettez à jour « Android System WebView » et Chrome.' : 'Ce navigateur est trop ancien. Mettez-le à jour, puis réessayez.';
  return "Je n'ai pas réussi à lire ce fichier.";
};
class Arret extends Error {}
const base = n => n.replace(/\.[^.]+$/, '');

async function travailler(faire) {
  arret = false;
  travailEnCours = true;
  $('etape').textContent = '';
  montrer('encours');
  await new Promise(ok => setTimeout(ok, 30)); // laisse l'écran s'afficher
  try { await faire(); }
  catch (e) { travailEnCours = false; if (e instanceof Arret) { if (outil) montrer('travail'); else accueil(); return; } bilan([], [['', raison(e)]]); }
  travailEnCours = false;
}
const suivre = prefixe => async (i, n) => { if (arret) throw new Arret(); if (n > 1) $('etape').textContent = `${prefixe}${i} sur ${n}`; await new Promise(ok => setTimeout(ok)); };
$('arreter').onclick = () => { arret = true; $('etape').textContent = 'Arrêt…'; };

$('reglages').onsubmit = e => {
  e.preventDefault();
  const o = outil, non = fichiers.length < (o.minimum || 1) ? `Il faut au moins ${o.minimum} fichiers.` : o.verifier?.(valeurs);
  $('souci').textContent = non || '';
  if (non) return;
  travailler(async () => {
    const marque = !licence.valide(), faits = [], rates = [];
    let bons = 0;
    if (o.ensemble && valeurs.separe !== 'oui') {
      const l = [];
      for (const f of fichiers) l.push({ octets: await lire(f), pdf: estPdf(f) });
      faits.push({ nom: (fichiers.length === 1 ? base(fichiers[0].name) : o.ensemble) + '.pdf', ext: 'pdf', octets: await (await outils()).reunir(l, suivre('fichier '), marque) });
      bons = 1;
    } else for (const [i, f] of fichiers.entries()) {
      try {
        const s = suivre(fichiers.length > 1 ? `${f.name}, page ` : 'page ');
        await s(1, 1);
        if (o.ensemble) faits.push({ nom: base(f.name) + '.pdf', ext: 'pdf', octets: await (await outils()).reunir([{ octets: await lire(f), pdf: false }], s, marque) });
        else for (const r of await o.faire(f, valeurs, s, marque)) faits.push({ ...r, nom: base(f.name) + r.suffixe + '.' + r.ext });
        bons++;
      } catch (e) { if (e instanceof Arret) throw e; rates.push([f.name, raison(e)]); }
    }
    bilan(faits, rates);
    compteur.compter(o.nom, bons);
  });
};

async function modifier(f) {
  let octets;
  try {
    octets = await lire(f);
    const { editer } = await import('./editeur.js'), p = editer(octets);
    await Promise.race([p, new Promise(ok => setTimeout(ok, 0))]); // une erreur de lecture sort tout de suite
    montrer('edition');
    const pages = await p;
    if (!pages) { accueilOuRetour(); return; }
    await travailler(async () => bilan([{ nom: base(f.name) + ' (modifié).pdf', ext: 'pdf', octets: await (await outils()).modifier(octets, pages, !licence.valide()) }], []));
    compteur.compter('Modifier');
  } catch (e) { bilan([], [[f.name, raison(e)]]); }
}
const accueilOuRetour = () => { montrer('accueil'); if (history.state) history.back(); else accueil(); };

// ---- Scanner ----

if (natif?.mobile) $('scanner').hidden = false;
async function enPdf(pages) {
  if (!pages.length) return;
  history.pushState({ outil: 'Scanner' }, '');
  outil = null;
  await travailler(async () => {
    const photos = [];
    for (const u of pages) { const r = await fetch(u); if (!r.ok) throw new Souci("Les photos n'ont pas pu être relues. Recommencez le scan."); photos.push(new Uint8Array(await r.arrayBuffer())); }
    const d = new Date(), deux = x => String(x).padStart(2, '0'), nom = `Scan Farix ${deux(d.getDate())}-${deux(d.getMonth() + 1)}-${d.getFullYear()} ${deux(d.getHours())}h${deux(d.getMinutes())}.pdf`;
    bilan([{ nom, ext: 'pdf', octets: await (await outils()).enScan(photos, suivre('page ')) }], [], true);
    compteur.compter('Scanner');
  });
}
$('scanner').onclick = async () => {
  let pages;
  try { pages = await natif.scanner(); }
  catch (e) { history.pushState({ outil: 'Scanner' }, ''); bilan([], [['', e.message || "Le scanner n'a pas pu s'ouvrir."]]); return; }
  await enPdf(pages);
};

// ---- Résultats ----

async function enregistrer(f, b) {
  if (natif) { try { if (await natif.enregistrer(f) && b) b.textContent = 'Enregistré'; } catch { if (b) b.textContent = 'Pas enregistré'; } return; }
  const u = URL.createObjectURL(f);
  adresses.push(u);
  const a = el('a', { href: u, download: f.name });
  document.body.append(a);
  a.click();
  a.remove();
}
const partageable = l => { if (natif) return natif.mobile; try { return matchMedia('(pointer:coarse)').matches && !!navigator.canShare?.({ files: l }); } catch { return false; } };
const partager = l => (natif ? natif.partager(l) : navigator.share({ files: l })).catch(() => {});

/** scan : le résultat vient du scanner, donc sans filigrane. */
function bilan(faits, rates, scan = false) {
  const n = faits.length, l = faits.map(r => new File([r.octets], r.nom.replace(/[\\/:*?"<>|]/g, '-'), { type: TYPES[r.ext] })), lignes = [];
  $('bilanTitre').textContent = n && !rates.length ? "C'est fait" : n ? "C'est fait, sauf pour " + rates.length + (rates.length > 1 ? ' fichiers' : ' fichier') : "Ça n'a pas marché";
  for (const [nom, r] of rates) lignes.push(el('li', { className: 'rate' }, nom ? el('b', { textContent: nom }) : '', r));
  for (const f of l.slice(0, 100)) {
    const r = el('div', { className: 'rang' }, el('button', { type: 'button', className: n === 1 ? 'principal' : '', textContent: 'Enregistrer', onclick: e => enregistrer(f, e.currentTarget) }));
    if (partageable([f])) r.append(el('button', { type: 'button', textContent: 'Partager', onclick: () => partager([f]) }));
    lignes.push(el('li', {}, el('b', { textContent: f.name }), el('small', { className: 'doux', textContent: taille(f.size) }), r));
  }
  $('resultats').replaceChildren(...lignes);
  $('bilanTous').replaceChildren(...(n > 1 ? [el('button', { type: 'button', className: 'principal', textContent: 'Tout enregistrer (zip)', onclick: () => toutZip(l) }), ...(n <= 20 && partageable(l) ? [el('button', { type: 'button', textContent: 'Tout partager', onclick: () => partager(l) })] : [])] : []));
  const rappel = licence.rappel(), d = $('bilanLicence');
  d.replaceChildren();
  $('suite').hidden = !(scan && n);
  if (scan && n) {
    $('suite').querySelector('.rang').replaceChildren(...[['Modifier', 'Signer ou écrire'], ['Protéger', 'Protéger'], ['Réunir', 'Réunir']].map(([o, t]) => el('button', { type: 'button', textContent: t, onclick: () => { ouvrirOutil(OUTILS.find(x => x.nom === o)); recevoir(l); } })));
    $('suiteAide').textContent = licence.valide() ? '' : 'Le scan est gratuit et sans filigrane. Ces autres outils ajoutent le filigrane Farix en version gratuite.';
  }
  if (n && !scan && (rappel || !licence.valide())) d.append(rappel || (n === 1 ? 'Ce fichier porte le filigrane Farix.' : 'Ces fichiers portent le filigrane Farix.'), el('br'), el('button', { type: 'button', className: 'lien', textContent: rappel ? 'Renouveler' : 'Enlever le filigrane', onclick: demanderCle }));
  montrer('bilan');
  $('bilanTitre').focus();
}

async function toutZip(l) {
  const { zipSync } = await import('./lib/fflate.mjs'), z = {};
  for (const f of l) { let nom = f.name; for (let i = 2; z[nom]; i++) nom = f.name.replace(/(\.[^.]+)$/, ` (${i})$1`); z[nom] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }]; }
  enregistrer(new File([zipSync(z)], 'Farix.zip', { type: TYPES.zip }));
}

// ---- Licence ----

function afficherLicence() {
  const pro = licence.valide(), r = licence.rappel();
  $('marque').textContent = pro ? 'Farix Pro' : 'Farix';
  $('etat').textContent = r || (pro ? "Sans filigrane jusqu'au " + licence.fin() : licence.phrase() ? 'Votre licence est terminée : le filigrane Farix est de retour.' : 'Version gratuite : vos fichiers portent le filigrane Farix.');
  $('licence').textContent = r ? 'Renouveler' : pro ? 'Ma licence' : 'Enlever le filigrane';
}

async function copier(t, bouton, dit) {
  try { await navigator.clipboard.writeText(t); } catch { const z = el('textarea', { value: t }); (document.querySelector('dialog[open]') || document.body).append(z); z.select(); document.execCommand('copy'); z.remove(); }
  if (dit) dit.textContent = 'Message copié. Collez-le dans un e-mail à ' + licence.CONTACT + '.'; else { bouton.textContent = 'Copié'; setTimeout(() => { bouton.textContent = 'Copier'; }, 2500); }
}

async function demanderCle() {
  const pro = licence.valide(), p = licence.phrase();
  $('dTitre').textContent = pro ? 'Farix Pro est activé' : 'Enlever le filigrane';
  $('dTexte').textContent = pro ? p + '\nPour la prolonger, demandez une nouvelle clé, puis collez-la ici.' : (p ? p + '\n' : '') + 'Avec Farix Pro, vos fichiers sortent sans filigrane. Cliquez sur « Acheter une clé » pour en demander une, puis collez ici celle que vous recevez. Elle est faite pour cet appareil' + (natif ? '.' : ' et ce navigateur.');
  $('dCode').textContent = await licence.appareil();
  $('dAcheter').textContent = p ? 'Renouveler ma clé' : 'Acheter une clé';
  $('dCle').value = $('dSouci').textContent = '';
  $('dLicence').showModal();
}
$('licence').onclick = demanderCle;
$('dCopier').onclick = () => copier($('dCode').textContent, $('dCopier'));
$('dActiver').onclick = async () => {
  const r = await licence.activer($('dCle').value);
  $('dSouci').textContent = r || '';
  if (r) return;
  $('dLicence').close();
  afficherLicence();
  $('bilanLicence').textContent = $('bilan').hidden ? '' : 'Merci ! ' + licence.phrase() + ' Le fichier déjà créé garde son filigrane : refaites-le à partir de l\'original.';
};
$('dAcheter').onclick = async () => {
  const encore = !!licence.phrase();
  $('aTitre').textContent = encore ? 'Renouveler ma clé' : 'Acheter une clé';
  $('aAdresse').textContent = licence.CONTACT;
  $('aTexte').value = `Bonjour,\n\nJe voudrais ${encore ? 'renouveler ma' : 'acheter une'} clé Farix Pro.\n\nNom : \nEntreprise (vide pour un particulier) : \nNombre d'appareils : 1\nCode de cet appareil : ${await licence.appareil()}${natif ? ' (' + natif.plateforme + ')' : ''}\n\nMerci.`;
  $('aDit').textContent = '';
  $('dLicence').close();
  $('dAchat').showModal();
};
$('aCopier').onclick = () => copier($('aTexte').value, null, $('aDit'));
$('aOuvrir').onclick = () => { ouvrirLien('mailto:' + licence.CONTACT + '?subject=' + encodeURIComponent($('aTitre').textContent + ' Farix Pro') + '&body=' + encodeURIComponent($('aTexte').value.replace(/\n/g, '\r\n'))); $('aDit').textContent = "Si rien ne s'ouvre, touchez « Copier le message »."; };

// ---- Vie privée et liens ----

const ouvrirLien = u => { if (natif) natif.ouvrir(u); else location.href = u; };
addEventListener('click', e => { const a = natif && e.target.closest?.('a[href^="http"]'); if (a) { e.preventDefault(); natif.ouvrir(a.href); } });
$('prive').onclick = () => { $('pCompte').checked = compteur.actif(); $('dPrive').showModal(); };
$('pCompte').onchange = () => compteur.regler($('pCompte').checked);

// ---- Installer ----

const dedans = natif || matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let proposition = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); proposition = e; $('installer').hidden = !!natif; });
addEventListener('appinstalled', () => { $('installer').hidden = true; });
$('poser').onclick = () => proposition?.prompt();
if (!dedans && ios) { $('installer').hidden = false; $('poser').hidden = true; $('poserAide').textContent = 'Pour installer Farix : dans Safari, touchez Partager, puis « Sur l\'écran d\'accueil ». Installez-le avant d\'acheter une clé.'; }
else if (!dedans && /Macintosh/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent)) { $('installer').hidden = false; $('poser').hidden = true; $('poserAide').textContent = 'Pour installer Farix : dans Safari, menu Fichier, puis « Ajouter au Dock ». Installez-le avant d\'acheter une clé.'; }

await licence.charger();
history.replaceState(null, '');
accueil();
compteur.demarrer();
if (!natif && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

natif?.scanPerdu().then(enPdf).catch(() => {});

// ---- Nouvelle version ----

const nouvelle = await maj.chercher();
if (nouvelle) {
  const sur = natif.plateforme === 'Android';
  $('majTexte').textContent = `Farix ${nouvelle.version} est disponible.`;
  $('maj').hidden = false;
  $('majFaire').onclick = async () => {
    $('majFaire').disabled = true;
    $('majTexte').textContent = 'Téléchargement…';
    try { $('majTexte').textContent = await maj.installer(nouvelle) || (sur ? 'Suivez les indications d\'Android pour terminer.' : 'Farix va se rouvrir.'); if (sur) $('majFaire').disabled = false; }
    catch (e) { $('majTexte').textContent = e.message; $('majFaire').textContent = 'Réessayer'; $('majFaire').disabled = false; }
  };
}
