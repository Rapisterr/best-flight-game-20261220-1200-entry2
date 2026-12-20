// Rooftop River Run — game state, flight model, input and sortie flow.
// Fly a scarlet seaplane down a dawn canal city: thread the target rings
// between towers and under bridge arches, mind fuel, hull and the clock,
// then grease a landing on the pier runway.
import { CEILING, MAX_SPEED, RUNWAY_HALF, RUNWAY_LENGTH, SORTIES, STALL_SPEED } from './config.js';
import {
  bridgeAt, bridgesNear, buildingsForSegment, courseLength, ringsForSortie,
  riverCenterX, runwayStart,
} from './world.js';
import { drawFrame } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundBank();

const state = {
  screen: 'title', // title | play | pause | done | over
  sortie: 0,
  phase: 'rings', // rings | landing
  camera: 'chase',
  time: 0,
  timer: SORTIES[0].timeLimit,
  score: 0,
  fuel: 1,
  hull: 1,
  rings: ringsForSortie(0),
  ringIndex: 0,
  ringsDone: 0,
  message: '',
  messageUntil: 0,
  overReason: '',
  landingLabel: '',
  trail: [],
  camX: 0,
  camY: 84,
  frozen: false,
  plane: freshPlane(),
};

function freshPlane() {
  return {
    x: riverCenterX(120), y: 70, z: 120,
    vx: 0, vy: 0, speed: 62,
    roll: 0, pitch: 0, throttle: 0.62, flaps: false, boost: false,
  };
}

const keys = new Set();
const mouse = { x: 0.5, y: 0.5, active: false };
let damageCooldown = 0;
let archBonuses = new Set();
let totalScore = 0;

function say(text, seconds = 2.4) {
  state.message = text;
  state.messageUntil = state.time + seconds;
  statusEl.textContent = text;
}

export function startSortie(index) {
  state.sortie = index;
  state.screen = 'play';
  state.phase = 'rings';
  state.timer = SORTIES[index].timeLimit;
  state.fuel = 1;
  state.hull = 1;
  state.rings = ringsForSortie(index);
  state.ringIndex = 0;
  state.ringsDone = 0;
  state.plane = freshPlane();
  state.trail = [];
  state.camX = state.plane.x;
  state.camY = state.plane.y + 13;
  archBonuses = new Set();
  damageCooldown = 0;
  say(SORTIES[index].name, 3);
}

function endSortie(reason) {
  state.screen = 'over';
  state.overReason = reason;
  sound.setEngine(0, 0, false);
  sound.thud();
}

function damage(amount, why) {
  if (damageCooldown > 0) return;
  damageCooldown = 0.9;
  state.hull = Math.max(0, state.hull - amount);
  say(why, 2);
  sound.thud();
  if (state.hull <= 0) endSortie('HULL GONE — DOWN IN THE CANAL');
}

function checkRingCrossing(prevZ) {
  const ring = state.rings[state.ringIndex];
  if (!ring || prevZ >= ring.z || state.plane.z < ring.z) return;
  const p = state.plane;
  const dist = Math.hypot(p.x - ring.x, p.y - ring.y);
  if (dist <= ring.r + 5) {
    const centreBonus = Math.max(0, Math.round(220 - dist * 13));
    state.score += 300 + centreBonus;
    state.ringsDone += 1;
    sound.ring(dist < 6);
    say(dist < 6 ? `Dead centre! +${300 + centreBonus}` : `Ring ${ring.index + 1} threaded +${300 + centreBonus}`);
  } else {
    sound.miss();
    say(`Missed ring ${ring.index + 1}`);
  }
  state.ringIndex += 1;
  if (state.ringIndex >= state.rings.length) {
    state.phase = 'landing';
    say('All rings done — land on the pier runway!', 3.6);
  }
}

function checkBridges(prevZ) {
  const p = state.plane;
  for (const zB of bridgesNear(prevZ, p.z)) {
    if (prevZ >= zB || p.z < zB) continue;
    const cx = riverCenterX(zB);
    if (Math.abs(p.x - cx) < 100 && p.y > 23 && p.y < 37) {
      damage(0.3, 'Clipped the bridge deck!');
      p.y = 42;
      p.vy = Math.abs(p.vy) + 4;
    } else if (Math.abs(p.x - cx) < 72 && p.y <= 23 && !archBonuses.has(zB)) {
      archBonuses.add(zB);
      state.score += 150;
      say('Under the arch! +150');
      sound.ring(true);
    }
  }
}

function checkBuildings() {
  const p = state.plane;
  const seg = Math.floor(p.z / 50);
  for (let s = seg - 1; s <= seg + 1; s += 1) {
    if (s < 0) continue;
    for (const b of buildingsForSegment(s)) {
      if (b.row !== 0) continue;
      if (p.z > b.z - 5 && p.z < b.z + b.d && Math.abs(p.x - b.x) < b.w / 2 + 5 && p.y < b.h) {
        damage(0.26, 'Scraped a rooftop!');
        p.x += p.x < b.x ? -16 : 16;
        p.y = Math.max(p.y, b.h + 5);
        p.vy = Math.abs(p.vy) + 3;
        return;
      }
    }
  }
}

