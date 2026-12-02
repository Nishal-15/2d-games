/**
 * station.js — the single-screen station backdrop and the plant-pot slot pads.
 *
 * Draw order each frame:
 *   1. drawViewportSpace  live starfield (3 parallax layers + twinkle) and a slow planet, clipped to the window
 *   2. static layer       walls, ceiling, pillars, pipes, window frame, metal floor —
 *                         painted ONCE to an offscreen canvas with the window cut out
 *   3. drawStatusLights   small blinking LEDs
 * Uses GameState.animTime, so everything freezes while paused.
 */
import { WIDTH, HEIGHT, FLOOR_Y, CEILING_Y, PILLAR_W } from './config.js';
import { THEME, drawGlow } from './theme.js';
import { getRenderScale } from './display.js';

// ---------- Layout ----------
export const VIEWPORT = Object.freeze({ x: 250, y: 66, w: 460, h: 190, radius: 18 });
export const SLOT_PAD_WIDTH = 72;

// Background tones from the shared palette: darker and cooler than anything
// interactive, so plants, equipment and the farmer read instantly.
const COLORS = {
  wallTop: THEME.wallDark,
  wallBottom: THEME.wall,
  seam: THEME.ink,
  panelHighlight: 'rgba(255, 255, 255, 0.04)',
  rivet: THEME.metalDark,
  ceiling: THEME.spaceDeep,
  ceilingBeam: THEME.wall,
  ceilingLight: 'rgba(207, 214, 255, 0.3)',
  pillar: THEME.wallLight,
  pillarEdge: THEME.metalDark,
  pipe: THEME.metalDark,
  pipeHighlight: THEME.metal,
  vent: THEME.spaceDeep,
  frame: THEME.metalDark,
  frameInner: THEME.metal,
  glare: 'rgba(255, 255, 255, 0.05)',
  spaceTop: THEME.spaceDeep,
  spaceBottom: THEME.space,
  planetLight: '#8f7bff',
  planetDark: '#22175a',
  planetRing: 'rgba(200, 190, 255, 0.35)',
  floorTop: THEME.floorLight,
  floorBottom: THEME.floorDark,
  floorSeam: THEME.ink,
  floorLip: THEME.metal,
  kickplate: THEME.floor,
  hazardA: THEME.warn,
  hazardB: THEME.wallDark,
  padTop: THEME.floorLight,
  padEdge: THEME.metal,
  padEmpty: THEME.good,
  padLabel: THEME.metalLight,
};

// ---------- Public API ----------
/**
 * Full station backdrop. `time` = seconds of unpaused game time.
 * @param {object} [environment]  flare phase + shield shutter (environment.js), if the level has them
 */
export function drawStation(ctx, time, environment = null) {
  drawViewportSpace(ctx, time);
  if (environment?.hazards.solarFlares) drawViewportHazards(ctx, time, environment);
  ctx.drawImage(getStaticLayer(), 0, 0, WIDTH, HEIGHT); // window frame sits on top of the shutter
  drawStatusLights(ctx, time);
}

// ---------- Viewport: solar flares and the shade-shield shutter ----------
const FLARE_COLORS = { warning: [255, 80, 60], active: [255, 200, 120] };
const SHUTTER = { slat: THEME.metal, slatEdge: THEME.metalDark, slatHeight: 14 };

/** Red pulse while a flare is coming, blinding glare while it hits, shutter rolled over the glass. */
function drawViewportHazards(ctx, time, environment) {
  const v = VIEWPORT;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(v.x, v.y, v.w, v.h, v.radius);
  ctx.clip();

  const phase = environment.flarePhase;
  if (phase === 'WARNING' || phase === 'ACTIVE') {
    const [r, g, b] = phase === 'ACTIVE' ? FLARE_COLORS.active : FLARE_COLORS.warning;
    const strength = phase === 'ACTIVE' ? 0.75 + 0.15 * Math.sin(time * 20) : 0.25 + 0.2 * Math.sin(time * 8);
    const glare = ctx.createRadialGradient(v.x + v.w * 0.75, v.y + v.h * 0.3, 10, v.x + v.w * 0.75, v.y + v.h * 0.3, v.w);
    glare.addColorStop(0, `rgba(255, 255, 255, ${strength})`);
    glare.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, ${strength * 0.8})`);
    glare.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${strength * 0.25})`);
    ctx.fillStyle = glare;
    ctx.fillRect(v.x, v.y, v.w, v.h);
  }

  // Shutter: slats roll down from the top as the shield closes.
  const covered = v.h * environment.shutter;
  for (let y = v.y; y < v.y + covered; y += SHUTTER.slatHeight) {
    const h = Math.min(SHUTTER.slatHeight, v.y + covered - y);
    ctx.fillStyle = SHUTTER.slat;
    ctx.fillRect(v.x, y, v.w, h);
    ctx.fillStyle = SHUTTER.slatEdge;
    ctx.fillRect(v.x, y + h - 2, v.w, 2);
  }
  ctx.restore();
}

