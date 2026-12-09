// Around Midnight — page publique. Le contenu modifiable vit dans data/*.json.
import { openStory } from './player.js';

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const lang = () => (root.lang === 'en' ? 'en' : 'fr');
const pick = (v) => (v && typeof v === 'object' ? v[lang()] || v.fr || v.en || '' : v || '');

const T = {
  fr: { site: 'Site du festival', next: 'Prochaine date', open: 'Ouvrir', photo: ['photo', 'photos'], video: ['vidéo', 'vidéos'],
        play: 'Lire la vidéo', allVideos: 'Toutes les vidéos', empty: 'Les premières soirées arrivent bientôt.', allPhotos: 'Photos', see: 'Voir la photo' },
  en: { site: 'Festival website', next: 'Next date', open: 'Open', photo: ['photo', 'photos'], video: ['video', 'videos'],
        play: 'Play video', allVideos: 'All videos', empty: 'The first nights are coming soon.', allPhotos: 'Photos', see: 'View photo' },
};
const t = (k) => T[lang()][k];

const COUNTRIES_EN = { Allemagne: 'Germany', Espagne: 'Spain', Italie: 'Italy', Belgique: 'Belgium', Suisse: 'Switzerland',
  'Royaume-Uni': 'United Kingdom', 'Pays-Bas': 'Netherlands', Autriche: 'Austria', Pologne: 'Poland', Suède: 'Sweden' };
const country = (c) => (lang() === 'en' && COUNTRIES_EN[c]) || c;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
const SVG = 'http://www.w3.org/2000/svg';
function svg(viewBox, d, cls) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', viewBox); s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}

async function load(path, fallback) {
  try {
    const r = await fetch(path, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    console.warn('Contenu indisponible :', path, e);
    return fallback;
  }
}

/* ───── Dates ───── */
const day = (iso) => new Date(`${iso}T12:00:00`);
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const fmt = (opts) => new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'fr-FR', opts);

