/**
 * menus.js — the full-screen menus: title menu (Start / Instructions), the
 * Instructions page, and the briefing shown before each level.
 *
 * getMenuButtons() is the single source of button layout for these screens;
 * game.js uses it for clicks / keys and the draw functions use it for drawing.
 * Keyboard: W/S or ↑/↓ (and A/D or ←/→) move the selection, Enter activates it.
 */
import { WIDTH, HEIGHT } from './config.js';
import { STATES } from './state.js';
import { rowOfButtons, columnOfButtons, drawButton, isPointerOver } from './buttons.js';
import { PlantPot } from './pot.js';
import { Plant, PLANT_STAGES } from './plant.js';
import { THEME } from './theme.js';

const FONT = 'system-ui, sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

const COLORS = {
  space: THEME.ink,
  title: THEME.title,
  glow: THEME.good,
  text: THEME.text,
  subtle: THEME.textSubtle,
  hint: THEME.textHint,
  key: THEME.warn,
  panel: 'rgba(12, 15, 36, 0.9)',
  edge: 'rgba(92, 110, 200, 0.45)',
};

// ---------- Buttons ----------
export function getMenuButtons(state) {
  switch (state.current) {
    case STATES.MENU:
      return columnOfButtons([
        { id: 'start', label: 'Start', keyHint: 'Enter', action: 'start' },
        { id: 'instructions', label: 'Instructions', keyHint: 'I', action: 'instructions' },
      ], { centerX: WIDTH / 2, y: 318, w: 240, h: 48 });
    case STATES.INSTRUCTIONS:
      return rowOfButtons([
        { id: 'back', label: 'Back', keyHint: 'Esc', action: 'back' },
      ], { centerX: WIDTH / 2, y: HEIGHT - 74, w: 200, h: 44 });
    case STATES.TUTORIAL_INTRO:
      return rowOfButtons([
        { id: 'begin', label: 'Begin Level', keyHint: 'Enter', action: 'begin' },
        { id: 'menu', label: 'Main Menu', keyHint: 'Esc', action: 'menu' },
      ], { centerX: WIDTH / 2, y: HEIGHT - 92, w: 190, h: 46 });
    default:
      return [];
  }
}

/** Mark the selected button (keyboard) as primary so it draws highlighted. */
function withSelection(buttons, selectedIndex) {
  return buttons.map((button, i) => ({ ...button, primary: i === selectedIndex }));
}

function drawMenuButtons(ctx, state, pointer) {
  const buttons = withSelection(getMenuButtons(state), state.menuIndex);
  for (const button of buttons) drawButton(ctx, button, isPointerOver(button, pointer));
}

// ---------- Background ----------
const stars = Array.from({ length: 110 }, (_, i) => ({
  // Deterministic layout (no Math.random) so the menu looks the same every time.
  x: (i * 197.3) % WIDTH,
  y: (i * 89.7 + (i % 7) * 31) % HEIGHT,
  size: 0.5 + ((i * 37) % 15) / 10,
  phase: i * 1.7,
}));

