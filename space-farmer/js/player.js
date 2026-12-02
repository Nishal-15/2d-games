/**
 * player.js — the space farmer.
 *
 * Movement model (low gravity):
 *   A/D (←/→)  accelerate horizontally; snappy on the floor, drifty in the air
 *   W (↑)      backpack thruster pushes up against weak gravity
 *   S (↓)      dive down faster while airborne
 * Velocity carries over between frames (inertia) and fades with drag, so the
 * farmer glides a little after letting go. Position is clamped to the play area.
 *
 * Player knows nothing about the keyboard: game.js passes a plain `controls` object.
 */
import { Sprite } from './sprite.js';
import { Animation } from './animation.js';
import { PLAY_AREA, FLOOR_Y, CONFIG } from './config.js';
import { THEME, drawGlow } from './theme.js';
import { moveAndCollide } from './collision.js';

// Movement tuning lives in config.js (CONFIG.player).
const PLAYER_TUNING = CONFIG.player;

/** No buttons held. */
export const IDLE_CONTROLS = Object.freeze({ moveX: 0, up: false, down: false });

// Spritesheet layout when real art is used: idle 0-1, walk 2-5, float 6-7.
const FRAME_OFFSET = { idle: 0, walk: 2, float: 6 };

// Procedural walk cycle: per-frame leg offsets [back, front] and body bob.
const WALK_LEG_X = [[-3, 3], [0, 0], [3, -3], [0, 0]];
const WALK_LEG_LIFT = [[0, -2], [0, 0], [-2, 0], [0, 0]];
const WALK_BOB = [0, 1, 0, 1];

const COLORS = {
  suit: THEME.suit,
  suitShade: THEME.suitShade,
  visor: THEME.visor,
  accent: THEME.good,
  boots: THEME.metalDark,
  outline: THEME.ink,
  flameOuter: THEME.alert,
  flameInner: THEME.lampGlow,
  shadow: 'rgba(0, 0, 0, 0.35)',
  canister: THEME.metal,
  canisterWater: THEME.water,
};

export class Player extends Sprite {
  constructor(x, y) {
    const animations = {
      idle: new Animation({ frames: 2, fps: 2 }),  // breathing bob
      walk: new Animation({ frames: 4, fps: 10 }), // leg cycle, speed-scaled
      float: new Animation({ frames: 2, fps: 12 }), // thruster flicker
    };
    super({
      x,
      y,
      w: 36,
      h: 56,
      color: COLORS.suit,
      imageKey: 'player',
      animation: animations.idle,
      hitbox: { x: 6, y: 1, w: 24, h: 55 }, // helmet to boots; excludes antenna and backpack overhang
    });

    this.animations = animations;
    this.animationName = 'idle';
    this.vx = 0;
    this.vy = 0;
    this.facing = 1; // 1 = right, -1 = left
    this.onGround = true;
    this.thrusting = false;
    this.canisterFill = 0; // 0..1, set by game.js from the carried canister (visual only)
    this.pourTimer = 0;    // seconds left in the current pour animation
  }

  // ---------- Pouring ----------
  /** Play the pour animation, turning to face the pot first. */
  startPour(direction) {
    if (direction) this.facing = direction;
    this.pourTimer = CONFIG.plant.pourDuration;
  }

  get isPouring() {
    return this.pourTimer > 0;
  }

  /** Canister spout in canvas pixels — where water droplets start. */
  get canisterSpout() {
    return { x: this.centerX + this.facing * 15, y: this.y + 35 };
  }

  // ---------- Simulation ----------
  /**
   * @param {{ moveX: -1|0|1, up: boolean, down: boolean }} controls
   * @param {Sprite[]} obstacles  solid sprites that block movement
   */
  update(dt, controls = IDLE_CONTROLS, obstacles = []) {
    this.applyHorizontal(dt, controls.moveX);
    this.applyVertical(dt, controls);

    const hit = moveAndCollide(this, this.vx * dt, this.vy * dt, obstacles, PLAY_AREA);
    this.respondToCollisions(hit);

    if (controls.moveX !== 0) this.facing = controls.moveX;
    this.pourTimer = Math.max(0, this.pourTimer - dt);
    this.updateAnimation(dt);
  }

