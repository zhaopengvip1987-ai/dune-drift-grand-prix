// The race itself: eight karts, arcade drift physics, seven rival drivers,
// item crates with comeback odds, traps, a homing lantern, boost pads, the
// dirt shortcut, lap timing and the final standings. Pure simulation — the
// renderer reads this state, the input layer feeds the player's controls.

import { SAMPLES, TRACK_WIDTH, buildTrack, distToShortcut, mulberry32, nearestOnTrack } from './tracks.js';

export const RACERS = [
  { name: 'You', color: '#ffcf3f', accent: '#20409a', helmet: '#f4f1e6' },
  { name: 'Zara', color: '#ef476f', accent: '#7a1030', helmet: '#ffd166' },
  { name: 'Marco', color: '#118ab2', accent: '#073b4c', helmet: '#f4f1e6' },
  { name: 'Pippa', color: '#06d6a0', accent: '#045c44', helmet: '#ef476f' },
  { name: 'Omar', color: '#f78c2b', accent: '#7a3b06', helmet: '#20409a' },
  { name: 'Yuki', color: '#9b5de5', accent: '#3d1470', helmet: '#00f5d4' },
  { name: 'Bruno', color: '#8ac926', accent: '#3c5a10', helmet: '#ffcf3f' },
  { name: 'Ines', color: '#ff5d8f', accent: '#70163a', helmet: '#118ab2' },
];

export const ITEMS = {
  nitro: { name: 'Nitro Flask', icon: '▲', blurb: 'A long, hot boost.' },
  triple: { name: 'Triple Nitro', icon: '▲▲▲', blurb: 'Three boosts, your timing.' },
  shield: { name: 'Bubble Shield', icon: '◯', blurb: 'Blocks one hit.' },
  datepit: { name: 'Sticky Date Pit', icon: '●', blurb: 'Drop it. Someone will find it.' },
  lantern: { name: 'Seeker Lantern', icon: '✦', blurb: 'Homes in on the kart ahead.' },
  falcon: { name: 'Golden Falcon', icon: '☀', blurb: 'Five seconds untouchable — and fast.' },
};

const TOP_SPEED = 470;       // px/s on asphalt
const BOOST_SPEED = 640;
const OFFROAD_SPEED = 235;
const DIRT_SPEED = 368;

export function createRace(trackDef, seed = 1) {
  const track = buildTrack(trackDef);
  const rand = mulberry32(seed * 2654435761);
  const karts = RACERS.map((r, i) => {
    // Two-wide starting grid behind the line, player in the second row.
    const slot = i === 0 ? 2 : i < 3 ? i - 1 : i;
    const row = Math.floor(slot / 2);
    const lane = slot % 2 === 0 ? -46 : 46;
    const back = 76 + row * 106;
    const idx = ((SAMPLES - Math.round(back / (track.length / SAMPLES))) % SAMPLES + SAMPLES) % SAMPLES;
    const p = track.points[idx];
    return {
      ...r, id: i, isPlayer: i === 0,
      x: p.x + p.nx * lane, y: p.y + p.ny * lane,
      heading: Math.atan2(p.ty, p.tx), vx: 0, vy: 0,
      sampleIdx: idx, progress: -back / (track.length / SAMPLES),
      lap: 1, lapStart: 0, lastLap: null, bestLap: null,
      position: slot + 1, finished: false, finishTime: null,
      item: null, itemCharges: 0, roulette: 0, rouletteFace: 'nitro',
      boostT: 0, shieldT: 0, spinT: 0, invulnT: 0, padCool: {}, falconT: 0, slipCharge: 0, slipT: 0,
      drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
      offroad: false, onDirt: false, wrongWay: false, speed: 0,
      skill: i === 0 ? 1 : 0.895 + rand() * 0.065,
      laneBias: (rand() - 0.5) * 90, itemTimer: 2 + rand() * 5,
      wobble: rand() * Math.PI * 2, bumpCool: 0,
    };
  });
  return {
    track, def: trackDef, karts, rand, seed,
    phase: 'countdown', countdown: 3.6, time: 0,
    traps: [], lanterns: [], particles: [], events: [],
    banner: '', bannerT: 0, playerFinishedAt: null,
  };
}

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function signedDelta(from, to) {
  let d = to - from;
  if (d > SAMPLES / 2) d -= SAMPLES;
  if (d < -SAMPLES / 2) d += SAMPLES;
  return d;
}

