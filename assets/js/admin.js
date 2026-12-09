// Espace webmaster : connexion, soirées (photos et vidéos), dates, actualité, réglages.
import { REPO } from './config.js';
import { GitHub, readPublicText } from './lib/github.js';
import { seal, unseal, passwordProblem } from './lib/vault.js';
import { prepareImage, prepareVideo, blobToBase64, slug, rand, youtubeId } from './lib/media.js';

const $ = (id) => document.getElementById(id);
const VAULT_PATH = 'admin/vault.json';
const SESSION = 'am-webmaster';
const LOCAL_VAULT = 'am-vault';

let gh = null;
let user = '';
let vault = null;
let events = [];
let shows = [];
let site = {};
let vids = [];
let draft = null;
let dirty = false;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function icon(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('width', '16'); s.setAttribute('height', '16'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
const ICON = { up: 'M3 10l5-5 5 5', down: 'M3 6l5 5 5-5', left: 'M10 3 5 8l5 5', right: 'm6 3 5 5-5 5', cross: 'M3.5 3.5l9 9M12.5 3.5l-9 9', star: 'M8 2.2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4l-3.6 1.9.7-4L2.2 6.5l4-.6z' };

/* ───── Vues et messages ───── */
function show(view) {
  ['viewWait', 'viewLogin', 'viewSetup', 'viewApp'].forEach((v) => { $(v).hidden = v !== view; });
  $('topTools').hidden = view !== 'viewApp';
}
function fail(id, message) {
  const n = $(id);
  n.textContent = message || '';
  n.hidden = !message;
  if (message) n.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function notice(message, withLink) {
  const n = $('notice');
  n.textContent = '';
  n.hidden = !message;
  if (!message) return;
  n.append(el('span', '', message));
  if (withLink) {
    const a = el('a', '', 'Voir le site');
    a.href = '../'; a.target = '_blank'; a.rel = 'noopener';
    n.append(' ', a);
  }
  n.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
const PUBLISHED = 'C’est publié. Le site sera à jour dans une minute environ.';
function busy(text, fraction) {
  const b = $('busy');
  b.hidden = text == null;
  if (text == null) return;
  $('busyText').textContent = text;
  $('busyBar').style.scale = `${Math.max(0.03, Math.min(1, fraction || 0))} 1`;
}
function explain(e) {
  if (e && e.status === 401) return 'La clé GitHub n’est plus valable. Déconnectez-vous, puis refaites la mise en service avec une nouvelle clé.';
  if (e && e.status === 403) return 'GitHub refuse cette action (droits insuffisants, ou trop de demandes d’affilée). Patientez quelques minutes puis réessayez.';
  if (e && e.status === 404) return 'Le dépôt du site est introuvable avec cette clé. Vérifiez qu’elle donne bien accès au dépôt du site.';
  if (e && e.status === 0) return e.message;
  return `La publication a échoué : ${(e && e.message) || 'erreur inconnue'}. Rien n’a été modifié sur le site.`;
}
async function publish(message, files, remove = []) {
  busy('Publication en cours…', 0);
  try {
    await gh.commit(message, files, remove, (done, total) => {
      busy(done < total ? `Envoi du fichier ${done + 1} sur ${total}…` : 'Mise en ligne…', total ? done / total : 1);
    });
  } finally {
    busy(null);
  }
}

/* ───── Connexion ───── */
async function loadVault() {
  try { const t = await readPublicText(REPO, VAULT_PATH); if (t) return JSON.parse(t); if (t === null) { /* pas encore créé */ } } catch (e) { /* limite de GitHub : on essaie la copie du site */ }
  try { const r = await fetch('vault.json', { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) { /* hors ligne */ }
  try { const l = localStorage.getItem(LOCAL_VAULT); if (l) return JSON.parse(l); } catch (e) { /* stockage indisponible */ }
  return null;
}
function remember(token) {
  sessionStorage.setItem(SESSION, JSON.stringify({ user, token }));
}
function logout() {
  sessionStorage.removeItem(SESSION);
  dirty = false;
  location.reload();
}

async function enter() {
  show('viewWait');
  try {
    [events, shows, site] = await Promise.all([
      gh.readJSON('data/events.json', []), gh.readJSON('data/shows.json', []), gh.readJSON('data/site.json', {}),
    ]);
  } catch (e) {
    sessionStorage.removeItem(SESSION);
    gh = null;
    vault = vault || await loadVault();
    show(vault ? 'viewLogin' : 'viewSetup');
    fail(vault ? 'loginErr' : 'setupErr', explain(e));
    return;
  }
  if (!Array.isArray(events)) events = [];
  if (!Array.isArray(shows)) shows = [];
  site = site && typeof site === 'object' ? site : {};
  vids = Array.isArray(site.videos) ? site.videos.map((v) => ({ ...v })) : [];
  renderNights(); renderShows(); renderVideoRows(); fillMusic(); fillNews(); fillSettings();
  show('viewApp');
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('loginErr', '');
  const u = $('loginUser').value.trim(); const p = $('loginPass').value;
  if (!u || !p) { fail('loginErr', 'Saisissez votre identifiant et votre mot de passe.'); return; }
  const btn = e.submitter || e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'Vérification…';
  try {
    vault = vault || await loadVault();
    const token = vault ? await unseal(u, p, vault) : null;
    if (!token) {
      await new Promise((r) => setTimeout(r, 700));
      fail('loginErr', 'Identifiant ou mot de passe incorrect.');
      return;
    }
    user = u;
    gh = new GitHub(REPO, token);
    remember(token);
    $('loginPass').value = '';
    await enter();
  } finally {
    btn.disabled = false; btn.textContent = 'Se connecter';
  }
});
$('toSetup').addEventListener('click', () => { show('viewSetup'); $('toLogin').hidden = !vault; $('setupUser').focus(); });
$('toLogin').addEventListener('click', () => { show('viewLogin'); $('loginUser').focus(); });
$('logout').addEventListener('click', logout);

$('setupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('setupErr', '');
  const u = $('setupUser').value.trim(); const p = $('setupPass').value; const token = $('setupToken').value.trim();
  if (!u) { fail('setupErr', 'Choisissez un identifiant.'); return; }
  const problem = passwordProblem(p, u);
  if (problem) { fail('setupErr', problem); return; }
  if (p !== $('setupPass2').value) { fail('setupErr', 'Les deux mots de passe ne sont pas identiques.'); return; }
  if (!token) { fail('setupErr', 'Collez la clé GitHub.'); return; }
  const btn = $('setupGo');
  btn.disabled = true; btn.textContent = 'Vérification de la clé…';
  try {
    const g = new GitHub(REPO, token);
    let ok = false;
    try { ok = await g.canWrite(); } catch (err) {
      fail('setupErr', err.status === 401 ? 'GitHub refuse cette clé. Vérifiez que vous l’avez copiée en entier.' : explain(err));
      return;
    }
    if (!ok) { fail('setupErr', 'Cette clé ne permet pas de publier. À l’étape « Permissions », la ligne Contents doit être sur « Read and write ».'); return; }
    const sealed = await seal(u, p, token);
    gh = g; user = u;
    try {
      await publish('Espace webmaster : mise en service', [{ path: VAULT_PATH, text: `${JSON.stringify(sealed, null, 2)}\n` }]);
    } catch (err) { gh = null; fail('setupErr', explain(err)); return; }
    vault = sealed;
    try { localStorage.setItem(LOCAL_VAULT, JSON.stringify(sealed)); } catch (err) { /* stockage indisponible */ }
    remember(token);
    e.target.reset();
    await enter();
    notice('L’espace webmaster est prêt. Retenez bien votre identifiant et votre mot de passe.');
  } finally {
    btn.disabled = false; btn.textContent = 'Enregistrer et ouvrir l’espace';
  }
});

/* ───── Onglets ───── */
const TABS = ['nights', 'shows', 'videos', 'music', 'news', 'settings'];
TABS.forEach((t) => $(`tab-${t}`).addEventListener('click', () => {
  TABS.forEach((x) => { $(`tab-${x}`).setAttribute('aria-selected', String(x === t)); $(`panel-${x}`).hidden = x !== t; });
  notice('');
}));

/* ───── Soirées : liste ───── */
const sortedEvents = () => [...events].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
const frDate = (iso) => (iso ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00`)) : '');
function previewOf(m) {
  if (!m) return '';
  if (m.type === 'youtube') return `https://i.ytimg.com/vi/${m.id}/mqdefault.jpg`;
  if (m.url) return m.url;
  const p = m.thumb || m.poster || (m.type === 'image' ? m.src : '');
  return p && !/^https?:/.test(p) ? `../${p}` : p;
}

function renderNights() {
  const list = $('nightRows');
  list.textContent = '';
  const all = sortedEvents();
  if (!all.length) list.append(el('li', 'empty', 'Aucune soirée pour l’instant. Créez la première.'));
  all.forEach((ev) => {
    const li = el('li', 'row');
    const img = el('img');
    const images = (ev.media || []).filter((m) => m.type === 'image');
    img.src = previewOf(images[ev.cover || 0] || images[0] || (ev.media || [])[0]); img.alt = ''; img.loading = 'lazy';
    const text = el('div', 'row-text');
    const n = (ev.media || []).length;
    text.append(el('p', 'row-title', ev.title), el('p', 'row-meta', [ev.place, ev.dateLabel || frDate(ev.date), `${n} média${n > 1 ? 's' : ''}`].filter(Boolean).join(' · ')));
    const b = el('button', 'quiet', 'Modifier');
    b.type = 'button';
    b.addEventListener('click', () => openNight(ev));
    li.append(img, text, b);
    list.append(li);
  });
}

/* ───── Soirées : fiche ───── */
function openNight(ev) {
  notice('');
  draft = {
    id: ev ? ev.id : '', isNew: !ev, original: ev || null, removed: [],
    items: ev ? (ev.media || []).map((m, i) => ({ ...m, key: `k${i}${rand()}` })) : [],
  };
  if (ev) {
    const images = draft.items.filter((m) => m.type === 'image');
    const c = images[ev.cover || 0];
    if (c) c.isCover = true;
  }
  $('nightFormTitle').textContent = ev ? 'Modifier la soirée' : 'Nouvelle soirée';
  $('nTitle').value = ev ? ev.title || '' : '';
  $('nDate').value = ev ? ev.date || '' : '';
  $('nPlace').value = ev ? ev.place || '' : '';
  $('nText').value = ev && ev.text ? ev.text.fr || '' : '';
  $('nTextEn').value = ev && ev.text ? ev.text.en || '' : '';
  $('nYt').value = '';
  $('nDelete').hidden = !ev;
  resetDelete();
  fail('nErr', ''); fail('nMediaErr', '');
  $('nightsList').hidden = true; $('nightForm').hidden = false;
  renderTiles();
  dirty = false;
  $('nTitle').focus();
}
function closeNight() {
  if (draft) draft.items.forEach((m) => { if (m.url) URL.revokeObjectURL(m.url); });
  draft = null; dirty = false;
  $('nightForm').hidden = true; $('nightsList').hidden = false;
  renderNights();
}
$('newNight').addEventListener('click', () => openNight(null));
$('nightBack').addEventListener('click', closeNight);
$('nightForm').addEventListener('input', () => { dirty = true; });

function renderTiles() {
  const list = $('nTiles');
  list.textContent = '';
  $('nTilesEmpty').hidden = draft.items.length > 0;
  draft.items.forEach((m, i) => {
    const li = el('li', `tile${m.isCover ? ' is-cover' : ''}`);
    const img = el('img');
    img.src = previewOf(m); img.alt = `Média ${i + 1}`; img.loading = 'lazy';
    li.append(img);
    if (m.type !== 'image') li.append(el('span', 'tag', m.type === 'youtube' ? 'YouTube' : 'Vidéo'));
    if (m.isCover) li.append(el('span', 'tag tag-cover', 'Couverture'));
    const bar = el('div', 'tile-bar');
    const btn = (label, d, fn, off) => {
      const b = el('button');
      b.type = 'button'; b.title = label; b.setAttribute('aria-label', `${label} (média ${i + 1})`);
      b.disabled = Boolean(off);
      b.append(icon(d));
      b.addEventListener('click', fn);
      bar.append(b);
    };
    btn('Avancer', ICON.left, () => move(i, -1), i === 0);
    btn('Reculer', ICON.right, () => move(i, 1), i === draft.items.length - 1);
    if (m.type === 'image') btn('Choisir comme couverture', ICON.star, () => { draft.items.forEach((x) => { x.isCover = x === m; }); dirty = true; renderTiles(); });
    btn('Retirer', ICON.cross, () => removeItem(i));
    li.append(bar);
    list.append(li);
  });
}
function move(i, by) {
  const j = i + by;
  if (j < 0 || j >= draft.items.length) return;
  [draft.items[i], draft.items[j]] = [draft.items[j], draft.items[i]];
  dirty = true;
  renderTiles();
}
function removeItem(i) {
  const [m] = draft.items.splice(i, 1);
  if (m.url) URL.revokeObjectURL(m.url);
  if (!m.pending) [m.src, m.thumb, m.poster].forEach((p) => { if (p && p.startsWith('media/events/')) draft.removed.push(p); });
  dirty = true;
  renderTiles();
}

async function addFiles(fileList) {
  const files = [...fileList];
  if (!files.length || !draft) return;
  fail('nMediaErr', '');
  const problems = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    busy(`Préparation du fichier ${i + 1} sur ${files.length}…`, i / files.length);
    try {
      if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(f.name)) {
        const p = await prepareImage(f);
        draft.items.push({ key: `n${rand()}`, type: 'image', w: p.w, h: p.h, pending: p, url: URL.createObjectURL(p.thumb) });
      } else if (f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.name)) {
        const p = await prepareVideo(f);
        const ext = (f.name.match(/\.(mp4|mov|webm|m4v)$/i) || [0, 'mp4'])[1].toLowerCase();
        draft.items.push({ key: `n${rand()}`, type: 'video', w: p.w, h: p.h, ext, pending: p, url: URL.createObjectURL(p.poster) });
      } else {
        problems.push(`« ${f.name} » n’est ni une photo ni une vidéo.`);
      }
    } catch (e) { problems.push(e.message); }
  }
  busy(null);
  if (problems.length) fail('nMediaErr', problems.join(' '));
  dirty = true;
  renderTiles();
}
$('nFiles').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));