function checkTouchdown() {
  const p = state.plane;
  if (p.y > 5) return;
  const rw0 = runwayStart(state.sortie);
  const rw1 = rw0 + RUNWAY_LENGTH;
  const onStrip = p.z > rw0 && p.z < rw1
    && Math.abs(p.x - riverCenterX(p.z)) < RUNWAY_HALF + 5;
  if (state.phase === 'landing' && onStrip) {
    if (p.speed > 64) {
      say('Too fast — go around!');
      p.y = 16;
      p.vy = 7;
      sound.warning();
      return;
    }
    const centreErr = Math.abs(p.x - riverCenterX(p.z));
    const grade = p.speed < 50 && p.vy > -7 && centreErr < 8 ? 3
      : p.speed < 58 && p.vy > -11 ? 2 : 1;
    state.landingLabel = ['BOUNCED IT ON', 'FIRM ARRIVAL', 'GREASED IT!'][grade - 1];
    state.score += grade * 400 + Math.round(state.hull * 300)
      + Math.round(state.fuel * 200) + Math.max(0, Math.round(state.timer) * 4);
    totalScore += state.score;
    state.screen = 'done';
    sound.fanfare(grade);
    sound.setEngine(0, 0, false);
    statusEl.textContent = `${state.landingLabel} Score ${state.score}`;
    return;
  }
  // Splashdown anywhere else: the pontoons bite, hull pays.
  damage(0.3, 'Splashed down hard!');
  sound.splash();
  p.y = 15;
  p.vy = 8;
  p.speed *= 0.84;
}

export function step(dt) {
  state.time += dt;
  const p = state.plane;
  if (state.screen === 'title') {
    // Attract mode: the seaplane cruises the dawn river behind the title.
    p.z += p.speed * dt * 0.72;
    p.x = riverCenterX(p.z) + Math.sin(state.time * 0.24) * 34;
    p.y = 68 + Math.sin(state.time * 0.4) * 9;
    p.roll = Math.cos(state.time * 0.24) * 0.3;
    p.pitch = Math.cos(state.time * 0.4) * 0.05;
    if (p.z > 4200) p.z = 120;
    state.camX += (p.x - state.camX) * Math.min(1, dt * 3);
    state.camY += (p.y + 13 - state.camY) * Math.min(1, dt * 3);
    return;
  }
  if (state.screen !== 'play') return;

  damageCooldown = Math.max(0, damageCooldown - dt);
  state.timer -= dt;
  if (state.timer <= 0) { endSortie('OUT OF TIME'); return; }

  // Steering: keys win, otherwise the mouse position banks and pitches.
  let rollTarget = 0;
  let pitchTarget = 0;
  if (keys.has('arrowleft') || keys.has('a')) rollTarget = -0.78;
  if (keys.has('arrowright') || keys.has('d')) rollTarget = 0.78;
  if (keys.has('arrowup')) pitchTarget = 0.34;
  if (keys.has('arrowdown')) pitchTarget = -0.38;
  if (rollTarget === 0 && pitchTarget === 0 && mouse.active) {
    rollTarget = (mouse.x - 0.5) * 1.55;
    pitchTarget = (0.5 - mouse.y) * 0.72;
  }
  p.roll += (rollTarget - p.roll) * Math.min(1, dt * 4.2);
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 3.6);

  if (keys.has('w') || keys.has('shift')) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (keys.has('s') || keys.has('control')) p.throttle = Math.max(0.08, p.throttle - dt * 0.55);
  p.boost = keys.has(' ') && state.fuel > 0.02;

  const targetSpeed = 34 + p.throttle * 60 + (p.boost ? 17 : 0)
    - p.pitch * 22 - (p.flaps ? 9 : 0);
  p.speed += (Math.min(MAX_SPEED, targetSpeed) - p.speed) * Math.min(1, dt * 0.85);

  const wind = SORTIES[state.sortie].wind
    + Math.sin(state.time * 0.7 + p.z * 0.001) * Math.abs(SORTIES[state.sortie].wind) * 0.5;
  p.vx = Math.sin(p.roll) * p.speed * 0.58 + wind;
  const stallSink = p.speed < STALL_SPEED ? (STALL_SPEED - p.speed) * 0.55 : 0;
  p.vy = p.pitch * p.speed * 0.44 - stallSink - (p.flaps ? 1.6 : 0) + 1.2;

  const prevZ = p.z;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.speed * dt;
  const cx = riverCenterX(p.z);
  p.x = Math.max(cx - 215, Math.min(cx + 215, p.x));
  p.y = Math.min(CEILING, p.y);

  state.fuel = Math.max(0, state.fuel
    - dt * (0.0035 + p.throttle * 0.0055 + (p.boost ? 0.02 : 0)));
  if (state.fuel <= 0) { endSortie('OUT OF FUEL'); return; }

  checkRingCrossing(prevZ);
  checkBridges(prevZ);
  checkBuildings();
  checkTouchdown();
  if (state.screen !== 'play') return;
  if (p.z > courseLength(state.sortie)) {
    endSortie(state.phase === 'landing' ? 'MISSED THE PIER' : 'FLEW PAST THE COURSE');
    return;
  }

  // Wingtip ribbon trail and camera easing.
  state.trail.unshift({ x: p.x, y: p.y, z: p.z });
  if (state.trail.length > 26) state.trail.pop();
  state.camX += (p.x - state.camX) * Math.min(1, dt * 4.5);
  state.camY += (p.y + 13 - state.camY) * Math.min(1, dt * 3.2);
  sound.setEngine(p.throttle, p.speed, true);
}

