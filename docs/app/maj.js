// Cherche une version plus récente de l'application. L'annonce est signée : sans la bonne signature, elle est ignorée.
import { natif } from './natif.js';
import { octets } from './licence.js';

const ANNONCE = 'https://didehhoch38-blip.github.io/Farix-App/version.txt';
// Clé publique : elle vérifie une annonce mais ne permet pas d'en fabriquer.
const X = 'R2wgMjIOuBBJ5KuQQCO8750UyeY2-fTcJmKOhmGngPo', Y = 'S12y9MD7zywSyt0xCijKpQ092RYXBJsxAxofmVK0ClU';

const plusRecente = (a, b) => { a = a.split('.').map(Number); b = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (a[i] !== (b[i] || 0)) return a[i] > (b[i] || 0); return false; };

/** L'annonce, ou null si elle n'est pas de nous ou pas plus récente. */
export async function lire(annonce, version) {
  try {
    const [a, t, s, reste] = annonce.trim().split('-');
    if (a !== 'FARIXMAJ' || !s || reste !== undefined) return null;
    const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: X, y: Y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), d = octets(t);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, octets(s), d)) return null;
    const [entete, v, ...l] = new TextDecoder().decode(d).split('\n');
    if (entete !== 'MAJ1' || !plusRecente(v, version)) return null;
    return { version: v, fichiers: l.map(x => { const [genre, nom, taille, empreinte] = x.split('|'); return { genre, nom, taille: +taille, empreinte }; }) };
  } catch { return null; }
}

/** Le navigateur se met à jour seul, et l'iPhone passe par Apple. */
export async function chercher() {
  if (!natif || natif.plateforme === 'iPhone') return null;
  try {
    const r = await fetch(ANNONCE, { cache: 'no-store' });
    return r.ok ? await lire(await r.text(), await natif.appel('version', '')) : null;
  } catch { return null; } // sans internet, Farix marche comme d'habitude
}

export const installer = a => natif.appel('maj', JSON.stringify(a));
