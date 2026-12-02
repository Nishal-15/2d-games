/**
 * results.js — the end-of-level result panel (LEVEL_COMPLETE, WIN, LOSE).
 *
 * Shows the outcome, the reason, key stats, the score breakdown and buttons.
 * getResultButtons() is the single source of button layout: game.js uses it for
 * clicks and keyboard shortcuts, drawResultScreen() uses it for drawing.
 */
import { WIDTH, HEIGHT } from './config.js';
import { STATES } from './state.js';
import { breakdownRows, levelTotal } from './scoring.js';
import { formatPoints } from './popups.js';
import { rowOfButtons, drawButton, isPointerOver } from './buttons.js';
import { THEME } from './theme.js';

const FONT = 'system-ui, sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

const PANEL = { w: 600, h: 440 };
PANEL.x = (WIDTH - PANEL.w) / 2;
PANEL.y = (HEIGHT - PANEL.h) / 2;

const BUTTON = { w: 168, h: 42, gap: 16, bottomPad: 22 };
const ROW_H = 24;

const COLORS = {
  overlay: 'rgba(5, 6, 15, 0.72)',
  panel: 'rgba(12, 15, 36, 0.96)',
  edge: 'rgba(92, 110, 200, 0.55)',
  text: THEME.text,
  subtle: THEME.textSubtle,
  dim: THEME.textHint,
  good: THEME.good,
  bad: THEME.bad,
  warn: THEME.warn,
  title: THEME.title,
  rowStripe: 'rgba(255, 255, 255, 0.04)',
};

// ---------- Buttons ----------
/**
 * Buttons for the current result screen, left to right. The first is the primary
 * action (Enter). `action` is handled by game.js.
 * @returns {Array<{ id, label, keyHint, action, primary, rect }>}
 */
export function getResultButtons(state) {
  return rowOfButtons(buttonDefs(state), {
    centerX: WIDTH / 2,
    y: PANEL.y + PANEL.h - BUTTON.h - BUTTON.bottomPad,
    w: BUTTON.w,
    h: BUTTON.h,
    gap: BUTTON.gap,
  });
}

function buttonDefs(state) {
  switch (state.current) {
    case STATES.LEVEL_COMPLETE:
      return [
        { id: 'next', label: 'Next Level', keyHint: 'Enter', action: 'next' },
        { id: 'restart', label: 'Replay Level', keyHint: 'R', action: 'restart' },
        { id: 'menu', label: 'Main Menu', keyHint: 'Esc', action: 'menu' },
      ];
    case STATES.WIN:
      return [
        { id: 'again', label: 'Play Again', keyHint: 'Enter', action: 'play-again' },
        { id: 'restart', label: 'Replay Level', keyHint: 'R', action: 'restart' },
        { id: 'menu', label: 'Main Menu', keyHint: 'Esc', action: 'menu' },
      ];
    case STATES.LOSE:
      return [
        { id: 'restart', label: 'Restart Level', keyHint: 'Enter / R', action: 'restart' },
        { id: 'menu', label: 'Main Menu', keyHint: 'Esc', action: 'menu' },
      ];
    default:
      return [];
  }
}

// ---------- Drawing ----------
/** Dim the frozen level behind, then draw the panel. `pointer` drives button hover. */
export function drawResultScreen(ctx, state, pointer) {
  const won = state.current !== STATES.LOSE;
  const finalWin = state.current === STATES.WIN;
  const levelName = state.levelConfig?.name ?? '';

  ctx.save();
  // The dim fades in while the panel rises into place with a slight overshoot.
  const appear = Math.min(1, state.stateTime / PANEL_ANIM_TIME);
  ctx.globalAlpha = appear;
  ctx.fillStyle = COLORS.overlay;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.translate(0, (1 - easeOutBack(appear)) * 40);
  drawPanelFrame(ctx, won);

  const cx = WIDTH / 2;
  const title = finalWin ? 'Harvest Complete!' : won ? 'Level Complete' : 'Crop Failed';
  text(ctx, title, cx, PANEL.y + 40, { size: 32, bold: true, color: won ? COLORS.good : COLORS.bad, glow: true });
  text(ctx, `Level ${state.level} · ${levelName}`, cx, PANEL.y + 70, { size: 13, color: COLORS.subtle });
  text(ctx, `${won ? '✓' : '✗'} ${state.outcome?.reason ?? ''}`, cx, PANEL.y + 96, { size: 15, bold: true, color: won ? COLORS.title : COLORS.warn });
  text(ctx, statsLine(state), cx, PANEL.y + 119, { size: 12, color: COLORS.subtle, mono: true });

  const result = won ? state.levelResults.at(-1) : state.levelScore;
  if (result?.cheated) {
    text(ctx, 'DEV CHEATS USED', PANEL.x + PANEL.w - 18, PANEL.y + 18, { size: 10, bold: true, color: COLORS.bad, align: 'right', mono: true });
  }
  let y = drawBreakdown(ctx, breakdownRows(result), PANEL.y + 136, state.stateTime);
  y = drawTotals(ctx, state, result, won, finalWin, y + 6);

  drawButtons(ctx, getResultButtons(state), pointer);
  ctx.restore();
}

