/**
 * debris.js — space debris that breaks in through a hull breach and drifts at a plant.
 *
 * Fairness:
 *   • The whole schedule (spawn times, which plant, size, spin) is generated from the
 *     level's seed when the level loads, so every attempt plays out identically.
 *   • Each piece is telegraphed: the breach blinks and a dashed path to its target shows
 *     for CONFIG.debris.telegraph seconds before it appears.
 *
 * Collision (AABB via collision.js):
 *   debris ↔ player  intercepted: debris destroyed (+points), player knocked back, canister spills
 *   debris ↔ pot     plant hit: hydration and some growth lost
 *   leaves the room  gone
 */
import { Sprite } from './sprite.js';
import { CONFIG, WIDTH, HEIGHT, PILLAR_W } from './config.js';
import { rectsOverlap } from './collision.js';
import { createRng } from './rng.js';
import { THEME, fillInk, drawGlow } from './theme.js';

/** Where debris enters: a breach in the right-hand wall, above the pot row. */
export const BREACH = Object.freeze({ x: WIDTH - PILLAR_W - 8, y: 262 });

const COLORS = {
  rock: THEME.metalLight,
  rockDark: THEME.metalDark,
  hotEdge: THEME.alert,
  breach: THEME.spaceDeep,
  breachRim: THEME.metal,
  warning: THEME.bad,
  path: 'rgba(255, 107, 107, 0.75)',
};

// ---------- The debris sprite ----------
export class Debris extends Sprite {
  constructor({ x, y, vx, vy, size, spin, target }) {
    super({ x: x - size / 2, y: y - size / 2, w: size, h: size, color: COLORS.rock });
    this.vx = vx;
    this.vy = vy;
    this.spin = spin;     // radians per second
    this.angle = 0;
    this.target = target; // the pot it was aimed at (for the HUD / path)
    // Irregular rock outline, fixed per piece (derived from size + spin so it's deterministic).
    this.outline = Array.from({ length: 7 }, (_, i) => 0.7 + 0.3 * Math.abs(Math.sin(i * 2.3 + spin * 5)));
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle += this.spin * dt;
  }

