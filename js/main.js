// Câblage de l'interface : boucle d'animation, contrôles, panneaux d'état.

import { state, phaseName, daysSinceJ2000, msFromDays, nextSyzygy, nextEclipse,
         nextSeasonCenter, syzygiesBetween, classifyEclipse, LIMITS,
         INCLINATION, DEG, wrapPi } from './model.js';
import { TopView, SideView, PhaseView } from './views.js';
import { View3D } from './view3d.js';

const $ = (id) => document.getElementById(id);
const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf1s = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'always' });
const dateLong = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const dateShort = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDate = (t) => dateLong.format(new Date(msFromDays(t)));
const fmtDateS = (t) => dateShort.format(new Date(msFromDays(t)));

const SPEEDS = [0.05, 0.25, 1, 3, 10, 30, 120]; // jours simulés par seconde réelle

const sim = {
  t: daysSinceJ2000(Date.now()),
  playing: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  speed: SPEEDS[3],
  autoPause: true,
};

const topView = new TopView($('top-view'));
const sideView = new SideView($('side-view'));
const phaseView = new PhaseView($('phase-view'));
const view3d = new View3D($('view-3d'));

const KIND_FR = { solar: 'de Soleil', lunar: 'de Lune' };
let lastLoggedT = -Infinity;
let bannerTimer = 0;

function setPlaying(p) {
  sim.playing = p;
  $('btn-play').textContent = p ? '⏸ Pause' : '▶ Lecture';
}

function showBanner(e) {
  const el = $('banner');
  el.textContent = `Éclipse ${KIND_FR[e.kind]} ${e.type} — ${fmtDate(e.t)}`;
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 6000);
}

function logEclipse(e) {
  if (Math.abs(e.t - lastLoggedT) < 0.5) return; // déjà consignée
  lastLoggedT = e.t;
  $('log-empty')?.remove();
  const li = document.createElement('li');
  li.innerHTML =
    `<span class="tag ${e.kind === 'solar' ? 'tag-solar' : 'tag-lunar'}">${e.kind === 'solar' ? 'Soleil' : 'Lune'}</span>` +
    `<strong>${e.type}</strong> · ${fmtDate(e.t)} · β = ${nf1s.format(e.beta)}°`;
  const log = $('log');
  log.prepend(li);
  while (log.children.length > 12) log.lastChild.remove();
}

// Amène la simulation exactement sur une éclipse, en pause, et l'annonce.
function eclipseReached(e) {
  sim.t = e.t;
  setPlaying(false);
  topView.flash = 1;
  view3d.flash = 1;
  logEclipse(e);
  showBanner(e);
}

// Les frames peuvent enjamber une syzygie : on les détecte a posteriori pour
// ne jamais manquer une éclipse, même en vitesse rapide.
function handleCrossings(t0, t1) {
  for (const syz of syzygiesBetween(t0, t1)) {
    const e = classifyEclipse(syz.t, syz.isNew);
    if (!e) continue;
    if (sim.autoPause) { eclipseReached(e); break; }
    topView.flash = 1;
    view3d.flash = 1;
    logEclipse(e);
    showBanner(e);
  }
}

// ---- contrôles ----

$('btn-play').addEventListener('click', () => setPlaying(!sim.playing));
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.target.closest('button, input, a')) {
    e.preventDefault();
    setPlaying(!sim.playing);
  }
});

const speedInput = $('speed');
function applySpeed() {
  sim.speed = SPEEDS[+speedInput.value];
  $('speed-label').textContent = sim.speed < 1 ? `${nf1.format(sim.speed * 24)} h/s` : `${sim.speed} j/s`;
}
speedInput.addEventListener('input', applySpeed);
applySpeed();

// Molette de temps : on tire le curseur pour avancer ou reculer à la main,
// il revient au centre au relâchement. Tous les astres suivent, physique comprise.
const scrub = $('scrub');
let scrubPrev = 0;
scrub.addEventListener('input', () => {
  const v = +scrub.value;
  sim.t += v - scrubPrev;
  scrubPrev = v;
  setPlaying(false);
});
const scrubReset = () => { scrub.value = 0; scrubPrev = 0; };
scrub.addEventListener('change', scrubReset);
scrub.addEventListener('pointerup', scrubReset);

