/**
 * equipment.js — sprites for the resource stations: the water tank and the grow lamp.
 * Visuals and collision only; the water/light amounts live in resources.js.
 */
import { Sprite } from './sprite.js';
import { Animation } from './animation.js';
import { FLOOR_Y } from './config.js';
import { THEME, fillInk, drawGlow, drawContactShadow } from './theme.js';

// ---------- Water tank / dispenser ----------
const TANK = {
  body: THEME.metalLight,
  bodyShade: THEME.metal,
  cap: THEME.metalShine,
  legs: THEME.metalDark,
  window: THEME.spaceDeep,
  waterTop: THEME.waterLight,
  waterBottom: THEME.waterDark,
  pipe: THEME.metal,
  idleLight: THEME.bad,
  activeLight: THEME.good,
  stream: THEME.waterLight,
};

// Dispenser nozzle, relative to the tank's top-right corner (x + w, y + h).
const NOZZLE = { pipeY: -44, length: 12, tipX: 9.5, tipY: -28, streamLength: 18 };

/**
 * Station water tank with a dispenser nozzle on its right side.
 * `level` (0..1) drives the window gauge; `dispensing` shows the water stream.
 * The nozzle and stream sit outside the hitbox, so the player can stand right under them.
 */
export class WaterTank extends Sprite {
  constructor(x, y, { level = 1 } = {}) {
    super({
      x,
      y,
      w: 64,
      h: 104,
      color: TANK.body,
      imageKey: 'waterTank',
      animation: new Animation({ frames: 6, fps: 5 }), // rising bubbles
      solid: true, // blocks walking; the player can float up and stand on it
    });
    this.level = level;
    this.dispensing = false;
    this.streamTime = 0;
  }

  update(dt) {
    super.update(dt);
    if (this.dispensing) this.streamTime += dt;
  }

  draw(ctx) {
    if (!this.visible) return;
    drawContactShadow(ctx, this.centerX, this.y + this.h, this.w + 6);
    super.draw(ctx);
    this.drawNozzle(ctx); // kept separate so it stays when an image replaces the body
    if (this.dispensing) this.drawStream(ctx);
  }

  /** Where the water comes out, in canvas pixels. */
  get nozzleTip() {
    return { x: this.x + this.w + NOZZLE.tipX, y: this.y + this.h + NOZZLE.tipY };
  }

  drawNozzle(ctx) {
    const left = this.x + this.w;
    const pipeY = this.y + this.h + NOZZLE.pipeY;

    ctx.beginPath(); // outlet pipe + elbow down to the tip
    ctx.moveTo(left, pipeY);
    ctx.lineTo(left + NOZZLE.length + 1, pipeY);
    ctx.lineTo(left + NOZZLE.length + 1, pipeY + 16);
    ctx.lineTo(left + 6, pipeY + 16);
    ctx.lineTo(left + 6, pipeY + 7);
    ctx.lineTo(left, pipeY + 7);
    ctx.closePath();
    fillInk(ctx, TANK.pipe, 1.5);

    // Status light: green while dispensing, red when idle, with a glow halo.
    const color = this.dispensing ? TANK.activeLight : TANK.idleLight;
    drawGlow(ctx, left + 4, pipeY - 3, this.dispensing ? 16 : 10, color, this.dispensing ? 0.7 : 0.35);
    ctx.beginPath();
    ctx.arc(left + 4, pipeY - 3, 3.5, 0, Math.PI * 2);
    fillInk(ctx, color, 1.2);
  }

