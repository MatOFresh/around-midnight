// Around Midnight — « Minuit sonne ».
// Le cadran de la couverture donne l'heure et décompte jusqu'à minuit, le soir de la prochaine date.
// Maintenu, il avance le temps : à minuit, la salle rouge s'ouvre depuis le cadran.
// Autonome : retirer sa balise <script> dans index.html suffit à le désactiver.

// Boucle vidéo de la salle, générée à part. Vide = lumières dessinées en CSS.
const LOOP = '';         // exemple : 'media/loops/minuit.mp4'
const LOOP_POSTER = '';  // exemple : 'media/loops/minuit.jpg'

const HOLD_MS = 2600;    // durée de l'appui pour atteindre minuit
const BACK_MS = 900;     // retour à l'heure

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const cover = $('accueil'); const dial = $('dial'); const room = $('room'); const line = $('minuit');
const lead = $('minuitLead'); const count = $('minuitCount'); const hint = $('minuitHint');
const hands = { h: $('dialH'), m: $('dialM'), s: $('dialS') };

const lang = () => (root.lang === 'en' ? 'en' : 'fr');
const T = {
  fr: { lead: 'Minuit dans', hint: 'Maintenez le cadran', at: 'Minuit.', back: 'Touchez le cadran pour revenir', day: 'j' },
  en: { lead: 'Midnight in', hint: 'Hold the dial', at: 'Midnight.', back: 'Tap the dial to come back', day: 'd' },
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ───── Minuit, le soir de la date (heure de Paris, quel que soit le fuseau du visiteur) ───── */
function parisOffset(ms) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms));
    const p = Object.fromEntries(parts.map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  } catch (e) { return 3600000; }
}
let cache = { iso: null, at: null };
function midnight() {
  const iso = ($('next') && !$('next').hidden && $('next').dataset.date) || '';
  if (cache.iso === iso) return cache.at;
  const [y, m, d] = iso.split('-').map(Number);
  let at = null;
  if (y && m && d) { const guess = Date.UTC(y, m - 1, d + 1); at = guess - parisOffset(guess); }
  cache = { iso, at };
  return at;
}

function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n) => String(n).padStart(2, '0');
  const d = Math.floor(s / 86400);
  const nb = ' ';
  return `${d ? `${d}${nb}${T[lang()].day} ` : ''}${two(Math.floor(s / 3600) % 24)}${nb}h ${two(Math.floor(s / 60) % 60)}${nb}min ${two(s % 60)}${nb}s`;
}

/* ───── Cadran ───── */
const SVG = 'http://www.w3.org/2000/svg';
const ticks = [];
for (let k = 1; k <= 12; k += 1) {
  const t = document.createElementNS(SVG, 'line');
  const a = (k * 30 - 90) * Math.PI / 180;
  const r0 = k % 3 === 0 ? 31.5 : 34.5;
  t.setAttribute('x1', (50 + r0 * Math.cos(a)).toFixed(2)); t.setAttribute('y1', (50 + r0 * Math.sin(a)).toFixed(2));
  t.setAttribute('x2', (50 + 38 * Math.cos(a)).toFixed(2)); t.setAttribute('y2', (50 + 38 * Math.sin(a)).toFixed(2));
  $('dialTicks').append(t);
  ticks.push(t);
}
function liveAngles() {
  const n = new Date();
  const s = n.getSeconds(); const m = n.getMinutes() + s / 60; const h = (n.getHours() % 12) + m / 60;
  return { h: h * 30, m: m * 6, s: s * 6 };
}
const turn = (node, deg) => node.setAttribute('transform', `rotate(${deg.toFixed(2)} 50 50)`);

/* ───── État ───── */
let p = 0;            // 0 = maintenant, 1 = minuit
let target = 0;
let locked = false;   // minuit atteint, la salle reste ouverte
let held = false;
let raf = 0; let last = 0; let pressedAt = 0;
let base = null;      // position des aiguilles au début du geste
let video = null;

