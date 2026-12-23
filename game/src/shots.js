// The screenshot scenes behind ?shot=grid|drift|night|finish. Each stages a
// real race — the field placed mid-race, then run forward with the real
// simulation and the rival-driver brain — so every frame is the game as it
// actually plays: grid, charged drift, night items, and the finish.

import { SAMPLES } from './tracks.js';
import { aiInput, createRace, stepRace } from './race.js';

const STEP = 1 / 60;

function drive(race, seconds, script = null) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const player = race.karts[0];
    let input = aiInput(race, player);
    if (script) input = script(input, i * STEP, race) || input;
    stepRace(race, input, STEP);
    race.events.length = 0;
    if (race.phase === 'finished' && !script?.keepGoing) break;
  }
}

/** Put a kart on the centreline at `frac` of the lap, at racing speed. */
function place(race, kart, frac, lane, speed, lap = 2) {
  const idx = ((Math.round(frac * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
  const p = race.track.points[idx];
  kart.sampleIdx = idx;
  kart.progress = (lap - 1) * SAMPLES + frac * SAMPLES;
  kart.lap = lap;
  kart.x = p.x + p.nx * lane;
  kart.y = p.y + p.ny * lane;
  kart.heading = Math.atan2(p.ty, p.tx);
  kart.vx = p.tx * speed;
  kart.vy = p.ty * speed;
  kart.speed = speed;
  return p;
}

/** Spread the field around the player so the pack reads in one frame. */
function placeField(race, frac, lap = 2) {
  const gaps = [0, 0.012, -0.010, 0.024, -0.022, 0.036, -0.034, -0.046];
  const lanes = [0, -52, 54, 30, -34, -58, 58, 0];
  race.karts.forEach((kart, i) => {
    place(race, kart, frac + gaps[i], lanes[i], 425 - i * 6, lap);
  });
}

/** Stage `name` and return { race, screen } for the renderer. */
export function stageShot(name, tracks) {
  if (name === 'drift') {
    const race = createRace(tracks[0], 7);
    race.phase = 'racing';
    race.countdown = 0;
    race.time = 41.6;
    // Into the lake hairpin on lap 2, crates just ahead, pack in tow.
    placeField(race, 0.565);
    const player = race.karts[0];
    player.item = 'nitro';
    player.itemCharges = 1;
    player.bestLap = 20.4;
    player.lastLap = 21.1;
    player.lapStart = race.time - 12;
    const bend = Math.sign(race.track.points[player.sampleIdx].curve) || 1;
    player.drifting = true;
    player.driftDir = bend;
    player.driftCharge = 1.1;
    player.driftTier = 1;
    player.heading += bend * 0.30;
    drive(race, 0.55, (input) => ({ ...input, throttle: 1, steer: bend * 0.38, drift: true }));
    player.driftTier = 2;
    player.driftCharge = 1.5;
    player.slipCharge = 0.85;
    player.slipT = 0.25;
    race.banner = 'Drift boost charged!';
    race.bannerT = 2;
    return { race, screen: 'race' };
  }
  if (name === 'night') {
    const race = createRace(tracks[2], 11);
    race.phase = 'racing';
    race.countdown = 0;
    race.time = 38.2;
    placeField(race, 0.345);
    const player = race.karts[0];
    player.item = 'lantern';
    player.itemCharges = 1;
    player.shieldT = 8;
    player.bestLap = 20.1;
    player.lastLap = 20.8;
    player.lapStart = race.time - 7;
    // Fire the seeker lantern so it glows in frame, chasing the kart ahead.
    drive(race, 0.38, (input, t) => (t < STEP * 2 ? { ...input, useItem: true } : input));
    player.item = 'falcon';
    player.itemCharges = 1;
    player.falconT = 4.2;
    race.banner = 'Golden Falcon!';
    race.bannerT = 2;
    return { race, screen: 'race' };
  }
  if (name === 'finish') {
    const race = createRace(tracks[0], 5);
    race.phase = 'racing';
    race.countdown = 0;
    // The whole field on the last lap, player leading into the line, then
    // the simulation runs the finish, the confetti and the standings.
    race.time = 59.8;
    race.karts.forEach((kart, i) => {
      const back = 0.035 + i * 0.016;
      place(race, kart, 1 - back, i === 0 ? 0 : (i % 2 ? 52 : -52), 445 - i * 8, race.def.laps);
      kart.lapStart = race.time - 19.4;
      kart.bestLap = 19.9 + i * 0.4;
      kart.lastLap = 20.3 + i * 0.4;
      if (i > 0) kart.skill = 0.9;
    });
    race.karts[0].boostT = 1.4;
    const keepGoing = (input) => ({ ...input, throttle: 1 });
    keepGoing.keepGoing = true;
    drive(race, 2.4, keepGoing);
    return { race, screen: 'results' };
  }
  // grid: the full field on the start line under the gantry, lights lit.
  const race = createRace(tracks[0], 3);
  race.countdown = 2.9;
  race.phase = 'countdown';
  return { race, screen: 'race' };
}
