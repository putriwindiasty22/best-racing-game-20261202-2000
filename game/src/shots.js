// The screenshot scenes behind ?shot=start|play|end. Each one plays the real race forward
// from a fresh grid for a fixed amount of time, the player steered by the same autopilot the
// rivals use, so the frame is what a real race looks like and the same seed always gives the
// same frame. The start scene shows the whole circuit with the cars on the grid; the play
// scene catches the field mid-corner on lap 2; the end scene shows the results after the
// player takes the chequered flag.

import { STEP } from './config.js';
import { autopilotDrive } from './world.js';
import { SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 15;
const END_LIMIT_SECONDS = 420;

/** Drive the player with the autopilot for `seconds` of race time, then report the screen. */
function driveForward(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const player = world.state.player;
    const drive = player.finished
      ? { throttle: 0, brake: 0, steer: 0, handbrake: false }
      : autopilotDrive(player, world.state.track, 1.06, 0);
    world.step(STEP, drive);
    if (world.state.phase === 'results') break;
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best time to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.startCountdown();
  // Burn off the countdown, then drive: stepping past the lights with no throttle would hand
  // the rivals a head start, so stop the moment the phase turns to race.
  while (world.state.phase === 'countdown') {
    world.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false });
  }
  if (name === 'play') {
    driveForward(world, PLAY_SECONDS);
    return { screen: SCREEN_RACE, best: 0 };
  }
  driveForward(world, END_LIMIT_SECONDS);
  return { screen: world.state.phase === 'results' ? SCREEN_RESULTS : SCREEN_RACE, best: world.state.player.finishTime };
}