function resize() {
  const dpr = Math.min(1.6, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  sound.unlock();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) e.preventDefault();
  keys.add(key);
  if (key === 'enter') {
    if (state.screen === 'title') startSortie(state.sortie);
    else if (state.screen === 'done') {
      state.score = 0;
      startSortie(state.sortie < SORTIES.length - 1 ? state.sortie + 1 : 0);
    } else if (state.screen === 'over') { state.score = 0; startSortie(state.sortie); }
  }
  if (key === 'p' && (state.screen === 'play' || state.screen === 'pause')) {
    state.screen = state.screen === 'play' ? 'pause' : 'play';
    sound.click();
  }
  if (key === 'c' && state.screen === 'play') {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    say(state.camera === 'cockpit' ? 'Cockpit view' : 'Chase view', 1.4);
  }
  if (key === 'f' && state.screen === 'play') {
    state.plane.flaps = !state.plane.flaps;
    say(state.plane.flaps ? 'Flaps down' : 'Flaps up', 1.4);
  }
  if (key === 'm') say(sound.toggleMute() ? 'Muted' : 'Sound on', 1.2);
  if (key === 'r' && state.screen !== 'title') { state.score = 0; startSortie(state.sortie); }
  if (key >= '1' && key <= '3' && state.screen === 'title') {
    state.sortie = Number(key) - 1;
    state.rings = ringsForSortie(state.sortie);
    state.timer = SORTIES[state.sortie].timeLimit;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX / window.innerWidth;
  mouse.y = e.clientY / window.innerHeight;
  mouse.active = true;
});
window.addEventListener('pointerdown', () => {
  sound.unlock();
  if (state.screen === 'title') startSortie(state.sortie);
  else if (state.screen === 'done') {
    state.score = 0;
    startSortie(state.sortie < SORTIES.length - 1 ? state.sortie + 1 : 0);
  } else if (state.screen === 'over') { state.score = 0; startSortie(state.sortie); }
});

/** Stage a deterministic screenshot scene: real state, frozen mid-flight. */
function stageShot(name) {
  startSortie(0);
  state.frozen = true;
  state.time = 10.5;
  state.message = '';
  state.messageUntil = 0;
  const p = state.plane;
  if (name === 'cockpit') {
    state.camera = 'cockpit';
    p.z = bridgeAt(0) - 185;
    p.x = riverCenterX(p.z) + 4;
    p.y = 19;
    p.speed = 57;
    p.throttle = 0.52;
    p.roll = 0.06;
    p.pitch = -0.03;
    state.ringIndex = 1;
    state.ringsDone = 1;
    state.score = 940;
  } else if (name === 'ring') {
    p.z = state.rings[2].z - 350;
    p.x = riverCenterX(p.z) + 2;
    p.y = 41;
    p.speed = 79;
    p.throttle = 0.82;
    p.roll = 0.4;
    p.pitch = 0.05;
    state.ringIndex = 2;
    state.ringsDone = 2;
    state.score = 1610;
  } else if (name === 'landing') {
    state.phase = 'landing';
    state.ringIndex = state.rings.length;
    state.ringsDone = state.rings.length;
    p.z = runwayStart(0) - 335;
    p.x = riverCenterX(p.z) + 5;
    p.y = 27;
    p.speed = 47;
    p.throttle = 0.34;
    p.flaps = true;
    p.roll = 0.05;
    p.pitch = -0.07;
    state.score = 3420;
    state.fuel = 0.46;
    state.hull = 0.86;
  } else {
    // Cover: banking between towers toward ring 2 and the first bridge.
    p.z = 1145;
    p.x = riverCenterX(p.z) + 16;
    p.y = 70;
    p.speed = 73;
    p.throttle = 0.74;
    p.roll = -0.34;
    p.pitch = -0.02;
    state.ringIndex = 1;
    state.ringsDone = 1;
    state.score = 940;
  }
  state.trail = Array.from({ length: 22 }, (_, i) => ({
    x: p.x + Math.sin(i * 0.32) * i * 0.7,
    y: p.y + i * 0.22,
    z: p.z - i * 17,
  }));
  state.camX = p.x - 10;
  state.camY = p.y + 13;
  state.timer = 118;
}

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) stageShot(shotName);

// Hooks for headless play-testing: drive the real step function.
window.__game = { state, startSortie, step, keys };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) step(dt);
  drawFrame(ctx, window.innerWidth, window.innerHeight, state);
  if (shotName) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