/**
 * Slot pads on the floor. Occupied pads get a metal edge; empty ones a green
 * "plant here" marker. `slots` come from levels.js ({ index, x, y, pot }).
 */
export function drawSlots(ctx, slots) {
  for (const slot of slots) {
    const left = slot.x - SLOT_PAD_WIDTH / 2;

    ctx.fillStyle = COLORS.padTop;
    ctx.strokeStyle = slot.pot ? COLORS.padEdge : COLORS.padEmpty;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(left, slot.y - 4, SLOT_PAD_WIDTH, 10, 3);
    ctx.fill();
    ctx.stroke();

    if (!slot.pot) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(slot.x - 28, slot.y - 36, 56, 30);
      ctx.restore();
    }

    ctx.fillStyle = COLORS.padLabel;
    ctx.font = 'bold 11px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`SLOT ${slot.index + 1}`, slot.x, slot.y + 12);
  }
}

// ---------- Viewport: parallax starfield ----------
// Far layers are dim, small and slow; near layers bright, bigger and faster.
const STAR_LAYERS = [
  { count: 70, speed: 3, minSize: 0.6, maxSize: 1.1, brightness: 0.45 },
  { count: 32, speed: 9, minSize: 1.0, maxSize: 1.6, brightness: 0.7 },
  { count: 12, speed: 20, minSize: 1.6, maxSize: 2.4, brightness: 1 },
].map((layer) => ({
  ...layer,
  stars: Array.from({ length: layer.count }, () => ({
    x: Math.random() * VIEWPORT.w, // window-local coordinates
    y: Math.random() * VIEWPORT.h,
    size: layer.minSize + Math.random() * (layer.maxSize - layer.minSize),
    phase: Math.random() * Math.PI * 2,
    twinkleRate: 1 + Math.random() * 3,
  })),
}));

const PLANET = { radius: 46, speed: 1.2, startOffset: 140, heightRatio: 0.62 };