function addYoutube() {
  const id = youtubeId($('nYt').value);
  if (!id) { fail('nMediaErr', 'Ce lien YouTube n’est pas reconnu. Copiez l’adresse de la vidéo depuis YouTube (bouton Partager).'); return; }
  fail('nMediaErr', '');
  draft.items.push({ key: `y${rand()}`, type: 'youtube', id });
  $('nYt').value = '';
  dirty = true;
  renderTiles();
}
$('nYtAdd').addEventListener('click', addYoutube);
$('nYt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addYoutube(); } });

$('nightForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('nErr', '');
  const title = $('nTitle').value.trim(); const date = $('nDate').value; const place = $('nPlace').value.trim();
  if (!title) { fail('nErr', 'Donnez un nom à la soirée.'); $('nTitle').focus(); return; }
  if (!date) { fail('nErr', 'Indiquez la date de la soirée.'); $('nDate').focus(); return; }
  if (!draft.items.length) { fail('nErr', 'Ajoutez au moins une photo ou une vidéo.'); return; }

  let latest;
  try { latest = await gh.readJSON('data/events.json', []); } catch (err) { fail('nErr', explain(err)); return; }
  if (!Array.isArray(latest)) latest = [];
  let id = draft.id;
  if (!id) {
    const base = `${date}-${slug(title)}`;
    id = base;
    for (let n = 2; latest.some((x) => x.id === id); n++) id = `${base}-${n}`;
  }

  const files = [];
  const media = draft.items.map((m, i) => {
    if (m.type === 'youtube') return { type: 'youtube', id: m.id, poster: `https://i.ytimg.com/vi/${m.id}/hqdefault.jpg` };
    if (!m.pending) { const { key, isCover, url, pending, ...kept } = m; return kept; }
    const name = `${String(i + 1).padStart(2, '0')}-${rand()}`;
    const dir = `media/events/${id}`;
    if (m.type === 'image') {
      const src = `${dir}/${name}.jpg`; const thumb = `${dir}/thumbs/${name}.jpg`;
      files.push({ path: src, base64: () => blobToBase64(m.pending.full) }, { path: thumb, base64: () => blobToBase64(m.pending.thumb) });
      return { type: 'image', src, thumb, w: m.w, h: m.h, alt: { fr: title, en: title } };
    }
    const src = `${dir}/${name}.${m.ext || 'mp4'}`; const poster = `${dir}/${name}-poster.jpg`;
    files.push({ path: src, base64: () => blobToBase64(m.pending.full) }, { path: poster, base64: () => blobToBase64(m.pending.poster) });
    return { type: 'video', src, poster, w: m.w, h: m.h };
  });
  const images = draft.items.filter((m) => m.type === 'image');
  const cover = Math.max(0, images.findIndex((m) => m.isCover));
  const ev = { id, title, date, place, text: { fr: $('nText').value.trim(), en: $('nTextEn').value.trim() }, cover, media };
  if (draft.original && draft.original.dateLabel && draft.original.date === date) ev.dateLabel = draft.original.dateLabel;

  const next = latest.filter((x) => x.id !== id);
  next.push(ev);
  next.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  files.push({ path: 'data/events.json', text: `${JSON.stringify(next, null, 2)}\n` });
  try {
    await publish(`Soirée : ${title}`, files, draft.removed);
  } catch (err) { fail('nErr', explain(err)); return; }
  events = next;
  closeNight();
  notice(PUBLISHED, true);
});

