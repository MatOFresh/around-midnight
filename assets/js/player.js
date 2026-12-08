// Lecteur plein écran : une soirée défile toute seule (photos, vidéos), ou une galerie se feuillette.

const $ = (id) => document.getElementById(id);
const dlg = $('story');
const bars = $('storyBars');
const stage = $('storyStage');
const intro = $('storyIntro');
const count = $('storyCount');

const PHOTO_SECONDS = 5;
const WORDS = {
  fr: { pause: 'Mettre en pause', play: 'Reprendre', close: 'Fermer', prev: 'Précédent', next: 'Suivant', item: 'Média' },
  en: { pause: 'Pause', play: 'Resume', close: 'Close', prev: 'Previous', next: 'Next', item: 'Item' },
};
const words = () => WORDS[document.documentElement.lang === 'en' ? 'en' : 'fr'];

let items = [];
let slides = [];
let at = 0;
let auto = true;
let paused = false;
let hasIntro = false;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function build(i) {
  if (slides[i] || !items[i]) return slides[i];
  const it = items[i];
  const s = el('div', 'slide');
  if (it.type === 'video') {
    const v = el('video');
    v.src = it.src; v.playsInline = true; v.controls = true; v.preload = 'metadata';
    if (it.poster) v.poster = it.poster;
    v.addEventListener('loadedmetadata', () => { if (i === at && isFinite(v.duration)) setDuration(v.duration); });
    v.addEventListener('ended', () => { if (i === at && auto) next(true); });
    v.addEventListener('pause', () => { if (i === at && !v.ended && !paused) setPaused(true, true); });
    v.addEventListener('play', () => { if (i === at && paused) setPaused(false, true); });
    s.append(v);
  } else if (it.type === 'youtube') {
    s.dataset.yt = it.id; // l'iframe n'est créée qu'à l'affichage, pour ne pas lancer le son en avance
  } else {
    const img = el('img');
    img.alt = it.alt || ''; img.decoding = 'async'; img.draggable = false; img.src = it.src;
    s.append(img);
  }
  stage.append(s);
  slides[i] = s;
  return s;
}

function setDuration(seconds) {
  dlg.style.setProperty('--dur', `${Math.max(1, seconds)}s`);
}

function stopMedia(i) {
  const s = slides[i];
  if (!s) return;
  const v = s.querySelector('video');
  if (v) { v.pause(); try { v.currentTime = 0; } catch (e) { /* pas encore chargée */ } }
  const f = s.querySelector('iframe');
  if (f) f.remove();
}

function go(i) {
  if (i < 0 || i >= items.length) return;
  stopMedia(at);
  slides[at]?.classList.remove('is-on');
  at = i;
  const it = items[at];
  const s = build(at);
  build(at + 1);
  setDuration(PHOTO_SECONDS);

  [...bars.children].forEach((b, n) => {
    b.classList.toggle('is-done', n < at);
    b.classList.remove('is-on', 'is-hold', 'is-wait');
    b.setAttribute('aria-current', n === at ? 'true' : 'false');
  });
  void bars.offsetWidth; // relance l'animation de la barre
  const bar = bars.children[at];
  if (bar) {
    bar.classList.add('is-on');
    if (it.type === 'youtube' || !auto) bar.classList.add('is-hold');
  }

  if (it.type === 'youtube' && !s.querySelector('iframe')) {
    const f = el('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(it.id)}?autoplay=1&rel=0&playsinline=1`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.title = it.alt || 'YouTube';
    s.append(f);
  }
  s.classList.add('is-on');
  const pic = s.querySelector('img');
  if (pic && !pic.complete && bar) { // le décompte ne part qu'une fois la photo affichée
    bar.classList.add('is-wait');
    const ready = () => bar.classList.remove('is-wait');
    pic.addEventListener('load', ready, { once: true });
    pic.addEventListener('error', ready, { once: true });
  }
  const v = s.querySelector('video');
  if (v) {
    if (isFinite(v.duration)) setDuration(v.duration);
    if (!paused) v.play().catch(() => setPaused(true, true));
  }
  intro.classList.toggle('is-on', hasIntro && at === 0);
  count.textContent = `${at + 1} / ${items.length}`;
}

function next(fromTimer) {
  if (at < items.length - 1) go(at + 1);
  else if (fromTimer) setPaused(true);
}
function prev() { if (at > 0) go(at - 1); else go(0); }

function setPaused(p, fromMedia) {
  paused = p;
  dlg.classList.toggle('is-paused', p);
  $('storyPause').setAttribute('aria-pressed', String(p));
  $('storyPauseLabel').textContent = p ? words().play : words().pause;
  if (fromMedia) return;
  const v = slides[at]?.querySelector('video');
  if (v) { if (p) v.pause(); else v.play().catch(() => {}); }
}

export function openStory({ title = '', meta = '', text = '', media = [], autoplay = true, start = 0 }) {
  items = media;
  if (!items.length) return;
  slides = []; at = 0;
  auto = autoplay && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  stage.textContent = ''; bars.textContent = ''; intro.textContent = '';
  dlg.classList.toggle('no-auto', !auto);

  $('storyTitle').textContent = title;
  $('storyMeta').textContent = meta;
  const w = words();
  $('storyCloseLabel').textContent = w.close;
  $('storyPrevLabel').textContent = w.prev;
  $('storyNextLabel').textContent = w.next;

  bars.hidden = items.length > 36;
  items.forEach((_, i) => {
    const b = el('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${w.item} ${i + 1}`);
    b.append(el('i'));
    b.addEventListener('click', () => go(i));
    bars.append(b);
  });

  hasIntro = Boolean(text) && autoplay && start === 0;
  if (hasIntro) {
    intro.append(el('h3', '', title), el('p', 'meta', meta), el('p', '', text));
  }
  if (!dlg.open) dlg.showModal();
  setPaused(false);
  go(Math.min(Math.max(start, 0), items.length - 1));
}

function close() { if (dlg.open) dlg.close(); }

bars.addEventListener('animationend', (e) => {
  if (e.animationName !== 'bar' || !auto || paused) return;
  const it = items[at];
  if (it && it.type === 'image') next(true);
});
dlg.addEventListener('close', () => { stopMedia(at); stage.textContent = ''; slides = []; items = []; });
$('storyClose').addEventListener('click', close);
$('storyPause').addEventListener('click', () => setPaused(!paused));
$('storyPrev').addEventListener('click', prev);
$('storyNext').addEventListener('click', () => next(false));

dlg.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') { e.preventDefault(); next(false); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  else if (e.key === ' ' && !e.target.closest('button, video')) { e.preventDefault(); setPaused(!paused); }
});

// Toucher : glisser pour changer, appui long pour suspendre, tape à gauche ou à droite pour naviguer.
let down = null;
let holdTimer = 0;
let held = false;
stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('video, iframe')) return;
  down = { x: e.clientX, y: e.clientY };
  held = false;
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => { if (down && !paused) { held = true; setPaused(true); } }, 280);
});
stage.addEventListener('pointerup', (e) => {
  clearTimeout(holdTimer);
  if (!down) return;
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  down = null;
  if (held) { held = false; setPaused(false); return; }
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) next(false); else prev(); return; }
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
    if (e.clientX < stage.clientWidth * 0.3) prev(); else next(false);
  }
});
stage.addEventListener('pointercancel', () => { clearTimeout(holdTimer); down = null; if (held) { held = false; setPaused(false); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && dlg.open && !paused) setPaused(true); });
