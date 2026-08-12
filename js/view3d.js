// Vue 3D « orbitable » du système Soleil–Terre–Lune : les deux plans
// (écliptique et orbite lunaire inclinée), les révolutions et les rotations
// propres, observables sous n'importe quel angle à la souris ou au doigt.
// Projection perspective maison sur canvas 2D — aucune dépendance, mêmes
// positions vraies que les autres vues (js/model.js).

import { TAU, DEG, INCLINATION, CITY, wrapPi } from './model.js';
import { fitCanvas, label, drawStars, roundRect } from './views.js';

const AXIAL_TILT = 23.44 * DEG; // inclinaison de l'axe de rotation terrestre

const C = {
  bg: '#070b17', sunCore: '#fff7d6', sun: '#ffcf5c',
  earthDay: '#5aa7ff', earthNight: '#16335e',
  moonDay: '#e6e2d6', moonNight: '#4c505c',
  node: '#ff6b9d', north: '#46c2a5', south: '#a98bff',
  city: '#ffffff', face: '#ff5d5d',
};

const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Sphère éclairée par le Soleil, vue depuis la caméra : disque « nuit » puis
// croissant/gibbosité « jour » du côté du Soleil — le même algorithme que la
// phase de la Lune, généralisé à un point de vue quelconque.
// ang = direction du Soleil projetée à l'écran, c = cos(angle vue ↔ Soleil).
function shadedSphere(ctx, x, y, r, ang, c, day, night) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = night; ctx.fill();
  ctx.fillStyle = day;
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  if (c >= 0) ctx.ellipse(0, 0, r * c, r, 0, Math.PI / 2, -Math.PI / 2, true);
  else ctx.ellipse(0, 0, -r * c, r, 0, Math.PI / 2, 3 * Math.PI / 2, false);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  ctx.restore();
}

