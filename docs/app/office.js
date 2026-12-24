// Écrit des fichiers Word, Excel et PowerPoint, qui sont des zips de XML.
import { zipSync, strToU8 } from './lib/fflate.mjs';
import { Souci, enOctets } from './commun.js';
import { ouvrir, lirePage, dessiner, extraire } from './lecture.js';
import { blocs, lignes, tableaux, repartir, texte, x1, x2 } from './miseenpage.js';
import { peindre, seule } from './marque.js';

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', DOC = 'application/vnd.openxmlformats-officedocument.', PAQUET = 'http://schemas.openxmlformats.org/package/2006/';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const ech = t => t.replace(/[^\t\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
const rels = l => `<Relationships xmlns="${PAQUET}relationships">${l.map(([id, type, cible]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${cible}"/>`).join('')}</Relationships>`;
const type = (partie, t) => `<Override PartName="${partie}" ContentType="${DOC}${t}"/>`;
const types = l => `<Types xmlns="${PAQUET}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${l}</Types>`;

function zipper(parties) {
  const z = {};
  for (const [nom, v] of Object.entries(parties)) z[nom] = typeof v === 'string' ? strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + v) : [v, { level: 0 }];
  return zipSync(z, { level: 6 });
}

const RIEN = "Aucun texte n'a été trouvé dans ce PDF : ses pages sont des images. Essayez PDF en PowerPoint ou PDF en images.";

/** Lit les pages une par une, pour ne pas remplir la mémoire d'un téléphone. */
async function chaquePage(octets, suivi, faire) {
  const doc = await ouvrir(octets);
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      await suivi(i, doc.numPages);
      const page = await doc.getPage(i);
      await faire(page, i, doc.numPages);
      page.cleanup();
    }
  } finally { doc.loadingTask.destroy(); }
}

// ---- Word ----

const tw = pt => Math.round(pt * 20), emu = pt => Math.round(pt * 12700);

