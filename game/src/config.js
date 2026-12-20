// Rooftop River Run — sortie definitions and flight constants.
// Three dawn sorties over the same canal city: each one adds rings, wind and
// traffic, and shifts the light from first glow to full gold.

export const SEGMENT = 50;          // metres of river per world segment
export const VIEW_SEGMENTS = 64;    // segments drawn ahead of the camera
export const RIVER_HALF = 56;       // half-width of the river, metres
export const CITY_HALF = 300;       // half-width of the built-up banks
export const RUNWAY_LENGTH = 760;   // pier runway on the river, metres
export const RUNWAY_HALF = 19;
export const STALL_SPEED = 34;      // m/s — below this the nose drops
export const MAX_SPEED = 96;
export const CEILING = 175;         // metres

export const SORTIES = [
  {
    name: 'Sortie 1 · First Light',
    brief: 'Thread 8 rings between the towers, duck the bridges, land on the pier.',
    rings: 8,
    ringSpacing: 640,
    timeLimit: 150,
    wind: 0.0,
    barges: 5,
    palette: {
      skyTop: '#2e4a7d', skyMid: '#7d9cc4', skyLow: '#f6c177', sun: '#ffd9a0',
      sunY: 0.34, water: '#2e6f8e', waterHi: '#f2b880', bank: '#5d7a5a',
      promenade: '#c9b18c', fog: 'rgba(246,193,119,',
    },
  },
  {
    name: 'Sortie 2 · Canal Rush',
    brief: '10 rings, a crosswind off the rooftops and busier barge traffic.',
    rings: 10,
    ringSpacing: 600,
    timeLimit: 165,
    wind: 2.6,
    barges: 8,
    palette: {
      skyTop: '#35608f', skyMid: '#8fb8d8', skyLow: '#ffd9a3', sun: '#ffe7bd',
      sunY: 0.27, water: '#2a7d9b', waterHi: '#ffd9a3', bank: '#64855c',
      promenade: '#d3ba93', fog: 'rgba(255,217,163,',
    },
  },
  {
    name: 'Sortie 3 · Golden Hour Final',
    brief: '12 rings in gusting gold light. Grease the landing to finish.',
    rings: 12,
    ringSpacing: 570,
    timeLimit: 180,
    wind: -3.8,
    barges: 11,
    palette: {
      skyTop: '#4a4a86', skyMid: '#b07ba8', skyLow: '#ffb37a', sun: '#ffc98f',
      sunY: 0.40, water: '#3a6a96', waterHi: '#ffb37a', bank: '#57755a',
      promenade: '#c7a887', fog: 'rgba(255,179,122,',
    },
  },
];

// Tower paint: dawn glass, brick and limestone, picked per building by seed.
export const TOWER_PAINTS = [
  ['#7fa8c9', '#5d84a8', '#a8c8e0'],
  ['#c98d6b', '#a86f50', '#e0b08c'],
  ['#b8b0a0', '#948c7c', '#d4ccbc'],
  ['#6b9a9e', '#4f7d82', '#94bcbc'],
  ['#c4a3b8', '#a37f96', '#dcc0d0'],
  ['#8fa3c4', '#6d82a8', '#b4c4dc'],
];

export const CONTROLS = [
  ['Mouse / ← →', 'bank and turn'],
  ['Mouse / ↑ ↓', 'climb and dive'],
  ['W / S or Shift / Ctrl', 'throttle up / down'],
  ['F', 'flaps (slow, gentle descent)'],
  ['C', 'chase / cockpit camera'],
  ['Space', 'boost (burns fuel)'],
  ['P', 'pause'],
  ['M', 'mute'],
  ['R', 'restart sortie'],
];