function longDate(s) {
  const a = day(s.date);
  if (!s.end || s.end === s.date) return fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(a);
  const b = day(s.end);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(b)}`;
  return `${fmt({ day: 'numeric', month: 'long' }).format(a)} – ${fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(b)}`;
}
function place(s) {
  return [s.city, s.area, country(s.country)].filter(Boolean).join(' · ');
}

function showRow(s, isNext) {
  const li = el('li', `show${isNext ? ' is-next' : ''}`);
  const a = day(s.date);
  const b = s.end && s.end !== s.date ? day(s.end) : null;
  const when = el('div', 'show-when');
  const d = el('span', 'show-day', b ? `${a.getDate()}–${b.getDate()}` : String(a.getDate()));
  if (isNext) d.append(svg('0 0 120 80', 'M16 42C12 18 40 7 64 8c26 1 46 14 44 36-2 20-24 29-50 28C34 71 10 62 8 42 6 26 20 14 40 10', 'pencil'));
  d.querySelector('path')?.setAttribute('pathLength', '1');
  const month = b && a.getMonth() !== b.getMonth()
    ? `${fmt({ month: 'short' }).format(a)} – ${fmt({ month: 'short' }).format(b)}`
    : fmt({ month: 'long' }).format(a);
  const time = el('time', 'show-month', month);
  time.dateTime = s.date;
  when.append(d, time);

  const body = el('div', 'show-body');
  const name = el('h3', 'show-name', s.name);
  if (isNext) name.append(el('span', 'show-flag', t('next')));
  body.append(name, el('p', 'show-place', place(s)));
  li.append(when, body);

  if (s.url) {
    const link = el('a', 'show-link');
    link.href = s.url; link.target = '_blank'; link.rel = 'noopener';
    link.append(el('span', '', t('site')), svg('0 0 12 12', 'M2.5 9.5l7-7M4 2.5h5.5V8'));
    li.append(link);
  }
  return li;
}

function renderShows(shows) {
  const list = $('shows'); const past = $('showsPast');
  list.textContent = ''; past.textContent = '';
  const now = today();
  const sorted = [...shows].filter((s) => s && s.date).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = sorted.filter((s) => day(s.end || s.date).getTime() >= now - 43200000);
  const gone = sorted.filter((s) => !upcoming.includes(s)).reverse();

  let year = null;
  upcoming.forEach((s, i) => {
    const y = s.date.slice(0, 4);
    if (y !== year) { year = y; list.append(el('li', 'year', y)); }
    list.append(showRow(s, i === 0));
  });
  gone.forEach((s) => {
    const row = showRow(s, false);
    row.querySelector('.show-month').textContent = fmt({ month: 'short', year: 'numeric' }).format(day(s.date));
    past.append(row);
  });
  $('pastWrap').hidden = gone.length === 0;

  const next = upcoming[0];
  const box = $('next');
  box.hidden = !next;
  box.dataset.date = next ? next.date : ''; // lu par minuit.js pour le décompte
  if (next) {
    $('nextDate').textContent = longDate(next);
    $('nextPlace').textContent = `${next.name} · ${next.city}${next.area ? ` (${next.area})` : ''}`;
    if (next.url) { box.href = next.url; box.target = '_blank'; box.rel = 'noopener'; }
    else { box.href = '#dates'; box.removeAttribute('target'); box.removeAttribute('rel'); }
  }
  seen.observe(list.querySelector('.is-next') || list);
}

/* ───── Actualité ───── */
function renderNews(site) {
  const n = site.news && (site.news[lang()] || site.news.fr);
  if (!n) return;
  const title = $('newsTitle');
  title.textContent = '';
  String(n.title || '').split(' ').forEach((w, i) => { // un mot à trait d'union ne se coupe pas en fin de ligne
    if (i) title.append(' ');
    title.append(w.includes('-') ? el('span', 'nb', w) : w);
  });
  const body = $('newsBody');
  body.textContent = '';
  String(n.body || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).forEach((p) => body.append(el('p', '', p)));
  $('actu').hidden = !n.title && !n.body;
}

/* ───── Vidéos ───── */
let videos = [];
let current = 0;
function poster(v) { return v.remote ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : `media/videos/${v.id}.jpg`; }
// Nombre d'éléments récents montrés sur l'accueil (réglable dans l'espace webmaster). 0 = tout montrer.
function limit(site, key, fallback) {
  const n = Number(site.display && site.display[key]);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}
const latest = (list, n) => (n > 0 ? list.slice(0, n) : list);
function selectVideo(i, play) {
  current = i;
  const v = videos[i];
  if (!v) return;
  const screen = $('screen');
  screen.querySelector('iframe')?.remove();
  const btn = $('screenPlay');
  [...$('setlist').querySelectorAll('button')].forEach((b, n) => b.setAttribute('aria-current', String(n === i)));
  if (play) {
    btn.hidden = true;
    const f = el('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?autoplay=1&rel=0&playsinline=1`;
    f.title = v.title;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    screen.append(f);
  } else {
    btn.hidden = false;
    const img = $('screenPoster');
    img.src = poster(v);
    img.onerror = () => { img.onerror = null; img.src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`; };
    $('screenLabel').textContent = `${t('play')} : ${v.title}`;
  }
}
function renderVideos(site) {
  const allVideos = (site.videos || []).filter((v) => v && v.id);
  videos = latest(allVideos, limit(site, 'videos', 7));
  $('videosMore').hidden = allVideos.length <= videos.length;
  const list = $('setlist');
  list.textContent = '';
  videos.forEach((v, i) => {
    const li = el('li');
    const b = el('button');
    b.type = 'button';
    const txt = el('span');
    txt.append(el('span', 'song', v.title));
    if (v.by) txt.append(el('span', 'by', v.by));
    b.append(txt);
    b.addEventListener('click', () => {
      selectVideo(i, true);
      if (matchMedia('(max-width: 62rem)').matches) $('screen').scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    li.append(b);
    list.append(li);
  });
  $('videos').hidden = videos.length === 0;
  if (videos.length) selectVideo(Math.min(current, videos.length - 1), false);
}
$('screenPlay').addEventListener('click', () => selectVideo(current, true));

/* ───── Soirées ───── */
const canHover = matchMedia('(hover: hover)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cyclers = new Map();
const inView = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    const c = cyclers.get(e.target);
    if (!c) return;
    if (e.isIntersecting && e.intersectionRatio > 0.6) c.start(2800); else c.stop();
  });
}, { threshold: [0, 0.6, 1] });

function cycler(cover, sources) {
  let timer = 0; let n = 0;
  const [a, b] = cover.querySelectorAll('img');
  let top = a; let under = b;
  function step() {
    n = (n + 1) % sources.length;
    const img = new Image();
    img.onload = () => {
      under.src = sources[n];
      under.classList.remove('is-under'); top.classList.add('is-under');
      [top, under] = [under, top];
    };
    img.src = sources[n];
  }
  return {
    start(ms) { if (calm || sources.length < 2 || timer) return; timer = setInterval(step, ms); },
    stop() { clearInterval(timer); timer = 0; },
  };
}

function eventMeta(ev) {
  const imgs = ev.media.filter((m) => m.type === 'image').length;
  const vids = ev.media.length - imgs;
  const when = ev.dateLabel || (ev.date ? fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(day(ev.date)) : '');
  const parts = [ev.place, when];
  if (imgs) parts.push(`${imgs} ${t('photo')[imgs > 1 ? 1 : 0]}`);
  if (vids) parts.push(`${vids} ${t('video')[vids > 1 ? 1 : 0]}`);
  return parts.filter(Boolean).join(' · ');
}
const toItem = (m) => ({ type: m.type, src: m.src, id: m.id, poster: m.poster, alt: pick(m.alt) });

let shownNights = [];
function renderNights(events) {
  shownNights = [];
  const list = $('nights');
  cyclers.forEach((c, node) => { c.stop(); inView.unobserve(node); });
  cyclers.clear();
  list.textContent = '';
  const sorted = [...events].filter((e) => e && Array.isArray(e.media) && e.media.length)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  if (!sorted.length) { list.append(el('li', 'nights-empty', t('empty'))); return; }
  shownNights = latest(sorted, limit(data.site, 'nights', 5));
  const cols = [el('li', 'night-col'), el('li', 'night-col')];
  cols.forEach((c) => c.setAttribute('role', 'presentation'));
  list.append(...cols);

  shownNights.forEach((ev, index) => {
    const li = el('div', 'night-item');
    li.style.order = index;
    const btn = el('button', 'night');
    btn.type = 'button';
    const cover = el('span', 'night-cover');
    const images = ev.media.filter((m) => m.type === 'image');
    const coverItem = images[ev.cover || 0] || images[0];
    const first = coverItem ? coverItem.src : (ev.media.find((m) => m.poster) || {}).poster || '';
    // Format de la couverture : celui de la photo, borné pour qu'un portrait ne prenne pas tout l'écran.
    if (coverItem && coverItem.w && coverItem.h) cover.style.setProperty('--ar', String(Math.min(1.8, Math.max(0.85, coverItem.w / coverItem.h))));
    const a = el('img'); a.src = first; a.alt = ''; a.loading = 'lazy';
    const b = el('img', 'is-under'); b.alt = '';
    const open = el('span', 'night-open');
    open.append(svg('0 0 16 16', 'M4.5 2.5v11l9-5.5z'), el('span', '', t('open')));
    open.firstChild.setAttribute('width', '12'); open.firstChild.setAttribute('height', '12');
    cover.append(a, b, open);
    btn.append(cover, el('span', 'night-title', ev.title), el('span', 'night-meta', eventMeta(ev)));
    btn.addEventListener('click', () => openStory({
      title: ev.title, meta: [ev.place, ev.dateLabel || (ev.date ? longDate({ date: ev.date }) : '')].filter(Boolean).join(' · '),
      text: pick(ev.text), media: ev.media.map(toItem), autoplay: true,
    }));

    const sources = [first, ...images.map((m) => m.src).filter((s) => s !== first)].slice(0, 6);
    const c = cycler(cover, sources);
    if (canHover) {
      btn.addEventListener('pointerenter', () => c.start(1300));
      btn.addEventListener('pointerleave', () => c.stop());
      btn.addEventListener('focus', () => c.start(1300));
      btn.addEventListener('blur', () => c.stop());
    } else {
      cyclers.set(btn, c);
      inView.observe(btn);
    }
    li.append(btn);
    cols[index % 2].append(li);
  });
}

/* ───── Photos ───── */
function renderWall(site, events) {
  const wall = $('wall');
  wall.textContent = '';
  const all = [...(site.gallery || []).map((g) => ({ type: 'image', ...g }))];
  // Le mur ne montre que les soirées affichées sur l'accueil : le reste vit dans les archives.
  shownNights.forEach((ev) => (ev.media || []).forEach((m) => { if (m.type === 'image') all.push(m); }));
  const total = all.length;
  all.splice(36);
  const hasMore = total > all.length || events.filter((e) => e && Array.isArray(e.media) && e.media.length).length > shownNights.length;
  $('wallMore').hidden = !hasMore;
  const items = all.map(toItem);
  all.forEach((m, i) => {
    const li = el('li');
    const b = el('button');
    b.type = 'button';
    const img = el('img');
    img.src = m.thumb || m.src; img.loading = 'lazy'; img.alt = pick(m.alt);
    if (m.w && m.h) { img.width = m.w; img.height = m.h; }
    b.setAttribute('aria-label', `${t('see')} : ${pick(m.alt) || i + 1}`);
    b.append(img);
    b.addEventListener('click', () => openStory({ title: 'Around Midnight', meta: t('allPhotos'), media: items, autoplay: false, start: i }));
    li.append(b);
    wall.append(li);
  });
  $('photos').hidden = all.length === 0;
}

/* ───── Contact ───── */
function renderContact(site) {
  const mail = site.contact && site.contact.email;
  const way = $('wayMail');
  way.hidden = !mail;
  if (mail) { way.href = `mailto:${mail}`; $('wayMailSub').textContent = mail; }
}

/* ───── Barre, menu, langue ───── */
const seen = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-seen'); seen.unobserve(e.target); } });
}, { rootMargin: '0px 0px -6% 0px' });
document.querySelectorAll('.players').forEach((n) => seen.observe(n));

const bar = $('bar');
const onScroll = () => {
  const top = scrollY < 40;
  bar.classList.toggle('is-stuck', !top);
  bar.classList.toggle('is-top', top);
};
addEventListener('scroll', onScroll, { passive: true });
onScroll();

const menu = $('menu'); const menuBtn = $('menuBtn');
function setMenu(open) {
  menu.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('menu-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
}
menuBtn.addEventListener('click', () => setMenu(menu.hidden));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
matchMedia('(min-width: 62.01rem)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

const spy = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    document.querySelectorAll('.bar-nav a').forEach((a) => a.setAttribute('aria-current', String(a.hash === `#${e.target.id}`)));
  });
}, { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('main > section[id]').forEach((s) => spy.observe(s));

let data = { shows: [], site: {}, events: [] };
function render() {
  renderShows(data.shows);
  renderNews(data.site);
  renderVideos(data.site);
  renderNights(data.events);
  renderWall(data.site, data.events);
  renderContact(data.site);
}
function setLang(l) {
  root.lang = l;
  try { localStorage.setItem('am-lang', l); } catch (e) { /* stockage indisponible */ }
  document.querySelectorAll('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === l)));
  render();
}
document.querySelectorAll('[data-set-lang]').forEach((b) => {
  b.setAttribute('aria-pressed', String(b.dataset.setLang === lang()));
  b.addEventListener('click', () => setLang(b.dataset.setLang));
});

const [shows, site, events] = await Promise.all([
  load('data/shows.json', []), load('data/site.json', {}), load('data/events.json', []),
]);
data = { shows: Array.isArray(shows) ? shows : [], site: site || {}, events: Array.isArray(events) ? events : [] };
render();