  /** Falling water: a thin column with droplets scrolling down. */
  drawStream(ctx) {
    const tip = this.nozzleTip;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = TANK.stream;
    ctx.fillRect(tip.x - 1.5, tip.y, 3, NOZZLE.streamLength);

    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const offset = (this.streamTime * 60 + i * 6) % NOZZLE.streamLength;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y + offset, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawShape(ctx) {
    const { x, y, w, h } = this;

    // Legs, body (with a shaded right side), cap.
    for (const legX of [x + 8, x + w - 16]) {
      ctx.beginPath();
      ctx.rect(legX, y + h - 11, 8, 11);
      fillInk(ctx, TANK.legs, 1.5);
    }

    ctx.beginPath();
    ctx.roundRect(x, y + 8, w, h - 18, 10);
    fillInk(ctx, TANK.body);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = TANK.bodyShade;
    ctx.fillRect(x + w - 12, y + 8, 12, h - 18);
    ctx.restore();

    ctx.beginPath();
    ctx.roundRect(x + 6, y, w - 12, 12, 4);
    fillInk(ctx, TANK.cap);

    this.drawWindow(ctx, { x: x + 12, y: y + 20, w: w - 24, h: h - 42 });
  }

  /** Glass window showing the water level, with bubbles. */
  drawWindow(ctx, win) {
    ctx.fillStyle = TANK.window;
    ctx.beginPath();
    ctx.roundRect(win.x, win.y, win.w, win.h, 6);
    ctx.fill();

    const waterHeight = win.h * Math.max(0, Math.min(1, this.level));
    const waterTop = win.y + win.h - waterHeight;

    ctx.save();
    ctx.clip(); // keep water inside the rounded window

    const gradient = ctx.createLinearGradient(0, waterTop, 0, win.y + win.h);
    gradient.addColorStop(0, TANK.waterTop);
    gradient.addColorStop(1, TANK.waterBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(win.x, waterTop, win.w, waterHeight);

    if (waterHeight > 10) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (let i = 0; i < 3; i++) {
        const rise = (this.frame * 7 + i * 17) % waterHeight;
        ctx.beginPath();
        ctx.arc(win.x + 8 + i * 10, win.y + win.h - rise, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)'; // glass highlight
    ctx.fillRect(win.x + 4, win.y + 4, 4, win.h - 8);
  }
}

// ---------- Aimable grow lamp ----------
const LAMP = {
  cord: THEME.metalDark,
  shade: THEME.metal,
  shadeRim: THEME.metalLight,
  bulbOn: THEME.lampGlow,
  bulbOff: THEME.metalDark,
  beam: [255, 230, 140], // rgb (warm, matches THEME.lampGlow)
  floorGlow: [255, 225, 120],
};
const FLICKER = [1, 0.94, 1, 0.97]; // beam brightness per animation frame
const DEG = Math.PI / 180;
const BULB_OFFSET = 28; // pivot → bulb, along the aim direction

/**
 * A spotlight hanging from a ceiling cord that can be swung left/right.
 *
 *   angle 0 = straight down, positive = toward the right (radians).
 *   The beam is a cone of half-angle `coneHalfAngle`. Inside the inner "core" the
 *   light is full strength; it fades to 0 at the cone edge. Strength also falls off
 *   with distance from the bulb (inverse-square, full strength up to `refDistance`).
 *
 * Aiming is motorized: aim inputs move `targetAngle`, and the head turns toward it
 * at `aimSpeed`, so the beam sweeps instead of snapping.
 * Bounds cover the head only; cord and beam are drawn separately so they stay
 * when an image replaces the head.
 */
export class Lamp extends Sprite {
  constructor(pivotX, pivotY, { on = true, cordTop = 0, angle = 0, tuning } = {}) {
    super({
      x: pivotX - 32,
      y: pivotY,
      w: 64,
      h: 34,
      color: LAMP.shade,
      imageKey: 'lamp',
      animation: new Animation({ frames: FLICKER.length, fps: 8 }),
      solid: true, // the lamp head blocks floating through it
    });
    this.tuning = tuning; // CONFIG.lamp (passed in to keep this file free of config rules)
    this.on = on;
    this.cordTop = cordTop;
    this.angle = this.clampAngle(angle);
    this.targetAngle = this.angle;
  }

  // ---------- Geometry ----------
  get pivot() {
    return { x: this.centerX, y: this.y };
  }

  /** Where the light comes from. */
  get bulb() {
    return {
      x: this.centerX + Math.sin(this.angle) * BULB_OFFSET,
      y: this.y + Math.cos(this.angle) * BULB_OFFSET,
    };
  }

  get coneHalfAngle() {
    return this.tuning.coneHalfAngle * DEG;
  }

  clampAngle(angle) {
    const max = this.tuning.maxAngle * DEG;
    return Math.max(-max, Math.min(max, angle));
  }

  // ---------- Aiming ----------
  /** Swing the target left (-1) or right (+1) for `dt` seconds. */
  nudge(direction, dt) {
    this.targetAngle = this.clampAngle(this.targetAngle + direction * this.tuning.aimSpeed * DEG * dt);
  }

  /** Point the beam at a spot in the room (e.g. a mouse click). */
  aimAt(x, y) {
    const { x: px, y: py } = this.pivot;
    if (y <= py) return; // can't aim at the ceiling
    this.targetAngle = this.clampAngle(Math.atan2(x - px, y - py));
  }

  update(dt) {
    super.update(dt);
    const step = this.tuning.aimSpeed * DEG * dt;
    const delta = this.targetAngle - this.angle;
    this.angle += Math.abs(delta) <= step ? delta : Math.sign(delta) * step;
  }

  /**
   * Light strength (0..1) arriving at a point: angular falloff (core → edge)
   * times distance falloff (inverse-square beyond refDistance). 0 when off.
   */
  intensityAt(x, y) {
    if (!this.on) return 0;
    const bulb = this.bulb;
    const dx = x - bulb.x;
    const dy = y - bulb.y;
    if (dy <= 0) return 0; // above the bulb

    const half = this.coneHalfAngle;
    const offAxis = Math.abs(Math.atan2(dx, dy) - this.angle);
    if (offAxis >= half) return 0;
    const core = half * this.tuning.coreFraction;
    const angular = offAxis <= core ? 1 : 1 - (offAxis - core) / (half - core);

    const distance = Math.hypot(dx, dy);
    const falloff = Math.min(1, (this.tuning.refDistance / distance) ** 2);
    return angular * falloff;
  }

  // ---------- Drawing ----------
  draw(ctx) {
    if (!this.visible) return;
    this.drawCord(ctx);
    if (this.on) this.drawBeam(ctx);
    super.draw(ctx);
  }

  drawCord(ctx) {
    ctx.strokeStyle = LAMP.cord;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.centerX, this.cordTop);
    ctx.lineTo(this.centerX, this.y);
    ctx.stroke();
  }

  /**
   * Two additive cones (soft outer edge + bright core) filled with a radial
   * gradient centered on the bulb, so the glow visibly fades with distance,
   * plus a pool of light where the beam meets the floor.
   */
  drawBeam(ctx) {
    const bulb = this.bulb;
    const strength = FLICKER[this.animation.frame];
    const reach = this.tuning.beamDrawLength;
    const [r, g, b] = LAMP.beam;

    const glow = ctx.createRadialGradient(bulb.x, bulb.y, 4, bulb.x, bulb.y, reach);
    glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.42 * strength})`);
    glow.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${0.16 * strength})`);
    glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glow;
    for (const [spread, alpha] of [[1, 0.55], [this.tuning.coreFraction, 1]]) {
      ctx.globalAlpha = alpha;
      this.traceCone(ctx, bulb, this.coneHalfAngle * spread, reach);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.drawFloorPool(ctx, bulb, strength);
    ctx.restore();
  }