export async function enWord(octets, suivi, marque) {
  const medias = {}, liens = [['rId1', 'styles', 'styles.xml']], x = [];
  let images = 0, lettres = 0, premiere = null;

  async function image(r, b, flottante) {
    const d = await extraire(r, b.image).catch(() => null);
    if (!d) return '';
    const n = ++images, p = b.image, taille = `cx="${emu(p.l)}" cy="${emu(p.h)}"`;
    medias[`word/media/image${n}.${d.ext}`] = d.octets;
    liens.push(['img' + n, 'image', `media/image${n}.${d.ext}`]);
    const dessin = `<wp:docPr id="${n}" name="Image ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Image ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${taille}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    if (!flottante) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${taille}/>${dessin}</wp:inline></w:drawing></w:r>`;
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${n + 1}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(p.x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(p.y)}</wp:posOffset></wp:positionV><wp:extent ${taille}/><wp:wrapNone/>${dessin}</wp:anchor></w:drawing></w:r>`;
  }

  function mots(m, t) {
    const p = ech(m.police), s = Math.max(2, Math.round(m.taille * 2)), c = m.couleur.slice(1).toUpperCase();
    x.push(`<w:r><w:rPr><w:rFonts w:ascii="${p}" w:hAnsi="${p}" w:cs="${p}"/>${m.gras ? '<w:b/>' : ''}${m.italique ? '<w:i/>' : ''}${c !== '000000' ? `<w:color w:val="${c}"/>` : ''}<w:sz w:val="${s}"/><w:szCs w:val="${s}"/></w:rPr><w:t xml:space="preserve">${ech(t)}</w:t></w:r>`);
  }

  function paragraphe(p, avant, g, d, debut) {
    const s = p.lignes[0].segments, droite = s.length > 1 && !(p.puce && s.length === 2) && d - x2(p.lignes[0]) < 3;
    x.push('<w:p><w:pPr>');
    if (s.length > 1) x.push('<w:tabs>', ...s.slice(1).map((q, i) => droite && i === s.length - 2 ? `<w:tab w:val="right" w:pos="${tw(d - g)}"/>` : `<w:tab w:val="left" w:pos="${tw(q.x1 - g)}"/>`), '</w:tabs>');
    x.push(`<w:spacing w:before="${tw(avant)}" w:line="${tw(p.pas)}" w:lineRule="exact"/>`);
    if ((p.align === 'left' || p.align === 'both') && (Math.abs(p.gauche - g) > 0.7 || Math.abs(p.retrait) > 0.7))
      x.push(`<w:ind w:left="${tw(p.gauche - g)}"${p.retrait > 0.7 ? ` w:firstLine="${tw(p.retrait)}"` : p.retrait < -0.7 ? ` w:hanging="${tw(-p.retrait)}"` : ''}/>`);
    if (p.align !== 'left') x.push(`<w:jc w:val="${p.align}"/>`);
    x.push('</w:pPr>', debut);
    p.lignes.forEach((l, i) => l.segments.forEach((q, j) => {
      if (j) x.push('<w:r><w:tab/></w:r>');
      const suite = i + 1 < p.lignes.length && j === l.segments.length - 1;
      q.morceaux.forEach((m, k) => {
        let t = m.t;
        // En fin de ligne on remet l'espace, sauf après un trait d'union.
        if (suite && k === q.morceaux.length - 1) t = t.endsWith('\u00AD') ? t.replace(/\u00AD+$/, '') : t.endsWith('-') ? t : t + ' ';
        mots(m, t);
      });
    }));
    x.push('</w:p>');
  }

  async function tableau(r, t, g) {
    const trait = t.bordures ? ' w:val="single" w:sz="4" w:space="0" w:color="auto"/>' : ' w:val="nil"/>';
    x.push(`<w:tbl><w:tblPr><w:tblW w:w="${tw(t.x[t.x.length - 1] - t.x[0])}" w:type="dxa"/><w:tblInd w:w="${tw(t.x[0] - g)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(c => '<w:' + c + trait).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>`);
    for (let i = 0; i + 1 < t.x.length; i++) x.push(`<w:gridCol w:w="${tw(t.x[i + 1] - t.x[i])}"/>`);
    x.push('</w:tblGrid>');
    for (let l = 0; l < t.rangees.length; l++) {
      x.push('<w:tr>');
      if (t.bordures) x.push(`<w:trPr><w:trHeight w:val="${tw(t.y[l + 1] - t.y[l])}" w:hRule="atLeast"/></w:trPr>`);
      for (const c of t.rangees[l]) {
        x.push(`<w:tc><w:tcPr><w:tcW w:w="${tw(c.x2 - c.x1)}" w:type="dxa"/>${c.largeur > 1 ? `<w:gridSpan w:val="${c.largeur}"/>` : ''}${!c.debut ? '<w:vMerge/>' : c.suite ? '<w:vMerge w:val="restart"/>' : ''}</w:tcPr>`);
        await suite(r, c.contenu, c.x1, c.x2 - 2, t.bordures ? t.y[l] : t.haut, false);
        x.push('</w:tc>');
      }
      x.push('</w:tr>');
    }
    x.push('</w:tbl>');
  }

  async function suite(r, l, g, d, y, page) {
    const posees = l.filter(b => b.genre === 'image' && l.some(o => o !== b && o.genre !== 'image' && o.haut < b.bas - 3 && o.bas > b.haut + 3));
    let flottantes = '', vide = true;
    for (const b of posees) flottantes += await image(r, b, true);
    for (const b of l) {
      if (posees.includes(b)) continue;
      const avant = Math.max(0, b.haut - y);
      if (b.genre === 'paragraphe') { paragraphe(b, avant, g, d, flottantes); flottantes = ''; vide = false; }
      else if (b.genre === 'tableau') {
        // Word exige un paragraphe entre deux tableaux ; il porte aussi l'espacement.
        if (page || avant > 1) x.push(`<w:p><w:pPr><w:spacing w:line="${Math.max(20, tw(avant))}" w:lineRule="exact"/></w:pPr>${flottantes}</w:p>`);
        flottantes = '';
        await tableau(r, b, g);
        vide = true;
      } else {
        x.push(`<w:p><w:pPr><w:spacing w:before="${tw(avant)}"/><w:ind w:left="${tw(Math.max(0, b.image.x - g))}"/></w:pPr>${flottantes}${await image(r, b, false)}</w:p>`);
        flottantes = '';
        vide = false;
      }
      y = Math.max(y, b.bas);
    }
    if (vide || flottantes) x.push(`<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/></w:pPr>${flottantes}</w:p>`);
  }

  const bord = (b, gauche) => b.genre === 'tableau' ? (gauche ? b.x[0] : b.x[b.x.length - 1]) : b.genre === 'image' ? (gauche ? b.image.x : b.image.x + b.image.l) : gauche ? Math.min(...b.lignes.map(x1)) : Math.max(...b.lignes.map(x2));

  await chaquePage(octets, suivi, async (page, num, total) => {
    const r = await lirePage(page), l = blocs(r);
    premiere = premiere || r;
    lettres += r.glyphes.length;
    let g = 72, d = r.largeur - 72, haut = 72, bas = r.hauteur - 72;
    if (l.length) {
      g = Math.max(0, Math.min(...l.map(b => bord(b, true))));
      d = Math.min(r.largeur, Math.max(...l.map(b => bord(b, false))));
      haut = Math.max(0, l[0].haut);
      bas = Math.min(r.hauteur, Math.max(...l.map(b => b.bas)));
    }
    await suite(r, l, g, d, haut, true);
    // La marge du bas garde un peu de jeu pour que rien ne passe à la page suivante.
    const section = `<w:sectPr>${marque && num === 1 ? '<w:headerReference w:type="default" r:id="rIdFarix"/>' : ''}${num > 1 ? '<w:type w:val="nextPage"/>' : ''}<w:pgSz w:w="${tw(r.largeur)}" w:h="${tw(r.hauteur)}"${r.largeur > r.hauteur ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(haut)}" w:right="${tw(Math.max(0, r.largeur - d - 1))}" w:bottom="${tw(Math.min(56, (r.hauteur - bas) / 2))}" w:left="${tw(g)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    x.push(num === total ? section : `<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/>${section}</w:pPr></w:p>`);
  });
  if (!lettres) throw new Souci(RIEN);

  const espaces = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="${NS_A}" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"`;
  const z = {
    '[Content_Types].xml': types(type('/word/document.xml', 'wordprocessingml.document.main+xml') + type('/word/styles.xml', 'wordprocessingml.styles+xml') + (marque ? type('/word/headerFarix.xml', 'wordprocessingml.header+xml') : '')),
    '_rels/.rels': rels([['rId1', 'officeDocument', 'word/document.xml']]),
    'word/document.xml': `<w:document ${espaces}><w:body>${x.join('')}</w:body></w:document>`,
    'word/styles.xml': '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>',
    ...medias
  };
  if (marque) {
    // Dans l'en-tête, derrière le texte : c'est ainsi que Word range ses propres filigranes.
    const l = premiere.largeur, h = premiere.hauteur, k = 1400 / Math.max(l, h), taille = `cx="${emu(l)}" cy="${emu(h)}"`, centre = '<wp:align>center</wp:align>';
    liens.push(['rIdFarix', 'header', 'headerFarix.xml']);
    z['word/media/farix.png'] = await enOctets(seule(l * k, h * k));
    z['word/_rels/headerFarix.xml.rels'] = rels([['rId1', 'image', 'media/farix.png']]);
    z['word/headerFarix.xml'] = `<w:hdr ${espaces}><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr><w:r><w:rPr><w:noProof/><w:sz w:val="2"/></w:rPr><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page">${centre}</wp:positionH><wp:positionV relativeFrom="page">${centre}</wp:positionV><wp:extent ${taille}/><wp:wrapNone/><wp:docPr id="900001" name="Filigrane Farix"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="900001" name="Filigrane Farix"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${taille}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p></w:hdr>`;
  }
  z['word/_rels/document.xml.rels'] = rels(liens);
  return zipper(z);
}

// ---- Excel ----

function rangs(p) {
  const libres = new Set(p.glyphes), r = [];
  for (const t of tableaux(p.traits)) {
    repartir(t, libres);
    t.rangees.forEach((rangee, l) => {
      const rang = new Map();
      for (const c of rangee) {
        const q = lignes(c.glyphes, 99), k = { bord: true, largeur: c.largeur, hauteur: 1, t: q.map(z => texte(z.segments[0]).trim()).join('\n'), gras: q.length > 0 && q.every(z => z.segments[0].morceaux.every(m => m.gras)) };
        if (c.debut) while (l + k.hauteur < t.rangees.length && t.rangees[l + k.hauteur].some(z => z.colonne === c.colonne && !z.debut)) k.hauteur++;
        rang.set(c.colonne, k);
      }
      r.push([t.y[l], rang]);
    });
  }
  // Sans traits, ce sont les alignements qui font les colonnes.
  const restantes = lignes([...libres], 0.9), cols = [];
  for (const s of restantes.filter(l => l.segments.length > 1).flatMap(l => l.segments).sort((a, b) => a.x1 - b.x1)) {
    const c = cols.find(q => s.x1 < q[1] && s.x2 > q[0]);
    if (c) { c[0] = Math.min(c[0], s.x1); c[1] = Math.max(c[1], s.x2); } else cols.push([s.x1, s.x2]);
  }
  cols.sort((a, b) => a[0] - b[0]);
  for (const l of restantes) {
    const rang = new Map();
    for (const s of l.segments) {
      const k = l.segments.length === 1 ? 0 : Math.max(0, cols.findIndex(c => s.x1 < c[1] && s.x2 > c[0]));
      if (rang.has(k)) rang.get(k).t += ' ' + texte(s).trim();
      else rang.set(k, { t: texte(s).trim(), gras: s.morceaux.every(m => m.gras), largeur: 1, hauteur: 1 });
    }
    r.push([l.y - l.taille, rang]);
  }
  return r.sort((a, b) => a[0] - b[0]).map(q => q[1]);
}

/** Un nombre doit rester un nombre, mais jamais au prix d'un doute (n° de téléphone, code postal…). */
export function nombre(t) {
  let s = t.trim(), net;
  const euro = s.endsWith('€'), pourcent = s.endsWith('%');
  if (euro || pourcent) s = s.slice(0, -1).trim();
  s = s.replace(/\u2212/g, '-');
  if (/^-?\d{1,3}([ \u00A0\u202F]\d{3})+(,\d+)?$/.test(s)) net = s.replace(/[ \u00A0\u202F]/g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) net = s.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) net = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?(0|[1-9]\d{0,14})([.,](\d{1,2}|\d{4,}))?$/.test(s)) net = s.replace(',', '.');
  else return null;
  const v = parseFloat(net), dec = net.includes('.');
  return { v: pourcent ? Math.round(v * 1e8) / 1e10 : v, format: euro ? 2 : pourcent ? (dec ? 4 : 3) : dec || net.length < s.length ? 1 : 0 };
}