export function standings(race) {
  return [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function refreshPositions(race) {
  standings(race).forEach((k, i) => { k.position = i + 1; });
}

/** Comeback-weighted item roll: leaders get defence, trailers get teeth. */
function rollItem(race, kart) {
  const place = kart.position;
  const table = place <= 2
    ? [['datepit', 34], ['shield', 30], ['nitro', 26], ['lantern', 10]]
    : place <= 5
      ? [['nitro', 30], ['lantern', 26], ['shield', 20], ['datepit', 14], ['triple', 10]]
      : [['falcon', 18], ['triple', 26], ['lantern', 26], ['nitro', 20], ['shield', 10]];
  let total = 0;
  for (const [, w] of table) total += w;
  let pick = race.rand() * total;
  for (const [item, w] of table) { pick -= w; if (pick <= 0) return item; }
  return 'nitro';
}

function useItem(race, kart) {
  if (!kart.item || kart.roulette > 0 || kart.spinT > 0) return;
  const item = kart.item;
  if (item === 'nitro' || item === 'triple') {
    kart.boostT = Math.max(kart.boostT, 1.5);
    kart.itemCharges -= 1;
    if (kart.itemCharges <= 0) kart.item = null;
    burst(race, kart.x, kart.y, '#ffb703', 14, 190);
    if (kart.isPlayer) race.events.push('boost');
  } else if (item === 'shield') {
    kart.shieldT = 9;
    kart.item = null;
    if (kart.isPlayer) race.events.push('shield');
  } else if (item === 'datepit') {
    race.traps.push({
      x: kart.x - Math.cos(kart.heading) * 46,
      y: kart.y - Math.sin(kart.heading) * 46,
      owner: kart.id, age: 0,
    });
    kart.item = null;
    if (kart.isPlayer) race.events.push('drop');
  } else if (item === 'falcon') {
    kart.falconT = 5;
    kart.boostT = Math.max(kart.boostT, 5);
    kart.item = null;
    burst(race, kart.x, kart.y, '#ffd700', 26, 260);
    if (kart.isPlayer) { race.events.push('boost'); race.banner = 'Golden Falcon!'; race.bannerT = 1.6; }
  } else if (item === 'lantern') {
    const ahead = standings(race).filter((k) => k.id !== kart.id && !k.finished && k.progress > kart.progress);
    const target = ahead.length ? ahead[ahead.length - 1] : null;
    race.lanterns.push({
      x: kart.x + Math.cos(kart.heading) * 40,
      y: kart.y + Math.sin(kart.heading) * 40,
      vx: Math.cos(kart.heading) * 520, vy: Math.sin(kart.heading) * 520,
      owner: kart.id, target: target ? target.id : -1, life: 7,
    });
    kart.item = null;
    if (kart.isPlayer) race.events.push('lantern');
  }
}

function hitKart(race, kart, source) {
  if (kart.spinT > 0 || kart.invulnT > 0 || kart.finished || kart.falconT > 0) return false;
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    kart.invulnT = 1.6;
    burst(race, kart.x, kart.y, '#7be7ff', 18, 220);
    race.events.push(kart.isPlayer ? 'shieldBlock' : 'pop');
    return true;
  }
  kart.spinT = 1.15; // spin exactly once, then a grace period
  kart.invulnT = 2.4;
  kart.boostT = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  burst(race, kart.x, kart.y, '#ffffff', 16, 200);
  race.events.push(kart.isPlayer ? 'spin' : 'rivalSpin');
  if (source && kart.isPlayer) race.banner = 'Spun out!';
  if (source && kart.isPlayer) race.bannerT = 1.4;
  return true;
}

export function burst(race, x, y, color, count, speed, life = 0.55, size = 4) {
  for (let i = 0; i < count; i += 1) {
    const a = race.rand() * Math.PI * 2;
    const s = speed * (0.3 + race.rand() * 0.7);
    race.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: life * (0.6 + race.rand() * 0.7), maxLife: life, color,
      size: size * (0.6 + race.rand()), gravity: 0,
    });
  }
}

