// Rendering: a hand-rolled perspective projection over the canal city.
// Chase and cockpit cameras, dawn sky, tower banks with lit windows, arched
// bridges, barges, target rings, the pier runway, and a full instrument HUD
// (altitude, airspeed and heading always on screen, as the brief demands).
import {
  CITY_HALF, CONTROLS, RIVER_HALF, RUNWAY_HALF, RUNWAY_LENGTH, SEGMENT,
  SORTIES, VIEW_SEGMENTS,
} from './config.js';
import {
  bankFurniture, bargesForSortie, bridgeAt, bridgesNear, buildingsForSegment,
  containerPaint, hash01, riverCenterX, runwayStart,
} from './world.js';

const TAU = Math.PI * 2;

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function line(ctx, x0, y0, x1, y1, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function headingDeg(state) {
  const p = state.plane;
  const base = 90 + Math.sin(p.z * 0.00042) * 14;
  const drift = (Math.atan2(p.vx, Math.max(20, p.speed)) * 180) / Math.PI;
  return ((base + drift) % 360 + 360) % 360;
}

class Camera {
  constructor(w, h, state) {
    const p = state.plane;
    this.w = w;
    this.h = h;
    this.focal = h * 1.32;
    this.cockpit = state.camera === 'cockpit';
    this.x = state.camX;
    this.y = this.cockpit ? p.y + 3 : state.camY;
    this.z = this.cockpit ? p.z + 4 : p.z - 58;
    this.horizon = h * (this.cockpit ? 0.46 : 0.44) + p.pitch * h * 0.55;
    this.cx = w / 2 - p.roll * w * 0.06;
  }

  project(x, y, z) {
    const dz = z - this.z;
    if (dz < 6) return null;
    const s = this.focal / dz;
    return [this.cx + (x - this.x) * s, this.horizon + (this.y - y) * s, s, dz];
  }

  quad(ctx, corners, fill) {
    const pts = corners.map(([x, y, z]) => this.project(x, y, z));
    if (pts.some((p) => !p)) return;
    poly(ctx, pts, fill);
  }
}

function drawSky(ctx, w, h, state, cam) {
  const pal = SORTIES[state.sortie].palette;
  const g = ctx.createLinearGradient(0, 0, 0, cam.horizon + h * 0.2);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.55, pal.skyMid);
  g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Sun low over the river bend, with a dawn glow.
  const sunX = w * 0.68 - state.plane.roll * w * 0.04;
  const sunY = h * pal.sunY;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.62);
  glow.addColorStop(0, 'rgba(255,225,170,0.95)');
  glow.addColorStop(0.18, 'rgba(255,195,130,0.45)');
  glow.addColorStop(1, 'rgba(255,195,130,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.arc(sunX, sunY, h * 0.055, 0, TAU);
  ctx.fillStyle = pal.sun;
  ctx.fill();
  // Drifting dawn clouds, parallaxed by distance flown.
  ctx.fillStyle = 'rgba(255,240,225,0.75)';
  for (let i = 0; i < 14; i += 1) {
    const drift = ((hash01(i, 21) * 1.4 + state.plane.z * 0.000012 * (1 + i % 3)) % 1.3) - 0.15;
    const cx = drift * w;
    const cy = h * (0.06 + hash01(i, 22) * 0.26);
    const cw = w * (0.05 + hash01(i, 23) * 0.09);
    for (const [ox, oy, r] of [[0, 0, 0.32], [-0.4, 0.08, 0.24], [0.42, 0.06, 0.26], [0.1, -0.12, 0.22]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * cw, cy + oy * cw * 0.4, cw * r, cw * r * 0.34, 0, 0, TAU);
      ctx.fill();
    }
  }
  // Birds wheeling over the rooftops.
  ctx.strokeStyle = 'rgba(40,50,80,0.8)';
  ctx.lineWidth = Math.max(1, h / 360);
  for (let i = 0; i < 9; i += 1) {
    const bx = ((hash01(i, 31) + state.time * 0.008 * (1 + (i % 3) * 0.4)) % 1.1) * w;
    const by = h * (0.14 + hash01(i, 32) * 0.2) + Math.sin(state.time * 2 + i) * 3;
    const flap = Math.sin(state.time * 9 + i * 1.7) * h * 0.008;
    ctx.beginPath();
    ctx.moveTo(bx - h * 0.016, by + flap);
    ctx.quadraticCurveTo(bx, by - h * 0.01, bx + h * 0.016, by + flap);
    ctx.stroke();
  }
}

