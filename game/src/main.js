// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The race
// moves between five screens: title, countdown, race, paused and results.
//
// ?seed=N fixes the race. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let lastLap = 1;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastLap = 1;
    announce('Lights out in three. Get ready.');
  }

  function finishRace() {
    screen = SCREEN_RESULTS;
    const player = world.state.player;
    if (player.finishTime > 0 && (best === 0 || player.finishTime < best)) {
      best = player.finishTime;
      saveBest(best);
    }
    announce(`Finished ${player.position === 1 ? 'first' : `in position ${player.position}`}. Total time ${player.finishTime.toFixed(3)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSED || screen === SCREEN_RESULTS)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_RACE;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE || screen === SCREEN_PAUSED) return;
    const drive = {
      throttle: input.throttle(),
      brake: input.throttle() < 0 ? 1 : 0,
      steer: input.steer(),
      handbrake: input.handbrake(),
    };
    const events = world.step(STEP, drive);
    const player = world.state.player;
    // The world flags a lap or a finish for any car; only the player's own count as news.
    if (player.lap !== lastLap && !player.finished) {
      lastLap = player.lap;
      announce(player.lap === 3 ? 'Final lap.' : `Lap ${player.lap} of 3.`);
    }
    if ((events & EVENT_FINISH) && player.finished) finishRace();
    if (screen === SCREEN_COUNTDOWN && world.state.phase === 'race') screen = SCREEN_RACE;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Ridge Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