/** The rival drivers: chase a point up the racing line, brake for curvature. */
export function aiInput(race, kart) {
  const track = race.track;
  // Recovery: a kart beached on scenery or crawling off-road backs out and
  // aims straight back at the tarmac instead of grinding forever.
  if (race.phase === 'racing' && kart.speed < 42 && !kart.finished) {
    kart.stuckT = (kart.stuckT || 0) + 1 / 60;
  } else kart.stuckT = 0;
  if (kart.stuckT > 0.9) kart.reverseT = 0.65;
  if (kart.reverseT > 0) {
    kart.reverseT -= 1 / 60;
    return { throttle: -1, steer: kart.laneBias > 0 ? -0.8 : 0.8, drift: false, useItem: false };
  }
  const spacing = track.length / SAMPLES;
  const look = kart.offroad
    ? Math.round(120 / spacing)
    : Math.round((170 + kart.speed * 0.42) / spacing);
  const targetIdx = ((kart.sampleIdx + look) % SAMPLES + SAMPLES) % SAMPLES;
  const p = track.points[targetIdx];
  // Racing line: lean to the inside of the bend ahead, plus a personal lane.
  const bend = track.points[((kart.sampleIdx + 30) % SAMPLES + SAMPLES) % SAMPLES].curve;
  const lane = kart.offroad ? 0 : Math.max(-62, Math.min(62, kart.laneBias - bend * 95));
  const tx = p.x + p.nx * lane;
  const ty = p.y + p.ny * lane;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = angleWrap(want - kart.heading);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const sharp = Math.abs(track.points[((kart.sampleIdx + 24) % SAMPLES + SAMPLES) % SAMPLES].curve);
  const cornerSpeed = sharp > 0.85 ? 0.52 : sharp > 0.55 ? 0.68 : sharp > 0.32 ? 0.84 : 1;
  const throttle = kart.speed > TOP_SPEED * cornerSpeed * kart.skill && Math.abs(diff) > 0.25 ? 0.25 : 1;
  const drift = Math.abs(diff) > 0.55 && kart.speed > 300;
  return { throttle, steer, drift, useItem: false };
}

