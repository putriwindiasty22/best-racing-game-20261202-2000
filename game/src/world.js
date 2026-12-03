// The race itself, with no drawing and no browser in it: four cars, their physics, the laps,
// the clock and the finishing order. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react without the world knowing about screens or sound.
//
// A car carries a velocity vector and a heading. Throttle pushes along the heading, steering
// turns the heading, and grip pulls the velocity back toward the heading: on the road the car
// sticks, off the road it slides and slows, and the handbrake loosens the grip so the tail
// steps out. The road's edge is a wall the car scrapes along, losing speed.

import { CAR, CARS, COUNTDOWN, DRIVE, LAPS, RUBBER_BAND, STEP } from './config.js';
import { createTrack } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_SCRAPE = 4;
export const EVENT_OFFTRACK = 8;

const TWO_PI = Math.PI * 2;

/** The smallest signed turn from `from` to `to`, between -PI and PI. */
function angleTo(from, to) {
  let d = (to - from) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  return d;
}

/**
 * The autopilot every rival uses, and the screenshot scenes steer the player with: aim at a
 * point ahead on the centreline, brake for the corner after it, and keep the throttle down.
 * `skill` scales its target speed; `rubberBand` is a signed speed multiplier.
 */
export function autopilotDrive(car, track, skill, rubberBand) {
  const speed = Math.hypot(car.vx, car.vy);
  // Stuck against a wall or beached off the road: reverse out, steering the other way.
  if (speed < 30) car.stuckTimer = (car.stuckTimer ?? 0) + STEP;
  else car.stuckTimer = 0;
  if (car.stuckTimer > 1.2) {
    car.stuckTimer = 0;
    car.recoverTimer = 0.9;
  }
  if ((car.recoverTimer ?? 0) > 0) {
    car.recoverTimer -= STEP;
    const target = track.pointAhead(car.sample, 16);
    const steer = Math.max(-1, Math.min(1, angleTo(car.heading, Math.atan2(target.y - car.y, target.x - car.x)) * 2));
    return { throttle: -1, brake: 0, steer: -steer, handbrake: false };
  }
  const lookAhead = Math.round(14 + speed * 0.055);
  const target = track.pointAhead(car.sample, lookAhead);
  // Brake for the corner ahead: the road's radius over the stretch up to it sets the speed
  // the car can hold through it, so a hairpin is taken slowly and a sweeper flat out.
  const far = track.pointAhead(car.sample, lookAhead + 50);
  const turn = Math.abs(angleTo(track.heading[car.sample], far.heading));
  const arc = (lookAhead + 50) * (track.length / track.total);
  const radius = Math.max(30, arc / Math.max(turn, 0.08));
  const targetSpeed = Math.min(car.topSpeed * skill * (1 + rubberBand), radius * 2.1);
  const steer = Math.max(-1, Math.min(1, angleTo(car.heading, Math.atan2(target.y - car.y, target.x - car.x)) * 2.4));
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed * 1.06 ? 1 : 0;
  return { throttle, brake, steer, handbrake: false };
}

