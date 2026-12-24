// Compte combien de documents sont faits, et rien d'autre : ni nom, ni contenu, ni numéro d'appareil.
import { natif } from './natif.js';

const SERVEUR = 'https://farix-admin.didehhoch38.workers.dev/compteur', ATTENTE = 'farix-compte', NON = 'farix-sans-compte', VU = 'farix-vu';
const lire = n => { try { return localStorage.getItem(n); } catch { return null; } }, ecrire = (n, v) => { try { v === null ? localStorage.removeItem(n) : localStorage.setItem(n, v); } catch { /* navigation privée */ } };
let enCours = false;

export const actif = () => lire(NON) !== '1';
export function regler(oui) { ecrire(NON, oui ? null : '1'); if (!oui) ecrire(ATTENTE, null); }

export function compter(outil, n = 1) {
  if (!actif() || n < 1) return;
  const a = JSON.parse(lire(ATTENTE) || '{}');
  a[outil] = Math.min(1000, (a[outil] || 0) + n);
  ecrire(ATTENTE, JSON.stringify(a));
  envoyer();
}

/** Sans internet, le compte attend la prochaine fois. */
async function envoyer() {
  const a = JSON.parse(lire(ATTENTE) || '{}'), faits = Object.entries(a);
  if (enCours || !faits.length || !actif() || navigator.onLine === false) return;
  enCours = true;
  try {
    const r = await fetch(SERVEUR, { method: 'POST', body: JSON.stringify({ plateforme: natif?.plateforme || 'Navigateur', faits }), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.ok || r.status === 400) {
      const reste = JSON.parse(lire(ATTENTE) || '{}');
      for (const [o, n] of faits) if ((reste[o] -= n) <= 0) delete reste[o];
      ecrire(ATTENTE, Object.keys(reste).length ? JSON.stringify(reste) : null);
    }
  } catch { /* plus tard */ }
  enCours = false;
}

export function demarrer() {
  if (!lire(VU)) { ecrire(VU, '1'); compter('Première ouverture'); } else envoyer();
  addEventListener('online', envoyer);
}
