// Dune Drift Grand Prix — entry point. Owns the screens (menu, race, pause,
// results), the fixed-step loop, and the wiring between input, simulation,
// rendering and sound. ?shot=grid|drift|night|finish stages a screenshot
// scene instead of opening the menu.

import { TRACKS } from './tracks.js';
import { CUP_POINTS, createRace, standings, stepRace } from './race.js';
import { drawHud, drawMenu, drawPause, drawResults, drawWorld, menuLayout } from './render.js';
import { GameAudio } from './audio.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = new Input(canvas);
const audio = new GameAudio();

let W = 1280;
let H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

let screen = 'menu'; // menu | race | pause | results
let selectedTrack = 0;
let race = createRace(TRACKS[0], 3);
let hover = -1;
let raceSeed = 3;
// Grand Prix Cup: all three tracks back to back, points decide the champion.
let cup = null; // { round, points[8], earned[8], final, champion, playerRank, nextName }

if (shotName) {
  const staged = stageShot(shotName, TRACKS);
  race = staged.race;
  screen = staged.screen;
  status.textContent = `Screenshot scene ${shotName}: ${race.def.name}`;
}

function startRace(trackIndex) {
  selectedTrack = trackIndex;
  raceSeed += 1;
  race = createRace(TRACKS[trackIndex], raceSeed);
  screen = 'race';
  audio.ensure();
  audio.startMusic();
  status.textContent = `${race.def.name}: three laps against seven rivals. Good luck!`;
}

function startCup() {
  cup = { round: 0, points: Array(8).fill(0), earned: Array(8).fill(0), final: false, champion: false, playerRank: 8, nextName: '' };
  startRace(0);
  status.textContent = 'Grand Prix Cup, round 1 of 3: Palm Oasis Circuit.';
}

function settleCup() {
  const order = standings(race);
  cup.earned = Array(8).fill(0);
  order.forEach((kart, i) => {
    cup.earned[kart.id] = CUP_POINTS[i];
    cup.points[kart.id] += CUP_POINTS[i];
  });
  cup.final = cup.round >= 2;
  const table = race.karts.map((k) => k.id).sort((a, b) => cup.points[b] - cup.points[a]);
  cup.playerRank = table.indexOf(0) + 1;
  cup.champion = cup.final && cup.playerRank === 1;
  cup.nextName = cup.final ? '' : TRACKS[cup.round + 1].name;
}

function toMenu() {
  cup = null;
  race = createRace(TRACKS[selectedTrack], 3);
  screen = 'menu';
  audio.setEngine(0, false);
}

function hit(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function handleMenu() {
  const layout = menuLayout(W, H);
  hover = -1;
  layout.cards.forEach((card, i) => {
    if (hit(card, input.mouseX, input.mouseY)) hover = i;
  });
  if (hit(layout.start, input.mouseX, input.mouseY)) hover = 3;
  if (hit(layout.cup, input.mouseX, input.mouseY)) hover = 4;
  for (const click of input.takeClicks()) {
    audio.ensure();
    let picked = false;
    layout.cards.forEach((card, i) => {
      if (hit(card, click.x, click.y)) {
        if (selectedTrack !== i) {
          selectedTrack = i;
          race = createRace(TRACKS[i], 3);
        }
        picked = true;
      }
    });
    if (!picked && hit(layout.cup, click.x, click.y)) startCup();
    else if (!picked && hit(layout.start, click.x, click.y)) { cup = null; startRace(selectedTrack); }
  }
  if (input.wasPressed('1', '2', '3')) {
    selectedTrack = Number(['1', '2', '3'].find((k) => input.wasPressed(k))) - 1;
    race = createRace(TRACKS[selectedTrack], 3);
  }
  if (input.wasPressed('g')) startCup();
  else if (input.wasPressed('enter', ' ')) { cup = null; startRace(selectedTrack); }
}

const STEP = 1 / 60;
let accumulator = 0;
let last = performance.now();
let elapsed = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  elapsed += dt;

  if (input.wasPressed('m')) {
    audio.ensure();
    status.textContent = audio.toggleMute() ? 'Sound off' : 'Sound on';
  }

  if (screen === 'menu') {
    handleMenu();
    // The menu backdrop is the live grid, idling under the gantry.
    drawMenu(ctx, race, W, H, elapsed, selectedTrack, hover);
  } else if (screen === 'race' || screen === 'results') {
    if (input.wasPressed('escape', 'p') && screen === 'race') screen = 'pause';
    else if (input.wasPressed('r')) { if (cup) startCup(); else startRace(selectedTrack); }
    else if (screen === 'results' && input.wasPressed('enter')) {
      if (cup && !cup.final) { cup.round += 1; startRace(cup.round); }
      else toMenu();
    }
    input.raceLive = screen === 'race' && race.phase === 'racing';
    const controls = input.controls(W);
    // Screenshot scenes hold their staged frame; only ambient animation runs.
    accumulator += shotName ? 0 : dt;
    let firstStep = true;
    while (accumulator >= STEP) {
      const stepControls = firstStep ? controls : { ...controls, useItem: false };
      firstStep = false;
      stepRace(race, stepControls, STEP);
      accumulator -= STEP;
      for (const event of race.events) audio.cue(event);
      race.events.length = 0;
      if (race.phase === 'finished' && screen === 'race') {
        screen = 'results';
        const place = race.karts[0].position;
        if (cup) {
          settleCup();
          status.textContent = cup.final
            ? (cup.champion ? 'Cup Champion!' : `Cup finished: you are ${cup.playerRank} of 8 on points.`)
            : `Round ${cup.round + 1} done. Next: ${cup.nextName}.`;
        } else {
          status.textContent = place === 1 ? 'You win the Grand Prix!' : `Finished in position ${place} of 8.`;
        }
      }
    }
    drawWorld(ctx, race, W, H, elapsed);
    drawHud(ctx, race, W, H, elapsed, cup ? `CUP round ${cup.round + 1}/3 · you ${cup.points[0]} pts` : '');
    if (screen === 'results') drawResults(ctx, race, W, H, cup);
    const player = race.karts[0];
    audio.setEngine(Math.min(1, player.speed / 640), screen === 'race');
  } else if (screen === 'pause') {
    if (input.wasPressed('escape', 'p')) screen = 'race';
    else if (input.wasPressed('r')) { if (cup) startCup(); else startRace(selectedTrack); }
    else if (input.wasPressed('q')) toMenu();
    drawWorld(ctx, race, W, H, elapsed);
    drawHud(ctx, race, W, H, elapsed);
    drawPause(ctx, W, H);
    audio.setEngine(0, false);
  }
  input.endFrame();
}
requestAnimationFrame(frame);

// A small handle for automated play-testing: state in, nothing out.
window.__duneDrift = {
  get screen() { return screen; },
  get race() { return race; },
  startRace,
  startCup,
  get cup() { return cup; },
  tracks: TRACKS.map((t) => t.name),
};