let deleteArmed = 0;
function resetDelete() { clearTimeout(deleteArmed); deleteArmed = 0; $('nDelete').textContent = 'Supprimer la soirée'; }
$('nDelete').addEventListener('click', async () => {
  if (!deleteArmed) {
    $('nDelete').textContent = 'Confirmer la suppression';
    deleteArmed = setTimeout(resetDelete, 5000);
    return;
  }
  resetDelete();
  const id = draft.id; const title = draft.original.title;
  let latest;
  try { latest = await gh.readJSON('data/events.json', []); } catch (err) { fail('nErr', explain(err)); return; }
  const gone = [];
  (draft.original.media || []).forEach((m) => [m.src, m.thumb, m.poster].forEach((p) => { if (p && p.startsWith(`media/events/${id}/`)) gone.push(p); }));
  const next = (Array.isArray(latest) ? latest : []).filter((x) => x.id !== id);
  try {
    await publish(`Soirée supprimée : ${title}`, [{ path: 'data/events.json', text: `${JSON.stringify(next, null, 2)}\n` }], gone);
  } catch (err) { fail('nErr', explain(err)); return; }
  events = next;
  closeNight();
  notice('La soirée est supprimée. Le site sera à jour dans une minute environ.', true);
});

/* ───── Dates ───── */
const SHOW_FIELDS = [
  ['date', 'Date', 'date'], ['end', 'Dernier jour (si plusieurs jours)', 'date'], ['name', 'Nom de l’évènement', 'text'],
  ['city', 'Ville', 'text'], ['area', 'Département ou région', 'text'], ['country', 'Pays', 'text'], ['url', 'Lien du festival', 'url'],
];
function showRow(s) {
  const li = el('li', 'showrow');
  SHOW_FIELDS.forEach(([k, label, type]) => {
    const f = el('div', `field f-${k}`);
    const id = `s-${k}-${rand()}`;
    const l = el('label', '', label); l.htmlFor = id;
    const i = el('input'); i.id = id; i.type = type; i.value = s[k] || ''; i.dataset.k = k;
    if (k === 'url') i.placeholder = 'https://…';
    f.append(l, i);
    li.append(f);
  });
  const del = el('button', 'quiet rm', 'Retirer cette date');
  del.type = 'button';
  del.addEventListener('click', () => { li.remove(); dirty = true; });
  li.append(del);
  return li;
}
function renderShows() {
  const list = $('showRows');
  list.textContent = '';
  [...shows].sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach((s) => list.append(showRow(s)));
}
$('addShow').addEventListener('click', () => {
  const row = showRow({ country: 'France' });
  $('showRows').prepend(row);
  row.querySelector('input').focus();
});
$('showsForm').addEventListener('input', () => { dirty = true; });
$('showsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('showsErr', '');
  const next = [...$('showRows').children].map((li) => {
    const s = {};
    li.querySelectorAll('input').forEach((i) => { s[i.dataset.k] = i.value.trim(); });
    return s;
  });
  const bad = next.find((s) => !s.date || !s.name);
  if (bad) { fail('showsErr', 'Chaque date doit avoir au moins un jour et un nom d’évènement.'); return; }
  const wrong = next.find((s) => s.end && s.end < s.date);
  if (wrong) { fail('showsErr', `Pour « ${wrong.name} », le dernier jour est avant le premier.`); return; }
  const link = next.find((s) => s.url && !/^https?:\/\//i.test(s.url));
  if (link) { fail('showsErr', `Le lien de « ${link.name} » doit commencer par https://`); return; }
  next.sort((a, b) => a.date.localeCompare(b.date));
  try {
    await publish('Dates mises à jour', [{ path: 'data/shows.json', text: `${JSON.stringify(next, null, 2)}\n` }]);
  } catch (err) { fail('showsErr', explain(err)); return; }
  shows = next; dirty = false;
  renderShows();
  notice(PUBLISHED, true);
});