  drawShape(ctx) {
    const r = this.w / 2;
    ctx.save();
    ctx.translate(this.centerX, this.centerY);

    // Faint heat trail behind it.
    const speed = Math.hypot(this.vx, this.vy) || 1;
    ctx.strokeStyle = 'rgba(255, 177, 93, 0.35)';
    ctx.lineWidth = r;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo((-this.vx / speed) * r * 2.5, (-this.vy / speed) * r * 2.5);
    ctx.stroke();

    drawGlow(ctx, 0, 0, r * 2.4, COLORS.hotEdge, 0.4); // re-entry heat: easy to spot
    ctx.rotate(this.angle);
    ctx.beginPath();
    this.outline.forEach((scale, i) => {
      const a = (i / this.outline.length) * Math.PI * 2;
      const px = Math.cos(a) * r * scale;
      const py = Math.sin(a) * r * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    fillInk(ctx, COLORS.rock);
    ctx.strokeStyle = COLORS.hotEdge; // glowing leading rim inside the ink outline
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLORS.rockDark;
    ctx.beginPath();
    ctx.arc(-r * 0.25, -r * 0.2, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ---------- Schedule ----------
/**
 * Pre-roll every debris event for the level from its seed.
 * @param {{ seed: number, firstAt: number, minGap: number, maxGap: number }} config  level data
 * @param {number} levelLength  seconds on the level timer
 */
export function createDebrisState(config, levelLength) {
  if (!config) return null;
  const rng = createRng(config.seed);
  const schedule = [];
  for (let at = config.firstAt; at < levelLength; at += rng.range(config.minGap, config.maxGap)) {
    schedule.push({
      at,                           // seconds into the level the piece appears
      pick: rng.next(),             // which eligible plant it goes for (fraction of the list)
      size: Math.round(rng.range(11, 17)),
      spin: rng.range(-3, 3),
    });
  }
  return {
    schedule,
    nextIndex: 0,
    warning: null, // { entry, target } while the next piece is being telegraphed
    active: [],    // Debris sprites in flight
  };
}

/**
 * Advance the schedule, move debris and resolve collisions.
 * @param {number} elapsed  seconds since the level started
 * @returns {Array<object>} events: warning | caught | hit-plant | missed
 */
export function updateDebris(dt, elapsed, state) {
  const debris = state.debris;
  if (!debris) return [];
  const events = [];

  startWarningIfDue(debris, elapsed, state, events);
  spawnIfDue(debris, elapsed);

  const { player, pots } = state.entities;
  for (let i = debris.active.length - 1; i >= 0; i--) {
    const piece = debris.active[i];
    const event = moveAndResolve(piece, dt, player, pots);
    if (event) {
      debris.active.splice(i, 1);
      events.push(event);
    }
  }
  return events;
}

const DEBRIS_MAX_STEP = 4; // px per collision check: no tunneling past the player or a plant

/**
 * Move one piece in short sub-steps, testing collisions after each, so even a long
 * frame (tab hitch) can't carry it straight through the player or its target.
 * @returns {object|null} caught | hit-plant | missed event, or null while still flying
 */
function moveAndResolve(piece, dt, player, pots) {
  const travel = Math.hypot(piece.vx, piece.vy) * dt;
  const steps = Math.max(1, Math.ceil(travel / DEBRIS_MAX_STEP));
  for (let s = 0; s < steps; s++) {
    piece.update(dt / steps);
    const bounds = piece.getBounds();

    if (rectsOverlap(bounds, player.getBounds())) return { type: 'caught', piece };
    // Only the marked target can be hit: the path preview always tells the truth,
    // even when the flight line passes over a neighbouring pot.
    const target = piece.target;
    if (pots.includes(target) && rectsOverlap(bounds, plantHitZone(target))) {
      return { type: 'hit-plant', piece, pot: target };
    }
    if (bounds.right < 0 || bounds.left > WIDTH || bounds.top > HEIGHT) return { type: 'missed', piece };
  }
  return null;
}

/** Choose the target when the warning starts, so the path preview is honest. */
function startWarningIfDue(debris, elapsed, state, events) {
  const entry = debris.schedule[debris.nextIndex];
  if (!entry || debris.warning || elapsed < entry.at - CONFIG.debris.telegraph) return;

  const eligible = state.entities.pots.filter((pot) => !pot.plant.wilted && !pot.plant.isMature);
  if (eligible.length === 0) {
    debris.nextIndex += 1; // nothing left to threaten: skip this piece
    return;
  }
  const target = eligible[Math.min(eligible.length - 1, Math.floor(entry.pick * eligible.length))];
  debris.warning = { entry, target };
  events.push({ type: 'warning', target });
}

function spawnIfDue(debris, elapsed) {
  const warning = debris.warning;
  if (!warning || elapsed < warning.entry.at) return;

  const aim = aimPoint(warning.target);
  const distance = Math.hypot(aim.x - BREACH.x, aim.y - BREACH.y);
  const speed = CONFIG.debris.speed;
  debris.active.push(new Debris({
    x: BREACH.x,
    y: BREACH.y,
    vx: ((aim.x - BREACH.x) / distance) * speed,
    vy: ((aim.y - BREACH.y) / distance) * speed,
    size: warning.entry.size,
    spin: warning.entry.spin,
    target: warning.target,
  }));
  debris.warning = null;
  debris.nextIndex += 1;
}

/** Debris heads for the leafy part of the plant. */
function aimPoint(pot) {
  return { x: pot.centerX, y: pot.y + 30 };
}

/**
 * What debris actually has to touch to damage a plant: its leaves, not the whole
 * pot sprite. Narrower than the player, so standing in front of a pot guards it.
 */
export function plantHitZone(pot) {
  const left = pot.centerX - 8;
  const top = pot.y + 18;
  return { x: left, y: top, w: 16, h: 36, left, top, right: left + 16, bottom: top + 36 };
}

/** Seconds until the next piece appears (null when none are left). */
export function secondsToDebris(debris, elapsed) {
  const entry = debris?.schedule[debris.nextIndex];
  return entry ? Math.max(0, entry.at - elapsed) : null;
}

// ---------- Drawing ----------
/** Breach in the wall (blinking while a piece is coming), the path preview, and the debris. */
export function drawDebris(ctx, debris, time) {
  if (!debris) return;
  drawBreach(ctx, Boolean(debris.warning), time);
  if (debris.warning) drawPathPreview(ctx, debris.warning.target, time);
  for (const piece of debris.active) piece.draw(ctx);
}

function drawBreach(ctx, warning, time) {
  const { x, y } = BREACH;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, 11, 16, 0, 0, Math.PI * 2);
  fillInk(ctx, COLORS.breachRim);
  ctx.fillStyle = COLORS.breach;
  ctx.beginPath();
  ctx.ellipse(x, y, 7, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  const blinkOn = warning && Math.sin(time * 16) > 0;
  if (blinkOn) {
    drawGlow(ctx, x, y - 24, 22, COLORS.warning, 0.8); // warning beacon
    drawGlow(ctx, x, y, 30, COLORS.warning, 0.25);     // breach lit red
  }
  ctx.fillStyle = blinkOn ? COLORS.warning : 'rgba(255, 107, 107, 0.25)';
  ctx.beginPath();
  ctx.arc(x, y - 24, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/** Dashed line from the breach to the target plant, with a pulsing reticle. */
function drawPathPreview(ctx, target, time) {
  const aim = aimPoint(target);
  ctx.save();
  ctx.strokeStyle = COLORS.path;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -time * 40; // dashes march toward the target
  ctx.beginPath();
  ctx.moveTo(BREACH.x, BREACH.y);
  ctx.lineTo(aim.x, aim.y);
  ctx.stroke();

  ctx.setLineDash([]);
  const r = 12 + Math.sin(time * 10) * 3;
  ctx.beginPath();
  ctx.arc(aim.x, aim.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