function drawBuilding(ctx, cam, b, pal) {
  const x0 = b.x - b.w / 2;
  const x1 = b.x + b.w / 2;
  const z0 = b.z;
  const z1 = b.z + b.d;
  const front = [cam.project(x0, 0, z0), cam.project(x1, 0, z0),
    cam.project(x1, b.h, z0), cam.project(x0, b.h, z0)];
  if (front.some((p) => !p)) return;
  const dz = front[0][3];
  // River-facing side, then front, then roof — painter order per building.
  const sideX = b.side < 0 ? x1 : x0;
  cam.quad(ctx, [[sideX, 0, z0], [sideX, 0, z1], [sideX, b.h, z1], [sideX, b.h, z0]], b.paint[1]);
  poly(ctx, front, b.paint[0]);
  cam.quad(ctx, [[x0, b.h, z0], [x1, b.h, z0], [x1, b.h, z1], [x0, b.h, z1]], b.paint[2]);
  // Lit windows on the front face, interpolated across its trapezoid.
  const cols = Math.min(9, Math.floor(b.w / 8));
  const rows = Math.min(16, Math.floor(b.h / 10));
  if (dz < 1500 && cols > 0 && rows > 0) {
    const [bl, br, tr, tl] = front;
    const ww = Math.max(1.4, (br[0] - bl[0]) / cols * 0.42);
    const wh = Math.max(1.6, (bl[1] - tl[1]) / rows * 0.45);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const u = (c + 0.5) / cols;
        const v = (r + 0.5) / rows;
        const topX = tl[0] + (tr[0] - tl[0]) * u;
        const botX = bl[0] + (br[0] - bl[0]) * u;
        const px = botX + (topX - botX) * v;
        const py = bl[1] + (tl[1] - bl[1]) * v;
        const lit = hash01(b.litSeed * 31 + r * 7, c * 13);
        ctx.fillStyle = lit > 0.52 ? 'rgba(255,214,140,0.95)' : 'rgba(38,58,86,0.55)';
        ctx.fillRect(px - ww / 2, py - wh / 2, ww, wh);
      }
    }
  }
  // Roof furniture: antenna with a red beacon, or a water tower.
  const roofC = cam.project(b.x, b.h, z0 + b.d / 2);
  if (roofC && b.antenna) {
    const top = cam.project(b.x, b.h + 22, z0 + b.d / 2);
    if (top) {
      line(ctx, roofC[0], roofC[1], top[0], top[1], 'rgba(50,55,70,0.9)', Math.max(1, roofC[2] * 0.5));
      ctx.beginPath();
      ctx.arc(top[0], top[1], Math.max(1.6, roofC[2] * 1.1), 0, TAU);
      ctx.fillStyle = '#ff4b4b';
      ctx.fill();
    }
  }
  if (roofC && b.waterTower && dz < 900) {
    const s = roofC[2];
    ctx.fillStyle = '#8a6a52';
    ctx.fillRect(roofC[0] - 5 * s, roofC[1] - 13 * s, 10 * s, 9 * s);
    poly(ctx, [[roofC[0] - 6.5 * s, roofC[1] - 13 * s],
      [roofC[0] + 6.5 * s, roofC[1] - 13 * s], [roofC[0], roofC[1] - 19 * s]], '#6d5138');
  }
  // Dawn haze with distance.
  const fogA = Math.min(0.5, Math.max(0, (dz - 500) / 2600));
  if (fogA > 0.02) {
    poly(ctx, front, `${pal.fog}${fogA})`);
  }
}

function drawBridge(ctx, cam, zB, state) {
  const cx = riverCenterX(zB);
  const deckY = 30;
  const span = RIVER_HALF + 42;
  const p = (x, y) => cam.project(x, y, zB);
  const left = p(cx - span, deckY);
  const right = p(cx + span, deckY);
  if (!left || !right) return;
  const s = left[2];
  // Arch rib under the deck, sampled as a shallow parabola.
  ctx.beginPath();
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24;
    const x = cx - span + t * span * 2;
    const y = 2 + Math.sin(t * Math.PI) * (deckY - 6);
    const pt = p(x, y);
    if (!pt) continue;
    if (i === 0) ctx.moveTo(pt[0], pt[1]); else ctx.lineTo(pt[0], pt[1]);
  }
  ctx.strokeStyle = '#4a5a72';
  ctx.lineWidth = Math.max(2, s * 2.6);
  ctx.stroke();
  // Towers and stay cables.
  for (const side of [-1, 1]) {
    const tx = cx + side * (RIVER_HALF + 14);
    cam.quad(ctx, [[tx - 5, 0, zB - 3], [tx + 5, 0, zB - 3],
      [tx + 5, 58, zB - 3], [tx - 5, 58, zB - 3]], '#5d6f8a');
    const top = p(tx, 58);
    if (top) {
      for (const fx of [-0.85, -0.5, -0.18, 0.18, 0.5, 0.85]) {
        const anchor = p(cx + fx * span, deckY + 2);
        if (anchor) line(ctx, top[0], top[1], anchor[0], anchor[1], 'rgba(230,238,250,0.38)', Math.max(1, s * 0.28));
      }
    }
  }
  // Deck with a lit roadway and lamp dots.
  cam.quad(ctx, [[cx - span, deckY - 3, zB - 4], [cx + span, deckY - 3, zB - 4],
    [cx + span, deckY + 1.5, zB - 4], [cx - span, deckY + 1.5, zB - 4]], '#3e4c63');
  cam.quad(ctx, [[cx - span, deckY + 1.5, zB - 4], [cx + span, deckY + 1.5, zB - 4],
    [cx + span, deckY + 1.5, zB + 5], [cx - span, deckY + 1.5, zB + 5]], '#57687f');
  for (let i = 0; i <= 12; i += 1) {
    const pt = p(cx - span + (i / 12) * span * 2, deckY + 5);
    if (!pt) continue;
    ctx.beginPath();
    ctx.arc(pt[0], pt[1], Math.max(1.3, s * 0.8), 0, TAU);
    ctx.fillStyle = '#ffe2a8';
    ctx.fill();
  }
  void state;
}

