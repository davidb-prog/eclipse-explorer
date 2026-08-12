// Modèle astronomique simplifié du système Soleil–Terre–Lune.
//
// Éléments moyens à l'époque J2000 complétés des principales corrections
// périodiques — équation du centre, évection, variation (J. Meeus,
// "Astronomical Algorithms", ch. 25 et 47, termes dominants, valeurs
// arrondies). Les orbites elliptiques font accélérer et ralentir les astres
// (2e loi de Kepler) : sans ces corrections, l'instant des syzygies dérive
// jusqu'à ±14 h et une éclipse peut tomber la veille ou le lendemain.
// Avec elles, les dates d'éclipses tombent le bon jour (heure à quelques
// dizaines de minutes près). La visibilité locale (où l'éclipse se voit sur
// Terre) reste hors modèle.

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

// [valeur à J2000 (deg), mouvement moyen (deg/jour)]
const EL = {
  sunLon:    [280.4665, 0.98564736],  // longitude géocentrique moyenne du Soleil
  moonLon:   [218.3165, 13.17639648], // longitude géocentrique moyenne de la Lune
  node:      [125.0445, -0.05295377], // nœud ascendant de l'orbite lunaire (rétrograde, 18,6 ans)
  moonAnom:  [134.9634, 13.06499295], // anomalie moyenne de la Lune (distance Terre–Lune)
  sunAnom:   [357.5291, 0.98560028],  // anomalie moyenne du Soleil (distance Terre–Soleil)
  // azimut écliptique du méridien de Greenwich ; l'époque 280,4665° (= longitude
  // moyenne du Soleil à J2000) cale Greenwich face au Soleil à J2000, qui tombe
  // à midi UTC → l'heure solaire locale du point-ville est à peu près juste
  earthSpin: [280.4665, 360.9856235],
};

// Ville repère affichée sur la Terre (le « point blanc ») : Madrid, Espagne.
export const CITY = { name: 'Madrid (Espagne)', lonDeg: -3.7, latDeg: 40.4 };

export const INCLINATION = 5.145 * DEG; // inclinaison de l'orbite lunaire sur l'écliptique

export const PERIODS = {
  synodicMonth: 360 / (EL.moonLon[1] - EL.sunLon[1]),  // ≈ 29,53 j (d'une phase à la même phase)
  siderealMonth: 360 / EL.moonLon[1],                  // ≈ 27,32 j (un tour complet d'orbite)
  draconicMonth: 360 / (EL.moonLon[1] - EL.node[1]),   // ≈ 27,21 j (d'un nœud au même nœud)
  eclipseSeasonGap: 180 / (EL.sunLon[1] - EL.node[1]), // ≈ 173,3 j entre deux saisons d'éclipses
  nodalCycleYears: 360 / -EL.node[1] / 365.25,         // ≈ 18,6 ans (un tour de la ligne des nœuds)
};

// Seuils sur |β| (latitude écliptique de la Lune) à l'instant exact de la
// syzygie — limites écliptiques moyennes, arrondies. En réalité elles varient
// légèrement avec les distances Terre–Lune et Terre–Soleil.
export const LIMITS = {
  solarAny: 1.5,        // deg : éclipse de Soleil (au moins partielle) possible
  solarCentral: 0.95,   // deg : éclipse centrale (totale ou annulaire)
  lunarTotal: 0.45,     // deg
  lunarPartial: 1.0,    // deg
  lunarPenumbral: 1.55, // deg
  seasonWindowDeg: 16,  // écart ligne des nœuds ↔ direction du Soleil
};

export const wrap = (a) => ((a % TAU) + TAU) % TAU;       // [0, 2π)
export const wrapPi = (a) => wrap(a + Math.PI) - Math.PI; // [−π, π)
const angleAt = (el, t) => wrap((el[0] + el[1] * t) * DEG);
const rateOf = (el) => el[1] * DEG; // rad/jour

export function daysSinceJ2000(ms) { return (ms - J2000_MS) / 86400000; }
export function msFromDays(t) { return J2000_MS + t * 86400000; }