export function createWorld(random) {
  const track = createTrack();
  const cars = [];
  for (let index = 0; index < CARS.length; index += 1) {
    const spec = CARS[index];
    cars.push({
      spec,
      name: spec.name,
      number: spec.number,
      body: spec.body,
      trim: spec.trim,
      topSpeed: spec.topSpeed,
      accel: spec.accel,
      grip: spec.grip,
      player: spec.player,
      x: 0, y: 0, heading: 0, vx: 0, vy: 0,
      sample: 0, offTrack: 0,
      lap: 1, progress: 0, checkpoint: false,
      finished: false, finishTime: 0, position: index + 1,
      lapStart: 0, lapTimes: [], lastLap: 0, bestLap: 0,
      scrape: 0, drift: 0,
    });
  }

  const state = {
    track,
    cars,
    player: cars[0],
    raceTime: 0,
    countdown: 0,
    phase: 'title',
    skids: [],
    particles: [],
    message: '',
    messageTime: 0,
  };

  function reset() {
    for (let index = 0; index < cars.length; index += 1) {
      const car = cars[index];
      const slot = track.gridSlot(index);
      car.x = slot.x;
      car.y = slot.y;
      car.heading = slot.heading;
      car.vx = 0;
      car.vy = 0;
      const near = track.nearestIndex(car.x, car.y, 0);
      car.sample = near.index;
      car.offTrack = 0;
      car.lap = 1;
      car.progress = 0;
      car.checkpoint = false;
      car.finished = false;
      car.finishTime = 0;
      car.position = index + 1;
      car.lapStart = 0;
      car.lapTimes = [];
      car.lastLap = 0;
      car.bestLap = 0;
      car.scrape = 0;
      car.drift = 0;
    }
    state.raceTime = 0;
    state.countdown = 0;
    state.phase = 'title';
    state.skids = [];
    state.particles = [];
    state.message = '';
    state.messageTime = 0;
  }

  function startCountdown() {
    reset();
    state.phase = 'countdown';
    state.countdown = COUNTDOWN.lights * COUNTDOWN.lightSeconds;
  }

  function addSkid(car) {
    const rearX = car.x - Math.cos(car.heading) * CAR.halfLength;
    const rearY = car.y - Math.sin(car.heading) * CAR.halfLength;
    state.skids.push({ x: rearX, y: rearY, heading: car.heading, life: 1 });
    if (state.skids.length > 420) state.skids.splice(0, state.skids.length - 420);
  }

  function addDust(car) {
    state.particles.push({
      x: car.x - Math.cos(car.heading) * CAR.halfLength + (random() - 0.5) * 14,
      y: car.y - Math.sin(car.heading) * CAR.halfLength + (random() - 0.5) * 14,
      vx: -car.vx * 0.12 + (random() - 0.5) * 30,
      vy: -car.vy * 0.12 + (random() - 0.5) * 30,
      life: 0.7, maxLife: 0.7, size: 5 + random() * 5, kind: 'dust',
    });
  }

  function addSparks(car) {
    for (let index = 0; index < 3; index += 1) {
      state.particles.push({
        x: car.x + (random() - 0.5) * CAR.length,
        y: car.y + (random() - 0.5) * CAR.width,
        vx: (random() - 0.5) * 260,
        vy: (random() - 0.5) * 260,
        life: 0.35, maxLife: 0.35, size: 2 + random() * 2, kind: 'spark',
      });
    }
  }

  /** One car's physics for one step. `drive` is { throttle, brake, steer, handbrake }. Returns EVENT_* flags. */
  function stepCar(car, dt, drive) {
    let events = 0;
    const speed = Math.hypot(car.vx, car.vy);
    const forward = Math.cos(car.heading) * car.vx + Math.sin(car.heading) * car.vy;
    const onRoad = car.offTrack === 0;

    // Throttle, brake and reverse, all along the heading.
    if (drive.throttle > 0) {
      car.vx += Math.cos(car.heading) * car.accel * dt;
      car.vy += Math.sin(car.heading) * car.accel * dt;
    } else if (drive.brake > 0 || drive.throttle < 0) {
      if (forward > 12) {
        car.vx -= Math.cos(car.heading) * DRIVE.brake * dt;
        car.vy -= Math.sin(car.heading) * DRIVE.brake * dt;
      } else {
        car.vx -= Math.cos(car.heading) * car.accel * 0.55 * dt;
        car.vy -= Math.sin(car.heading) * car.accel * 0.55 * dt;
      }
    }
    // No reversing past the reverse limit.
    if (forward < -DRIVE.reverseTopSpeed) {
      const scale = -DRIVE.reverseTopSpeed / forward;
      car.vx *= scale;
      car.vy *= scale;
    }

    // Steering bites harder the faster the car goes, and less at the very top end.
    const steerAuthority = Math.min(1, Math.abs(forward) / 90) * (1 - Math.min(0.5, Math.abs(forward) / car.topSpeed * 0.55));
    car.heading += drive.steer * DRIVE.turnRate * steerAuthority * dt * (forward < 0 ? -1 : 1);

    // Grip: pull the velocity toward the heading, and let the tail step out on the handbrake.
    const grip = drive.handbrake ? DRIVE.handbrakeGrip : (onRoad ? car.grip : DRIVE.gripOffTrack);
    const dirX = Math.cos(car.heading);
    const dirY = Math.sin(car.heading);
    const fwdSpeed = dirX * car.vx + dirY * car.vy;
    let latX = car.vx - dirX * fwdSpeed;
    let latY = car.vy - dirY * fwdSpeed;
    const keep = Math.exp(-grip * dt);
    latX *= keep;
    latY *= keep;
    car.vx = dirX * fwdSpeed + latX;
    car.vy = dirY * fwdSpeed + latY;
    car.drift = Math.hypot(latX, latY);

    // Drag, and the off-road speed cap.
    const drag = Math.exp(-(onRoad ? DRIVE.dragOnTrack : DRIVE.dragOffTrack) * dt);
    car.vx *= drag;
    car.vy *= drag;
    const topSpeed = onRoad ? car.topSpeed : DRIVE.offTrackTopSpeed;
    const now = Math.hypot(car.vx, car.vy);
    if (now > topSpeed) {
      car.vx *= topSpeed / now;
      car.vy *= topSpeed / now;
    }

    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // Where the car is on the track, and whether it has left the road.
    const near = track.nearestIndex(car.x, car.y, car.sample);
    car.sample = near.index;
    const wasOff = car.offTrack;
    car.offTrack = near.distance > track.halfWidth - CAR.halfWidth ? 1 : 0;
    if (car.offTrack && !wasOff) events |= EVENT_OFFTRACK;

    // The road's edge: push the car back inside, kill the outward speed, scrape.
    const limit = track.halfWidth - CAR.halfWidth + 6;
    if (near.distance > limit) {
      const point = track.samples[near.index];
      const dx = car.x - point[0];
      const dy = car.y - point[1];
      const d = Math.hypot(dx, dy) || 1;
      car.x = point[0] + (dx / d) * limit;
      car.y = point[1] + (dy / d) * limit;
      const outward = (car.vx * dx + car.vy * dy) / d;
      if (outward > 0) {
        car.vx -= (dx / d) * outward * (1 + DRIVE.wallBounce);
        car.vy -= (dy / d) * outward * (1 + DRIVE.wallBounce);
      }
      car.vx *= DRIVE.scrapeSlowdown;
      car.vy *= DRIVE.scrapeSlowdown;
      if (car.scrape <= 0) {
        addSparks(car);
        events |= EVENT_SCRAPE;
      }
      car.scrape = 0.12;
    }
    if (car.scrape > 0) car.scrape -= dt;

    // Skid marks while the tail is out, dust while off the road.
    if (car.drift > 130 && speed > 170) addSkid(car);
    if (car.offTrack && speed > 120 && random() < 0.5) addDust(car);
    return events;
  }

  /** Lap counting: crossing the start line counts only after the halfway checkpoint. Returns EVENT_* flags. */
  function stepLaps(car, dt, events) {
    let lapEvents = 0;
    const fraction = track.fraction(car.sample);
    if (fraction > 0.45 && fraction < 0.55) car.checkpoint = true;
    const wasFraction = car._fraction ?? fraction;
    if (wasFraction > 0.9 && fraction < 0.1 && car.checkpoint) {
      car.checkpoint = false;
      const lapTime = state.raceTime - car.lapStart;
      car.lapStart = state.raceTime;
      car.lastLap = lapTime;
      if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapTimes.push(lapTime);
      if (car.lap === LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
        car.lap = LAPS;
        lapEvents |= EVENT_FINISH;
      } else {
        car.lap += 1;
        lapEvents |= EVENT_LAP;
      }
    }
    car._fraction = fraction;
    car.progress = (car.finished ? LAPS : car.lap - 1) * track.length + track.distance[car.sample];
    return lapEvents;
  }

  function stepPositions() {
    const order = [...cars].sort((a, b) => b.progress - a.progress);
    for (let index = 0; index < order.length; index += 1) order[index].position = index + 1;
  }

  function stepParticles(dt) {
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const skid of state.skids) skid.life -= dt * 0.12;
    state.skids = state.skids.filter((s) => s.life > 0);
  }

  /**
   * One fixed step. `drive` is the player's input for this step; rivals drive themselves.
   * Returns EVENT_* flags. During the countdown and after the finish the cars hold still.
   */
  function step(dt, drive) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.raceTime = 0;
        for (const car of cars) car.lapStart = 0;
        state.message = 'GO!';
        state.messageTime = 1.1;
      }
      return events;
    }
    if (state.phase !== 'race') return events;

    state.raceTime += dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    const player = cars[0];
    const leaderProgress = Math.max(...cars.map((c) => c.progress));
    for (let index = 0; index < cars.length; index += 1) {
      const car = cars[index];
      if (car.finished) {
        // A finished car coasts around the lap it is on, out of the way, and its progress
        // keeps counting past the line: the finishing order is the order cars cross it, so a
        // car that finished earlier must stay ahead of one that finishes later.
        const cruise = autopilotDrive(car, track, 0.45, 0);
        events |= stepCar(car, dt, cruise);
        // Never let the progress fall back when the car crosses the line again while coasting.
        car.progress = Math.max(car.progress, LAPS * track.length + track.distance[car.sample]);
        continue;
      }
      if (car.player) {
        events |= stepCar(car, dt, drive);
      } else {
        const gap = leaderProgress - car.progress;
        const band = gap > RUBBER_BAND.range ? RUBBER_BAND.behindBoost : (car.progress > player.progress + RUBBER_BAND.range ? -RUBBER_BAND.aheadCut : 0);
        const skill = 0.97 + index * 0.01;
        events |= stepCar(car, dt, autopilotDrive(car, track, skill, band));
      }
      events |= stepLaps(car, dt);
    }
    stepPositions();
    stepParticles(dt);

    if (player.finished && state.phase === 'race') {
      state.phase = 'results';
      state.message = '';
    }
    return events;
  }

  reset();
  return { state, reset, startCountdown, step, STEP };
}