function stepKart(race, kart, input, dt) {
  const track = race.track;
  const fx = Math.cos(kart.heading);
  const fy = Math.sin(kart.heading);
  let vf = kart.vx * fx + kart.vy * fy;
  let vl = -kart.vx * fy + kart.vy * fx;
  kart.speed = Math.hypot(kart.vx, kart.vy);

  // Surface under the kart decides grip and the speed ceiling.
  const near = nearestOnTrack(track, kart.x, kart.y, kart.sampleIdx);
  const dirtDist = distToShortcut(track, kart.x, kart.y);
  kart.onDirt = dirtDist < 74 && Math.abs(near.lateral) > TRACK_WIDTH / 2 - 10;
  kart.offroad = Math.abs(near.lateral) > TRACK_WIDTH / 2 + 6 && !kart.onDirt;
  const onCourse = Math.abs(near.lateral) < TRACK_WIDTH / 2 + 110 || dirtDist < 95;
  if (onCourse && race.phase !== 'countdown') {
    kart.progress += signedDelta(kart.sampleIdx, near.idx);
    kart.sampleIdx = near.idx;
  }
  kart.wrongWay = vf > 60 && (fx * near.point.tx + fy * near.point.ty) < -0.35;

  // Steering: sharper while drifting, calmer at full speed.
  const speedFactor = Math.min(1, Math.abs(vf) / 190);
  const canDrift = input.drift && Math.abs(input.steer) > 0.25 && vf > 265 && kart.spinT <= 0;
  if (canDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = 0;
  }
  if (kart.drifting) {
    if (!input.drift || vf < 175 || kart.spinT > 0) {
      // Release: the charge pays out as boost, blue then orange.
      if (kart.driftTier >= 2) kart.boostT = Math.max(kart.boostT, 1.25);
      else if (kart.driftTier >= 1) kart.boostT = Math.max(kart.boostT, 0.7);
      if (kart.driftTier >= 1 && kart.isPlayer) race.events.push('driftBoost');
      kart.drifting = false;
      kart.driftCharge = 0;
      kart.driftTier = 0;
    } else {
      kart.driftCharge += dt;
      kart.driftTier = kart.driftCharge > 1.5 ? 2 : kart.driftCharge > 0.75 ? 1 : 0;
      const sparkColor = kart.driftTier >= 2 ? '#ff8c42' : kart.driftTier >= 1 ? '#4cc9f0' : '#e8e8e8';
      if (race.rand() < 0.75) {
        race.particles.push({
          x: kart.x - fx * 24, y: kart.y - fy * 24,
          vx: -kart.vx * 0.25 + (race.rand() - 0.5) * 90,
          vy: -kart.vy * 0.25 + (race.rand() - 0.5) * 90,
          life: 0.32, maxLife: 0.32, color: sparkColor, size: 3.4, gravity: 0,
        });
      }
    }
  }
  const steerRate = (kart.drifting ? 2.02 : 1.95) * speedFactor * (vf < 0 ? -1 : 1);
  if (kart.spinT > 0) {
    kart.heading += dt * 9.5;
    vf *= Math.exp(-2.6 * dt);
    vl *= Math.exp(-2.6 * dt);
  } else {
    const steerInput = kart.drifting
      ? kart.driftDir * (0.46 + 0.54 * Math.max(0, input.steer * kart.driftDir))
      : input.steer;
    kart.heading += steerInput * steerRate * dt * (1 - Math.min(0.34, Math.abs(vf) / 2600));
  }

  // Slipstream: sit in a rival's wake and the air itself pays you back.
  kart.slipT = Math.max(0, kart.slipT - dt);
  if (race.phase === 'racing' && vf > 300 && kart.spinT <= 0 && !kart.finished) {
    let inWake = false;
    for (const other of race.karts) {
      if (other.id === kart.id || other.finished) continue;
      const dx = other.x - kart.x;
      const dy = other.y - kart.y;
      const ahead = dx * fx + dy * fy;
      const side = Math.abs(-dx * fy + dy * fx);
      if (ahead > 46 && ahead < 168 && side < 44) { inWake = true; break; }
    }
    if (inWake) {
      kart.slipCharge += dt;
      kart.slipT = 0.25;
      if (kart.slipCharge >= 1.15) {
        kart.slipCharge = 0;
        kart.boostT = Math.max(kart.boostT, 0.95);
        burst(race, kart.x, kart.y, '#aee9ff', 16, 210);
        if (kart.isPlayer) { race.events.push('boost'); race.banner = 'Slipstream!'; race.bannerT = 1.3; }
      }
    } else kart.slipCharge = Math.max(0, kart.slipCharge - dt * 1.6);
  } else kart.slipCharge = 0;

  // Engine, brake, drag and the surface ceiling.
  let ceiling = kart.falconT > 0 ? 612 : kart.boostT > 0 ? BOOST_SPEED
    : kart.offroad ? OFFROAD_SPEED : kart.onDirt ? DIRT_SPEED : TOP_SPEED;
  if (!kart.isPlayer) {
    // Gentle rubber-banding keeps the pack honest without teleporting anyone.
    const player = race.karts[0];
    const gap = (kart.progress - player.progress) / SAMPLES;
    ceiling *= kart.skill * (gap > 0.22 ? 0.965 : gap < -0.22 ? 1.045 : 1);
    if (kart.falconT > 0) ceiling = 612 * kart.skill;
    else if (kart.boostT > 0) ceiling = BOOST_SPEED * kart.skill;
  }
  if (race.phase === 'countdown') {
    vf = 0; vl = 0;
  } else if (kart.spinT <= 0) {
    if (input.throttle > 0) vf += 395 * input.throttle * dt * Math.max(0, 1 - vf / (ceiling * 1.18));
    if (input.throttle < 0) vf += (vf > 30 ? -620 : -260) * dt;
    if (kart.boostT > 0) vf += 520 * dt;
  }
  vf *= Math.exp(-(kart.offroad ? 0.85 : 0.16) * dt);
  if (vf > ceiling) vf += (ceiling - vf) * Math.min(1, 2.4 * dt);
  if (vf < -150) vf = -150;
  const grip = kart.drifting ? 1.55 : 7.5;
  vl *= Math.exp(-grip * dt);

  const nfx = Math.cos(kart.heading);
  const nfy = Math.sin(kart.heading);
  kart.vx = nfx * vf - nfy * vl;
  kart.vy = nfy * vf + nfx * vl;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = Math.hypot(kart.vx, kart.vy);

  // Dust off-road, rooster tail on the dirt.
  if ((kart.offroad || kart.onDirt) && kart.speed > 130 && race.rand() < 0.6) {
    race.particles.push({
      x: kart.x - nfx * 26, y: kart.y - nfy * 26,
      vx: -kart.vx * 0.3 + (race.rand() - 0.5) * 70,
      vy: -kart.vy * 0.3 + (race.rand() - 0.5) * 70,
      life: 0.6, maxLife: 0.6, color: kart.onDirt ? '#c9a06a' : '#d9c08a',
      size: 6, gravity: -26,
    });
  }
  if (kart.falconT > 0 && race.rand() < 0.95) {
    race.particles.push({
      x: kart.x + (race.rand() - 0.5) * 56, y: kart.y + (race.rand() - 0.5) * 56,
      vx: -kart.vx * 0.35, vy: -kart.vy * 0.35 - 30,
      life: 0.45, maxLife: 0.45, color: race.rand() < 0.5 ? '#ffd700' : '#fff3b0',
      size: 5, gravity: 0,
    });
  }
  if (kart.boostT > 0 && race.rand() < 0.9) {
    race.particles.push({
      x: kart.x - nfx * 32, y: kart.y - nfy * 32,
      vx: -nfx * 260 + (race.rand() - 0.5) * 60,
      vy: -nfy * 260 + (race.rand() - 0.5) * 60,
      life: 0.3, maxLife: 0.3, color: race.rand() < 0.5 ? '#ffb703' : '#fb8500',
      size: 7, gravity: 0,
    });
  }

  // Timers.
  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.shieldT = Math.max(0, kart.shieldT - dt);
  kart.spinT = Math.max(0, kart.spinT - dt);
  kart.invulnT = Math.max(0, kart.invulnT - dt);
  kart.falconT = Math.max(0, kart.falconT - dt);
  kart.bumpCool = Math.max(0, kart.bumpCool - dt);
  for (const id of Object.keys(kart.padCool)) {
    kart.padCool[id] -= dt;
    if (kart.padCool[id] <= 0) delete kart.padCool[id];
  }

  // Item roulette resolves into the rolled item.
  if (kart.roulette > 0) {
    kart.roulette -= dt;
    const faces = Object.keys(ITEMS);
    kart.rouletteFace = faces[Math.floor(race.time * 11 + kart.id) % faces.length];
    if (kart.roulette <= 0) {
      kart.item = rollItem(race, kart);
      kart.itemCharges = kart.item === 'triple' ? 3 : 1;
      if (kart.isPlayer) race.events.push('itemReady');
    }
  }
  if (input.useItem) useItem(race, kart);

  // Crates and boost pads.
  if (race.phase === 'racing' && !kart.finished) {
    for (const crate of track.crates) {
      if (crate.taken > 0) continue;
      if ((crate.x - kart.x) ** 2 + (crate.y - kart.y) ** 2 < 38 ** 2) {
        crate.taken = 6;
        if (!kart.item && kart.roulette <= 0) {
          kart.roulette = 0.9;
          burst(race, crate.x, crate.y, race.def.palette.accent, 12, 170);
          if (kart.isPlayer) race.events.push('crate');
        }
      }
    }
    for (const pad of track.pads) {
      if (kart.padCool[pad.id]) continue;
      if ((pad.x - kart.x) ** 2 + (pad.y - kart.y) ** 2 < 52 ** 2) {
        kart.padCool[pad.id] = 2.5;
        kart.boostT = Math.max(kart.boostT, 0.95);
        burst(race, pad.x, pad.y, '#4cc9f0', 10, 200);
        if (kart.isPlayer) race.events.push('pad');
      }
    }
  }

  // Laps and the finish.
  const lapNow = Math.floor(kart.progress / SAMPLES) + 1;
  if (lapNow > kart.lap && race.phase === 'racing') {
    const lapTime = race.time - kart.lapStart;
    if (kart.lap >= 1 && lapTime > 8) {
      kart.lastLap = lapTime;
      if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lapStart = race.time;
    kart.lap = lapNow;
    if (kart.isPlayer && lapNow === race.def.laps) {
      race.banner = 'Final lap!';
      race.bannerT = 2;
      race.events.push('finalLap');
    }
    if (kart.isPlayer && lapNow > 1 && lapNow < race.def.laps) {
      race.banner = `Lap ${lapNow}`;
      race.bannerT = 1.6;
    }
  }
  if (!kart.finished && kart.progress >= race.def.laps * SAMPLES) {
    kart.finished = true;
    kart.finishTime = race.time;
    burst(race, kart.x, kart.y, kart.color, 30, 300, 0.9, 5);
    if (kart.isPlayer) {
      race.playerFinishedAt = race.time;
      race.phase = 'finished';
      race.events.push('finish');
      for (let i = 0; i < 130; i += 1) {
        race.particles.push({
          x: kart.x + (race.rand() - 0.5) * 520, y: kart.y - 260 - race.rand() * 160,
          vx: (race.rand() - 0.5) * 60, vy: 40 + race.rand() * 90,
          life: 2.4, maxLife: 2.4,
          color: ['#ffcf3f', '#ef476f', '#06d6a0', '#118ab2', '#ff8c42'][i % 5],
          size: 5, gravity: 130,
        });
      }
    }
  }
}

function stepProjectiles(race, dt) {
  for (const trap of race.traps) trap.age += dt;
  race.traps = race.traps.filter((trap) => trap.age < 26);
  for (const kart of race.karts) {
    if (kart.finished || kart.spinT > 0) continue;
    for (let i = race.traps.length - 1; i >= 0; i -= 1) {
      const trap = race.traps[i];
      if (trap.owner === kart.id && trap.age < 1.2) continue;
      if ((trap.x - kart.x) ** 2 + (trap.y - kart.y) ** 2 < 34 ** 2) {
        if (hitKart(race, kart, 'datepit')) race.traps.splice(i, 1);
        break;
      }
    }
  }
  for (let i = race.lanterns.length - 1; i >= 0; i -= 1) {
    const lamp = race.lanterns[i];
    lamp.life -= dt;
    const target = race.karts[lamp.target];
    if (target && !target.finished) {
      const want = Math.atan2(target.y - lamp.y, target.x - lamp.x);
      const now = Math.atan2(lamp.vy, lamp.vx);
      const turn = Math.max(-2.7 * dt, Math.min(2.7 * dt, angleWrap(want - now)));
      const speed = Math.min(760, Math.hypot(lamp.vx, lamp.vy) + 420 * dt);
      lamp.vx = Math.cos(now + turn) * speed;
      lamp.vy = Math.sin(now + turn) * speed;
    }
    lamp.x += lamp.vx * dt;
    lamp.y += lamp.vy * dt;
    if (race.rand() < 0.8) {
      race.particles.push({
        x: lamp.x, y: lamp.y, vx: (race.rand() - 0.5) * 40, vy: (race.rand() - 0.5) * 40,
        life: 0.4, maxLife: 0.4, color: '#ffd166', size: 4, gravity: 0,
      });
    }
    let dead = lamp.life <= 0;
    for (const kart of race.karts) {
      if (kart.id === lamp.owner || kart.finished) continue;
      if ((kart.x - lamp.x) ** 2 + (kart.y - lamp.y) ** 2 < 40 ** 2) {
        hitKart(race, kart, 'lantern');
        dead = true;
        break;
      }
    }
    if (dead) race.lanterns.splice(i, 1);
  }
}

function stepCollisions(race) {
  const karts = race.karts;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 52 ** 2 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (52 - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      if (a.falconT > 0 && b.falconT <= 0) hitKart(race, b, 'falcon');
      if (b.falconT > 0 && a.falconT <= 0) hitKart(race, a, 'falcon');
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.42; a.vy += ny * rel * 0.42;
        b.vx -= nx * rel * 0.42; b.vy -= ny * rel * 0.42;
        if ((a.isPlayer || b.isPlayer) && a.bumpCool <= 0) {
          race.events.push('bump');
          a.bumpCool = 0.4;
        }
      }
    }
  }
  // Scenery is solid: palms, rocks and lamps shove you back to the road.
  for (const kart of karts) {
    for (const d of race.track.decor) {
      if (d.kind === 'tires' || d.kind === 'lamp') continue;
      const dx = kart.x - d.x;
      const dy = kart.y - d.y;
      const r = 30 * d.scale;
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r || d2 === 0) continue;
      const dist = Math.sqrt(d2);
      kart.x = d.x + (dx / dist) * r;
      kart.y = d.y + (dy / dist) * r;
      kart.vx *= 0.45;
      kart.vy *= 0.45;
    }
  }
}

