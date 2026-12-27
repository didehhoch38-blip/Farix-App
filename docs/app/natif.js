// Le lien avec l'application de chaque appareil. Dans un simple navigateur, « natif » est null.
const MORCEAU = 384 * 1024, agent = navigator.userAgent;
let p = null, appel = null; // appel(nom, texte) : une promesse, avec un texte en réponse

if (window.farixPont) { // Android
  const attente = new Map();
  let n = 0;
  window.farixReponse = (id, bon, v) => { const r = attente.get(id); attente.delete(id); if (r) bon ? r[0](v) : r[1](new Error(v)); };
  appel = (nom, texte) => new Promise((ok, non) => { attente.set(++n, [ok, non]); window.farixPont.appel(n, nom, texte); });
  p = 'Android';
} else if (window.webkit?.messageHandlers?.farix) { // iPhone et Mac
  appel = (nom, texte) => window.webkit.messageHandlers.farix.postMessage([nom, texte]);
  p = /FarixMac/.test(agent) ? 'Mac' : 'iPhone';
} else if (window.__TAURI_INTERNALS__) { // Linux
  appel = (nom, texte) => window.__TAURI_INTERNALS__.invoke('appel', { nom, texte }).catch(e => { throw new Error(e); });
  p = 'Linux';
}

function base64(o) {
  let s = '';
  for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768));
  return btoa(s);
}

/** Confie les fichiers à l'application, morceau par morceau pour ménager la mémoire. */
async function confier(fichiers) {
  const l = [];
  for (const f of fichiers) {
    const o = new Uint8Array(await f.arrayBuffer());
    for (let i = 0; i === 0 || i < o.length; i += MORCEAU) await appel('morceau', JSON.stringify({ nom: f.name, debut: i === 0, donnees: base64(o.subarray(i, i + MORCEAU)) }));
    l.push({ nom: f.name, type: f.type });
  }
  return JSON.stringify(l);
}

export const natif = p ? {
  plateforme: p,
  mobile: p === 'Android' || p === 'iPhone',
  id: () => appel('id', ''),
  ouvrir: url => appel('ouvrir', url),
  /** Vrai si le fichier a été enregistré, faux si la personne a renoncé. */
  enregistrer: async f => await appel('enregistrer', await confier([f])) === 'oui',
  partager: async l => { await appel('partager', await confier(l)); },
  appel,
  /** Les adresses des pages photographiées ; vide si la personne a renoncé. */
  scanner: async () => JSON.parse(await appel('scanner', '') || '[]'),
  /** Un scan terminé pendant qu'Android avait fermé Farix pour libérer de la mémoire. */
  scanPerdu: async () => p === 'Android' ? JSON.parse(await appel('scanperdu', '') || '[]') : []
} : null;