function drawRing(ctx, cam, ring, isNext, done, time) {
  const c = cam.project(ring.x, ring.y, ring.z);
  if (!c) return;
  const r = ring.r * c[2];
  if (r < 3) return;
  const pulse = isNext ? 1 + Math.sin(time * 5) * 0.045 : 1;
  ctx.beginPath();
  ctx.arc(c[0], c[1], r * pulse, 0, TAU);
  ctx.strokeStyle = done ? 'rgba(120,220,160,0.35)'
    : isNext ? '#ffc93b' : 'rgba(255,201,59,0.45)';
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c[0], c[1], r * 0.86 * pulse, 0, TAU);
  ctx.strokeStyle = done ? 'rgba(120,220,160,0.25)'
    : isNext ? 'rgba(255,240,200,0.95)' : 'rgba(255,240,200,0.4)';
  ctx.lineWidth = Math.max(1, r * 0.045);
  ctx.stroke();
  // Pennants on the ring so it reads as a gate, not a hoop in space.
  for (const a of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const px = c[0] + Math.cos(a) * r;
    const py = c[1] + Math.sin(a) * r;
    poly(ctx, [[px, py], [px + r * 0.22, py + r * 0.07], [px, py + r * 0.16]],
      isNext ? '#e8452c' : 'rgba(232,69,44,0.55)');
  }
  if (isNext && r > 16) {
    ctx.fillStyle = '#fff3d6';
    ctx.font = `800 ${Math.min(30, r * 0.5)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(ring.index + 1), c[0], c[1] - r - 8);
  }
}

function drawBarge(ctx, cam, barge) {
  const z0 = barge.z;
  const z1 = barge.z + barge.len;
  const hw = 11;
  cam.quad(ctx, [[barge.x - hw, 0, z0], [barge.x + hw, 0, z0],
    [barge.x + hw, 4.5, z0], [barge.x - hw, 4.5, z0]], '#37424f');
  cam.quad(ctx, [[barge.x - hw, 4.5, z0], [barge.x + hw, 4.5, z0],
    [barge.x + hw, 4.5, z1], [barge.x - hw, 4.5, z1]], '#4a5766');
  for (let i = 0; i < 3; i += 1) {
    const cz = z0 + 8 + i * (barge.len / 3.4);
    const stack = 1 + Math.floor(hash01(barge.z, i) * 2.4);
    for (let k = 0; k < stack; k += 1) {
      const y0 = 4.5 + k * 5.2;
      cam.quad(ctx, [[barge.x - 8, y0, cz], [barge.x + 8, y0, cz],
        [barge.x + 8, y0 + 5, cz], [barge.x - 8, y0 + 5, cz]],
        containerPaint(barge.hue + i + k));
    }
  }
  // Wake foam behind the stern.
  const wake = cam.project(barge.x, 0.3, z0 - 26);
  const stern = cam.project(barge.x, 0.3, z0);
  if (wake && stern) {
    line(ctx, stern[0] - 8 * stern[2], stern[1], wake[0] - 16 * wake[2], wake[1], 'rgba(255,255,255,0.5)', 2);
    line(ctx, stern[0] + 8 * stern[2], stern[1], wake[0] + 16 * wake[2], wake[1], 'rgba(255,255,255,0.5)', 2);
  }
}

function drawSegment(ctx, cam, seg, state) {
  const pal = SORTIES[state.sortie].palette;
  const z0 = Math.max(seg * SEGMENT, cam.z + 14);
  const z1 = seg * SEGMENT + SEGMENT;
  if (z1 <= z0) return;
  const c0 = riverCenterX(z0);
  const c1 = riverCenterX(z1);
  const alt = seg % 2 === 0;
  // City ground, promenades, roads, then the river on top.
  cam.quad(ctx, [[c0 - CITY_HALF, -0.4, z0], [c0 + CITY_HALF, -0.4, z0],
    [c1 + CITY_HALF, -0.4, z1], [c1 - CITY_HALF, -0.4, z1]], alt ? pal.bank : '#526e50');
  for (const side of [-1, 1]) {
    const a = RIVER_HALF;
    const b = RIVER_HALF + 24;
    cam.quad(ctx, [[c0 + side * a, 0, z0], [c0 + side * b, 0, z0],
      [c1 + side * b, 0, z1], [c1 + side * a, 0, z1]], pal.promenade);
    cam.quad(ctx, [[c0 + side * b, 0.05, z0], [c0 + side * (b + 13), 0.05, z0],
      [c1 + side * (b + 13), 0.05, z1], [c1 + side * b, 0.05, z1]], '#46505e');
  }
  cam.quad(ctx, [[c0 - RIVER_HALF, 0.1, z0], [c0 + RIVER_HALF, 0.1, z0],
    [c1 + RIVER_HALF, 0.1, z1], [c1 - RIVER_HALF, 0.1, z1]], alt ? pal.water : '#2a6484');
  // Sun glitter streaks on the water.
  for (let i = 0; i < 3; i += 1) {
    const gz = z0 + hash01(seg * 3 + i, 41) * SEGMENT;
    const gx = riverCenterX(gz) + (hash01(seg * 5 + i, 42) - 0.5) * RIVER_HALF * 1.5;
    const a = cam.project(gx - 6, 0.25, gz);
    const b = cam.project(gx + 6, 0.25, gz);
    if (a && b) line(ctx, a[0], a[1], b[0], b[1], 'rgba(255,214,160,0.55)', Math.max(1, a[2] * 0.5));
  }
  // Pier runway strip where this segment overlaps it.
  const rw0 = runwayStart(state.sortie);
  const rw1 = rw0 + RUNWAY_LENGTH;
  if (z1 > rw0 && z0 < rw1) {
    const a = Math.max(z0, rw0);
    const b = Math.min(z1, rw1);
    const ca = riverCenterX(a);
    const cb = riverCenterX(b);
    cam.quad(ctx, [[ca - RUNWAY_HALF - 3, 0.5, a], [ca + RUNWAY_HALF + 3, 0.5, a],
      [cb + RUNWAY_HALF + 3, 0.5, b], [cb - RUNWAY_HALF - 3, 0.5, b]], '#6b5636');
    cam.quad(ctx, [[ca - RUNWAY_HALF, 0.8, a], [ca + RUNWAY_HALF, 0.8, a],
      [cb + RUNWAY_HALF, 0.8, b], [cb - RUNWAY_HALF, 0.8, b]], '#2f3540');
    for (const side of [-1, 1]) {
      const e0 = cam.project(ca + side * RUNWAY_HALF, 0.9, a);
      const e1 = cam.project(cb + side * RUNWAY_HALF, 0.9, b);
      if (e0 && e1) line(ctx, e0[0], e0[1], e1[0], e1[1], '#ffd94d', Math.max(1.5, e0[2] * 0.7));
    }
    if (seg % 2 === 0) {
      cam.quad(ctx, [[ca - 1.1, 0.9, a + 6], [ca + 1.1, 0.9, a + 6],
        [cb + 1.1, 0.9, a + 30], [cb - 1.1, 0.9, a + 30]], '#f4f6f8');
    }
    // Approach light gantries at the threshold.
    if (a === rw0) {
      for (let i = -2; i <= 2; i += 1) {
        const pt = cam.project(ca + i * 8, 2.2, a - 4);
        if (!pt) continue;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], Math.max(2, pt[2] * 1.3), 0, TAU);
        ctx.fillStyle = '#7dff9a';
        ctx.fill();
      }
    }
  }
  // Bank furniture: lamps and plane trees.
  for (const f of bankFurniture(seg)) {
    const base = cam.project(f.x, 0, f.z);
    if (!base) continue;
    if (f.kind === 'lamp') {
      const top = cam.project(f.x, 7, f.z);
      if (top) {
        line(ctx, base[0], base[1], top[0], top[1], '#3c4656', Math.max(1, base[2] * 0.4));
        ctx.beginPath();
        ctx.arc(top[0], top[1], Math.max(1.4, base[2] * 0.9), 0, TAU);
        ctx.fillStyle = '#ffe6b0';
        ctx.fill();
      }
    } else {
      const top = cam.project(f.x, 11 * f.s, f.z);
      if (top) {
        line(ctx, base[0], base[1], top[0], top[1], '#5a4632', Math.max(1, base[2] * 0.7));
        ctx.beginPath();
        ctx.arc(top[0], top[1], Math.max(2, base[2] * 5.2 * f.s), 0, TAU);
        ctx.fillStyle = 'rgba(74,124,72,0.92)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(top[0] - base[2] * 2, top[1] - base[2] * 2, Math.max(1.5, base[2] * 3.4 * f.s), 0, TAU);
        ctx.fillStyle = 'rgba(104,152,84,0.9)';
        ctx.fill();
      }
    }
  }
}

function drawPlane(ctx, w, h, state, cam) {
  const p = state.plane;
  // Ribbon trail from the wingtips, projected from recent positions.
  for (const [ox, col] of [[-17, 'rgba(255,240,210,0.5)'], [17, 'rgba(255,240,210,0.5)']]) {
    ctx.beginPath();
    let started = false;
    for (const t of state.trail) {
      const pt = cam.project(t.x + ox, t.y - 1, t.z);
      if (!pt) continue;
      if (!started) { ctx.moveTo(pt[0], pt[1]); started = true; } else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.5, h / 300);
    ctx.stroke();
  }
  // Shadow on the water or rooftops below.
  const sh = cam.project(p.x, 0.4, p.z + 6);
  if (sh && p.y < 150) {
    ctx.beginPath();
    ctx.ellipse(sh[0], sh[1], 15 * sh[2], 3.4 * sh[2], 0, 0, TAU);
    ctx.fillStyle = `rgba(10,20,40,${Math.max(0.08, 0.4 - p.y / 420)})`;
    ctx.fill();
  }
  const s = h / 480;
  const px = w / 2 + (p.x - cam.x) * (cam.focal / 58) * 0.32;
  const py = h * 0.66 - p.pitch * h * 0.16;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.roll * 0.82);
  ctx.scale(s, s);
  // Pontoons and struts.
  for (const side of [-1, 1]) {
    line(ctx, side * 26, 6, side * 58, 34, '#7a4a3a', 5);
    line(ctx, side * 12, 22, side * 58, 36, '#7a4a3a', 4);
    ctx.beginPath();
    ctx.ellipse(side * 62, 44, 13, 30, side * 0.06, 0, TAU);
    ctx.fillStyle = '#f2e3c8';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 62, 30, 13, 12, 0, 0, TAU);
    ctx.fillStyle = '#c73e28';
    ctx.fill();
  }
  // Main wings, scarlet with cream tips and roundels.
  for (const side of [-1, 1]) {
    poly(ctx, [[side * 18, -22], [side * 196, -4], [side * 204, 8],
      [side * 188, 24], [side * 20, 14]], '#d6452c');
    poly(ctx, [[side * 158, -8], [side * 196, -4], [side * 204, 8],
      [side * 188, 24], [side * 156, 18]], '#f6ead2');
    ctx.beginPath();
    ctx.arc(side * 112, 2, 17, 0, TAU);
    ctx.fillStyle = '#f6ead2';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 112, 2, 10.5, 0, TAU);
    ctx.fillStyle = '#2e6f8e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 112, 2, 4.5, 0, TAU);
    ctx.fillStyle = '#ffc93b';
    ctx.fill();
    // Aileron line and nav light.
    line(ctx, side * 60, 15, side * 184, 22, 'rgba(120,30,18,0.55)', 2.5);
    ctx.beginPath();
    ctx.arc(side * 200, 8, 5, 0, TAU);
    ctx.fillStyle = side < 0 ? '#ff4040' : '#3dff7a';
    ctx.fill();
  }
  // Fuselage: nose ahead, tail toward the camera.
  const body = ctx.createLinearGradient(-26, 0, 26, 0);
  body.addColorStop(0, '#a83220');
  body.addColorStop(0.5, '#e8553a');
  body.addColorStop(1, '#a83220');
  ctx.beginPath();
  ctx.ellipse(0, 2, 27, 74, 0, 0, TAU);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 34, 19, 40, 0, 0, TAU);
  ctx.fillStyle = '#f6ead2';
  ctx.fill();
  // Canopy glass with dawn reflection, and a lit instrument coaming.
  ctx.beginPath();
  ctx.ellipse(0, -26, 17, 32, 0, 0, TAU);
  ctx.fillStyle = '#9fd4e8';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-6, -36, 7, 18, -0.25, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
  roundRect(ctx, -15, -2, 30, 9, 4, '#22304a');
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(-10.5 + i * 7, 2.5, 2.6, 0, TAU);
    ctx.fillStyle = ['#7dff9a', '#ffc93b', '#7dd7ff', '#ff9a7d'][i];
    ctx.fill();
  }
  // Propeller blur and spinner at the nose.
  ctx.beginPath();
  ctx.ellipse(0, -72, 58, 11, 0, 0, TAU);
  ctx.fillStyle = 'rgba(40,44,58,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -72, 11, 8, 0, 0, TAU);
  ctx.fillStyle = '#f6ead2';
  ctx.fill();
  // Tailplane and fin.
  for (const side of [-1, 1]) {
    poly(ctx, [[side * 8, 52], [side * 74, 62], [side * 76, 74], [side * 10, 70]], '#d6452c');
  }
  poly(ctx, [[-4, 30], [4, 30], [6, 76], [-6, 76]], '#b83a24');
  poly(ctx, [[-3, 34], [3, 34], [4, 58], [-4, 58]], '#ffc93b');
  ctx.restore();
}

function gauge(ctx, x, y, r, frac, label, value, accent) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = 'rgba(16,26,44,0.88)';
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.strokeStyle = accent;
  ctx.stroke();
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.74 : r * 0.83;
    line(ctx, x + Math.cos(a) * inner, y + Math.sin(a) * inner,
      x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92,
      'rgba(240,246,255,0.85)', Math.max(1, r * 0.045));
  }
  const a = Math.PI * 0.75 + Math.min(1, Math.max(0, frac)) * Math.PI * 1.5;
  line(ctx, x, y, x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78, '#ffd94d', Math.max(2, r * 0.07));
  ctx.beginPath();
  ctx.arc(x, y, r * 0.12, 0, TAU);
  ctx.fillStyle = '#f4f6f8';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cfe2f4';
  ctx.font = `700 ${Math.max(9, r * 0.27)}px system-ui, sans-serif`;
  ctx.fillText(label, x, y - r * 0.42);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.max(12, r * 0.42)}px system-ui, sans-serif`;
  ctx.fillText(value, x, y + r * 0.72);
}