  traceCone(ctx, bulb, halfAngle, reach) {
    ctx.beginPath();
    ctx.moveTo(bulb.x, bulb.y);
    ctx.lineTo(bulb.x + Math.sin(this.angle - halfAngle) * reach, bulb.y + Math.cos(this.angle - halfAngle) * reach);
    ctx.lineTo(bulb.x + Math.sin(this.angle + halfAngle) * reach, bulb.y + Math.cos(this.angle + halfAngle) * reach);
    ctx.closePath();
  }

  /** Elliptical glow on the deck where the beam's axis hits the floor. */
  drawFloorPool(ctx, bulb, strength) {
    const drop = FLOOR_Y - bulb.y;
    const hitX = bulb.x + Math.tan(this.angle) * drop;
    const distance = Math.hypot(hitX - bulb.x, drop);
    const intensity = Math.min(1, (this.tuning.refDistance / distance) ** 2) * strength;
    const radius = Math.tan(this.coneHalfAngle) * distance;
    const [r, g, b] = LAMP.floorGlow;

    const pool = ctx.createRadialGradient(hitX, FLOOR_Y, 2, hitX, FLOOR_Y, radius);
    pool.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.35 * intensity})`);
    pool.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(hitX, FLOOR_Y + 4, radius, radius * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Shade + bulb, rotated about the pivot to match the aim. */
  drawShape(ctx) {
    const { x: px, y: py } = this.pivot;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-this.angle); // canvas rotation is clockwise; our angle is "toward +x"

    ctx.beginPath();
    ctx.rect(-5, -2, 10, 8); // swivel joint
    fillInk(ctx, LAMP.shadeRim, 1.5);

    ctx.beginPath();
    ctx.moveTo(-10, 4);
    ctx.lineTo(10, 4);
    ctx.lineTo(this.w / 2, BULB_OFFSET);
    ctx.lineTo(-this.w / 2, BULB_OFFSET);
    ctx.closePath();
    fillInk(ctx, LAMP.shade);
    ctx.fillStyle = LAMP.shadeRim; // highlight along the left edge
    ctx.beginPath();
    ctx.moveTo(-10, 5);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-this.w / 2 + 9, BULB_OFFSET - 1);
    ctx.lineTo(-this.w / 2 + 2, BULB_OFFSET - 1);
    ctx.closePath();
    ctx.fill();

    if (this.on) drawGlow(ctx, 0, BULB_OFFSET + 2, 44, THEME.lampGlow, 0.55 * FLICKER[this.animation.frame]);
    ctx.beginPath();
    ctx.ellipse(0, BULB_OFFSET, this.w / 2 - 8, 6, 0, 0, Math.PI * 2);
    fillInk(ctx, this.on ? LAMP.bulbOn : LAMP.bulbOff, 1.5);
    ctx.restore();
  }
}
