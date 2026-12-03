// Every tuning number, colour and the circuit's shape in one place. The world is a fixed
// 2600x1700 area; the renderer follows the player car, so no rule below depends on the screen.
//
// The Ridge Loop: a closed circuit with a long main straight, a fast sweeper, a hairpin and an
// S-bend, so corners reward braking early and different cars play differently on each sector.

export const FIELD = { width: 2600, height: 1700 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** Cars on the grid, player included. */
export const CAR_COUNT = 4;

/** Half the road's width, in world units. */
export const TRACK_HALF_WIDTH = 58;

/** Control points of the closed centreline, in order around the circuit. The start line sits
 * mid-way along the main straight, and the last corner sweeps in from the north-west, so the
 * control polyline never reverses direction and the spline holds a drivable radius everywhere. */
export const CONTROL_POINTS = [
  [900, 1450], [2000, 1450], [2330, 1230], [2400, 950], [2220, 700],
  [2050, 480], [1650, 360], [1250, 330], [900, 400], [620, 560],
  [480, 850], [450, 1150], [620, 1330],
];

/** How many samples the smooth centreline is cut into. */
export const TRACK_SAMPLES = 720;

/** The four cars: the player first, then the rivals, each with its own colour and skill. */
export const CARS = [
  { name: 'Amber Comet', body: '#ff9f1c', trim: '#7a3b00', number: '7', topSpeed: 540, accel: 400, grip: 8.5, player: true },
  { name: 'Tide Runner', body: '#2ec4b6', trim: '#0b3d39', number: '12', topSpeed: 528, accel: 385, grip: 8.2, player: false },
  { name: 'Violet Storm', body: '#9b5de5', trim: '#341a5e', number: '23', topSpeed: 534, accel: 392, grip: 8.4, player: false },
  { name: 'Ember Dash', body: '#ef476f', trim: '#57101f', number: '44', topSpeed: 522, accel: 380, grip: 8.0, player: false },
];

/** Car body size, in world units. */
export const CAR = { length: 36, width: 19, halfLength: 18, halfWidth: 9.5 };

/** Physics: how the car answers the controls. */
export const DRIVE = {
  brake: 760,
  reverseTopSpeed: 160,
  turnRate: 2.9,
  dragOnTrack: 0.22,
  dragOffTrack: 1.15,
  gripOffTrack: 3.4,
  handbrakeGrip: 2.4,
  offTrackTopSpeed: 250,
  wallBounce: 0.55,
  scrapeSlowdown: 0.94,
};

/** Rubber-banding: how much faster a car behind the leader runs, and slower one ahead runs. */
export const RUBBER_BAND = { behindBoost: 0.07, aheadCut: 0.05, range: 900 };

/** The countdown before the lights go out. */
export const COUNTDOWN = { lights: 3, lightSeconds: 0.8 };

export const PALETTE = {
  backdrop: '#20241c',
  grassLight: '#5d8a3c',
  grassDark: '#547e36',
  sand: '#c9a86a',
  asphalt: '#3c3f45',
  asphaltEdge: '#2e3138',
  kerbRed: '#d64541',
  kerbWhite: '#f2ede4',
  startWhite: '#f5f2ea',
  startBlack: '#22242a',
  line: '#f5f2ea',
  tyreWall: '#e8e4da',
  tree: '#2f6b2a',
  treeDark: '#265623',
  grandstand: '#8a6f4d',
  grandstandRoof: '#b8452f',
  water: '#3f7f9e',
  panel: 'rgba(16, 18, 24, 0.72)',
  panelBorder: 'rgba(255, 255, 255, 0.16)',
  text: '#f5f2ea',
  muted: '#c9c4b4',
  amber: '#ff9f1c',
  green: '#7bd88a',
  red: '#ff5d5d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-ridge-gp.best';