$('btn-new-moon').addEventListener('click', () => { sim.t = nextSyzygy(sim.t + 0.01, 'new').t; });
$('btn-full-moon').addEventListener('click', () => { sim.t = nextSyzygy(sim.t + 0.01, 'full').t; });
$('btn-season').addEventListener('click', () => {
  let c = nextSeasonCenter(sim.t + 0.01);
  if (c - 12 <= sim.t) c = nextSeasonCenter(c + 1); // déjà dans la saison → la suivante
  sim.t = c - 12; // on arrive un peu avant le cœur de la saison, pour la voir se jouer
  setPlaying(true);
});
$('btn-solar').addEventListener('click', () => eclipseReached(nextEclipse(sim.t + 0.01, 'solar')));
$('btn-lunar').addEventListener('click', () => eclipseReached(nextEclipse(sim.t + 0.01, 'lunar')));
$('btn-today').addEventListener('click', () => { sim.t = daysSinceJ2000(Date.now()); });
$('autopause').addEventListener('change', (e) => { sim.autoPause = e.target.checked; });
$('exag-toggle').addEventListener('change', (e) => {
  const exag = e.target.checked ? 4 : 1;
  sideView.exag = exag;
  view3d.exag = exag;
});

// ---- panneaux d'état ----

function setCond(id, ok) {
  const el = $(id);
  el.classList.toggle('ok', ok);
  el.querySelector('.cond-mark').textContent = ok ? '✓' : '✗';
}

function updatePanel(s) {
  $('sim-date').textContent = fmtDate(sim.t);
  $('phase-name').textContent = phaseName(s.elong);
  $('phase-illum').textContent = `${Math.round(s.illum * 100)} % éclairée`;

  const betaDeg = s.lat / DEG;
  $('beta-val').textContent = `${nf1s.format(betaDeg)}° ${betaDeg >= 0 ? '(au-dessus du plan)' : '(au-dessous du plan)'}`;
  const bar = $('beta-bar');
  bar.style.width = `${Math.min(100, Math.abs(betaDeg) / (INCLINATION / DEG) * 100)}%`;
  bar.classList.toggle('hot', Math.abs(betaDeg) < LIMITS.solarAny);

  $('node-dist').textContent = `${nf1.format(s.nodeDist / DEG)}°`;
  $('season').textContent = s.inSeason
    ? 'Oui — éclipses possibles'
    : `Non — dans ${Math.max(1, Math.round(nextSeasonCenter(sim.t) - sim.t))} j`;

  const e = nextEclipse(sim.t + 0.01);
  $('next-eclipse').textContent = e ? `${e.kind === 'solar' ? 'Soleil' : 'Lune'} (${e.type}) · ${fmtDateS(e.t)}` : '—';

  const dNew = Math.abs(wrapPi(s.elong));
  const dFull = Math.abs(wrapPi(s.elong - Math.PI));
  const nearSyz = Math.min(dNew, dFull) < 12 * DEG; // ± ~1 jour autour de la syzygie
  const nearNode = Math.abs(betaDeg) < LIMITS.solarAny;
  setCond('cond-syzygy', nearSyz);
  setCond('cond-node', nearNode);

  const verdict = $('verdict');
  verdict.classList.toggle('eclipse', nearSyz && nearNode);
  if (nearSyz && nearNode) {
    verdict.textContent = dNew < dFull
      ? 'Conditions réunies → éclipse de Soleil !'
      : 'Conditions réunies → éclipse de Lune !';
  } else if (nearSyz) {
    verdict.textContent = `${dNew < dFull ? 'Nouvelle' : 'Pleine'} lune, mais la Lune passe ${betaDeg >= 0 ? 'au-dessus' : 'au-dessous'} du plan : pas d’éclipse`;
  } else if (nearNode) {
    verdict.textContent = 'La Lune croise le plan de l’écliptique… mais sans alignement avec le Soleil';
  } else {
    verdict.textContent = 'Deux conditions à réunir : alignement (syzygie) + Lune près d’un nœud';
  }
}

// ---- boucle d'animation ----

let lastMs = performance.now();
function frame(ms) {
  try {
    const dt = Math.min((ms - lastMs) / 1000, 0.1);
    lastMs = ms;
    if (sim.playing) {
      const t0 = sim.t;
      sim.t += sim.speed * dt;
      handleCrossings(t0, sim.t);
    }
    const s = state(sim.t);
    topView.draw(s);
    sideView.draw(s);
    view3d.draw(s);
    phaseView.draw(s);
    updatePanel(s);
  } finally {
    // la boucle survit à un raté de rendu ponctuel (canvas en cours de layout…)
    requestAnimationFrame(frame);
  }
}

setPlaying(sim.playing);
requestAnimationFrame(frame);