function drawPanelFrame(ctx, won) {
  ctx.save();
  ctx.shadowColor = won ? COLORS.good : COLORS.bad;
  ctx.shadowBlur = 24;
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = won ? 'rgba(93, 255, 160, 0.5)' : 'rgba(255, 107, 107, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** "Plants 4/4 needed · Time left 1:12 · Water left 45" */
function statsLine(state) {
  const pots = state.entities?.pots ?? [];
  const mature = pots.filter((pot) => pot.plant.isMature).length;
  const seconds = Math.max(0, Math.ceil(state.timer));
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const water = Math.floor(state.resources.water.amount + state.resources.canister.amount);
  return `Mature ${mature}/${state.requiredMature} needed  ·  Time left ${time}  ·  Water left ${water}`;
}

/** Breakdown rows sliding in one after another. Returns the y below the last row. */
function drawBreakdown(ctx, rows, top, stateTime) {
  const x = PANEL.x + 40;
  const w = PANEL.w - 80;
  rows.forEach((row, i) => {
    const appear = Math.min(1, Math.max(0, (stateTime - i * 0.1) / 0.25));
    if (appear <= 0) return;
    const y = top + i * ROW_H;
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.translate((1 - appear) * 16, 0);
    if (i % 2 === 0) {
      ctx.fillStyle = COLORS.rowStripe;
      ctx.fillRect(x, y, w, ROW_H);
    }
    const mid = y + ROW_H / 2;
    text(ctx, row.label, x + 12, mid, { size: 14, align: 'left' });
    text(ctx, row.detail, x + 190, mid, { size: 12, align: 'left', color: COLORS.subtle, mono: true });
    text(ctx, formatPoints(row.points), x + w - 12, mid, {
      size: 14, bold: true, align: 'right', mono: true, color: pointsColor(row.points),
    });
    ctx.restore();
  });
  return top + rows.length * ROW_H;
}

function drawTotals(ctx, state, result, won, finalWin, top) {
  const x = PANEL.x + 40;
  const w = PANEL.w - 80;
  divider(ctx, x, w, top);

  if (!won) {
    totalRow(ctx, "This level (not kept)", levelTotal(result), top, x, w, COLORS.dim);
    totalRow(ctx, 'Banked from earlier levels', state.bankedScore, top + 24, x, w, COLORS.subtle);
    return top + 48;
  }
  totalRow(ctx, 'Level total', result.total, top, x, w, COLORS.text);
  if (!finalWin) {
    totalRow(ctx, 'Run total', state.score, top + 24, x, w, COLORS.subtle);
    return top + 48;
  }
  const perLevel = state.levelResults.map((r) => `L${r.level} ${r.total}`).join('  ·  ');
  text(ctx, perLevel, x + 12, top + 36, { size: 11, align: 'left', color: COLORS.subtle, mono: true });
  totalRow(ctx, 'FINAL SCORE', state.score, top + 44, x, w, COLORS.title, 20);
  return top + 72;
}

function totalRow(ctx, label, points, top, x, w, color, size = 15) {
  const mid = top + ROW_H / 2;
  text(ctx, label, x + 12, mid, { size, bold: true, align: 'left', color });
  text(ctx, String(points), x + w - 12, mid, { size, bold: true, align: 'right', color, mono: true });
}

function drawButtons(ctx, buttons, pointer) {
  for (const button of buttons) drawButton(ctx, button, isPointerOver(button, pointer));
}

// ---------- Helpers ----------
const PANEL_ANIM_TIME = 0.4; // seconds

/** 0 → 1 with a small overshoot past 1 before settling. */
function easeOutBack(t) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}
function text(ctx, value, x, y, { size = 14, bold = false, color = COLORS.text, align = 'center', mono = false, glow = false } = {}) {
  ctx.save();
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${mono ? MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
  }
  ctx.fillText(value, x, y);
  ctx.restore();
}

function divider(ctx, x, w, y) {
  ctx.strokeStyle = 'rgba(143, 155, 214, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
}

function pointsColor(points) {
  if (points > 0) return COLORS.good;
  if (points < 0) return COLORS.bad;
  return COLORS.dim;
}
