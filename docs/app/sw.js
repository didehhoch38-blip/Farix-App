// Garde Farix sur l'appareil : après la première ouverture, il marche sans internet.
const VERSION = 'farix-1.2.1';
const FICHIERS = [
  './', 'style.css', 'ancien.js', 'farix.js', 'commun.js', 'natif.js', 'compteur.js', 'licence.js', 'maj.js', 'outils.js', 'lecture.js', 'miseenpage.js', 'office.js', 'marque.js', 'editeur.js', 'manifest.webmanifest', 'icones/192.png',
  'lib/pdf-lib.mjs', 'lib/pdf.min.mjs', 'lib/pdf.worker.min.mjs', 'lib/fflate.mjs', 'lib/wasm/jbig2.wasm', 'lib/wasm/openjpeg.wasm', 'lib/wasm/qcms_bg.wasm',
  'lib/standard_fonts/FoxitDingbats.pfb', 'lib/standard_fonts/FoxitFixed.pfb', 'lib/standard_fonts/FoxitFixedBold.pfb', 'lib/standard_fonts/FoxitFixedBoldItalic.pfb', 'lib/standard_fonts/FoxitFixedItalic.pfb', 'lib/standard_fonts/FoxitSerif.pfb', 'lib/standard_fonts/FoxitSerifBold.pfb', 'lib/standard_fonts/FoxitSerifBoldItalic.pfb', 'lib/standard_fonts/FoxitSerifItalic.pfb', 'lib/standard_fonts/FoxitSymbol.pfb', 'lib/standard_fonts/LiberationSans-Bold.ttf', 'lib/standard_fonts/LiberationSans-BoldItalic.ttf', 'lib/standard_fonts/LiberationSans-Italic.ttf', 'lib/standard_fonts/LiberationSans-Regular.ttf'
];

addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('farix-') && n !== VERSION).map(n => caches.delete(n)))).then(() => clients.claim())));

addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const cle = e.request.mode === 'navigate' ? './' : e.request, deja = await c.match(cle, { ignoreSearch: true });
    if (deja) return deja;
    const r = await fetch(e.request);
    if (r.ok) c.put(cle, r.clone()); // les alphabets rares ne se gardent qu'au premier besoin
    return r;
  }));
});
