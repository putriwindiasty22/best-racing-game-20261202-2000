// The circuit: a smooth closed centreline through the control points, sampled into a dense
// polyline, with everything a car needs to know where it is on the track — the nearest sample,
// how far along the lap that is, the road's direction there, and whether a point is on the road.
// Nothing here draws or steps the race; it only answers geometry questions.

import { CONTROL_POINTS, TRACK_HALF_WIDTH, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = CONTROL_POINTS;
  const count = points.length;
  const samples = [];
  const perSegment = TRACK_SAMPLES / count;
  for (let segment = 0; segment < count; segment += 1) {
    const p0 = points[(segment - 1 + count) % count];
    const p1 = points[segment];
    const p2 = points[(segment + 1) % count];
    const p3 = points[(segment + 2) % count];
    for (let step = 0; step < perSegment; step += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, step / perSegment));
    }
  }
  return samples;
}

export function createTrack() {
  const samples = buildSamples();
  const total = samples.length;
  // Distance along the lap to each sample, and the lap's total length.
  const distance = new Float64Array(total + 1);
  for (let index = 0; index < total; index += 1) {
    const next = samples[(index + 1) % total];
    distance[index + 1] = distance[index] + Math.hypot(next[0] - samples[index][0], next[1] - samples[index][1]);
  }
  const length = distance[total];
  // The road's direction at each sample, from the sample after it.
  const heading = new Float64Array(total);
  for (let index = 0; index < total; index += 1) {
    const next = samples[(index + 1) % total];
    heading[index] = Math.atan2(next[1] - samples[index][1], next[0] - samples[index][0]);
  }

  /** Distance from a point to the sample, squared. */
  function dist2(index, x, y) {
    const dx = samples[index][0] - x;
    const dy = samples[index][1] - y;
    return dx * dx + dy * dy;
  }

  /**
   * The nearest sample to (x, y), searched in a window around `hint` so a car moving forward
   * never jumps to a far part of the lap. Falls back to a full scan when the hint is stale.
   */
  function nearestIndex(x, y, hint) {
    const window = 48;
    let best = hint;
    let bestDist = dist2(hint, x, y);
    for (let offset = -window; offset <= window; offset += 1) {
      const index = (hint + offset + total) % total;
      const d = dist2(index, x, y);
      if (d < bestDist) {
        bestDist = d;
        best = index;
      }
    }
    if (bestDist > TRACK_HALF_WIDTH * TRACK_HALF_WIDTH * 9) {
      for (let index = 0; index < total; index += 1) {
        const d = dist2(index, x, y);
        if (d < bestDist) {
          bestDist = d;
          best = index;
        }
      }
    }
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  /** A point on the centreline `ahead` samples past `index`, with its heading. */
  function pointAhead(index, ahead) {
    const at = (index + ahead) % total;
    return { x: samples[at][0], y: samples[at][1], heading: heading[at], index: at };
  }

  /** The grid slot for a car: two rows of two, just behind the start line. */
  function gridSlot(slot) {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const behind = 46 + row * 52;
    const at = (total - Math.round(behind / (length / total))) % total;
    const point = samples[at];
    const angle = heading[at];
    const nx = Math.cos(angle + Math.PI / 2);
    const ny = Math.sin(angle + Math.PI / 2);
    return { x: point[0] + nx * side * 26, y: point[1] + ny * side * 26, heading: angle };
  }

  return {
    samples,
    total,
    length,
    distance,
    heading,
    halfWidth: TRACK_HALF_WIDTH,
    nearestIndex,
    pointAhead,
    gridSlot,
    /** The start line is sample 0: the point and heading there. */
    start: { x: samples[0][0], y: samples[0][1], heading: heading[0] },
    /** How far along the lap a sample is, as a fraction of the lap. */
    fraction(index) {
      return distance[index] / length;
    },
  };
}
