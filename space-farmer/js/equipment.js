/**
 * equipment.js — sprites for the resource stations: the water tank and the grow lamp.
 * Visuals and collision only; the water/light amounts live in resources.js.
 */
import { Sprite } from './sprite.js';
import { Animation } from './animation.js';
import { FLOOR_Y } from './config.js';

// ---------- Water tank / dispenser ----------
const TANK = {
  body: '#7f8bb8',
  cap: '#a3aed6',
  legs: '#3a4170',
  window: '#0d1230',
  waterTop: '#7dd3ff',
  waterBottom: '#1f6fd1',
  pipe: '#5a648f',
  idleLight: '#ff6b6b',
  activeLight: '#5dffa0',
  stream: '#7dd3ff',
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

    ctx.fillStyle = TANK.pipe;
    ctx.fillRect(left, pipeY, NOZZLE.length, 7);    // outlet pipe
    ctx.fillRect(left + 6, pipeY, 7, 16);           // elbow down to the tip

    // Status light: green while dispensing, red when idle.
    ctx.save();
    const color = this.dispensing ? TANK.activeLight : TANK.idleLight;
    ctx.shadowColor = color;
    ctx.shadowBlur = this.dispensing ? 8 : 0;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(left + 4, pipeY - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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

    // Legs, body, cap.
    ctx.fillStyle = TANK.legs;
    ctx.fillRect(x + 8, y + h - 10, 8, 10);
    ctx.fillRect(x + w - 16, y + h - 10, 8, 10);

    ctx.fillStyle = TANK.body;
    ctx.beginPath();
    ctx.roundRect(x, y + 8, w, h - 18, 10);
    ctx.fill();

    ctx.fillStyle = TANK.cap;
    ctx.beginPath();
    ctx.roundRect(x + 6, y, w - 12, 12, 4);
    ctx.fill();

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

// ---------- Grow lamp ----------
const LAMP = {
  cord: '#3a4170',
  shade: '#5a648f',
  bulbOn: '#fff3b0',
  bulbOff: '#444a6b',
  beam: [255, 230, 140], // rgb
};
const FLICKER = [1, 0.92, 1, 0.96]; // beam brightness per animation frame

/**
 * Hangs from a ceiling cord. Its bounds cover only the lamp head; the cord and
 * light beam are drawn separately so they stay when an image replaces the head.
 */
export class Lamp extends Sprite {
  constructor(x, y, { on = true, cordTop = 0, beamBottom = FLOOR_Y, beamHalfWidth = 150 } = {}) {
    super({
      x,
      y,
      w: 64,
      h: 34,
      color: LAMP.shade,
      imageKey: 'lamp',
      animation: new Animation({ frames: FLICKER.length, fps: 8 }),
      solid: true, // the lamp head blocks floating through it
    });
    this.on = on;
    this.cordTop = cordTop;
    this.beamBottom = beamBottom;
    this.beamHalfWidth = beamHalfWidth;
  }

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

  /** Additive light cone from the bulb down to the floor. */
  drawBeam(ctx) {
    const { x, y, w, h, centerX } = this;
    const [r, g, b] = LAMP.beam;
    const strength = FLICKER[this.animation.frame];

    const gradient = ctx.createLinearGradient(0, y + h, 0, this.beamBottom);
    gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.35 * strength})`);
    gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + h - 4);
    ctx.lineTo(x + w - 10, y + h - 4);
    ctx.lineTo(centerX + this.beamHalfWidth, this.beamBottom);
    ctx.lineTo(centerX - this.beamHalfWidth, this.beamBottom);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawShape(ctx) {
    const { x, y, w, h, centerX } = this;

    ctx.fillStyle = LAMP.shade;
    ctx.beginPath();
    ctx.moveTo(centerX - 10, y);
    ctx.lineTo(centerX + 10, y);
    ctx.lineTo(x + w, y + h - 6);
    ctx.lineTo(x, y + h - 6);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    if (this.on) {
      ctx.shadowColor = LAMP.bulbOn;
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = this.on ? LAMP.bulbOn : LAMP.bulbOff;
    ctx.beginPath();
    ctx.ellipse(centerX, y + h - 6, w / 2 - 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