function bar(ctx, x, y, w, label, frac, color) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8f1fb';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(label, x, y + 4);
  roundRect(ctx, x + 44, y - 7, w, 11, 5, 'rgba(14,24,42,0.75)');
  roundRect(ctx, x + 44, y - 7, Math.max(4, w * Math.min(1, Math.max(0, frac))), 11, 5, color);
}

function drawHUD(ctx, w, h, state, cam) {
  const p = state.plane;
  const cfg = SORTIES[state.sortie];
  const altFt = Math.max(0, Math.round(p.y * 3.281));
  const spdKt = Math.round(p.speed * 1.944);
  const hdg = Math.round(headingDeg(state));
  // Top-left sortie card.
  roundRect(ctx, 14, 12, 252, 74, 12, 'rgba(13,24,44,0.72)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('ROOFTOP RIVER RUN', 28, 36);
  ctx.fillStyle = '#e8f1fb';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText(cfg.name, 28, 56);
  const mm = Math.floor(Math.max(0, state.timer) / 60);
  const ss = String(Math.floor(Math.max(0, state.timer) % 60)).padStart(2, '0');
  ctx.fillText(`Rings ${state.ringsDone}/${cfg.rings}   Score ${state.score}   ${mm}:${ss}`, 28, 76);
  // Compass tape, top centre: heading always readable.
  const tapeW = Math.min(430, w * 0.36);
  const tapeX = w / 2 - tapeW / 2;
  roundRect(ctx, tapeX, 12, tapeW, 40, 10, 'rgba(13,24,44,0.72)');
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(tapeX + 4, 14, tapeW - 8, 36, 8);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let raw = Math.floor((hdg - 65) / 5) * 5; raw <= hdg + 65; raw += 5) {
    const deg = ((raw % 360) + 360) % 360;
    const x = w / 2 + (raw - hdg) * (tapeW / 130);
    const major = deg % 30 === 0;
    line(ctx, x, 16, x, major ? 30 : 24, 'rgba(232,241,251,0.9)', major ? 2 : 1);
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
      ctx.fillStyle = deg === 90 ? '#ffd94d' : '#e8f1fb';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillText(label, x, 46);
    }
  }
  ctx.restore();
  poly(ctx, [[w / 2 - 8, 12], [w / 2 + 8, 12], [w / 2, 24]], '#ffd94d');
  roundRect(ctx, w / 2 - 46, 54, 92, 26, 8, 'rgba(13,24,44,0.8)');
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(hdg).padStart(3, '0')}°`, w / 2, 73);
  if (state.camera !== 'cockpit') {
    gauge(ctx, 74, h - 104, 52, altFt / 600, 'ALT ft', String(altFt), '#7dd7ff');
    gauge(ctx, w - 74, h - 104, 52, spdKt / 200, 'SPD kt', String(spdKt), '#ffc93b');
    bar(ctx, 150, h - 128, 104, 'THR', p.throttle, '#ffb37a');
    bar(ctx, 150, h - 104, 104, 'FUEL', state.fuel, state.fuel < 0.22 ? '#ff5a4b' : '#7dff9a');
    bar(ctx, 150, h - 80, 104, 'HULL', state.hull, state.hull < 0.35 ? '#ff5a4b' : '#7dd7ff');
    if (p.flaps) {
      ctx.fillStyle = '#7dff9a';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('FLAPS', 150, h - 52);
    }
  }
  // Minimap: the river course, rings, runway and the plane.
  const mapX = w - 164;
  const mapY = 66;
  const mapW = 150;
  const mapH = 132;
  roundRect(ctx, mapX, mapY, mapW, mapH, 12, 'rgba(13,24,44,0.66)');
  ctx.fillStyle = '#cfe2f4';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CANAL CITY', mapX + 12, mapY + 18);
  const total = runwayStart(state.sortie) + RUNWAY_LENGTH;
  const toMap = (x, z) => [mapX + mapW / 2 + (x - riverCenterX(z)) * 0.16
    + Math.sin(z * 0.00042) * 26, mapY + mapH - 12 - (z / total) * (mapH - 34)];
  ctx.beginPath();
  for (let z = 0; z <= total; z += 220) {
    const [mx, my] = toMap(riverCenterX(z), z);
    if (z === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.strokeStyle = '#57b6d9';
  ctx.lineWidth = 7;
  ctx.stroke();
  for (const ring of state.rings) {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(mx, my, ring.index === state.ringIndex ? 5 : 3.4, 0, TAU);
    ctx.fillStyle = ring.index < state.ringIndex ? '#7dff9a'
      : ring.index === state.ringIndex ? '#ffc93b' : 'rgba(255,201,59,0.5)';
    ctx.fill();
  }
  const [rx, ry] = toMap(riverCenterX(runwayStart(state.sortie)), runwayStart(state.sortie) + RUNWAY_LENGTH / 2);
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(rx - 3, ry - 12, 6, 24);
  const [pxx, pyy] = toMap(p.x, p.z);
  poly(ctx, [[pxx, pyy - 8], [pxx - 6, pyy + 6], [pxx + 6, pyy + 6]], '#ff6a4d');
  // Objective marker with distance.
  const target = state.phase === 'landing'
    ? { x: riverCenterX(runwayStart(state.sortie)), y: 6, z: runwayStart(state.sortie) + 120, label: 'PIER RUNWAY' }
    : state.rings[state.ringIndex]
      ? { ...state.rings[state.ringIndex], label: `RING ${state.ringIndex + 1}` }
      : null;
  if (target && state.screen === 'play') {
    const dist = Math.max(0, Math.round(target.z - p.z));
    const pt = cam.project(target.x, target.y, target.z);
    ctx.textAlign = 'center';
    if (pt && pt[0] > 40 && pt[0] < w - 40 && pt[1] > 60 && pt[1] < h - 60) {
      ctx.strokeStyle = '#ffc93b';
      ctx.lineWidth = 2.5;
      const r = 26;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(pt[0] + sx * r, pt[1] + sy * r * 0.55);
        ctx.lineTo(pt[0] + sx * r, pt[1] + sy * r);
        ctx.lineTo(pt[0] + sx * r * 0.55, pt[1] + sy * r);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff3d6';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(`${target.label} · ${dist} m`, pt[0], pt[1] + r + 20);
    } else {
      const dir = target.x < p.x ? '◀' : '▶';
      ctx.fillStyle = '#ffc93b';
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.fillText(`${dir} ${target.label} · ${dist} m`, w / 2, 108);
    }
  }
  // Centre message and warnings.
  if (state.message && state.time < state.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(10,18,34,0.55)';
    const tw = ctx.measureText(state.message).width;
    roundRect(ctx, w / 2 - tw / 2 - 22, h * 0.2 - 38, tw + 44, 54, 14, 'rgba(13,24,44,0.62)');
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(state.message, w / 2, h * 0.2);
  }
  const warnings = [];
  if (p.speed < 38 && state.screen === 'play') warnings.push('STALL');
  if (state.fuel < 0.18) warnings.push('LOW FUEL');
  if (p.y < 16 && state.phase !== 'landing' && state.screen === 'play') warnings.push('PULL UP');
  if (warnings.length && Math.floor(state.time * 2.4) % 2 === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a4b';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText(warnings.join('   ·   '), w / 2, h - 34);
  }
  // Flight-path marker.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.46, 13, 0, TAU);
  ctx.stroke();
  line(ctx, w / 2 - 30, h * 0.46, w / 2 - 15, h * 0.46, 'rgba(255,255,255,0.85)', 2);
  line(ctx, w / 2 + 15, h * 0.46, w / 2 + 30, h * 0.46, 'rgba(255,255,255,0.85)', 2);
}

function drawCockpit(ctx, w, h, state) {
  const p = state.plane;
  const s = h / 480;
  // Nose and propeller ahead of the windscreen.
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.76, 64 * s, 34 * s, 0, 0, TAU);
  ctx.fillStyle = '#c73e28';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.745, 34 * s, 15 * s, 0, 0, TAU);
  ctx.fillStyle = '#f6ead2';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.705, w * 0.17, 10 * s, 0, 0, TAU);
  ctx.fillStyle = 'rgba(40,44,58,0.30)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.705, 10 * s, 7 * s, 0, 0, TAU);
  ctx.fillStyle = '#f6ead2';
  ctx.fill();
  // Windscreen pillars and coaming.
  poly(ctx, [[0, h], [0, h * 0.3], [w * 0.09, h * 0.52], [w * 0.16, h]], '#26334c');
  poly(ctx, [[w, h], [w, h * 0.3], [w * 0.91, h * 0.52], [w * 0.84, h]], '#26334c');
  poly(ctx, [[0, 0], [w, 0], [w, h * 0.055], [0, h * 0.1]], '#26334c');
  // Instrument panel: six lit gauges.
  const panelY = h * 0.78;
  roundRect(ctx, w * 0.17, panelY, w * 0.66, h * 0.24, 26 * s, '#1c2942');
  roundRect(ctx, w * 0.17, panelY, w * 0.66, 10 * s, 5 * s, '#31456a');
  const altFt = Math.max(0, Math.round(p.y * 3.281));
  const spdKt = Math.round(p.speed * 1.944);
  const hdg = Math.round(headingDeg(state));
  const gy = panelY + h * 0.125;
  const r = Math.min(40 * s, w * 0.038);
  const xs = [0.255, 0.365, 0.475, 0.585, 0.695, 0.79].map((f) => w * f);
  gauge(ctx, xs[0], gy, r, spdKt / 200, 'SPD kt', String(spdKt), '#ffc93b');
  gauge(ctx, xs[1], gy, r, altFt / 600, 'ALT ft', String(altFt), '#7dd7ff');
  gauge(ctx, xs[2], gy, r, hdg / 360, 'HDG', `${String(hdg).padStart(3, '0')}°`, '#f4f6f8');
  gauge(ctx, xs[3], gy, r, p.throttle, 'THR', `${Math.round(p.throttle * 100)}%`, '#ffb37a');
  gauge(ctx, xs[4], gy, r, state.fuel, 'FUEL', `${Math.round(state.fuel * 100)}%`, '#7dff9a');
  gauge(ctx, xs[5], gy, r, state.hull, 'HULL', `${Math.round(state.hull * 100)}%`, '#ff9a7d');
  // Warning lamps row.
  const lamps = [['RING', '#ffc93b', state.phase === 'rings'],
    ['LAND', '#7dff9a', state.phase === 'landing'],
    ['FLAP', '#7dd7ff', p.flaps], ['STALL', '#ff5a4b', p.speed < 38]];
  lamps.forEach(([label, col, on], i) => {
    const x = w * (0.3 + i * 0.13);
    ctx.beginPath();
    ctx.arc(x, panelY + 22 * s, 6 * s, 0, TAU);
    ctx.fillStyle = on ? col : 'rgba(120,135,160,0.4)';
    ctx.fill();
    ctx.fillStyle = '#cfe2f4';
    ctx.font = `700 ${11 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 10 * s, panelY + 26 * s);
  });
}