function drawViewportSpace(ctx, time) {
  const v = VIEWPORT;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(v.x, v.y, v.w, v.h, v.radius);
  ctx.clip();

  const sky = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
  sky.addColorStop(0, COLORS.spaceTop);
  sky.addColorStop(1, COLORS.spaceBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(v.x, v.y, v.w, v.h);

  drawPlanet(ctx, time);

  ctx.fillStyle = '#ffffff';
  for (const layer of STAR_LAYERS) {
    const drift = layer.speed * time;
    for (const star of layer.stars) {
      const x = v.x + wrap(star.x - drift, v.w);
      const y = v.y + star.y;
      ctx.globalAlpha = layer.brightness * (0.55 + 0.45 * Math.sin(time * star.twinkleRate + star.phase));
      ctx.fillRect(x, y, star.size, star.size);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Ringed planet drifting slower than every star layer (the farthest object). */
function drawPlanet(ctx, time) {
  const v = VIEWPORT;
  const { radius } = PLANET;
  const travel = v.w + radius * 2;
  const x = v.x + v.w + radius - wrap(time * PLANET.speed + PLANET.startOffset, travel);
  const y = v.y + v.h * PLANET.heightRatio;

  const shade = ctx.createRadialGradient(x - radius * 0.4, y - radius * 0.4, radius * 0.1, x, y, radius);
  shade.addColorStop(0, COLORS.planetLight);
  shade.addColorStop(1, COLORS.planetDark);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = COLORS.planetRing;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 1.7, radius * 0.35, -0.25, 0, Math.PI * 2);
  ctx.stroke();
}

// ---------- Blinking status LEDs ----------
const STATUS_LIGHTS = [
  { x: PILLAR_W / 2, y: 120, color: THEME.good, rate: 0.7 },
  { x: WIDTH - PILLAR_W / 2, y: 120, color: THEME.bad, rate: 0.45 },
  { x: 815, y: 176, color: THEME.warn, rate: 1.1 },
];

/** Blinking LEDs with a soft bloom halo while lit. */
function drawStatusLights(ctx, time) {
  for (const light of STATUS_LIGHTS) {
    const on = wrap(time * light.rate, 1) < 0.5;
    if (on) drawGlow(ctx, light.x, light.y, 16, light.color, 0.6);
    ctx.save();
    ctx.globalAlpha = on ? 1 : 0.25;
    ctx.fillStyle = light.color;
    ctx.beginPath();
    ctx.arc(light.x, light.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ---------- Static layer (painted once) ----------
let staticLayer = null;
let staticLayerScale = 0;

/**
 * The never-changing parts of the station, painted once at the current render scale
 * (so they stay crisp on high-DPI screens) and repainted only if that scale changes.
 */
function getStaticLayer() {
  const scale = getRenderScale();
  if (!staticLayer || staticLayerScale !== scale) {
    staticLayer = document.createElement('canvas');
    staticLayer.width = Math.round(WIDTH * scale);
    staticLayer.height = Math.round(HEIGHT * scale);
    const layerCtx = staticLayer.getContext('2d');
    layerCtx.scale(scale, scale);
    paintStaticLayer(layerCtx);
    staticLayerScale = scale;
  }
  return staticLayer;
}

function paintStaticLayer(ctx) {
  paintBackWall(ctx);
  paintPipes(ctx);
  paintVent(ctx, 775, 110, 80, 50);
  paintCeiling(ctx);
  paintPillar(ctx, 0);
  paintPillar(ctx, WIDTH - PILLAR_W);
  cutViewport(ctx);
  paintViewportFrame(ctx);
  paintFloor(ctx);
}

function paintBackWall(ctx) {
  const wall = ctx.createLinearGradient(0, CEILING_Y, 0, FLOOR_Y);
  wall.addColorStop(0, COLORS.wallTop);
  wall.addColorStop(1, COLORS.wallBottom);
  ctx.fillStyle = wall;
  ctx.fillRect(0, CEILING_Y, WIDTH, FLOOR_Y - CEILING_Y);

  // Riveted panels.
  const panelW = 128;
  const panelH = (FLOOR_Y - CEILING_Y) / 4;
  for (let y = CEILING_Y; y < FLOOR_Y - 1; y += panelH) {
    for (let x = 0; x < WIDTH; x += panelW) {
      ctx.strokeStyle = COLORS.seam;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, panelW, panelH);

      ctx.fillStyle = COLORS.panelHighlight;
      ctx.fillRect(x + 2, y + 2, panelW - 4, 2);

      ctx.fillStyle = COLORS.rivet;
      for (const [rx, ry] of [[7, 7], [panelW - 7, 7], [7, panelH - 7], [panelW - 7, panelH - 7]]) {
        ctx.beginPath();
        ctx.arc(x + rx, y + ry, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Kickplate where the wall meets the floor.
  ctx.fillStyle = COLORS.kickplate;
  ctx.fillRect(0, FLOOR_Y - 12, WIDTH, 12);
}

function paintPipes(ctx) {
  for (const { y, thickness } of [{ y: 336, thickness: 9 }, { y: 352, thickness: 6 }]) {
    ctx.fillStyle = COLORS.pipe;
    ctx.fillRect(0, y, WIDTH, thickness);
    ctx.fillStyle = COLORS.pipeHighlight;
    ctx.fillRect(0, y + 1, WIDTH, 1.5);
  }
  ctx.fillStyle = COLORS.pipeHighlight; // brackets
  for (let x = 90; x < WIDTH; x += 150) ctx.fillRect(x, 332, 8, 30);
}

function paintVent(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.vent;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = COLORS.pipe;
  for (let slat = y + 7; slat < y + h - 4; slat += 8) ctx.fillRect(x + 6, slat, w - 12, 3);
}

function paintCeiling(ctx) {
  ctx.fillStyle = COLORS.ceiling;
  ctx.fillRect(0, 0, WIDTH, CEILING_Y);
  ctx.fillStyle = COLORS.ceilingBeam;
  for (let x = 40; x < WIDTH; x += 160) ctx.fillRect(x, 0, 14, CEILING_Y);
  ctx.fillStyle = COLORS.ceilingLight;
  ctx.fillRect(WIDTH / 2 - 160, 14, 320, 5);
  ctx.fillStyle = COLORS.pillarEdge;
  ctx.fillRect(0, CEILING_Y - 3, WIDTH, 3);
}

function paintPillar(ctx, x) {
  ctx.fillStyle = COLORS.pillar;
  ctx.fillRect(x, CEILING_Y, PILLAR_W, FLOOR_Y - CEILING_Y);
  ctx.fillStyle = COLORS.pillarEdge;
  ctx.fillRect(x === 0 ? PILLAR_W - 2 : x, CEILING_Y, 2, FLOOR_Y - CEILING_Y);
  paintHazardStripes(ctx, x, FLOOR_Y - 52, PILLAR_W, 40);
}

function paintHazardStripes(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = COLORS.hazardB;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = COLORS.hazardA;
  for (let offset = -h; offset < w + h; offset += 16) {
    ctx.beginPath();
    ctx.moveTo(x + offset, y + h);
    ctx.lineTo(x + offset + 8, y + h);
    ctx.lineTo(x + offset + 8 + h, y);
    ctx.lineTo(x + offset + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Punch a transparent hole so the live starfield drawn underneath shows through. */
function cutViewport(ctx) {
  const v = VIEWPORT;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.roundRect(v.x, v.y, v.w, v.h, v.radius);
  ctx.fill();
  ctx.restore();

  // Faint diagonal glare on the glass (drawn over the stars).
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(v.x, v.y, v.w, v.h, v.radius);
  ctx.clip();
  ctx.fillStyle = COLORS.glare;
  for (const [start, width] of [[60, 50], [130, 18]]) {
    ctx.beginPath();
    ctx.moveTo(v.x + start, v.y + v.h);
    ctx.lineTo(v.x + start + width, v.y + v.h);
    ctx.lineTo(v.x + start + width + 120, v.y);
    ctx.lineTo(v.x + start + 120, v.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function paintViewportFrame(ctx) {
  const v = VIEWPORT;

  // Mullions split the glass into three panes.
  ctx.fillStyle = COLORS.frame;
  for (const fraction of [1 / 3, 2 / 3]) ctx.fillRect(v.x + v.w * fraction - 3, v.y, 6, v.h);

  ctx.strokeStyle = COLORS.frame;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(v.x, v.y, v.w, v.h, v.radius);
  ctx.stroke();

  ctx.strokeStyle = COLORS.frameInner;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(v.x + 6, v.y + 6, v.w - 12, v.h - 12, v.radius - 6);
  ctx.stroke();

  ctx.fillStyle = COLORS.frameInner; // bolts along top and bottom
  for (let x = v.x + 30; x < v.x + v.w - 20; x += 40) {
    for (const y of [v.y, v.y + v.h]) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Metal deck plates with perspective seams fanning toward the viewer. */
function paintFloor(ctx) {
  const deck = ctx.createLinearGradient(0, FLOOR_Y, 0, HEIGHT);
  deck.addColorStop(0, COLORS.floorTop);
  deck.addColorStop(1, COLORS.floorBottom);
  ctx.fillStyle = deck;
  ctx.fillRect(0, FLOOR_Y, WIDTH, HEIGHT - FLOOR_Y);

  ctx.strokeStyle = COLORS.floorSeam;
  ctx.lineWidth = 2;
  for (const y of [FLOOR_Y + 32, FLOOR_Y + 68]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }

  const centerX = WIDTH / 2;
  const spread = 1.6; // how much seams fan out by the bottom edge
  for (let x = centerX % 96; x <= WIDTH; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, FLOOR_Y);
    ctx.lineTo(centerX + (x - centerX) * spread, HEIGHT);
    ctx.stroke();
  }

  ctx.fillStyle = COLORS.floorLip; // front lip of the back wall
  ctx.fillRect(0, FLOOR_Y, WIDTH, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillRect(0, FLOOR_Y + 3, WIDTH, 4);

  ctx.fillStyle = COLORS.rivet;
  for (let x = 24; x < WIDTH; x += 48) {
    ctx.beginPath();
    ctx.arc(x, FLOOR_Y + 14, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- Helpers ----------
/** Positive modulo: keeps scrolling values inside [0, size). */
function wrap(value, size) {
  return ((value % size) + size) % size;
}
