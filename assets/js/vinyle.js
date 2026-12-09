// Around Midnight — le disque de la couverture.
// La photo du trio devient une pochette de 33 tours à l'ancienne (bandeau, titre, usure), avec un vinyle
// à moitié sorti. Le bouton posé sur la pochette lance le morceau ; pendant l'écoute, le disque sort
// davantage et tourne.
// Autonome : la pochette est habillée et le disque inséré ici. Retirer la balise <script> et le <link>
// vinyle.css dans index.html suffit à retrouver la photo d'origine.
// Disque et texture d'usure générés avec Higgsfield le 2026-12-09 (GPT Image 2.6).
// La photo de la pochette est la vraie photo du trio, non retouchée ; les textes sont ceux du site.

// Le morceau se règle depuis l'espace webmaster, qui écrit ce bloc dans data/site.json :
//   "vinyl": { "title": "Stronger Than Me", "audio": "media/audio/stronger-than-me.mp3", "video": "flbVSP-csX8" }
//   title : le titre affiché sur le bouton
//   audio : le fichier son déposé par le webmaster (mp3, m4a, ogg ou wav, dans media/). Vide ou absent :
//           le bouton renvoie vers la vidéo du morceau, dans la section Vidéos.
//   video : l'identifiant YouTube du morceau, pour ce renvoi.
// Sans ce bloc, ce sont les valeurs ci-dessous qui servent.
const DEFAULTS = { title: 'Stronger Than Me', audio: '', video: 'flbVSP-csX8' };
const DISC = 'media/vinyle/disque.jpg';
const AUDIO_PATH = /^media\/[\w\-./]+\.(mp3|m4a|aac|ogg|oga|opus|wav)$/i; // un fichier du site, jamais une adresse extérieure

const root = document.documentElement;
const cover = document.getElementById('accueil');
const fig = cover && cover.querySelector('.cover-photo');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lang = () => (root.lang === 'en' ? 'en' : 'fr');
const str = (v) => (typeof v === 'string' ? v.trim() : '');

if (fig) {
  let cfg = { ...DEFAULTS };
  const text = (key) => ({
    fr: { play: `Écouter ${cfg.title}`, pause: `Mettre ${cfg.title} en pause`, video: `Voir et écouter ${cfg.title} dans les vidéos` },
    en: { play: `Listen to ${cfg.title}`, pause: `Pause ${cfg.title}`, video: `Watch and listen to ${cfg.title} in the videos` },
  }[lang()][key]);

  /* ───── La pochette : bandeau des musiciens, titre, usure ───── */
  cover.classList.add('has-sleeve');
  fig.insertAdjacentHTML('beforeend', `
    <div class="sleeve-top" aria-hidden="true"><span>Juliette Chevalier</span><span>Arnaud Lacarte</span><span>Hugues Lasserre</span></div>
    <div class="sleeve-title" aria-hidden="true">
      <p class="sleeve-name">Around Midnight</p>
      <p class="sleeve-sub"><span data-l="fr">Trio blues <i></i> Voix, guitare, contrebasse</span><span data-l="en">Blues trio <i></i> Vocals, guitar, double bass</span></p>
    </div>
    <div class="sleeve-wear" aria-hidden="true"></div>`);

  const disc = document.createElement('div');
  disc.className = 'vinyle-disc';
  disc.setAttribute('aria-hidden', 'true');
  disc.innerHTML = `<img src="${DISC}" width="880" height="880" alt="" draggable="false">`;
  fig.before(disc); // avant la pochette dans la page : elle passe devant le disque

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vinyle-play';
  btn.id = 'vinylePlay';
  btn.innerHTML = `
    <span class="vinyle-ico" aria-hidden="true">
      <svg class="i-play" viewBox="0 0 16 16" width="13" height="13"><path d="M4.5 2.5v11l9-5.5z"/></svg>
      <svg class="i-pause" viewBox="0 0 16 16" width="13" height="13"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/></svg>
    </span>
    <span class="vinyle-song" aria-hidden="true"></span>
    <span class="sr" id="vinyleLabel"></span>`;
  fig.append(btn);
  const song = btn.querySelector('.vinyle-song');
  const label = btn.querySelector('#vinyleLabel');

  /* ───── Le disque suit la pochette (position et taille) ; les textes de la pochette aussi ───── */
  const place = () => {
    cover.style.setProperty('--vx', `${fig.offsetLeft}px`);
    cover.style.setProperty('--vy', `${fig.offsetTop}px`);
    cover.style.setProperty('--vw', `${fig.offsetWidth}px`);
  };
  place();
  addEventListener('resize', place);
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(place); ro.observe(fig); ro.observe(cover); }
  // Le disque n'apparaît qu'une fois la pochette découverte.
  setTimeout(() => cover.classList.add('has-vinyle'), calm.matches ? 0 : 1500);

  /* ───── Lecture ───── */
  let audio = null;
  const playing = () => !!audio && !audio.paused && !audio.ended;
  const sync = () => {
    const on = playing();
    cover.classList.toggle('is-spinning', on);
    song.textContent = cfg.title;
    if (cfg.audio) btn.setAttribute('aria-pressed', String(on)); else btn.removeAttribute('aria-pressed');
    label.textContent = !cfg.audio ? text('video') : on ? text('pause') : text('play');
  };

  // Sans fichier audio : on lance la vidéo du morceau dans la section Vidéos (ou sur YouTube si elle n'y figure pas).
  const toVideo = () => {
    const row = [...document.querySelectorAll('#setlist button')].find((b) => {
      const s = b.querySelector('.song');
      return s && s.textContent.trim() === cfg.title;
    });
    const section = document.getElementById('videos');
    if (row && section && !section.hidden) {
      section.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
      row.click();
    } else if (cfg.video) window.open(`https://www.youtube.com/watch?v=${encodeURIComponent(cfg.video)}`, '_blank', 'noopener');
  };

  btn.addEventListener('click', () => {
    if (!cfg.audio) { toVideo(); return; }
    if (!audio) {
      audio = new Audio(cfg.audio);
      audio.preload = 'auto';
      ['playing', 'pause', 'ended'].forEach((type) => audio.addEventListener(type, sync));
      // Fichier introuvable ou illisible : on retombe sur la vidéo.
      audio.addEventListener('error', () => { audio = null; cfg = { ...cfg, audio: '' }; sync(); toVideo(); }, { once: true });
    }
    if (audio.paused) audio.play().catch(() => sync()); else audio.pause();
  });

  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['lang'] });
  sync();

  // Le réglage du webmaster, s'il existe.
  fetch('data/site.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((site) => {
      const v = site && site.vinyl;
      if (!v || typeof v !== 'object') return;
      const file = str(v.audio);
      cfg = { title: str(v.title) || cfg.title, audio: AUDIO_PATH.test(file) && !file.includes('..') ? file : '', video: str(v.video) || cfg.video };
      sync();
    })
    .catch(() => { /* réglage indisponible : valeurs par défaut */ });
}
