// La même clé que Farix pour Windows : quelques mots et une signature, vérifiés sur l'appareil, sans rien envoyer.
import { natif } from './natif.js';

export const CONTACT = 'farix.support@gmail.com';

// Clé publique : elle vérifie une signature mais ne permet pas d'en fabriquer.
const X = 'Y77anB-RTUZirg9HXXE0iQhdJSRKK9FD8zMfd76BjSg', Y = 'm7jzus9su6f2mVGqHcpTrV9-4q4CEYXBY_cEzPBbOiU';
const LETTRES = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', ID = 'farix-appareil', CLE = 'farix-licence', DEPUIS = 'farix-depuis';
const jour = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

let code = null, etat = null; // etat : { nom, fin }

function garder(nom, v) { try { localStorage.setItem(nom, v); return true; } catch { return false; } }
function lire(nom) { try { return localStorage.getItem(nom); } catch { return null; } }

/** Le code de cet appareil, tiré de son propre numéro dans une application, ou d'un numéro au hasard dans un navigateur. */
export async function appareil() {
  if (code) return code;
  let id = natif ? (await natif.id()).toLowerCase() : lire(ID);
  if (!id) { id = [...crypto.getRandomValues(new Uint8Array(16))].map(o => o.toString(16).padStart(2, '0')).join(''); garder(ID, id); }
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('Farix;' + id)));
  let s = '', n = 0;
  for (let i = 0; i < 7; i++) { s += LETTRES[h[i] % 32]; n += (2 * i + 1) * (h[i] % 32); }
  s += LETTRES[n % 32]; // une faute de frappe se voit
  return code = s.slice(0, 4) + '-' + s.slice(4);
}

export const octets = s => { s = s.replaceAll('.', '+').replaceAll('_', '/'); return Uint8Array.from(atob(s.padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0)); };

async function examiner(cle) {
  try {
    const [a, t, s, reste] = cle.replace(/\s/g, '').split('-');
    if (a !== 'FARIX' || !s || reste !== undefined) return null;
    const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: X, y: Y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), d = octets(t);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, octets(s), d)) return null;
    const m = /^(?:1;(\d{8});[^;]*;|2;(\d{8});[^;]*;([^;]+);)(.*)$/s.exec(new TextDecoder().decode(d));
    if (!m) return null;
    const f = m[1] || m[2];
    return { nom: m[4], pour: m[3] || '', fin: new Date(+f.slice(0, 4), +f.slice(4, 6) - 1, +f.slice(6), 23, 59, 59) };
  } catch { return null; }
}

export async function charger() {
  const c = lire(CLE), r = c && await examiner(c);
  etat = r && (!r.pour || r.pour === await appareil()) ? r : null;
}

/** Null si tout va bien, sinon la raison. */
export async function activer(cle) {
  if (!cle.trim()) return "Collez d'abord votre clé.";
  const r = await examiner(cle);
  if (!r) return "Cette clé n'est pas valable. Vérifiez qu'elle est copiée en entier, sans rien autour.";
  if (r.pour && r.pour !== await appareil()) return `Cette clé est faite pour un autre appareil (${r.pour}). Celui-ci a le code ${await appareil()}.`;
  if (r.fin < new Date()) return `Cette clé s'est terminée le ${jour(r.fin)}.`;
  if (!garder(CLE, cle.replace(/\s/g, ''))) return 'La clé est bonne, mais ce navigateur refuse de la garder. Quittez la navigation privée.';
  garder(DEPUIS, String(Date.now()));
  navigator.storage?.persist?.(); // demande au navigateur de ne pas l'effacer
  etat = r;
  return null;
}

export const valide = () => !!etat && new Date() <= etat.fin;
export const phrase = () => etat && `Licence${etat.nom ? ' au nom de ' + etat.nom : ''}${valide() ? ", valable jusqu'au " : ', terminée depuis le '}${jour(etat.fin)}.`;
export const fin = () => etat && jour(etat.fin);

/** Prévient dans le dernier mois, ou dans le dernier quart d'une clé courte. */
export function rappel() {
  if (!valide()) return null;
  const reste = Math.floor((etat.fin - Date.now()) / 864e5), seuil = Math.max(3, Math.min(30, (etat.fin - (+lire(DEPUIS) || 0)) / 864e5 / 4));
  return reste > seuil ? null : 'Votre licence finit ' + (reste === 0 ? "aujourd'hui." : reste === 1 ? 'demain.' : `dans ${reste} jours.`);
}
