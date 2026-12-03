// Drawing only: the world's state and the current screen in, pixels out. The camera follows
// the player around the circuit; the title screen pulls back to show the whole Ridge Loop. Flat
// shapes and canvas text: the road with its red-and-white kerbs, the checkered start line, the
// grandstand and the trees, skid marks, dust and sparks, four cars told apart by silhouette and
// colour, and a HUD that stays off the road — lap, position, speed, time and a live minimap.

import { CAR, FIELD, FONT, LAPS, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const VIEW = { width: 1280, height: 720 };
const KERB_DASH = 26;

function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(3).padStart(6, '0')}`;
}

function ordinal(position) {
  return position === 1 ? '1st' : position === 2 ? '2nd' : position === 3 ? '3rd' : `${position}th`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const camera = { x: FIELD.width / 2, y: FIELD.height / 2, scale: 0.45, targetScale: 0.45 };
  const fonts = new Map();

  function font(size, weight) {
    const key = `${weight ?? 400}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? 400} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
  }

  function traceCentreline(track, close) {
    context.beginPath();
    const samples = track.samples;
    context.moveTo(samples[0][0], samples[0][1]);
    for (let index = 1; index < samples.length; index += 1) context.lineTo(samples[index][0], samples[index][1]);
    if (close) context.closePath();
  }

  function drawScenery(track, state) {
    // Grass, mown in alternating bands across the infield.
    context.fillStyle = PALETTE.grassDark;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.grassLight;
    for (let band = 0; band < 12; band += 1) {
      context.fillRect(0, band * 150, FIELD.width, 75);
    }
    // A lake in the infield, and sand runoff outside the hairpin.
    context.fillStyle = PALETTE.water;
    context.beginPath();
    context.ellipse(1500, 950, 190, 110, 0.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.sand;
    context.beginPath();
    context.ellipse(430, 820, 150, 120, -0.3, 0, Math.PI * 2);
    context.fill();
    // Trees scattered away from the road.
    for (let index = 0; index < 46; index += 1) {
      const x = ((index * 613) % 2400) + 90;
      const y = ((index * 397) % 1500) + 90;
      const near = track.nearestIndex(x, y, 0);
      if (near.distance < track.halfWidth + 60) continue;
      if (Math.hypot(x - 1500, y - 950) < 220) continue;
      context.fillStyle = index % 3 === 0 ? PALETTE.treeDark : PALETTE.tree;
      context.beginPath();
      context.arc(x, y, 16 + (index % 3) * 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrack(track) {
    // Kerbs first, as a wide dashed stroke the asphalt then covers the middle of.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.setLineDash([KERB_DASH, KERB_DASH]);
    context.lineDashOffset = 0;
    context.strokeStyle = PALETTE.kerbRed;
    context.lineWidth = track.halfWidth * 2 + 14;
    traceCentreline(track, true);
    context.stroke();
    context.lineDashOffset = KERB_DASH;
    context.strokeStyle = PALETTE.kerbWhite;
    traceCentreline(track, true);
    context.stroke();
    context.setLineDash([]);
    // Asphalt, then a pale edge line.
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.halfWidth * 2;
    traceCentreline(track, true);
    context.stroke();
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 3;
    traceCentreline(track, true);
    context.stroke();
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2;
    context.setLineDash([34, 30]);
    traceCentreline(track, true);
    context.stroke();
    context.setLineDash([]);
    // The checkered start line across the road at sample 0.
    const start = track.start;
    const nx = Math.cos(start.heading + Math.PI / 2);
    const ny = Math.sin(start.heading + Math.PI / 2);
    const squares = 8;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < squares; col += 1) {
        const across = -track.halfWidth + (col + 0.5) * (track.halfWidth * 2 / squares);
        const along = row * 9 - 9;
        context.fillStyle = (row + col) % 2 === 0 ? PALETTE.startWhite : PALETTE.startBlack;
        context.fillRect(
          start.x + Math.cos(start.heading) * along + nx * across - 7,
          start.y + Math.sin(start.heading) * along + ny * across - 7,
          14, 14,
        );
      }
    }
  }

  function drawGrandstand(track) {
    // Beside the main straight: a roofed stand and a tyre wall.
    const start = track.start;
    const nx = Math.cos(start.heading + Math.PI / 2);
    const ny = Math.sin(start.heading + Math.PI / 2);
    const cx = start.x - Math.cos(start.heading) * 120 + nx * (track.halfWidth + 130);
    const cy = start.y - Math.sin(start.heading) * 120 + ny * (track.halfWidth + 130);
    context.save();
    context.translate(cx, cy);
    context.rotate(start.heading);
    context.fillStyle = PALETTE.grandstand;
    context.fillRect(-160, -34, 320, 68);
    context.fillStyle = PALETTE.grandstandRoof;
    context.fillRect(-170, -46, 340, 16);
    context.fillStyle = PALETTE.text;
    for (let seat = 0; seat < 12; seat += 1) context.fillRect(-150 + seat * 26, -22, 14, 40);
    context.restore();
    context.fillStyle = PALETTE.tyreWall;
    for (let tyre = 0; tyre < 10; tyre += 1) {
      context.beginPath();
      context.arc(start.x - Math.cos(start.heading) * (40 + tyre * 34) + nx * (track.halfWidth + 22), start.y - Math.sin(start.heading) * (40 + tyre * 34) + ny * (track.halfWidth + 22), 9, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawSkids(state) {
    context.save();
    for (const skid of state.skids) {
      context.globalAlpha = Math.min(0.55, skid.life * 0.55);
      context.fillStyle = '#1c1c20';
      context.save();
      context.translate(skid.x, skid.y);
      context.rotate(skid.heading);
      context.fillRect(-14, -8, 28, 3);
      context.fillRect(-14, 5, 28, 3);
      context.restore();
    }
    context.restore();
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      context.globalAlpha = particle.kind === 'dust' ? alpha * 0.45 : alpha;
      context.fillStyle = particle.kind === 'dust' ? '#cbb98f' : '#ffd76a';
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size * (particle.kind === 'dust' ? 2 - alpha : 1), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.heading);
    // Shadow, then the body: a nose, a cabin and a rear wing, told apart by colour and number.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.fillRect(-CAR.halfLength + 3, -CAR.halfWidth + 3, CAR.length, CAR.width);
    context.fillStyle = car.body;
    context.beginPath();
    context.roundRect(-CAR.halfLength, -CAR.halfWidth, CAR.length, CAR.width, 6);
    context.fill();
    context.fillStyle = car.trim;
    context.beginPath();
    context.roundRect(-4, -CAR.halfWidth + 3, 12, CAR.width - 6, 3);
    context.fill();
    context.fillStyle = '#10131a';
    context.beginPath();
    context.roundRect(2, -CAR.halfWidth + 4, 8, CAR.width - 8, 3);
    context.fill();
    // Rear wing and headlights.
    context.fillStyle = car.trim;
    context.fillRect(-CAR.halfLength - 2, -CAR.halfWidth - 2, 4, CAR.width + 4);
    context.fillStyle = '#fff6c9';
    context.fillRect(CAR.halfLength - 3, -CAR.halfWidth + 2, 3, 4);
    context.fillRect(CAR.halfLength - 3, CAR.halfWidth - 6, 3, 4);
    // Number on the nose, and a marker above the player so the eye finds its car.
    context.fillStyle = '#ffffff';
    context.font = font(11, 800);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(car.number, -CAR.halfLength + 8, 0);
    context.restore();
    if (car.player) {
      context.save();
      context.translate(car.x, car.y - CAR.halfWidth - 12);
      context.fillStyle = PALETTE.amber;
      context.beginPath();
      context.moveTo(0, 8);
      context.lineTo(-7, -4);
      context.lineTo(7, -4);
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawMinimap(state, x, y, width, height) {
    const track = state.track;
    context.save();
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, width, height, 10);
    context.fill();
    context.stroke();
    const scale = Math.min((width - 24) / FIELD.width, (height - 24) / FIELD.height);
    const ox = x + (width - FIELD.width * scale) / 2;
    const oy = y + (height - FIELD.height * scale) / 2;
    context.strokeStyle = '#9aa0ab';
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(ox + track.samples[0][0] * scale, oy + track.samples[0][1] * scale);
    for (let index = 1; index < track.samples.length; index += 1) {
      context.lineTo(ox + track.samples[index][0] * scale, oy + track.samples[index][1] * scale);
    }
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.body;
      context.beginPath();
      context.arc(ox + car.x * scale, oy + car.y * scale, car.player ? 6 : 4.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#10131a';
      context.lineWidth = 1;
      context.stroke();
    }
    context.restore();
  }

  function drawHud(state, screen) {
    const player = state.player;
    const width = VIEW.width;
    const height = VIEW.height;
    // Top-left: lap and position.
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelBorder;
    context.beginPath();
    context.roundRect(16, 14, 250, 64, 10);
    context.fill();
    context.stroke();
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 44, 26, PALETTE.text, 'left', 800);
    text(ordinal(player.position), 148, 44, 26, player.position === 1 ? PALETTE.green : PALETTE.amber, 'left', 800);
    text('of 4', 206, 44, 18, PALETTE.muted, 'left', 600);
    text(player.finished ? 'FINISHED' : 'RIDGE LOOP', 32, 66, 13, PALETTE.muted, 'left', 600);
    // Top-right: race time and best lap.
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(width - 266, 14, 250, 64, 10);
    context.fill();
    context.stroke();
    text(formatTime(state.raceTime), width - 32, 44, 26, PALETTE.text, 'right', 800);
    text(`BEST LAP ${formatTime(player.bestLap)}`, width - 32, 66, 13, PALETTE.muted, 'right', 600);
    // Bottom-right: the speed readout.
    const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.36);
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(width - 216, height - 96, 200, 80, 10);
    context.fill();
    context.stroke();
    text(String(kmh), width - 66, height - 34, 44, PALETTE.text, 'right', 800);
    text('km/h', width - 30, height - 34, 16, PALETTE.muted, 'right', 600);
    // Speed bar under the number.
    context.fillStyle = 'rgba(255, 255, 255, 0.14)';
    context.fillRect(width - 200, height - 26, 168, 6);
    context.fillStyle = PALETTE.amber;
    context.fillRect(width - 200, height - 26, 168 * Math.min(1, kmh / 200), 6);
    // Bottom-left: the minimap, with the full circuit on it.
    drawMinimap(state, 16, height - 146, 220, 130);
    // Centre messages: the countdown, the final lap, the finish.
    if (screen === SCREEN_COUNTDOWN) {
      const light = Math.ceil(state.countdown / 0.8);
      text(String(Math.max(1, light)), width / 2, height / 2 + 20, 120, light === 1 ? PALETTE.green : PALETTE.red, 'center', 800);
    } else if (state.messageTime > 0 && state.message) {
      context.globalAlpha = Math.min(1, state.messageTime);
      text(state.message, width / 2, 150, 64, state.message === 'GO!' ? PALETTE.green : PALETTE.amber, 'center', 800);
      context.globalAlpha = 1;
    }
    if (screen === SCREEN_RACE && player.lap === LAPS && !player.finished) {
      text('FINAL LAP', width / 2, 120, 30, PALETTE.amber, 'center', 800);
    }
    // Off-track warning.
    if (screen === SCREEN_RACE && player.offTrack) {
      text('OFF TRACK — SLOW DOWN', width / 2, height - 120, 20, PALETTE.red, 'center', 800);
    }
  }

  function drawPanel(x, y, width, height) {
    context.fillStyle = 'rgba(12, 14, 18, 0.82)';
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, width, height, 14);
    context.fill();
    context.stroke();
  }

  function drawTitle(state, best) {
    const width = VIEW.width;
    drawPanel(width / 2 - 330, 56, 660, 240);
    text('SUNSET RIDGE', width / 2, 132, 56, PALETTE.amber, 'center', 800);
    text('GRAND PRIX', width / 2, 188, 56, PALETTE.text, 'center', 800);
    text('Three laps of the Ridge Loop against three rivals.', width / 2, 226, 18, PALETTE.muted, 'center', 600);
    text('Brake early for the hairpin. Mind the kerbs. Win the race.', width / 2, 252, 18, PALETTE.muted, 'center', 600);
    text('↑ / W accelerate    ↓ / S brake    ← → steer    SHIFT drift', width / 2, 282, 15, PALETTE.text, 'center', 600);
    if (best > 0) text(`Best total time: ${formatTime(best)}`, width / 2, 312, 15, PALETTE.green, 'center', 700);
    text('PRESS SPACE OR CLICK TO START', width / 2, 352, 20, PALETTE.text, 'center', 800);
  }

  function drawPaused() {
    drawPanel(VIEW.width / 2 - 220, VIEW.height / 2 - 90, 440, 180);
    text('PAUSED', VIEW.width / 2, VIEW.height / 2 - 16, 44, PALETTE.text, 'center', 800);
    text('Press P or Space to keep racing — R restarts', VIEW.width / 2, VIEW.height / 2 + 30, 16, PALETTE.muted, 'center', 600);
  }

  function drawResults(state, best) {
    const player = state.player;
    const width = VIEW.width;
    // Finished cars in the order they crossed the line; cars still racing after them, by position.
    const order = [...state.cars].sort((a, b) => (a.finishTime || Infinity) - (b.finishTime || Infinity) || a.position - b.position);
    drawPanel(width / 2 - 300, 84, 600, 470);
    const won = player.position === 1;
    text(won ? 'YOU WIN THE GRAND PRIX!' : `FINISHED ${ordinal(player.position)}`, width / 2, 150, 36, won ? PALETTE.green : PALETTE.text, 'center', 800);
    text(`Total time ${formatTime(player.finishTime)}   Best lap ${formatTime(player.bestLap)}`, width / 2, 186, 17, PALETTE.muted, 'center', 600);
    let y = 232;
    for (const car of order) {
      const finished = car.finished;
      text(`${ordinal(car.position)}`, width / 2 - 250, y, 20, car.player ? PALETTE.amber : PALETTE.text, 'left', 800);
      text(car.name + (car.player ? '  (you)' : ''), width / 2 - 190, y, 20, car.player ? PALETTE.amber : PALETTE.text, 'left', 700);
      text(finished ? formatTime(car.finishTime) : '—', width / 2 + 250, y, 20, PALETTE.muted, 'right', 600);
      y += 36;
    }
    text('Lap times', width / 2, y + 8, 15, PALETTE.muted, 'center', 700);
    y += 34;
    player.lapTimes.forEach((lapTime, index) => {
      text(`Lap ${index + 1}`, width / 2 - 120, y, 16, PALETTE.text, 'left', 600);
      text(formatTime(lapTime), width / 2 + 120, y, 16, lapTime === player.bestLap ? PALETTE.green : PALETTE.text, 'right', 700);
      y += 26;
    });
    if (best > 0) text(`Best total time: ${formatTime(best)}`, width / 2, 522, 15, PALETTE.green, 'center', 700);
    text('PRESS ENTER OR CLICK TO RACE AGAIN', width / 2, 556, 17, PALETTE.text, 'center', 800);
  }

  function draw(state, screen, best) {
    resize();
    const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, VIEW.width, VIEW.height);

    // Camera: the whole circuit on the title screen, following the player otherwise.
    const player = state.player;
    if (screen === SCREEN_TITLE) {
      camera.targetScale = Math.min((VIEW.width - 120) / FIELD.width, (VIEW.height - 320) / FIELD.height);
      camera.x = FIELD.width / 2;
      camera.y = FIELD.height / 2 + 60;
    } else {
      camera.targetScale = 1;
      camera.x = player.x;
      camera.y = player.y;
    }
    camera.scale += (camera.targetScale - camera.scale) * 0.08;
    const viewScale = camera.scale;
    const offsetX = VIEW.width / 2 - camera.x * viewScale;
    const offsetY = VIEW.height / 2 - camera.y * viewScale;

    context.save();
    context.translate(offsetX, offsetY);
    context.scale(viewScale, viewScale);
    drawScenery(state.track, state);
    drawTrack(state.track);
    drawGrandstand(state.track);
    drawSkids(state);
    // Cars behind first, so the player reads on top when they overlap.
    const order = [...state.cars].sort((a, b) => (a.player ? 1 : 0) - (b.player ? 1 : 0));
    for (const car of order) drawCar(car);
    drawParticles(state);
    context.restore();

    drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_RESULTS) drawResults(state, best);
  }

  return { draw, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS };
}