  applyHorizontal(dt, moveX) {
    const t = PLAYER_TUNING;
    if (moveX !== 0) {
      const accel = this.onGround ? t.groundAccel : t.airAccel;
      this.vx += moveX * accel * dt;
      // Turning around on the floor gets extra grip so it doesn't feel slippery.
      const reversing = Math.sign(this.vx) === -moveX;
      if (this.onGround && reversing) this.vx += moveX * t.groundAccel * dt;
    } else {
      const drag = this.onGround ? t.groundDrag : t.airDrag;
      this.vx *= Math.exp(-drag * dt);
      if (Math.abs(this.vx) < 2) this.vx = 0;
    }
    this.vx = clamp(this.vx, -t.maxSpeed, t.maxSpeed);
  }

  applyVertical(dt, { up, down }) {
    const t = PLAYER_TUNING;
    let accelY = t.gravity;
    if (up) accelY -= t.thrust;
    if (down && !this.onGround) accelY += t.diveAccel;
    this.thrusting = up;

    this.vy += accelY * dt;
    this.vy *= Math.exp(-t.verticalDrag * dt);
    this.vy = clamp(this.vy, -t.maxRise, t.maxFall);
  }

  /** Adjust velocity after walls, obstacles, ceiling or floor stopped the movement. */
  respondToCollisions({ hitX, hitCeiling, landed }) {
    // Walking into something stops you; drifting into it bounces you back a little.
    if (hitX) this.vx = this.onGround ? 0 : -this.vx * PLAYER_TUNING.wallBounce;
    if (hitCeiling) this.vy = Math.max(0, this.vy);

    this.onGround = landed; // floor or the top of a solid obstacle
    if (landed) this.vy = Math.min(0, this.vy);
  }

  updateAnimation(dt) {
    const t = PLAYER_TUNING;
    let name = 'idle';
    if (!this.onGround) name = 'float';
    else if (Math.abs(this.vx) > t.walkThreshold) name = 'walk';

    if (name !== this.animationName) {
      this.animationName = name;
      this.animation = this.animations[name];
      this.animation.reset();
    }
    // Legs cycle faster the faster the farmer walks.
    const rate = name === 'walk' ? Math.max(0.5, Math.abs(this.vx) / t.maxSpeed) : 1;
    this.animation.update(dt * rate);
  }

  // ---------- Drawing ----------
  /** Spritesheet frame: animation offset + frame within that animation. */
  get frame() {
    return FRAME_OFFSET[this.animationName] + this.animation.frame;
  }

  draw(ctx) {
    if (!this.visible) return;
    this.drawFloorShadow(ctx); // grounds the farmer; shrinks while floating (kept with image art)
    super.draw(ctx);
  }