function drawStarfield(ctx, time) {
  ctx.fillStyle = COLORS.space;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#ffffff';
  for (const star of stars) {
    ctx.globalAlpha = 0.45 + 0.45 * Math.sin(time * 1.5 + star.phase);
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

// ---------- Title menu ----------
// A mature plant on display under the title, drawn with the real game sprites.
const showcasePot = new PlantPot(WIDTH / 2 - 28, 210, { plant: new Plant({ stage: PLANT_STAGES.MATURE, hydration: 70 }) });

export function drawTitleMenu(ctx, state, pointer) {
  drawStarfield(ctx, state.animTime);
  text(ctx, 'Space Farmer', WIDTH / 2, 110, { size: 60, bold: true, color: COLORS.title, glow: COLORS.glow });
  text(ctx, 'Grow plants to maturity under limited light and water', WIDTH / 2, 160, { size: 17, color: COLORS.subtle });

  showcasePot.plant.time = state.animTime; // sparkles orbit with the menu clock
  showcasePot.draw(ctx);

  drawMenuButtons(ctx, state, pointer);
  text(ctx, 'W/S or ↑/↓ select  ·  Enter confirm  ·  mouse works too', WIDTH / 2, HEIGHT - 28, { size: 13, color: COLORS.hint });
}

// ---------- Instructions ----------
const CONTROLS = [
  ['A / D  ← / →', 'walk'],
  ['W  ↑', 'thruster: float up (low gravity)'],
  ['S  ↓', 'dive down while floating'],
  ['E', 'fill canister at the tank · water a pot · pull a lever'],
  ['Z / X  or click', 'aim the grow lamp'],
  ['Space', 'lamp on / off'],
  ['R', 'restart the level'],
  ['P / Esc', 'pause'],
];

const RULES = [
  'Plants grow only while BOTH water and light are above their minimum.',
  'Water dries out over time. Too much water slows growth (blue bar: stay in the green band).',
  'The lamp lights only some pots and drains the battery. Switch it off to recharge.',
  'A plant left at 0 water for 5 seconds wilts and dies.',
  'Points: growth stages, debris caught, water and time left. Spills and wilting cost points.',
  'Win: mature the required plants before the timer runs out.',
];

export function drawInstructions(ctx, state, pointer) {
  drawStarfield(ctx, state.animTime);
  text(ctx, 'How to Play', WIDTH / 2, 50, { size: 34, bold: true, color: COLORS.title, glow: COLORS.glow });

  panel(ctx, 60, 84, 400, 330);
  text(ctx, 'CONTROLS', 80, 108, { size: 12, bold: true, color: COLORS.subtle, align: 'left', mono: true });
  CONTROLS.forEach(([keys, action], i) => {
    const y = 140 + i * 34;
    text(ctx, keys, 80, y, { size: 13, bold: true, color: COLORS.key, align: 'left', mono: true });
    wrapText(ctx, action, 220, y, 220, { size: 13, color: COLORS.text });
  });

  panel(ctx, 480, 84, 420, 330);
  text(ctx, 'RULES', 500, 108, { size: 12, bold: true, color: COLORS.subtle, align: 'left', mono: true });
  let y = 136;
  for (const rule of RULES) {
    text(ctx, '•', 500, y, { size: 13, color: COLORS.glow, align: 'left' });
    y = wrapText(ctx, rule, 514, y, 370, { size: 13, color: COLORS.text }) + 14;
  }

  drawMenuButtons(ctx, state, pointer);
}

// ---------- Level briefing ----------
/** Shown before every level: its name, briefing lines from level data, and the goal. */
export function drawLevelIntro(ctx, state, pointer) {
  drawStarfield(ctx, state.animTime);
  const level = state.levelConfig;
  const seconds = level.timer;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const pots = state.entities.pots.length;

  text(ctx, `LEVEL ${state.level}`, WIDTH / 2, 92, { size: 14, bold: true, color: COLORS.subtle, mono: true });
  text(ctx, level.name, WIDTH / 2, 130, { size: 44, bold: true, color: COLORS.title, glow: COLORS.glow });

  let y = 190;
  for (const line of level.intro ?? []) {
    y = wrapText(ctx, line, WIDTH / 2, y, 700, { size: 16, color: COLORS.subtle, align: 'center' }) + 14;
  }

  panel(ctx, WIDTH / 2 - 260, y + 8, 520, 44);
  text(ctx, `Goal: ${level.requiredMature} of ${pots} plants MATURE  ·  Time ${time}`, WIDTH / 2, y + 30, {
    size: 16, bold: true, color: COLORS.glow,
  });

  drawMenuButtons(ctx, state, pointer);
}

// ---------- Helpers ----------
function text(ctx, value, x, y, { size = 14, bold = false, color = COLORS.text, align = 'center', mono = false, glow = null } = {}) {
  ctx.save();
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${mono ? MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 18;
  }
  ctx.fillText(value, x, y);
  ctx.restore();
}

/** Word-wrap `value` into lines no wider than maxWidth. Returns the y of the last line. */
function wrapText(ctx, value, x, y, maxWidth, { size = 14, color = COLORS.text, align = 'left' } = {}) {
  ctx.save();
  ctx.font = `${size}px ${FONT}`;
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  lines.push(line);
  ctx.restore();

  const lineHeight = size + 6;
  lines.forEach((l, i) => text(ctx, l, x, y + i * lineHeight, { size, color, align }));
  return y + (lines.length - 1) * lineHeight;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}
