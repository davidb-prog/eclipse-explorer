// Rendus canvas : vue de dessus, vue par la tranche, phase de la Lune.

import { TAU, DEG, INCLINATION, LIMITS, wrapPi } from './model.js';

const COL = {
  bg: '#070b17',
  orbit: 'rgba(130,148,200,0.28)',
  axis: 'rgba(255,207,92,0.22)',
  sunCore: '#fff7d6', sun: '#ffcf5c',
  earthDay: '#5aa7ff', earthNight: '#16335e',
  moonDay: '#e6e2d6', moonNight: '#4c505c',
  node: '#ff6b9d', north: '#46c2a5', south: '#a98bff',
  city: '#ffffff', face: '#ff5d5d',
};

export function fitCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// Convention mathématique : angles trigonométriques, y écran inversé.
const pt = (cx, cy, r, a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
function arcSeg(ctx, x, y, r, a0, a1) { ctx.arc(x, y, r, -a0, -a1, true); }

export function drawStars(view, ctx, w, h, count) {
  const key = w + 'x' + h;
  if (view._starKey !== key) {
    view._starKey = key;
    view._stars = Array.from({ length: count }, () =>
      [Math.random() * w, Math.random() * h, Math.random() * 1.1 + 0.3, Math.random() * 0.5 + 0.15]);
  }
  ctx.fillStyle = '#fff';
  for (const [x, y, r, a] of view._stars) {
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Astre dont l'hémisphère face au Soleil est éclairé (sunDir : direction du Soleil).
function drawBody(ctx, x, y, r, night, day, sunDir) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = night; ctx.fill();
  ctx.beginPath(); arcSeg(ctx, x, y, r, sunDir - Math.PI / 2, sunDir + Math.PI / 2);
  ctx.closePath(); ctx.fillStyle = day; ctx.fill();
}

function marker(ctx, x, y, r, a, color, size) {
  const [mx, my] = pt(x, y, r, a);
  ctx.beginPath(); ctx.arc(mx, my, size, 0, TAU); ctx.fillStyle = color; ctx.fill();
}

export function label(ctx, text, x, y, { align = 'left', alpha = 0.78, size = 11 } = {}) {
  ctx.font = `${size}px system-ui, sans-serif`;
  ctx.fillStyle = `rgba(205,215,240,${alpha})`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- Vue de dessus
export class TopView {
  constructor(canvas) { this.canvas = canvas; this.flash = 0; }

  draw(s) {
    const { ctx, w, h } = fitCanvas(this.canvas);
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, w, h);
    drawStars(this, ctx, w, h, 130);

    const cx = w / 2, cy = h / 2, S = Math.min(w, h);
    const Rorb = 0.34 * S;   // orbite terrestre (non à l'échelle)
    const rOrb = 0.115 * S;  // orbite lunaire (très exagérée : ×~45)
    const rSun = 0.045 * S, rEarth = Math.max(8, 0.017 * S), rMoon = Math.max(5, 0.011 * S);
    const earthLon = s.sunLon + Math.PI; // longitude héliocentrique de la Terre
    const [ex, ey] = pt(cx, cy, Rorb, earthLon);

    // orbite de la Terre
    ctx.strokeStyle = COL.orbit; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, Rorb, 0, TAU); ctx.stroke();

    // axe Soleil–Terre : c'est sur cet axe que se jouent les alignements
    const [axx, axy] = pt(cx, cy, Rorb + rOrb * 1.45, earthLon);
    ctx.setLineDash([3, 7]); ctx.strokeStyle = COL.axis;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(axx, axy); ctx.stroke();
    ctx.setLineDash([]);

    // ligne des nœuds (direction quasi fixe dans l'espace)
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = COL.node; ctx.lineWidth = s.inSeason ? 2.4 : 1.4;
    ctx.globalAlpha = s.inSeason ? 1 : 0.75;
    if (s.inSeason) { ctx.shadowColor = COL.node; ctx.shadowBlur = 10; }
    const [n1x, n1y] = pt(ex, ey, rOrb * 1.3, s.node);
    const [n2x, n2y] = pt(ex, ey, rOrb * 1.3, s.node + Math.PI);
    ctx.beginPath(); ctx.moveTo(n1x, n1y); ctx.lineTo(n2x, n2y); ctx.stroke();
    ctx.shadowBlur = 0; ctx.setLineDash([]); ctx.globalAlpha = 1;
    label(ctx, 'ligne des nœuds',
      Math.min(Math.max(n1x, 48), w - 48),
      Math.min(Math.max(n1y - 10, 12), h - 12),
      { align: 'center', alpha: 0.55, size: 10 });

    // orbite lunaire : moitié au-dessus du plan de l'écliptique / moitié au-dessous
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = COL.north;
    ctx.beginPath(); arcSeg(ctx, ex, ey, rOrb, s.node, s.node + Math.PI); ctx.stroke();
    ctx.strokeStyle = COL.south;
    ctx.beginPath(); arcSeg(ctx, ex, ey, rOrb, s.node + Math.PI, s.node + TAU); ctx.stroke();
    for (const a of [s.node, s.node + Math.PI]) {
      const [nx, ny] = pt(ex, ey, rOrb, a);
      ctx.beginPath(); ctx.arc(nx, ny, 3, 0, TAU); ctx.fillStyle = COL.node; ctx.fill();
    }

    // Soleil
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rSun * 3.2);
    g.addColorStop(0, COL.sunCore); g.addColorStop(0.28, COL.sun);
    g.addColorStop(0.6, 'rgba(255,159,28,0.22)'); g.addColorStop(1, 'rgba(255,159,28,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rSun * 3.2, 0, TAU); ctx.fill();

    // Terre : jour/nuit + un « point-ville » qui matérialise la rotation en 24 h
    drawBody(ctx, ex, ey, rEarth, COL.earthNight, COL.earthDay, s.sunLon);
    marker(ctx, ex, ey, rEarth - 2.2, s.earthSpin, COL.city, 2.1);

    // Lune : moitié éclairée face au Soleil + point rouge = face tournée vers la Terre
    const [mx, my] = pt(ex, ey, rOrb, s.moonLon);
    drawBody(ctx, mx, my, rMoon, COL.moonNight, COL.moonDay, s.sunLon);
    marker(ctx, mx, my, rMoon - 1.6, s.moonLon + Math.PI, COL.face, 2);

    // ombre de la Terre (côté opposé au Soleil) : la Lune s'y glisse lors d'une
    // éclipse de Lune — dessinée après la Lune pour l'assombrir quand elle y entre
    this.cone(ctx, ex, ey, earthLon, rEarth * 0.9, rOrb * 1.7, rEarth * 0.55, 0.45);
    // ombre de la Lune vers la Terre, à l'approche de la nouvelle lune
    const dNew = Math.abs(wrapPi(s.elong));
    if (dNew < 0.5) this.cone(ctx, mx, my, earthLon, rMoon * 0.8, rOrb * 1.05, 1.2, 0.5 * (1 - dNew / 0.5));

    label(ctx, 'Soleil', cx, cy + rSun * 2.1 + 8, { align: 'center' });
    label(ctx, 'Terre', ex + rEarth + 5, ey - rEarth - 4);
    label(ctx, 'Lune', mx + rMoon + 4, my - rMoon - 3);

    if (this.flash > 0) {
      ctx.strokeStyle = `rgba(255,207,92,${0.9 * this.flash})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(mx, my, rMoon + 4 + (1 - this.flash) * 26, 0, TAU); ctx.stroke();
      this.flash = Math.max(0, this.flash - 0.016);
    }
  }

  cone(ctx, x, y, dir, w0, len, w1, alpha) {
    const perp = dir + Math.PI / 2;
    const [tx, ty] = pt(x, y, len, dir);
    const [a1x, a1y] = pt(x, y, w0, perp); const [a2x, a2y] = pt(x, y, w0, perp + Math.PI);
    const [b1x, b1y] = pt(tx, ty, w1, perp); const [b2x, b2y] = pt(tx, ty, w1, perp + Math.PI);
    ctx.beginPath();
    ctx.moveTo(a1x, a1y); ctx.lineTo(b1x, b1y); ctx.lineTo(b2x, b2y); ctx.lineTo(a2x, a2y);
    ctx.closePath();
    ctx.fillStyle = `rgba(0,0,0,${alpha})`; ctx.fill();
    ctx.strokeStyle = 'rgba(150,165,210,0.15)'; ctx.lineWidth = 1; ctx.stroke();
  }
}

// ------------------------------------------------------------ Vue par la tranche
// Repère tournant : le Soleil est toujours à gauche. On voit l'orbite lunaire
// « par la tranche », donc son inclinaison de 5,1° sur le plan de l'écliptique.
export class SideView {
  constructor(canvas) { this.canvas = canvas; this.exag = 4; }

  draw(s) {
    const { ctx, w, h } = fitCanvas(this.canvas);
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, w, h);
    drawStars(this, ctx, w, h, 55);

    const cx = w * 0.55, cy = h / 2;
    const R = Math.min(w * 0.30, (h / 2 - 34) / 0.37); // rayon de l'orbite projetée
    const exag = this.exag;
    const yOf = (beta) => cy - R * Math.sin(beta) * exag;

    // plan de l'écliptique
    ctx.fillStyle = 'rgba(160,175,220,0.05)'; ctx.fillRect(0, cy - 9, w, 18);
    ctx.strokeStyle = 'rgba(160,175,220,0.4)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke();
    label(ctx, 'plan de l’écliptique (orbite de la Terre)', 116, cy + 15, { alpha: 0.55, size: 10 });

    // Soleil à gauche + rayons parallèles
    const sg = ctx.createRadialGradient(46, cy, 2, 46, cy, 64);
    sg.addColorStop(0, COL.sunCore); sg.addColorStop(0.3, COL.sun); sg.addColorStop(1, 'rgba(255,159,28,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(46, cy, 64, 0, TAU); ctx.fill();
    label(ctx, 'Soleil', 46, cy - 42, { align: 'center', alpha: 0.6, size: 10 });
    ctx.strokeStyle = 'rgba(255,207,92,0.25)'; ctx.lineWidth = 1;
    for (const dy of [-30, 0, 30]) {
      const y = cy + dy, x1 = 96, x2 = cx - R - 26;
      if (x2 > x1 + 20) {
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x2, y); ctx.lineTo(x2 - 7, y - 4);
        ctx.moveTo(x2, y); ctx.lineTo(x2 - 7, y + 4); ctx.stroke();
      }
    }

    // ombre de la Terre à droite ; sa hauteur correspond aux seuils d'éclipse de Lune
    const hPen = Math.max(3, R * Math.sin(LIMITS.lunarPenumbral * DEG) * exag);
    const hUmb = Math.max(2, R * Math.sin(LIMITS.lunarPartial * DEG) * exag);
    this.shadow(ctx, cx, cy, R, 10, hPen, 0.18);
    this.shadow(ctx, cx, cy, R, 9, hUmb, 0.45);
    label(ctx, 'ombre de la Terre', cx + R * 0.55, cy - hPen - 10, { align: 'center', alpha: 0.55, size: 10 });

    // zone où une éclipse de Soleil est possible (nouvelle lune près du plan)
    const hSol = Math.max(3, R * Math.sin(LIMITS.solarAny * DEG) * exag + 4);
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,207,92,0.4)';
    ctx.fillStyle = 'rgba(255,207,92,0.08)';
    roundRect(ctx, cx - R - 9, cy - hSol, 18, hSol * 2, 8); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, 'éclipse de Soleil possible ici', cx - R, cy - hSol - 10, { align: 'center', alpha: 0.55, size: 10 });

    // orbite lunaire projetée, colorée dessus/dessous
    const path = (u0, u1, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.beginPath();
      const N = 48;
      for (let i = 0; i <= N; i++) {
        const u = u0 + (u1 - u0) * i / N;
        const lam = s.node + u;
        const x = cx - R * Math.cos(lam - s.sunLon);
        const y = yOf(Math.asin(Math.sin(INCLINATION) * Math.sin(u)));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    };
    path(0, Math.PI, COL.north);
    path(Math.PI, TAU, COL.south);
    label(ctx, '↑ au-dessus du plan', w - 12, 16, { align: 'right', alpha: 0.5, size: 10 });
    label(ctx, '↓ au-dessous', w - 12, h - 14, { align: 'right', alpha: 0.5, size: 10 });

    // nœuds : les deux seuls points où la Lune croise le plan
    for (const a of [s.node, s.node + Math.PI]) {
      const x = cx - R * Math.cos(a - s.sunLon);
      if (s.inSeason) { ctx.shadowColor = COL.node; ctx.shadowBlur = 8; }
      ctx.beginPath(); ctx.arc(x, cy, 3.2, 0, TAU); ctx.fillStyle = COL.node; ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Terre
    drawBody(ctx, cx, cy, 9, COL.earthNight, COL.earthDay, Math.PI);
    label(ctx, 'Terre', cx, cy - 18, { align: 'center', alpha: 0.6, size: 10 });

    // Lune + trait vertical : sa hauteur au-dessus/au-dessous du plan
    const mx = cx - R * Math.cos(s.elong);
    const my = yOf(s.lat);
    ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.moveTo(mx, cy); ctx.lineTo(mx, my); ctx.stroke(); ctx.setLineDash([]);
    drawBody(ctx, mx, my, 5.5, COL.moonNight, COL.moonDay, Math.PI);
    marker(ctx, mx, my, 4, Math.atan2(my - cy, cx - mx), COL.face, 1.7);
  }

  shadow(ctx, cx, cy, R, w0, w1, alpha) {
    const x0 = cx + 8, x1 = cx + R, x2 = cx + R * 1.33;
    ctx.beginPath();
    ctx.moveTo(x0, cy - w0); ctx.lineTo(x1, cy - w1); ctx.lineTo(x2, cy - w1 * 0.35);
    ctx.lineTo(x2, cy + w1 * 0.35); ctx.lineTo(x1, cy + w1); ctx.lineTo(x0, cy + w0);
    ctx.closePath();
    ctx.fillStyle = `rgba(2,3,8,${alpha})`; ctx.fill();
    ctx.strokeStyle = 'rgba(150,165,210,0.14)'; ctx.lineWidth = 1; ctx.stroke();
  }
}

// ------------------------------------------------------- Phase vue depuis la Terre
export class PhaseView {
  constructor(canvas) { this.canvas = canvas; }

  draw(s) {
    const { ctx, w, h } = fitCanvas(this.canvas);
    ctx.clearRect(0, 0, w, h);
    const R = Math.min(w, h) / 2 - 3, cx = w / 2, cy = h / 2;
    ctx.save(); ctx.translate(cx, cy);
    if (s.elong > Math.PI) ctx.scale(-1, 1); // décroissante : éclairée à gauche
    const c = Math.cos(s.elong);
    ctx.fillStyle = '#262b38';
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e9e5d9';
    ctx.beginPath();
    ctx.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
    if (c >= 0) ctx.ellipse(0, 0, R * c, R, 0, Math.PI / 2, -Math.PI / 2, true);
    else ctx.ellipse(0, 0, -R * c, R, 0, Math.PI / 2, 3 * Math.PI / 2, false);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
  }
}