/* ───── Vidéos ───── */
function renderVideoRows() {
  const list = $('videoRows');
  list.textContent = '';
  const shown = Number(site.display && site.display.videos);
  const limit = Number.isFinite(shown) && shown >= 0 ? shown : 7;
  if (!vids.length) list.append(el('li', 'empty', 'Aucune vidéo pour l’instant.'));
  vids.forEach((v, i) => {
    const li = el('li', 'row');
    const img = el('img');
    img.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`; img.alt = ''; img.loading = 'lazy';
    const text = el('div', 'row-text');
    text.append(el('p', 'row-title', v.title || 'Sans titre'));
    if (v.by) text.append(el('p', 'row-meta', v.by));
    if (!limit || i < limit) text.append(el('p', 'row-rank', 'Affichée sur la page d’accueil'));
    const tools = el('div', 'row-tools');
    const btn = (label, d, fn, off) => {
      const b = el('button');
      b.type = 'button'; b.title = label; b.setAttribute('aria-label', `${label} : ${v.title || i + 1}`);
      b.disabled = Boolean(off);
      b.append(icon(d));
      b.addEventListener('click', fn);
      tools.append(b);
    };
    const swap = (j) => { [vids[i], vids[j]] = [vids[j], vids[i]]; dirty = true; renderVideoRows(); };
    btn('Monter', ICON.up, () => swap(i - 1), i === 0);
    btn('Descendre', ICON.down, () => swap(i + 1), i === vids.length - 1);
    btn('Retirer', ICON.cross, () => { vids.splice(i, 1); dirty = true; renderVideoRows(); });
    li.append(img, text, tools);
    list.append(li);
  });
}
$('videoAdd').addEventListener('submit', (e) => {
  e.preventDefault();
  fail('videoErr', '');
  const id = youtubeId($('vUrl').value); const title = $('vTitle').value.trim();
  if (!id) { fail('videoErr', 'Ce lien YouTube n’est pas reconnu. Copiez l’adresse de la vidéo depuis YouTube (bouton Partager).'); return; }
  if (!title) { fail('videoErr', 'Donnez le titre du morceau.'); $('vTitle').focus(); return; }
  if (vids.some((v) => v.id === id)) { fail('videoErr', 'Cette vidéo est déjà dans la liste.'); return; }
  vids.unshift({ id, title, by: $('vBy').value.trim(), remote: true });
  e.target.reset();
  dirty = true;
  renderVideoRows();
  notice('Vidéo ajoutée en haut de la liste. Cliquez sur « Publier les vidéos » pour la mettre en ligne.');
});
$('videosSave').addEventListener('click', async () => {
  fail('videosErr', '');
  const ok = await saveSite((s) => { s.videos = vids.map((v) => ({ ...v })); }, 'Vidéos mises à jour', 'videosErr');
  if (ok) { renderVideoRows(); fillMusic(); notice(PUBLISHED, true); }
});

/* ───── Musique : le disque de la page d'accueil ───── */
const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav'];
const AUDIO_MAX_MB = 20;
let pickedAudio = null; // { file, ext, url }
let removeAudio = false;
const audioPath = () => (site.vinyl && typeof site.vinyl.audio === 'string' ? site.vinyl.audio : '');

function fillMusic() {
  const v = site.vinyl || {};
  $('mTitle').value = v.title || '';
  const select = $('mVideo');
  select.textContent = '';
  const wanted = v.video || '';
  const options = vids.map((x) => [x.id, x.by ? `${x.title} (${x.by})` : x.title]);
  if (wanted && !options.some(([id]) => id === wanted)) options.push([wanted, `Vidéo ${wanted}`]);
  options.unshift(['', 'Aucune']);
  options.forEach(([id, label]) => { const o = el('option', '', label); o.value = id; select.append(o); });
  select.value = wanted;
  clearPicked();
  removeAudio = false;
  showCurrentAudio();
}
function showCurrentAudio() {
  const path = removeAudio ? '' : audioPath();
  $('mCurrent').hidden = !path;
  $('mNone').hidden = Boolean(path);
  $('mNone').textContent = removeAudio && audioPath() ? 'Le son sera retiré à la publication.' : 'Aucun son pour l’instant.';
  if (path) {
    $('mCurrentName').textContent = `En ligne : ${path.split('/').pop()}`;
    $('mCurrentPlayer').src = `../${path}`;
  } else {
    $('mCurrentPlayer').removeAttribute('src');
  }
}
function clearPicked() {
  if (pickedAudio) URL.revokeObjectURL(pickedAudio.url);
  pickedAudio = null;
  $('mFile').value = '';
  $('mPicked').hidden = true;
  $('mPickedPlayer').removeAttribute('src');
}
$('mFile').addEventListener('change', (e) => {
  fail('musicErr', '');
  const file = e.target.files[0];
  if (pickedAudio) { URL.revokeObjectURL(pickedAudio.url); pickedAudio = null; }
  $('mPicked').hidden = true;
  if (!file) return;
  const ext = (file.name.match(/\.([a-z0-9]+)$/i) || [0, ''])[1].toLowerCase();
  if (!AUDIO_EXT.includes(ext)) { e.target.value = ''; fail('musicErr', `« ${file.name} » n’est pas un fichier son reconnu. Utilisez un MP3 (ou M4A, OGG, WAV).`); return; }
  if (file.size > AUDIO_MAX_MB * 1024 * 1024) { e.target.value = ''; fail('musicErr', `« ${file.name} » pèse ${Math.round(file.size / 1048576)} Mo. La limite est de ${AUDIO_MAX_MB} Mo : exportez le morceau en MP3.`); return; }
  pickedAudio = { file, ext, url: URL.createObjectURL(file) };
  $('mPickedName').textContent = `À publier : ${file.name} (${(file.size / 1048576).toFixed(1).replace('.', ',')} Mo)`;
  $('mPickedPlayer').src = pickedAudio.url;
  $('mPicked').hidden = false;
  dirty = true;
});
$('mRemove').addEventListener('click', () => { removeAudio = true; dirty = true; showCurrentAudio(); });
$('musicForm').addEventListener('input', () => { dirty = true; });
$('musicForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('musicErr', '');
  const title = $('mTitle').value.trim();
  if (!title) { fail('musicErr', 'Indiquez le titre du morceau.'); $('mTitle').focus(); return; }
  const old = audioPath();
  let audio = removeAudio ? '' : old;
  const files = []; const remove = [];
  if (pickedAudio) {
    audio = `media/audio/${slug(title)}-${rand()}.${pickedAudio.ext}`;
    const blob = pickedAudio.file;
    files.push({ path: audio, base64: () => blobToBase64(blob) });
  }
  if (old && old !== audio && old.startsWith('media/audio/')) remove.push(old);
  const ok = await saveSite((s) => { s.vinyl = { title, audio, video: $('mVideo').value }; }, `Disque de la page d’accueil : ${title}`, 'musicErr', files, remove);
  if (ok) { fillMusic(); notice(PUBLISHED, true); }
});

/* ───── Actualité et réglages ───── */
function fillNews() {
  const n = site.news || {};
  $('newsTitleFr').value = (n.fr && n.fr.title) || ''; $('newsBodyFr').value = (n.fr && n.fr.body) || '';
  $('newsTitleEn').value = (n.en && n.en.title) || ''; $('newsBodyEn').value = (n.en && n.en.body) || '';
}
function fillSettings() {
  $('mail').value = (site.contact && site.contact.email) || '';
  const d = site.display || {};
  $('dNights').value = String(d.nights != null ? d.nights : 5);
  $('dVideos').value = String(d.videos != null ? d.videos : 7);
  if ($('dNights').selectedIndex < 0) $('dNights').value = '5';
  if ($('dVideos').selectedIndex < 0) $('dVideos').value = '7';
  $('pUser').value = user;
}
async function saveSite(change, message, errId, files = [], remove = []) {
  let latest;
  try { latest = await gh.readJSON('data/site.json', {}); } catch (err) { fail(errId, explain(err)); return false; }
  latest = latest && typeof latest === 'object' ? latest : {};
  change(latest);
  try {
    await publish(message, [...files, { path: 'data/site.json', text: `${JSON.stringify(latest, null, 2)}\n` }], remove);
  } catch (err) { fail(errId, explain(err)); return false; }
  site = latest; dirty = false;
  return true;
}
$('newsForm').addEventListener('input', () => { dirty = true; });
$('newsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ok = await saveSite((s) => {
    s.news = {
      fr: { title: $('newsTitleFr').value.trim(), body: $('newsBodyFr').value.trim() },
      en: { title: $('newsTitleEn').value.trim(), body: $('newsBodyEn').value.trim() },
    };
  }, 'Actualité mise à jour', 'newsErr');
  if (ok) notice(PUBLISHED, true);
});
$('displayForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('displayErr', '');
  const nights = Number($('dNights').value); const videos = Number($('dVideos').value);
  const ok = await saveSite((s) => { s.display = { ...(s.display || {}), nights, videos }; }, 'Affichage de la page d’accueil mis à jour', 'displayErr');
  if (ok) { renderVideoRows(); notice(PUBLISHED, true); }
});
$('mailForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('mailErr', '');
  const mail = $('mail').value.trim();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { fail('mailErr', 'Cette adresse e-mail semble incomplète.'); return; }
  const ok = await saveSite((s) => { s.contact = { ...(s.contact || {}), email: mail }; }, 'Adresse de contact mise à jour', 'mailErr');
  if (ok) notice(PUBLISHED, true);
});
$('passForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('passErr', '');
  const u = $('pUser').value.trim(); const p = $('pNew').value;
  if (!u) { fail('passErr', 'Indiquez un identifiant.'); return; }
  const problem = passwordProblem(p, u);
  if (problem) { fail('passErr', problem); return; }
  if (p !== $('pNew2').value) { fail('passErr', 'Les deux mots de passe ne sont pas identiques.'); return; }
  const sealed = await seal(u, p, gh.token);
  try {
    await publish('Espace webmaster : mot de passe changé', [{ path: VAULT_PATH, text: `${JSON.stringify(sealed, null, 2)}\n` }]);
  } catch (err) { fail('passErr', explain(err)); return; }
  vault = sealed; user = u;
  try { localStorage.setItem(LOCAL_VAULT, JSON.stringify(sealed)); } catch (err) { /* stockage indisponible */ }
  remember(gh.token);
  $('pNew').value = ''; $('pNew2').value = '';
  notice('Le mot de passe est changé. Utilisez-le dès la prochaine connexion.');
});

addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ───── Démarrage ───── */
$('repoName').textContent = REPO.name;
(async function start() {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(SESSION) || 'null'); } catch (e) { /* session illisible */ }
  if (saved && saved.token) {
    user = saved.user || '';
    gh = new GitHub(REPO, saved.token);
    await enter();
    return;
  }
  vault = await loadVault();
  if (vault) { show('viewLogin'); $('loginUser').focus(); } else { show('viewSetup'); }
})();
