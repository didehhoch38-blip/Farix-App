/** Un message à montrer tel quel. */
export class Souci extends Error {}

// Matrices comme dans un PDF : [a b c d e f], le point est à gauche.
export const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
export const point = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export function boite(m, x, y, l, h) {
  const p = [point(m, x, y), point(m, x + l, y), point(m, x, y + h), point(m, x + l, y + h)];
  const gx = p.map(q => q[0]), gy = p.map(q => q[1]), x1 = Math.min(...gx), y1 = Math.min(...gy);
  return { x: x1, y: y1, l: Math.max(...gx) - x1, h: Math.max(...gy) - y1 };
}

export const nb = v => String(Math.round(v * 1000) / 1000);
export const rvb = c => [1, 3, 5].map(i => nb(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ');

export function toile(l, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(l));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export async function enOctets(c, type = 'image/png', qualite) {
  const b = await new Promise(ok => c.toBlob(ok, type, qualite));
  c.width = c.height = 0; // sur téléphone, la mémoire des images est comptée
  if (!b) throw new Souci("Cette image est trop grande pour cet appareil.");
  return new Uint8Array(await b.arrayBuffer());
}

/** Lit une image dans le bon sens, même prise avec un téléphone tourné. */
export async function lireImage(octets) {
  try { return await createImageBitmap(new Blob([octets]), { imageOrientation: 'from-image' }); }
  catch { throw new Souci("Cette image est abîmée, ou son format n'est pas reconnu par cet appareil."); }
}
