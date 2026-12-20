// The canal city: a winding river, tower banks, arched bridges, barges and
// the pier runway. Everything is a pure function of distance along the river,
// so the city is identical on every run and screenshots are reproducible.
import { RIVER_HALF, RUNWAY_LENGTH, SEGMENT, SORTIES, TOWER_PAINTS } from './config.js';

/** Deterministic hash → [0,1). Same inputs, same city, forever. */
export function hash01(a, b = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** River centreline x at distance z: a lazy S-curve through the city. */
export function riverCenterX(z) {
  return Math.sin(z * 0.00042) * 74 + Math.sin(z * 0.00113 + 1.7) * 26;
}

/** Course heading of the river itself at z, degrees clockwise from north. */
export function riverHeading(z) {
  const dx = riverCenterX(z + 60) - riverCenterX(z - 60);
  return (Math.atan2(dx, 120) * 180) / Math.PI;
}

/**
 * Buildings flanking one segment: two rows each bank. The front row is tall
 * glass and brick; behind it a second, taller skyline row fades into dawn.
 */
export function buildingsForSegment(seg) {
  const z = seg * SEGMENT;
  const cx = riverCenterX(z + SEGMENT / 2);
  const out = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 2; row += 1) {
      const seed = seg * 7 + (side + 1) * 131 + row * 17;
      if (hash01(seed, 3) < 0.12) continue; // occasional plaza gap
      const w = 34 + hash01(seed, 1) * 30;
      const h = row === 0
        ? 38 + hash01(seed, 2) * 78
        : 80 + hash01(seed, 2) * 105;
      const offset = RIVER_HALF + 34 + row * 86 + hash01(seed, 4) * 26;
      out.push({
        seg, side, row,
        x: cx + side * (offset + w / 2),
        z: z + hash01(seed, 5) * 14,
        w, d: 40, h,
        paint: TOWER_PAINTS[Math.floor(hash01(seed, 6) * TOWER_PAINTS.length)],
        litSeed: seed,
        antenna: row === 1 && hash01(seed, 7) > 0.55,
        waterTower: row === 0 && hash01(seed, 8) > 0.78,
      });
    }
  }
  return out;
}

/** Bridges cross the river every ~1.3 km; the arch clears 26 m at centre. */
export const BRIDGE_FIRST = 1420;
export const BRIDGE_SPACING = 1320;
export function bridgeAt(index) {
  return BRIDGE_FIRST + index * BRIDGE_SPACING;
}
export function bridgesNear(z0, z1) {
  const out = [];
  const first = Math.max(0, Math.floor((z0 - BRIDGE_FIRST) / BRIDGE_SPACING));
  for (let i = first; bridgeAt(i) <= z1; i += 1) out.push(bridgeAt(i));
  return out;
}

/**
 * The ring course for a sortie. Rings alternate banks and heights so the
 * pilot is always banking; every third ring sits under a bridge arch.
 */
export function ringsForSortie(sortieIndex) {
  const cfg = SORTIES[sortieIndex];
  const rings = [];
  const lateral = [0, -52, 48, -30, 58, -58, 26, -44, 52, -24, 40, -50];
  const heights = [62, 84, 48, 96, 58, 88, 44, 78, 66, 92, 52, 72];
  for (let i = 0; i < cfg.rings; i += 1) {
    const z = 760 + i * cfg.ringSpacing;
    rings.push({
      index: i,
      z,
      x: riverCenterX(z) + lateral[i % lateral.length],
      y: heights[i % heights.length],
      r: 15,
    });
  }
  return rings;
}

/** Where the pier runway starts: past the last ring, on the river. */
export function runwayStart(sortieIndex) {
  const rings = ringsForSortie(sortieIndex);
  return rings[rings.length - 1].z + 980;
}
export function courseLength(sortieIndex) {
  return runwayStart(sortieIndex) + RUNWAY_LENGTH + 500;
}

/** Barges with stacked containers, moored and moving slowly up-river. */
export function bargesForSortie(sortieIndex) {
  const cfg = SORTIES[sortieIndex];
  const out = [];
  for (let i = 0; i < cfg.barges; i += 1) {
    const z = 520 + i * ((courseLength(sortieIndex) - 1200) / cfg.barges)
      + hash01(i, sortieIndex + 40) * 260;
    out.push({
      z,
      x: riverCenterX(z) + (hash01(i, 9) - 0.5) * (RIVER_HALF - 18),
      len: 74 + hash01(i, 10) * 40,
      hue: Math.floor(hash01(i, 11) * 4),
    });
  }
  return out;
}

const CONTAINER_PAINTS = ['#c4553b', '#3b7dc4', '#3ba35f', '#c49a3b'];
export function containerPaint(i) {
  return CONTAINER_PAINTS[i % CONTAINER_PAINTS.length];
}

/** Promenade lamps and plane trees along both banks, for near-ground speed. */
export function bankFurniture(seg) {
  const z = seg * SEGMENT + 12;
  const cx = riverCenterX(z);
  const out = [];
  for (const side of [-1, 1]) {
    out.push({ kind: 'lamp', x: cx + side * (RIVER_HALF + 7), z });
    if (seg % 2 === 0) {
      out.push({ kind: 'tree', x: cx + side * (RIVER_HALF + 16), z: z + 24, s: 0.8 + hash01(seg, side) * 0.5 });
    }
  }
  return out;
}