function drawOverlay(ctx, w, h, state) {
  if (state.screen === 'play') return;
  ctx.fillStyle = 'rgba(10,18,34,0.45)';
  ctx.fillRect(0, 0, w, h);
  const panelW = Math.min(640, w * 0.72);
  const panelH = state.screen === 'title' ? Math.min(420, h * 0.92) : 250;
  const x = w / 2 - panelW / 2;
  const y = h / 2 - panelH / 2;
  roundRect(ctx, x, y, panelW, panelH, 22, 'rgba(15,27,50,0.92)');
  ctx.strokeStyle = '#ffc93b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 22);
  ctx.stroke();
  ctx.textAlign = 'center';
  if (state.screen === 'title') {
    ctx.fillStyle = '#ffd9a0';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('ROOFTOP RIVER RUN', w / 2, y + 58);
    ctx.fillStyle = '#e8f1fb';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('Dawn slalom over the canal city — rings, bridges, one pier landing.', w / 2, y + 88);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#bcd2ea';
    ctx.fillText(SORTIES[state.sortie].brief, w / 2, y + 114);
    ctx.textAlign = 'left';
    CONTROLS.forEach(([key, what], i) => {
      const colX = x + 54 + (i % 2) * (panelW / 2 - 30);
      const rowY = y + 152 + Math.floor(i / 2) * 30;
      ctx.fillStyle = '#ffc93b';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText(key, colX, rowY);
      ctx.fillStyle = '#e8f1fb';
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillText(what, colX + 118, rowY);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dff9a';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to fly', w / 2, y + panelH - 26);
  } else if (state.screen === 'pause') {
    ctx.fillStyle = '#ffd9a0';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.fillText('PAUSED', w / 2, y + 84);
    ctx.fillStyle = '#e8f1fb';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart the sortie', w / 2, y + 128);
  } else if (state.screen === 'done') {
    ctx.fillStyle = '#7dff9a';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText(state.landingLabel || 'LANDED', w / 2, y + 70);
    ctx.fillStyle = '#e8f1fb';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(`Score ${state.score} · Rings ${state.ringsDone}/${SORTIES[state.sortie].rings} · Hull ${Math.round(state.hull * 100)}%`, w / 2, y + 112);
    ctx.fillText(state.sortie < SORTIES.length - 1
      ? 'ENTER for the next sortie' : 'You own the dawn. ENTER to fly again', w / 2, y + 150);
  } else if (state.screen === 'over') {
    ctx.fillStyle = '#ff8a75';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText(state.overReason || 'SORTIE OVER', w / 2, y + 70);
    ctx.fillStyle = '#e8f1fb';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(`Score ${state.score} · Rings ${state.ringsDone}/${SORTIES[state.sortie].rings}`, w / 2, y + 112);
    ctx.fillText('ENTER to try the sortie again', w / 2, y + 150);
  }
}

export function drawFrame(ctx, w, h, state) {
  const cam = new Camera(w, h, state);
  const pal = SORTIES[state.sortie].palette;
  drawSky(ctx, w, h, state, cam);
  const firstSeg = Math.max(0, Math.floor((cam.z + 10) / SEGMENT));
  const bridges = bridgesNear(cam.z, cam.z + VIEW_SEGMENTS * SEGMENT + 400);
  const barges = bargesForSortie(state.sortie)
    .filter((b) => b.z + b.len > cam.z && b.z < cam.z + VIEW_SEGMENTS * SEGMENT + 400);
  // Far to near so towers, bridges and rings occlude correctly.
  for (let seg = firstSeg + VIEW_SEGMENTS; seg >= firstSeg; seg -= 1) {
    drawSegment(ctx, cam, seg, state);
    const buildings = buildingsForSegment(seg)
      .sort((a, b) => Math.abs(b.x - cam.x) - Math.abs(a.x - cam.x));
    for (const b of buildings) drawBuilding(ctx, cam, b, pal);
    for (const barge of barges) {
      if (Math.floor(barge.z / SEGMENT) === seg) drawBarge(ctx, cam, barge);
    }
    for (const zB of bridges) {
      if (Math.floor(zB / SEGMENT) === seg) drawBridge(ctx, cam, zB, state);
    }
    for (const ring of state.rings) {
      if (Math.floor(ring.z / SEGMENT) === seg) {
        drawRing(ctx, cam, ring, ring.index === state.ringIndex,
          ring.index < state.ringIndex, state.time);
      }
    }
  }
  if (state.camera === 'cockpit') drawCockpit(ctx, w, h, state);
  else drawPlane(ctx, w, h, state, cam);
  drawHUD(ctx, w, h, state, cam);
  drawOverlay(ctx, w, h, state);
}
