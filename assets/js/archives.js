// Archives : toutes les soirées (par année, avec recherche), toutes les vidéos, les dates passées.
import { openStory } from './player.js';

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const lang = () => (root.lang === 'en' ? 'en' : 'fr');
const pick = (v) => (v && typeof v === 'object' ? v[lang()] || v.fr || v.en || '' : v || '');
const T = {
  fr: { all: 'Toutes', photo: ['photo', 'photos'], video: ['vidéo', 'vidéos'], night: ['soirée', 'soirées'], undated: 'Sans date', videos: 'Vidéos' },
  en: { all: 'All', photo: ['photo', 'photos'], video: ['video', 'videos'], night: ['night', 'nights'], undated: 'Undated', videos: 'Videos' },
};
const t = (k) => T[lang()][k];
const plural = (n, k) => `${n} ${t(k)[n > 1 ? 1 : 0]}`;
const COUNTRIES_EN = { Allemagne: 'Germany', Espagne: 'Spain', Italie: 'Italy', Belgique: 'Belgium', Suisse: 'Switzerland',
  'Royaume-Uni': 'United Kingdom', 'Pays-Bas': 'Netherlands', Autriche: 'Austria', Pologne: 'Poland', Suède: 'Sweden' };
const country = (c) => (lang() === 'en' && COUNTRIES_EN[c]) || c;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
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
const day = (iso) => new Date(`${iso}T12:00:00`);
const fmt = (opts) => new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'fr-FR', opts);
const plain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

let data = { events: [], site: {}, shows: [] };
let year = '';
let query = '';

const yearOf = (ev) => (/^\d{4}/.test(ev.date || '') ? ev.date.slice(0, 4) : '');
function meta(ev) {
  const imgs = ev.media.filter((m) => m.type === 'image').length;
  const vids = ev.media.length - imgs;
  const when = ev.dateLabel || (ev.date ? fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(day(ev.date)) : '');
  const parts = [ev.place, when];
  if (imgs) parts.push(plural(imgs, 'photo'));
  if (vids) parts.push(plural(vids, 'video'));
  return parts.filter(Boolean).join(' · ');
}
const toItem = (m) => ({ type: m.type, src: m.src, id: m.id, poster: m.poster, alt: pick(m.alt) });

function card(ev) {
  const li = el('li');
  const b = el('button', 'a-card');
  b.type = 'button';
  const images = ev.media.filter((m) => m.type === 'image');
  const c = images[ev.cover || 0] || images[0];
  const src = c ? (c.thumb || c.src) : (ev.media.find((m) => m.poster) || {}).poster || '';
  const frame = el('span', 'a-card-img');
  const img = el('img');
  img.src = src; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
  frame.append(img);
  b.append(frame, el('span', 'a-card-title', ev.title), el('span', 'a-card-meta', meta(ev)));
  b.addEventListener('click', () => openStory({
    title: ev.title,
    meta: [ev.place, ev.dateLabel || (ev.date ? fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(day(ev.date)) : '')].filter(Boolean).join(' · '),
    text: pick(ev.text), media: ev.media.map(toItem), autoplay: true,
  }));
  li.append(b);
  return li;
}

function renderYears(events) {
  const box = $('years');
  box.textContent = '';
  const years = [...new Set(events.map(yearOf).filter(Boolean))].sort().reverse();
  if (year && !years.includes(year)) year = '';
  box.hidden = years.length < 2;
  const chip = (value, label) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(year === value));
    b.addEventListener('click', () => { year = value; render(); });
    box.append(b);
  };
  chip('', t('all'));
  years.forEach((y) => chip(y, y));
}

