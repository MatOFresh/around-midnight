// Around Midnight — « Menez la danse ».
// Un couple dessiné au crayon, dans la marge de la section Dates. Le visiteur mène :
// la souris (ou le doigt) glissée de gauche à droite fait avancer la danse, le retour la rembobine.
// Autonome : le bloc est inséré ici, à la fin de « #dates .programme-head ». Retirer la balise
// <script> et le <link> danse.css dans index.html suffit à le désactiver.
// Visuels générés avec Higgsfield le 2026-12-09 (dessin : GPT Image 2.6 ; mouvement : Seedance 2.5).

const SRC = 'media/loops/menez-la-danse.mp4';     // 8 s, la dernière image rejoint la première
const POSTER = 'media/loops/menez-la-danse.jpg';  // la pose de départ, affichée avant la vidéo

const head = document.querySelector('#dates .programme-head');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const saveData = !!(navigator.connection && navigator.connection.saveData);

function build() {
  const fig = document.createElement('figure');
  fig.className = 'danse';
  fig.id = 'danse';
  fig.innerHTML = `
    <div class="danse-stage" id="danseStage">
      <img src="${POSTER}" width="660" height="880" alt="" loading="lazy" draggable="false">
    </div>
    <figcaption class="danse-cap">
      <span class="danse-title" id="danseTitle"><span data-l="fr">Menez la danse</span><span data-l="en">Lead the dance</span></span>
      <span class="danse-hint" id="danseHint">
        <span data-l="fr">Glissez de gauche à droite</span><span data-l="en">Slide from left to right</span>
        <svg viewBox="0 0 60 14" aria-hidden="true"><path d="M2 8.5c13-3.4 31-4.2 53-1.2m-8.5-5.3 9.5 5.2-9.8 4.8"/></svg>
      </span>
    </figcaption>`;
  return fig;
}

if (head) {
  const fig = build();
  head.append(fig);
  const stage = fig.querySelector('.danse-stage');
  const cap = fig.querySelector('.danse-cap');

  /* ───── Taille : le couple doit tenir à l'écran quand la colonne reste fixe ───── */
  const size = () => {
    if (getComputedStyle(head).position !== 'sticky') { fig.style.removeProperty('--danse-h'); return; }
    const top = parseFloat(getComputedStyle(head).top) || 0;
    const room = innerHeight - top - fig.offsetTop - cap.offsetHeight - 32;
    fig.style.setProperty('--danse-h', `${Math.round(Math.max(176, Math.min(384, room)))}px`);
  };
  size();
  addEventListener('resize', size);
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(document.getElementById('actu') || head.firstElementChild);

  if (saveData) fig.classList.add('is-still'); // économie de données : le dessin seul, sans vidéo
  else {
    let video = null; let end = 0;
    let cur = 0; let target = 0; let raf = 0; let leading = false; let unlocked = false;

    const paint = () => {
      raf = 0;
      const d = target - cur;
      cur = Math.abs(d) < 0.012 || calm.matches ? target : cur + d * 0.22;
      if (!video.seeking && Math.abs(video.currentTime - cur) > 0.008) video.currentTime = cur;
      stage.setAttribute('aria-valuenow', String(Math.round((cur / end) * 100)));
      if (cur !== target || video.seeking || Math.abs(video.currentTime - cur) > 0.02) raf = requestAnimationFrame(paint);
      else if (!leading && cur >= end) { cur = 0; target = 0; video.currentTime = 0; stage.setAttribute('aria-valuenow', '0'); } // la fin rejoint le début
    };
    const go = (t) => { target = Math.max(0, Math.min(end, t)); if (!raf) raf = requestAnimationFrame(paint); };
    const settle = () => { leading = false; go(target > end / 2 ? end : 0); }; // on relâche : retour à l'étreinte de départ

    const ready = () => {
      end = video.duration - 0.08;
      fig.classList.add('is-ready');
      stage.setAttribute('role', 'slider');
      stage.setAttribute('tabindex', '0');
      stage.setAttribute('aria-valuemin', '0');
      stage.setAttribute('aria-valuemax', '100');
      stage.setAttribute('aria-valuenow', '0');
      stage.setAttribute('aria-labelledby', 'danseTitle');
      stage.setAttribute('aria-describedby', 'danseHint');

      let startX = 0; let startT = 0; let dragging = false;
      const ratio = (e) => { const r = stage.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
      stage.addEventListener('pointerdown', (e) => {
        if (!unlocked) { unlocked = true; const p = video.play(); if (p) p.then(() => video.pause()).catch(() => {}); } // iOS : autorise le défilement image par image
        if (e.pointerType === 'mouse') return;
        dragging = true; leading = true; startX = e.clientX; startT = target >= end ? 0 : target;
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* capture indisponible */ }
      });
      stage.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') { leading = true; go(ratio(e) * end); return; }      // souris : la position donne le pas
        if (dragging) go(startT + ((e.clientX - startX) / stage.getBoundingClientRect().width) * end * 1.15); // doigt : on entraîne
      });
      stage.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') settle(); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => stage.addEventListener(type, () => { if (dragging) { dragging = false; settle(); } }));
      stage.addEventListener('keydown', (e) => {
        const step = end / 16;
        const to = { ArrowRight: target + step, ArrowUp: target + step, ArrowLeft: target - step, ArrowDown: target - step, Home: 0, End: end }[e.key];
        if (to == null) return;
        e.preventDefault(); leading = true; go(to);
      });
      stage.addEventListener('blur', settle);
    };

    // La vidéo n'est chargée qu'à l'approche de la section, et en entier : le défilement reste fluide,
    // quel que soit l'hébergeur (pas besoin de requêtes partielles).
    const load = async () => {
      try {
        const r = await fetch(SRC);
        if (!r.ok) throw new Error(r.status);
        const url = URL.createObjectURL(await r.blob());
        video = document.createElement('video');
        video.muted = true; video.playsInline = true; video.preload = 'auto';
        video.setAttribute('aria-hidden', 'true');
        video.addEventListener('loadeddata', ready, { once: true });
        video.addEventListener('error', () => fig.classList.add('is-still'), { once: true });
        video.src = url;
        stage.append(video);
      } catch (e) {
        console.warn('Menez la danse : vidéo indisponible, le dessin reste fixe.', e);
        fig.classList.add('is-still');
      }
    };
    if ('IntersectionObserver' in window) {
      const near = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { near.disconnect(); load(); }
      }, { rootMargin: '900px 0px' });
      near.observe(fig);
    } else load();
  }
}