const lettre = c => { let s = ''; for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; };

function feuille(l, marque) {
  const n = Math.max(0, ...l.flatMap(r => [...r.keys()].map(k => k + 1))), fusions = [];
  let x = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
  if (n) {
    x += '<cols>';
    // Une phrase seule sur sa ligne ne doit pas élargir toute la colonne.
    for (let c = 0; c < n; c++) { const m = l.filter(r => r.size > 1 && r.has(c) && r.get(c).largeur === 1).flatMap(r => r.get(c).t.split('\n').map(t => t.length)); x += `<col min="${c + 1}" max="${c + 1}" width="${Math.max(9, Math.min(60, (m.length ? Math.max(...m) : 10) + 3))}" customWidth="1"/>`; }
    x += '</cols>';
  }
  x += '<sheetData>';
  l.forEach((r, i) => {
    x += `<row r="${i + 1}">`;
    for (const [k, c] of [...r].sort((a, b) => a[0] - b[0])) {
      const ou = lettre(k) + (i + 1), v = nombre(c.t), style = (v ? v.format : 0) + (c.gras ? 5 : 0) + (c.bord ? 10 : 0);
      x += v ? `<c r="${ou}" s="${style}"><v>${v.v}</v></c>` : !c.t ? `<c r="${ou}" s="${style}"/>` : `<c r="${ou}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${c.t.split('\n').map(ech).join('\n')}</t></is></c>`;
      if (c.largeur > 1 || c.hauteur > 1) fusions.push(`<mergeCell ref="${ou}:${lettre(k + c.largeur - 1)}${i + c.hauteur}"/>`);
    }
    x += '</row>';
  });
  x += '</sheetData>' + (fusions.length ? `<mergeCells count="${fusions.length}">${fusions.join('')}</mergeCells>` : '');
  // Excel n'imprime pas le fond de la feuille : l'en-tête d'impression prend le relais.
  if (marque) x += `<headerFooter><oddHeader>&amp;C&amp;"Segoe UI,Bold"&amp;28&amp;KB5B5B5Farix</oddHeader></headerFooter><picture xmlns:r="${REL}" r:id="rIdFarix"/>`;
  return x + '</worksheet>';
}