/** Advance the whole race one fixed step. `playerInput` drives kart 0. */
export function stepRace(race, playerInput, dt) {
  race.bannerT = Math.max(0, race.bannerT - dt);
  if (race.phase === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 0) race.events.push(after === 0 ? 'go' : 'count');
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.banner = 'GO!';
      race.bannerT = 1.1;
      for (const kart of race.karts) kart.lapStart = 0;
    }
  } else {
    race.time += dt;
  }
  for (const crate of race.track.crates) crate.taken = Math.max(0, crate.taken - dt);

  for (const kart of race.karts) {
    let input;
    if (kart.isPlayer && !kart.finished) input = playerInput;
    else input = aiInput(race, kart);
    if (!kart.isPlayer && race.phase === 'racing' && kart.item && kart.roulette <= 0) {
      kart.itemTimer -= dt;
      if (kart.itemTimer <= 0) {
        input = { ...input, useItem: true };
        kart.itemTimer = 3 + race.rand() * 6;
      }
    }
    stepKart(race, kart, input, dt);
  }
  stepCollisions(race);
  stepProjectiles(race, dt);
  refreshPositions(race);

  for (let i = race.particles.length - 1; i >= 0; i -= 1) {
    const p = race.particles[i];
    p.life -= dt;
    if (p.life <= 0) { race.particles.splice(i, 1); continue; }
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  if (race.particles.length > 900) race.particles.splice(0, race.particles.length - 900);
}

export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

/** Championship points for places 1..8. */
export const CUP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