// Longitudes vraies = longitudes moyennes + corrections périodiques
// principales (Meeus ch. 25 et 47). C'est ce qui fait tomber les syzygies —
// donc les éclipses — au bon moment.
function trueLongitudes(t) {
  const D = angleAt(EL.moonLon, t) - angleAt(EL.sunLon, t); // élongation moyenne
  const Mp = angleAt(EL.moonAnom, t);                        // anomalie moyenne de la Lune
  const M = angleAt(EL.sunAnom, t);                          // anomalie moyenne du Soleil
  const F = angleAt(EL.moonLon, t) - angleAt(EL.node, t);    // argument de latitude moyen
  const dMoon = (6.289 * Math.sin(Mp)          // équation du centre (orbite elliptique)
    + 1.274 * Math.sin(2 * D - Mp)             // évection
    + 0.658 * Math.sin(2 * D)                  // variation
    + 0.214 * Math.sin(2 * Mp)
    - 0.185 * Math.sin(M)                      // équation annuelle
    - 0.114 * Math.sin(2 * F)) * DEG;          // réduction à l'écliptique
  const dSun = (1.915 * Math.sin(M) + 0.020 * Math.sin(2 * M)) * DEG; // équation du centre
  return {
    sunLon: wrap(angleAt(EL.sunLon, t) + dSun),
    moonLon: wrap(angleAt(EL.moonLon, t) + dMoon),
  };
}

// État complet du système à l'instant t (jours depuis J2000).
export function state(t) {
  const { sunLon, moonLon } = trueLongitudes(t);
  const node = angleAt(EL.node, t);
  const moonAnom = angleAt(EL.moonAnom, t);
  const sunAnom = angleAt(EL.sunAnom, t);
  const earthSpin = angleAt(EL.earthSpin, t);

  const elong = wrap(moonLon - sunLon); // 0 = nouvelle lune, π = pleine lune
  const argLat = wrap(moonLon - node);  // position sur l'orbite depuis le nœud ascendant
  const lat = Math.asin(Math.sin(INCLINATION) * Math.sin(argLat)); // latitude écliptique β

  // distance angulaire au nœud le plus proche, le long de l'orbite
  const nodeDist = Math.min(Math.abs(wrapPi(argLat)), Math.abs(wrapPi(argLat - Math.PI)));

  // orbites elliptiques au premier ordre → tailles apparentes
  const moonDistKm = 384748 * (1 - 0.0549 * Math.cos(moonAnom));
  const sunDistKm = 149598023 * (1 - 0.0167 * Math.cos(sunAnom));
  const moonAngRadius = Math.asin(1737.4 / moonDistKm);
  const sunAngRadius = Math.asin(696000 / sunDistKm);

  // saison d'éclipses : la ligne des nœuds pointe-t-elle (presque) vers le Soleil ?
  const g = Math.abs(wrapPi(sunLon - node));
  const seasonGap = Math.min(g, Math.PI - g); // 0..π/2 (c'est une ligne, pas une direction)
  const inSeason = seasonGap < LIMITS.seasonWindowDeg * DEG;

  const illum = (1 - Math.cos(elong)) / 2; // fraction du disque lunaire éclairée, vue de la Terre

  // azimut du méridien de la ville repère (approximation : l'écart entre
  // longitude écliptique et ascension droite est négligé, ~quelques minutes)
  const cityAzimuth = wrap(earthSpin + CITY.lonDeg * DEG);

  return { t, sunLon, moonLon, node, moonAnom, earthSpin, cityAzimuth, elong, argLat, lat, nodeDist,
           moonDistKm, sunDistKm, moonAngRadius, sunAngRadius, seasonGap, inSeason, illum };
}

const PHASE_NAMES = ['Nouvelle lune', 'Premier croissant', 'Premier quartier',
  'Gibbeuse croissante', 'Pleine lune', 'Gibbeuse décroissante', 'Dernier quartier',
  'Dernier croissant'];
export function phaseName(elong) { return PHASE_NAMES[Math.round(elong / (TAU / 8)) % 8]; }

// ---- Résolutions exactes (mouvements linéaires → pas d'itération numérique) ----