function styles() {
  let xf = '';
  for (let b = 0; b < 2; b++) for (let g = 0; g < 2; g++) for (const f of [0, 4, 164, 9, 10]) xf += `<xf numFmtId="${f}" fontId="${g}" fillId="0" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"${b ? ' wrapText="1"' : ''}/></xf>`;
  const cotes = ['left', 'right', 'top', 'bottom'];
  return `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border>${cotes.map(c => `<${c}/>`).join('')}<diagonal/></border><border>${cotes.map(c => `<${c} style="thin"><color auto="1"/></${c}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="20">${xf}</cellXfs></styleSheet>`;
}

export async function enExcel(octets, suivi, marque) {
  const z = {}, liens = [['rId0', 'styles', 'styles.xml']];
  let feuilles = '', t = '', cases = 0;
  await chaquePage(octets, suivi, async (page, n) => {
    const l = rangs(await lirePage(page));
    cases += l.reduce((a, r) => a + r.size, 0);
    z[`xl/worksheets/sheet${n}.xml`] = feuille(l, marque);
    if (marque) z[`xl/worksheets/_rels/sheet${n}.xml.rels`] = rels([['rIdFarix', 'image', '../media/farix.png']]);
    feuilles += `<sheet name="Page ${n}" sheetId="${n}" r:id="rId${n}"/>`;
    t += type(`/xl/worksheets/sheet${n}.xml`, 'spreadsheetml.worksheet+xml');
    liens.push(['rId' + n, 'worksheet', `worksheets/sheet${n}.xml`]);
  });
  if (!cases) throw new Souci(RIEN);
  if (marque) { const c = document.createElement('canvas'); c.width = 760; c.height = 460; const d = c.getContext('2d'); d.fillStyle = '#fff'; d.fillRect(0, 0, 760, 460); z['xl/media/farix.png'] = await enOctets(peindre(c)); }
  return zipper({
    '[Content_Types].xml': types(t + type('/xl/workbook.xml', 'spreadsheetml.sheet.main+xml') + type('/xl/styles.xml', 'spreadsheetml.styles+xml')),
    '_rels/.rels': rels([['rId1', 'officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${feuilles}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': rels(liens), 'xl/styles.xml': styles(), ...z
  });
}

// ---- PowerPoint : une diapositive par page, dessinée ----

export async function enPowerPoint(octets, suivi, marque) {
  const z = {}, NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main', ns = ` xmlns:a="${NS_A}" xmlns:r="${REL}" xmlns:p="${NS_P}"`, vide = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
  let L = 0, H = 0, ids = '', t = '';
  const liens = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml']];
  await chaquePage(octets, suivi, async (page, n) => {
    const v = page.getViewport({ scale: 1 });
    if (n === 1) { // la diapositive prend le format du document (limites de PowerPoint : 1 à 56 pouces)
      const k = Math.max(Math.min(12700, 51206400 / Math.max(v.width, v.height)), 914400 / Math.min(v.width, v.height));
      L = Math.min(51206400, Math.round(v.width * k)); H = Math.min(51206400, Math.round(v.height * k));
    }
    const c = await dessiner(page, 2000);
    z[`ppt/media/image${n}.jpg`] = await enOctets(marque ? peindre(c) : c, 'image/jpeg', 0.92);
    const k = Math.min(L / v.width, H / v.height), w = Math.round(v.width * k), h = Math.round(v.height * k);
    z[`ppt/slides/slide${n}.xml`] = `<p:sld${ns}><p:cSld><p:spTree>${vide}<p:pic><p:nvPicPr><p:cNvPr id="2" name="Page ${n}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round((L - w) / 2)}" y="${Math.round((H - h) / 2)}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld></p:sld>`;
    z[`ppt/slides/_rels/slide${n}.xml.rels`] = rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', `../media/image${n}.jpg`]]);
    t += type(`/ppt/slides/slide${n}.xml`, 'presentationml.slide+xml');
    ids += `<p:sldId id="${255 + n}" r:id="rId${n + 1}"/>`;
    liens.push(['rId' + (n + 1), 'slide', `slides/slide${n}.xml`]);
  });
  const noms = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'], teintes = ['000000', 'FFFFFF', '44546A', 'E7E6E6', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '0563C1', '954F72'];
  const plein = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', pol = '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>', effet = '<a:effectStyle><a:effectLst/></a:effectStyle>';
  return zipper({
    '[Content_Types].xml': types(type('/ppt/presentation.xml', 'presentationml.presentation.main+xml') + type('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster+xml') + type('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout+xml') + type('/ppt/theme/theme1.xml', 'theme+xml') + t),
    '_rels/.rels': rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]),
    'ppt/presentation.xml': `<p:presentation${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${ids}</p:sldIdLst><p:sldSz cx="${L}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels(liens),
    'ppt/slideMasters/slideMaster1.xml': `<p:sldMaster${ns}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${vide}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" ${[1, 2, 3, 4, 5, 6].map(i => `accent${i}="accent${i}"`).join(' ')} hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]),
    'ppt/slideLayouts/slideLayout1.xml': `<p:sldLayout${ns} type="blank"><p:cSld name="Vide"><p:spTree>${vide}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/theme/theme1.xml': `<a:theme xmlns:a="${NS_A}" name="Office"><a:themeElements><a:clrScheme name="Office">${noms.map((q, i) => `<a:${q}><a:srgbClr val="${teintes[i]}"/></a:${q}>`).join('')}</a:clrScheme><a:fontScheme name="Office"><a:majorFont>${pol}</a:majorFont><a:minorFont>${pol}</a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${plein.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map(w => `<a:ln w="${w}">${plein}</a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${effet.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${plein.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
    ...z
  });
}
