// Coffre du webmaster : le jeton GitHub est chiffré avec l'identifiant et le mot de passe.
// Le fichier admin/vault.json est public, mais illisible sans le mot de passe (AES-GCM 256, clé PBKDF2-SHA-256).
import { bytesToBase64, base64ToBytes } from './github.js';

const ITERATIONS = 600000;

async function key(username, password, salt, iterations) {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(`${username.trim().toLowerCase()}\n${password}`), 'PBKDF2', false, ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

/** Chiffre le jeton. Renvoie le contenu à enregistrer dans admin/vault.json. */
export async function seal(username, password, token) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await key(username, password, salt, ITERATIONS);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(token)));
  return { v: 1, entries: [{ salt: bytesToBase64(salt), iv: bytesToBase64(iv), ct: bytesToBase64(ct), iter: ITERATIONS }] };
}

/** Rend le jeton si l'identifiant et le mot de passe sont les bons, sinon null. */
export async function unseal(username, password, vault) {
  const entries = (vault && Array.isArray(vault.entries) && vault.entries) || [];
  for (const e of entries) {
    try {
      const k = await key(username, password, base64ToBytes(e.salt), e.iter || ITERATIONS);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ToBytes(e.iv) }, k, base64ToBytes(e.ct));
      return new TextDecoder().decode(pt);
    } catch (err) { /* mauvais identifiant ou mot de passe pour cette entrée */ }
  }
  return null;
}

/** Règles minimales pour un mot de passe qui protège un fichier public. Renvoie un message, ou '' si tout va bien. */
export function passwordProblem(password, username = '') {
  if (password.length < 12) return 'Le mot de passe doit compter au moins 12 caractères.';
  if (username && password.toLowerCase().includes(username.trim().toLowerCase())) return 'Le mot de passe ne doit pas contenir l’identifiant.';
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  if (kinds < 3 && password.length < 20) return 'Mélangez majuscules, minuscules, chiffres ou symboles (ou choisissez une phrase de 20 caractères et plus).';
  return '';
}
