// Préparation des photos et vidéos dans le navigateur, avant l'envoi.
import { bytesToBase64 } from './github.js';

export const MAX_VIDEO_MB = 45;

export function slug(text) {
  return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'soiree';
}
export const rand = () => Math.random().toString(36).slice(2, 8);

export async function blobToBase64(blob) {
  return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
}

function toBlob(canvas, quality) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('export'))), 'image/jpeg', quality));
}
function draw(source, sw, sh, max) {
  const scale = Math.min(1, max / Math.max(sw, sh));
  const w = Math.round(sw * scale); const h = Math.round(sh * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return c;
}

/** Redimensionne une photo : une version d'affichage (1800 px) et une vignette (720 px). */
export async function prepareImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (e) {
    throw new Error(`« ${file.name} » n’est pas lisible par ce navigateur. Exportez la photo en JPEG puis réessayez.`);
  }
  const full = draw(bitmap, bitmap.width, bitmap.height, 1800);
  const thumb = draw(bitmap, bitmap.width, bitmap.height, 720);
  bitmap.close?.();
  return {
    kind: 'image', w: full.width, h: full.height,
    full: await toBlob(full, 0.82), thumb: await toBlob(thumb, 0.74),
  };
}

/** Vérifie une vidéo et en tire une image d'aperçu. */
export function prepareVideo(file) {
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
    return Promise.reject(new Error(`« ${file.name} » pèse ${Math.round(file.size / 1048576)} Mo. Au-delà de ${MAX_VIDEO_MB} Mo, mettez la vidéo sur YouTube et collez son lien.`));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const fail = () => { URL.revokeObjectURL(url); reject(new Error(`« ${file.name} » n’est pas lisible par ce navigateur. Utilisez un fichier MP4.`)); };
    v.addEventListener('error', fail, { once: true });
    v.addEventListener('loadeddata', () => { v.currentTime = Math.min(0.6, (v.duration || 1) / 2); }, { once: true });
    v.addEventListener('seeked', async () => {
      try {
        const poster = await toBlob(draw(v, v.videoWidth, v.videoHeight, 1280), 0.78);
        URL.revokeObjectURL(url);
        resolve({ kind: 'video', w: v.videoWidth, h: v.videoHeight, full: file, poster });
      } catch (e) { fail(); }
    }, { once: true });
  });
}

/** Extrait l'identifiant d'une vidéo depuis un lien YouTube. Renvoie '' si le lien n'est pas reconnu. */
export function youtubeId(input) {
  const s = String(input).trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.replace(/^www\./, '') === 'youtu.be') return u.pathname.slice(1, 12);
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) {
      const v = u.searchParams.get('v');
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const m = u.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/);
      if (m) return m[2];
    }
  } catch (e) { /* pas une adresse */ }
  return '';
}