function measure() {
  const c = cover.getBoundingClientRect(); const d = dial.getBoundingClientRect();
  const x = d.left + d.width / 2 - c.left; const y = d.top + d.height / 2 - c.top;
  cover.style.setProperty('--mx', `${x.toFixed(1)}px`);
  cover.style.setProperty('--my', `${y.toFixed(1)}px`);
  cover.style.setProperty('--mR', `${Math.ceil(Math.hypot(Math.max(x, c.width - x), Math.max(y, c.height - y)) + 2)}px`);
}

function paint() {
  const e = p * p; // le temps s'emballe à l'approche de minuit
  const at = midnight();
  const left = at == null ? 0 : at - Date.now();
  const open = at != null && left > 0;
  dial.disabled = !open && p === 0;
  line.hidden = !open && p === 0;
  cover.style.setProperty('--p', e.toFixed(4));

  const a = base || liveAngles();
  turn(hands.h, a.h + (720 - a.h) * e);
  turn(hands.m, a.m + (1440 - a.m) * e);
  turn(hands.s, a.s);
  ticks.forEach((t, i) => t.classList.toggle('on', e * 12 >= i + 1 - 0.001));

  const t = T[lang()];
  if (locked) { lead.textContent = t.at; count.textContent = ''; hint.textContent = t.back; }
  else { lead.textContent = t.lead; count.textContent = countdown(left * (1 - e)); hint.textContent = t.hint; }
}

function strike() {
  locked = true; target = 1;
  cover.classList.add('is-midnight');
  dial.setAttribute('aria-pressed', 'true');
  if (video) video.play().catch(() => {});
}
function rest() {
  cover.classList.remove('is-winding');
  base = null;
  if (video) video.pause();
  paint();
}
function frame(now) {
  const dt = Math.min(160, now - last); last = now;
  p = target > p ? Math.min(1, p + dt / HOLD_MS) : Math.max(0, p - dt / BACK_MS);
  if (p === 1 && !locked) strike();
  paint();
  raf = p === target ? 0 : requestAnimationFrame(frame);
  if (!raf && p === 0) rest();
}
function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

function press() {
  if (dial.disabled) return;
  pressedAt = performance.now();
  if (locked) { // retour à l'heure
    locked = false; target = 0;
    cover.classList.remove('is-midnight');
    dial.setAttribute('aria-pressed', 'false');
    if (calm.matches) { p = 0; rest(); } else run();
    return;
  }
  measure();
  if (p === 0) base = liveAngles();
  cover.classList.add('is-winding');
  target = 1;
  if (calm.matches) { p = 1; strike(); paint(); } else run();
}
function release() {
  if (locked || target === 0) return;
  target = 0;
  if (performance.now() - pressedAt < 350) { // simple tape : on rappelle qu'il faut maintenir
    line.classList.add('is-nudged');
    setTimeout(() => line.classList.remove('is-nudged'), 1600);
  }
  run();
}

dial.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  held = true;
  try { dial.setPointerCapture(e.pointerId); } catch (err) { /* capture indisponible */ }
  press();
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => dial.addEventListener(type, () => { if (held) { held = false; release(); } }));
dial.addEventListener('keydown', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  if (!e.repeat) { held = true; press(); }
});
dial.addEventListener('keyup', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  if (held) { held = false; release(); }
});
dial.addEventListener('blur', () => { if (held) { held = false; release(); } });
// Activation sans appui maintenu (lecteur d'écran, commande vocale) : l'horloge va seule jusqu'à minuit.
dial.addEventListener('click', (e) => { if (e.detail === 0 && !held) press(); });
dial.addEventListener('contextmenu', (e) => e.preventDefault());

addEventListener('resize', () => { if (p > 0) measure(); });
new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['lang'] });
new MutationObserver(() => { if (!raf) paint(); }).observe($('next'), { attributes: true, attributeFilter: ['data-date', 'hidden'] });

if (LOOP) {
  video = document.createElement('video');
  video.className = 'room-loop';
  video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'none';
  if (LOOP_POSTER) video.poster = LOOP_POSTER;
  video.src = LOOP;
  room.append(video);
}

(function tick() {
  if (!raf && !locked) paint();
  setTimeout(tick, 1000 - (Date.now() % 1000) + 8);
})();