export class View3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.exag = 4;
    this.flash = 0;
    this.yaw = -0.9; this.pitch = 0.42; this.zoom = 1;
    // lente rotation d'ambiance jusqu'au premier geste (sauf reduced motion)
    this.auto = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._ptrs = new Map();

    canvas.addEventListener('pointerdown', (e) => {
      this.auto = false;
      canvas.setPointerCapture(e.pointerId);
      this._ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    });
    canvas.addEventListener('pointermove', (e) => {
      const prev = this._ptrs.get(e.pointerId);
      if (!prev) return;
      const cur = [e.clientX, e.clientY];
      if (this._ptrs.size === 1) {
        this.yaw += (cur[0] - prev[0]) * 0.006;
        this.pitch = Math.min(1.45, Math.max(-1.45, this.pitch + (cur[1] - prev[1]) * 0.006));
      } else if (this._ptrs.size === 2) { // pincement → zoom
        const other = [...this._ptrs.entries()].find(([id]) => id !== e.pointerId);
        if (other) {
          const d0 = Math.hypot(prev[0] - other[1][0], prev[1] - other[1][1]);
          const d1 = Math.hypot(cur[0] - other[1][0], cur[1] - other[1][1]);
          if (d0 > 0) this.zoom = Math.min(2.2, Math.max(0.55, this.zoom * d1 / d0));
        }
      }
      this._ptrs.set(e.pointerId, cur);
    });
    const release = (e) => this._ptrs.delete(e.pointerId);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.auto = false;
      this.zoom = Math.min(2.2, Math.max(0.55, this.zoom * Math.exp(-e.deltaY * 0.0012)));
    }, { passive: false });
    canvas.addEventListener('dblclick', () => { this.yaw = -0.9; this.pitch = 0.42; this.zoom = 1; });
  }

  draw(s, hud) {
    const { ctx, w, h } = fitCanvas(this.canvas);
    if (w < 40 || h < 40) return; // canvas pas encore dimensionné
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
    drawStars(this, ctx, w, h, 110);
    if (this.auto) this.yaw += 0.0008;

    const cx = w / 2;
    // en plein écran, la barre de contrôles occupe le bas : on remonte la scène
    const cyc = h * (this.canvas.parentElement.classList.contains('is-fs') ? 0.35 : 0.52);
    const R = Math.min(w * 0.36, h * 0.62) * this.zoom; // rayon de l'orbite terrestre (px « monde »)
    const rOrbM = 0.34 * R;
    const rE = Math.max(9, R * 0.055);
    const rM = rE * 0.5;
    const F = 4 * Math.min(w * 0.36, h * 0.62);          // recul caméra (perspective douce)
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const toCam = [-syw * cp, -cyw * cp, sp];            // direction scène → caméra

    const P = (v) => {
      const x1 = v[0] * cyw - v[1] * syw;
      const y1 = v[0] * syw + v[1] * cyw;
      const depth = y1 * cp - v[2] * sp;
      const zup = y1 * sp + v[2] * cp;
      const k = F / Math.max(F * 0.2, F + depth); // borne : rien ne passe « derrière » la caméra
      return [cx + x1 * k, cyc - zup * k, depth, k];
    };
    const line = (a, b) => {
      const pa = P(a), pb = P(b);
      ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
    };
    const poly = (pts, close) => {
      ctx.beginPath();
      pts.forEach((v, i) => { const p = P(v); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      if (close) ctx.closePath();
    };

    // ---- positions (mêmes longitudes vraies que les autres vues) ----
    const earthLon = s.sunLon + Math.PI;
    const E = [R * Math.cos(earthLon), R * Math.sin(earthLon), 0];
    const iD = Math.min(Math.PI / 2, INCLINATION * this.exag); // inclinaison affichée
    const nHat = [Math.cos(s.node), Math.sin(s.node), 0];      // vers le nœud ascendant
    const mHat = [-Math.sin(s.node), Math.cos(s.node), 0];
    const tHat = [mHat[0] * Math.cos(iD), mHat[1] * Math.cos(iD), Math.sin(iD)];
    const ringPt = (u, r) => [
      E[0] + r * (Math.cos(u) * nHat[0] + Math.sin(u) * tHat[0]),
      E[1] + r * (Math.cos(u) * nHat[1] + Math.sin(u) * tHat[1]),
      r * Math.sin(u) * tHat[2],
    ];
    const M = ringPt(s.argLat, rOrbM);

    // ---- « sols » translucides ----
    // plan de l'écliptique : disque + rayons + orbite de la Terre
    const discR = R * 1.22;
    const ecl = Array.from({ length: 72 }, (_, i) =>
      [discR * Math.cos(i / 72 * TAU), discR * Math.sin(i / 72 * TAU), 0]);
    poly(ecl, true);
    ctx.fillStyle = 'rgba(160,175,220,0.045)'; ctx.fill();
    ctx.strokeStyle = 'rgba(160,175,220,0.22)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = 'rgba(160,175,220,0.07)';
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU;
      line([0, 0, 0], [discR * Math.cos(a), discR * Math.sin(a), 0]);
    }
    poly(ecl.map((v) => [v[0] / 1.22, v[1] / 1.22, 0]), true);
    ctx.strokeStyle = 'rgba(130,148,200,0.4)'; ctx.stroke();

    // plan de l'orbite lunaire (incliné), autour de la Terre
    poly(Array.from({ length: 60 }, (_, i) => ringPt(i / 60 * TAU, rOrbM * 1.16)), true);
    ctx.fillStyle = 'rgba(169,139,255,0.07)'; ctx.fill();
    ctx.strokeStyle = 'rgba(169,139,255,0.25)'; ctx.stroke();

    // axe Soleil–Terre : c'est sur cet axe que se jouent les alignements ;
    // il s'allume quand les conditions d'éclipse sont réunies
    const hot = hud && hud.tone === 'eclipse';
    const uE = norm3(E);
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = hot ? 'rgba(255,207,92,0.8)' : 'rgba(255,207,92,0.22)';
    ctx.lineWidth = hot ? 2 : 1;
    if (hot) { ctx.shadowColor = C.sun; ctx.shadowBlur = 8; }
    line([0, 0, 0], [E[0] + uE[0] * rOrbM * 1.6, E[1] + uE[1] * rOrbM * 1.6, 0]);
    ctx.shadowBlur = 0; ctx.setLineDash([]); ctx.lineWidth = 1;

    // ligne des nœuds : l'intersection des deux plans
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = C.node; ctx.lineWidth = s.inSeason ? 2.2 : 1.3;
    ctx.globalAlpha = s.inSeason ? 1 : 0.7;
    if (s.inSeason) { ctx.shadowColor = C.node; ctx.shadowBlur = 9; }
    line([E[0] - 1.5 * rOrbM * nHat[0], E[1] - 1.5 * rOrbM * nHat[1], 0],
         [E[0] + 1.5 * rOrbM * nHat[0], E[1] + 1.5 * rOrbM * nHat[1], 0]);
    ctx.shadowBlur = 0; ctx.setLineDash([]); ctx.globalAlpha = 1;

    // écart entre les deux plans, montré à 90° du nœud (là où il est maximal)
    const Qm = ringPt(Math.PI / 2, rOrbM);
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    line(Qm, [Qm[0], Qm[1], 0]);
    ctx.setLineDash([]);
    const arc = Array.from({ length: 11 }, (_, i) => {
      const f = i / 10 * iD;
      return [E[0] + 0.5 * rOrbM * mHat[0] * Math.cos(f),
              E[1] + 0.5 * rOrbM * mHat[1] * Math.cos(f),
              0.5 * rOrbM * Math.sin(f)];
    });
    poly(arc, false);
    ctx.strokeStyle = 'rgba(233,237,248,0.55)'; ctx.stroke();
    const pArc = P([E[0] + 0.68 * rOrbM * mHat[0] * Math.cos(iD / 2),
                    E[1] + 0.68 * rOrbM * mHat[1] * Math.cos(iD / 2),
                    0.68 * rOrbM * Math.sin(iD / 2)]);
    label(ctx, this.exag === 1 ? '5,1°' : '5,1° (×4)', pArc[0], pArc[1], { align: 'center', alpha: 0.8 });

    // ---- objets triés du plus lointain au plus proche (peintre) ----
    const items = [];

    const pSun = P([0, 0, 0]);
    items.push({ d: pSun[2], draw: () => {
      const g = ctx.createRadialGradient(pSun[0], pSun[1], 1, pSun[0], pSun[1], R * 0.15 * pSun[3]);
      g.addColorStop(0, C.sunCore); g.addColorStop(0.3, C.sun);
      g.addColorStop(0.65, 'rgba(255,159,28,0.2)'); g.addColorStop(1, 'rgba(255,159,28,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pSun[0], pSun[1], R * 0.15 * pSun[3], 0, TAU); ctx.fill();
    } });

    // orbite lunaire en segments bicolores (dessus / dessous du plan)
    const NSEG = 72;
    for (let i = 0; i < NSEG; i++) {
      const u0 = i / NSEG * TAU, u1 = (i + 1) / NSEG * TAU, um = (u0 + u1) / 2;
      const a = ringPt(u0, rOrbM), b = ringPt(u1, rOrbM);
      items.push({ d: P(ringPt(um, rOrbM))[2], draw: () => {
        ctx.strokeStyle = Math.sin(um) >= 0 ? C.north : C.south;
        ctx.lineWidth = 1.8; ctx.globalAlpha = 0.9;
        line(a, b);
        ctx.globalAlpha = 1;
      } });
    }
    for (const u of [0, Math.PI]) {
      const pq = P(ringPt(u, rOrbM));
      items.push({ d: pq[2], draw: () => {
        if (s.inSeason) { ctx.shadowColor = C.node; ctx.shadowBlur = 8; }
        ctx.beginPath(); ctx.arc(pq[0], pq[1], 3.2, 0, TAU); ctx.fillStyle = C.node; ctx.fill();
        ctx.shadowBlur = 0;
      } });
    }

    // cônes d'ombre : quad écran tendu entre deux points 3D (largeurs en px).
    // C'est eux qui montrent qu'un alignement imparfait éclipse quand même :
    // l'ombre est assez large pour toucher la Terre tant que |β| reste petit.
    const shadowQuad = (A, B, wa, wb, alpha) => {
      const pa = P(A), pb = P(B);
      const dx = pb[0] - pa[0], dy = pb[1] - pa[1];
      const l = Math.hypot(dx, dy) || 1;
      const px = -dy / l, py = dx / l;
      const fade = Math.min(1, alpha / 0.7); // les deux passes suivent le fondu du cône
      const quad = (ka, kb) => {
        ctx.beginPath();
        ctx.moveTo(pa[0] + px * wa * ka, pa[1] + py * wa * ka);
        ctx.lineTo(pb[0] + px * wb * kb, pb[1] + py * wb * kb);
        ctx.lineTo(pb[0] - px * wb * kb, pb[1] - py * wb * kb);
        ctx.lineTo(pa[0] - px * wa * ka, pa[1] - py * wa * ka);
        ctx.closePath();
      };
      return { d: (pa[2] + pb[2]) / 2, draw: () => {
        // halo clair autour du cône : silhouette l'ombre sur le fond noir
        quad(1.7, 2.1);
        ctx.fillStyle = `rgba(160,175,220,${0.11 * fade})`; ctx.fill();
        // cœur sombre + liseré net
        quad(1, 1);
        ctx.fillStyle = `rgba(0,0,0,${alpha})`; ctx.fill();
        ctx.strokeStyle = `rgba(180,195,235,${0.45 * fade})`; ctx.lineWidth = 1.2; ctx.stroke();
      } };
    };
    // ombre de la Terre, toujours visible : la Lune la traverse → éclipse de Lune
    const pE0 = P(E);
    items.push(shadowQuad(
      [E[0] + uE[0] * rE * 0.9, E[1] + uE[1] * rE * 0.9, 0],
      [E[0] + uE[0] * rOrbM * 1.45, E[1] + uE[1] * rOrbM * 1.45, 0],
      rE * 0.85 * pE0[3], rE * 0.4 * pE0[3], 0.75));
    // ombre de la Lune, à l'approche de la nouvelle lune : elle touche la
    // Terre (même en la frôlant par le haut ou le bas) → éclipse de Soleil
    const dNewMoon = Math.abs(wrapPi(s.elong));
    if (dNewMoon < 0.5) {
      const uM = norm3(M);
      const aM = 0.82 * (1 - dNewMoon / 0.5);
      const pM0 = P(M);
      items.push(shadowQuad(
        [M[0] + uM[0] * rM * 0.8, M[1] + uM[1] * rM * 0.8, M[2] + uM[2] * rM * 0.8],
        [M[0] + uM[0] * rOrbM * 1.3, M[1] + uM[1] * rOrbM * 1.3, M[2] + uM[2] * rOrbM * 1.3],
        rM * 0.8 * pM0[3], rM * 0.3 * pM0[3], aM));
    }

    // direction écran du Soleil vu d'un corps + cosinus vue/Soleil
    const sunAngC = (B) => {
      const S = norm3([-B[0], -B[1], -B[2]]);
      const p0 = P(B), p1 = P([B[0] + S[0] * 10, B[1] + S[1] * 10, B[2] + S[2] * 10]);
      return [Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), dot3(toCam, S)];
    };

    // Terre : axe incliné 23,4°, jour/nuit, point-ville, pôle Nord
    const pE = P(E);
    items.push({ d: pE[2], draw: () => {
      const r = rE * pE[3];
      const ax = [Math.sin(AXIAL_TILT), 0, Math.cos(AXIAL_TILT)];
      const top = [E[0] + ax[0] * rE * 1.9, E[1] + ax[1] * rE * 1.9, E[2] + ax[2] * rE * 1.9];
      const bot = [E[0] - ax[0] * rE * 1.9, E[1] - ax[1] * rE * 1.9, E[2] - ax[2] * rE * 1.9];
      ctx.strokeStyle = 'rgba(233,237,248,0.55)'; ctx.lineWidth = 1.4;
      line(bot, top);
      const [ang, c] = sunAngC(E);
      shadedSphere(ctx, pE[0], pE[1], r, ang, c, C.earthDay, C.earthNight);
      // bout d'axe le plus proche de la caméra, redessiné devant la sphère
      const nearTip = P(top)[2] < pE[2] ? [top, ax, 1] : [bot, ax, -1];
      line([E[0] + nearTip[1][0] * rE * 1.02 * nearTip[2],
            E[1] + nearTip[1][1] * rE * 1.02 * nearTip[2],
            E[2] + nearTip[1][2] * rE * 1.02 * nearTip[2]], nearTip[0]);
      const pTop = P(top);
      label(ctx, 'N', pTop[0] + 6, pTop[1] - 6, { alpha: 0.6, size: 10 });
      // le point blanc : l'Espagne, à sa latitude (40,4° N) sur la sphère inclinée,
      // entraînée par la rotation de la Terre
      const e1 = [Math.cos(AXIAL_TILT), 0, -Math.sin(AXIAL_TILT)], e2 = [0, 1, 0];
      const cs = Math.cos(s.cityAzimuth), sn = Math.sin(s.cityAzimuth);
      const cl = Math.cos(CITY.latDeg * DEG), sl = Math.sin(CITY.latDeg * DEG);
      const city = [E[0] + rE * 0.98 * (cl * (cs * e1[0] + sn * e2[0]) + sl * ax[0]),
                    E[1] + rE * 0.98 * (cl * (cs * e1[1] + sn * e2[1]) + sl * ax[1]),
                    E[2] + rE * 0.98 * (cl * (cs * e1[2] + sn * e2[2]) + sl * ax[2])];
      if (dot3(norm3([city[0] - E[0], city[1] - E[1], city[2] - E[2]]), toCam) > 0.05) {
        const pc = P(city);
        ctx.beginPath(); ctx.arc(pc[0], pc[1], 2.2, 0, TAU); ctx.fillStyle = C.city; ctx.fill();
      }
      label(ctx, 'Terre', pE[0] + r + 6, pE[1] + r + 8);
    } });

    // Lune : jour/nuit + point rouge toujours tourné vers la Terre
    const pM = P(M);
    items.push({ d: pM[2], draw: () => {
      const r = rM * pM[3];
      const [ang, c] = sunAngC(M);
      shadedSphere(ctx, pM[0], pM[1], r, ang, c, C.moonDay, C.moonNight);
      const toE = norm3([E[0] - M[0], E[1] - M[1], E[2] - M[2]]);
      if (dot3(toE, toCam) > 0.05) {
        const mk = P([M[0] + toE[0] * rM * 0.95, M[1] + toE[1] * rM * 0.95, M[2] + toE[2] * rM * 0.95]);
        ctx.beginPath(); ctx.arc(mk[0], mk[1], 1.9, 0, TAU); ctx.fillStyle = C.face; ctx.fill();
      }
      // l'étiquette s'efface quand la Lune est trop près de la Terre à l'écran
      if (Math.hypot(pM[0] - pE[0], pM[1] - pE[1]) > rE * pE[3] + 30) {
        label(ctx, 'Lune', pM[0] + r + 5, pM[1] - r - 3);
      }
    } });

    items.sort((a, b) => b.d - a.d);
    for (const it of items) it.draw();

    // étiquette du plan, posée sur le bord côté caméra, décalée pour éviter les astres
    const camA = Math.atan2(toCam[1], toCam[0]) + 0.9;
    const pEcl = P([discR * Math.cos(camA), discR * Math.sin(camA), 0]);
    label(ctx, 'plan de l’écliptique',
      Math.min(Math.max(pEcl[0], 70), w - 70),
      Math.min(Math.max(pEcl[1] + 12, 12), h - 12),
      { align: 'center', alpha: 0.5, size: 10 });
    label(ctx, 'Soleil', pSun[0], pSun[1] + R * 0.15 * pSun[3] + 9, { align: 'center', alpha: 0.7 });

    if (this.flash > 0) {
      ctx.strokeStyle = `rgba(255,207,92,${0.9 * this.flash})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(pM[0], pM[1], rM * pM[3] + 4 + (1 - this.flash) * 26, 0, TAU); ctx.stroke();
      this.flash = Math.max(0, this.flash - 0.016);
    }

    // ---- cartouche date + phase + conditions, en direct ----
    if (hud) {
      ctx.font = '600 13px system-ui, sans-serif';
      const w1 = ctx.measureText(hud.date).width;
      ctx.font = '11px system-ui, sans-serif';
      const w2 = ctx.measureText(hud.phase).width;
      const w3 = ctx.measureText(hud.status).width;
      const bw = Math.min(w - 20, Math.max(w1, w2, w3) + 24);
      roundRect(ctx, 10, 10, bw, 64, 9);
      ctx.fillStyle = 'rgba(7,11,23,0.66)'; ctx.fill();
      ctx.strokeStyle = hot ? 'rgba(255,159,28,0.8)' : 'rgba(38,48,79,0.95)';
      ctx.lineWidth = 1; ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(233,237,248,0.95)';
      ctx.fillText(hud.date, 22, 27);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(154,165,195,0.95)';
      ctx.fillText(hud.phase, 22, 44);
      ctx.fillStyle = hot ? C.sun : 'rgba(205,215,240,0.9)';
      ctx.fillText(hud.status, 22, 59);
    }
  }
}