function renderNights(events) {
  const host = $('nightsByYear');
  host.textContent = '';
  const q = plain(query);
  const shown = events.filter((ev) => (!year || yearOf(ev) === year)
    && (!q || plain(`${ev.title} ${ev.place} ${pick(ev.text)}`).includes(q)));
  $('nightsCount').textContent = shown.length === events.length ? plural(events.length, 'night') : `${shown.length} / ${events.length}`;
  $('nightsEmpty').hidden = shown.length > 0 || events.length === 0;
  const groups = new Map();
  shown.forEach((ev) => { const y = yearOf(ev) || t('undated'); if (!groups.has(y)) groups.set(y, []); groups.get(y).push(ev); });
  groups.forEach((list, y) => {
    const block = el('div', 'a-year');
    const head = el('h3', 'a-year-name', y);
    const grid = el('ul', 'a-grid');
    list.forEach((ev) => grid.append(card(ev)));
    block.append(head, grid);
    host.append(block);
  });
}

function renderVideos(site) {
  const grid = $('videoGrid');
  grid.textContent = '';
  const videos = (site.videos || []).filter((v) => v && v.id);
  $('videos').hidden = videos.length === 0;
  $('videosCount').textContent = plural(videos.length, 'video');
  const items = videos.map((v) => ({ type: 'youtube', id: v.id, alt: v.title }));
  videos.forEach((v, i) => {
    const li = el('li');
    const b = el('button', 'a-video');
    b.type = 'button';
    const frame = el('span', 'a-video-img');
    const img = el('img');
    img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    img.src = v.remote ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : `media/videos/${v.id}.jpg`;
    img.onerror = () => { img.onerror = null; img.src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`; };
    const disc = el('span', 'play-disc');
    disc.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M4.5 2.5v11l9-5.5z"/></svg>';
    frame.append(img, disc);
    b.append(frame, el('span', 'a-card-title', v.title));
    if (v.by) b.append(el('span', 'a-card-meta', v.by));
    b.addEventListener('click', () => openStory({ title: 'Around Midnight', meta: t('videos'), media: items, autoplay: false, start: i }));
    li.append(b);
    grid.append(li);
  });
}

function renderDates(shows) {
  const list = $('pastShows');
  list.textContent = '';
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const past = shows.filter((s) => s && s.date && day(s.end || s.date).getTime() < now.getTime() - 43200000)
    .sort((a, b) => b.date.localeCompare(a.date));
  $('datesEmpty').hidden = past.length > 0;
  let y = null;
  past.forEach((s) => {
    const sy = s.date.slice(0, 4);
    if (sy !== y) { y = sy; list.append(el('li', 'year', sy)); }
    const li = el('li', 'show');
    const a = day(s.date); const b = s.end && s.end !== s.date ? day(s.end) : null;
    const when = el('div', 'show-when');
    const month = el('time', 'show-month', fmt({ month: 'long' }).format(a));
    month.dateTime = s.date;
    when.append(el('span', 'show-day', b ? `${a.getDate()}–${b.getDate()}` : String(a.getDate())), month);
    const body = el('div');
    body.append(el('h3', 'show-name', s.name), el('p', 'show-place', [s.city, s.area, country(s.country)].filter(Boolean).join(' · ')));
    li.append(when, body);
    list.append(li);
  });
}

function render() {
  const events = [...data.events].filter((e) => e && Array.isArray(e.media) && e.media.length)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  renderYears(events);
  renderNights(events);
  renderVideos(data.site);
  renderDates(data.shows);
}

document.querySelectorAll('[data-set-lang]').forEach((b) => {
  b.setAttribute('aria-pressed', String(b.dataset.setLang === lang()));
  b.addEventListener('click', () => {
    root.lang = b.dataset.setLang;
    try { localStorage.setItem('am-lang', root.lang); } catch (e) { /* stockage indisponible */ }
    document.querySelectorAll('[data-set-lang]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.setLang === root.lang)));
    render();
  });
});
let typing = 0;
$('q').addEventListener('input', (e) => {
  clearTimeout(typing);
  typing = setTimeout(() => { query = e.target.value; renderNights([...data.events].filter((x) => x && Array.isArray(x.media) && x.media.length)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))); }, 120);
});

const [events, site, shows] = await Promise.all([
  load('data/events.json', []), load('data/site.json', {}), load('data/shows.json', []),
]);
data = { events: Array.isArray(events) ? events : [], site: site || {}, shows: Array.isArray(shows) ? shows : [] };
render();
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