  /** Shadow on the deck that shrinks and fades as the farmer floats higher. */
  drawFloorShadow(ctx) {
    const height = Math.max(0, FLOOR_Y - (this.y + this.h));
    const scale = Math.max(0.3, 1 - height / 300);
    ctx.save();
    ctx.globalAlpha = scale;
    ctx.fillStyle = COLORS.shadow;
    ctx.beginPath();
    ctx.ellipse(this.centerX, FLOOR_Y + 2, 16 * scale, 4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Current body pose for the procedural art. */
  getPose() {
    const f = this.animation.frame;
    const speedRatio = this.vx / PLAYER_TUNING.maxSpeed;

    switch (this.animationName) {
      case 'walk':
        return {
          bob: WALK_BOB[f],
          legX: WALK_LEG_X[f],
          legY: WALK_LEG_LIFT[f],
          armY: WALK_LEG_X[f][0] * -0.7,
          tilt: speedRatio * 0.04,
        };
      case 'float':
        return {
          bob: 0,
          legX: [-1, 1],
          legY: [-3, -1], // legs dangle / tuck slightly
          armY: -3,
          tilt: speedRatio * PLAYER_TUNING.maxTilt,
        };
      default:
        return { bob: f === 1 ? 1 : 0, legX: [0, 0], legY: [0, 0], armY: 0, tilt: 0 };
    }
  }

  /**
   * Drawn in local space: origin at the sprite's top-center, mirrored by `facing`,
   * tilted around the body center.
   */
  drawShape(ctx) {
    const pose = this.getPose();

    ctx.save();
    ctx.translate(this.centerX, this.y + this.h / 2);
    ctx.rotate(pose.tilt);
    ctx.scale(this.facing, 1);
    ctx.translate(0, -this.h / 2);
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 1.5;

    if (this.thrusting) this.drawThrusterFlame(ctx);
    drawLeg(ctx, -11 + pose.legX[0], pose.legY[0]);
    drawLeg(ctx, 2 + pose.legX[1], pose.legY[1]);

    ctx.translate(0, pose.bob);
    this.drawBody(ctx, pose.armY);
    ctx.restore();
  }

  drawBody(ctx, armY) {
    // Backpack (thruster + water pack).
    ctx.fillStyle = COLORS.suitShade;
    ctx.beginPath();
    ctx.roundRect(-18, 22, 9, 18, 3);
    ctx.fill();
    ctx.stroke();

    // Torso with belt stripe.
    ctx.fillStyle = COLORS.suit;
    ctx.beginPath();
    ctx.roundRect(-12, 22, 24, 23, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(-12, 36, 24, 3);

    // Front arm, holding the water canister.
    ctx.fillStyle = COLORS.suitShade;
    ctx.beginPath();
    ctx.roundRect(7, 25 + armY, 7, 14, 3);
    ctx.fill();
    this.drawCanister(ctx, 5, 36 + armY);

    // Helmet, visor and glint.
    ctx.fillStyle = COLORS.suit;
    ctx.beginPath();
    ctx.arc(0, 13, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.visor;
    ctx.beginPath();
    ctx.roundRect(0, 7, 12, 11, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(7, 9, 3, 2);

    // Antenna.
    ctx.strokeStyle = COLORS.suitShade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 2);
    ctx.lineTo(-9, -5);
    ctx.stroke();
    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.arc(-9, -6, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Small jerry can in the hand; the window shows how full it is. Tips forward while pouring. */
  drawCanister(ctx, x, y) {
    const w = 11;
    const h = 12;

    ctx.save();
    if (this.isPouring) {
      // Ease in and out: tip forward, hold, tip back.
      const t = 1 - this.pourTimer / CONFIG.plant.pourDuration;
      const tip = Math.sin(Math.PI * t) * 1.1;
      ctx.translate(x + 2, y + 2); // pivot near the hand
      ctx.rotate(tip);
      ctx.translate(-(x + 2), -(y + 2));
    }

    ctx.fillStyle = COLORS.canister;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(x + 3, y - 3, 5, 3); // cap / handle

    const fillHeight = (h - 4) * Math.max(0, Math.min(1, this.canisterFill));
    ctx.fillStyle = COLORS.canisterWater;
    ctx.fillRect(x + 2, y + h - 2 - fillHeight, w - 4, fillHeight);
    ctx.restore();
  }

  /** Flickering flame below the backpack while W is held. */
  drawThrusterFlame(ctx) {
    const length = 10 + (this.animationName === 'float' ? this.animation.frame * 5 : 0);
    drawGlow(ctx, -13.5, 44 + length * 0.4, 18, THEME.alert, 0.5); // thruster light
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [color, width, scale] of [[COLORS.flameOuter, 5, 1], [COLORS.flameInner, 2.5, 0.6]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-13.5 - width, 40);
      ctx.lineTo(-13.5 + width, 40);
      ctx.lineTo(-13.5, 40 + length * scale);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

// ---------- Helpers ----------
function drawLeg(ctx, x, liftY) {
  ctx.fillStyle = COLORS.suitShade;
  ctx.fillRect(x, 42 + liftY, 9, 10);
  ctx.fillStyle = COLORS.boots;
  ctx.fillRect(x - 1, 51 + liftY, 11, 5);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