const ELONG_BASE = (EL.moonLon[0] - EL.sunLon[0]) * DEG;
const ELONG_RATE = rateOf(EL.moonLon) - rateOf(EL.sunLon); // rad/jour, > 0

// Prochaine syzygie STRICTEMENT après t. kind : 'new' | 'full' | 'any'
// Candidats en mouvement moyen (résolution exacte), puis raffinement de
// Newton sur l'élongation vraie : la vraie syzygie s'écarte de la moyenne
// de ±0,6 j au plus, et le taux d'élongation varie de moins de 13 %, donc
// l'itération à pas constant converge en quelques tours (< 1 min d'erreur).
export function nextSyzygy(t, kind = 'any') {
  const step = kind === 'any' ? Math.PI : TAU;
  const offset = kind === 'full' ? Math.PI : 0;
  // on démarre la liste des candidats 1,2 j avant t pour ne pas rater une
  // vraie syzygie antérieure à sa syzygie moyenne
  let m = Math.floor((ELONG_BASE + ELONG_RATE * (t - 1.2) - offset) / step + 1e-9) + 1;
  for (let i = 0; i < 5; i++, m++) {
    const isNew = Math.round((offset + m * step) / Math.PI) % 2 === 0;
    const target = isNew ? 0 : Math.PI;
    let tk = (offset + m * step - ELONG_BASE) / ELONG_RATE;
    for (let j = 0; j < 5; j++) {
      const l = trueLongitudes(tk);
      tk -= wrapPi(wrap(l.moonLon - l.sunLon) - target) / ELONG_RATE;
    }
    if (tk > t + 1e-6) return { t: tk, isNew };
  }
  throw new Error(`nextSyzygy: aucun candidat après t=${t} (kind=${kind})`);
}

// Classe l'éclipse qui se produit à la syzygie exacte tSyz, ou null.
export function classifyEclipse(tSyz, isNew) {
  const s = state(tSyz);
  const beta = s.lat / DEG;
  const b = Math.abs(beta);
  const mk = (kind, type) => ({ t: tSyz, kind, type, beta, isNew });
  if (isNew) {
    if (b > LIMITS.solarAny) return null;
    if (b > LIMITS.solarCentral) return mk('solar', 'partielle');
    return mk('solar', s.moonAngRadius >= s.sunAngRadius ? 'totale' : 'annulaire');
  }
  if (b > LIMITS.lunarPenumbral) return null;
  if (b > LIMITS.lunarPartial) return mk('lunar', 'pénombrale');
  if (b > LIMITS.lunarTotal) return mk('lunar', 'partielle');
  return mk('lunar', 'totale');
}

// Prochaine éclipse après t. kind : 'any' | 'solar' | 'lunar'
export function nextEclipse(t, kind = 'any') {
  let cursor = t;
  for (let i = 0; i < 2000; i++) {
    const syz = nextSyzygy(cursor, 'any');
    const wanted = kind === 'any' || (kind === 'solar') === syz.isNew;
    if (wanted) {
      const e = classifyEclipse(syz.t, syz.isNew);
      if (e) return e;
    }
    cursor = syz.t;
  }
  return null; // inatteignable : il y a toujours une éclipse dans les ~6 mois
}

// Prochain « cœur de saison d'éclipses » (ligne des nœuds exactement vers le Soleil).
export function nextSeasonCenter(t) {
  const base = (EL.sunLon[0] - EL.node[0]) * DEG;
  const n = rateOf(EL.sunLon) - rateOf(EL.node); // > 0
  const m = Math.floor((base + n * t) / Math.PI) + 1;
  return (m * Math.PI - base) / n;
}

// Syzygies franchies dans l'intervalle ]t0, t1] — pour détecter les éclipses
// même quand la simulation avance par grands pas.
export function syzygiesBetween(t0, t1) {
  const out = [];
  let cursor = t0;
  for (;;) {
    const s = nextSyzygy(cursor, 'any');
    if (s.t > t1) break;
    out.push(s);
    cursor = s.t;
  }
  return out;
}
