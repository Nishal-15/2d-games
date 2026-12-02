/**
 * buttons.js — on-canvas buttons shared by the menu, result panel and HUD.
 * A button is plain data: { id, label, keyHint, action, primary, rect: { x, y, w, h } }.
 * Layout functions in each screen module return these, so the same list drives
 * both drawing and click / keyboard handling.
 */
import { THEME } from './theme.js';

const FONT = 'system-ui, sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

const COLORS = {
  primary: THEME.good,
  primaryText: THEME.ink,
  primaryHint: 'rgba(10, 12, 31, 0.7)',
  plain: 'rgba(255, 255, 255, 0.06)',
  plainHover: 'rgba(255, 255, 255, 0.14)',
  edge: 'rgba(92, 110, 200, 0.55)',
  text: THEME.text,
  hint: THEME.textHint,
};

/** Lay out buttons of equal width in a centered row. */
export function rowOfButtons(defs, { centerX, y, w, h, gap = 16 }) {
  const totalW = defs.length * w + (defs.length - 1) * gap;
  const startX = centerX - totalW / 2;
  return defs.map((def, i) => ({ primary: i === 0, ...def, rect: { x: startX + i * (w + gap), y, w, h } }));
}

/** Lay out buttons of equal width in a centered column. */
export function columnOfButtons(defs, { centerX, y, w, h, gap = 14 }) {
  return defs.map((def, i) => ({ primary: i === 0, ...def, rect: { x: centerX - w / 2, y: y + i * (h + gap), w, h } }));
}

export function buttonAt(buttons, x, y) {
  return buttons.find(({ rect }) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) ?? null;
}

export function isPointerOver(button, pointer) {
  if (!pointer?.over) return false;
  const { x, y, w, h } = button.rect;
  return pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
}

/**
 * @param {boolean} highlighted  hovered by the mouse or selected with the keyboard
 * @param {{ compact?: boolean }} [options]  compact: single-line label for small HUD buttons
 */
export function drawButton(ctx, button, highlighted, { compact = false } = {}) {
  const { x, y, w, h } = button.rect;
  ctx.save();
  ctx.shadowColor = COLORS.primary;
  ctx.shadowBlur = highlighted ? 16 : 0;
  ctx.fillStyle = button.primary ? COLORS.primary : highlighted ? COLORS.plainHover : COLORS.plain;
  ctx.globalAlpha = button.primary && !highlighted ? 0.88 : 1;
  ctx.strokeStyle = button.primary || highlighted ? COLORS.primary : COLORS.edge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, compact ? 6 : 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (compact) {
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillStyle = button.primary ? COLORS.primaryText : COLORS.text;
    ctx.fillText(button.keyHint ? `${button.label} (${button.keyHint})` : button.label, x + w / 2, y + h / 2 + 0.5);
  } else {
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = button.primary ? COLORS.primaryText : COLORS.text;
    ctx.fillText(button.label, x + w / 2, y + h / 2 - (button.keyHint ? 5 : 0));
    if (button.keyHint) {
      ctx.font = `10px ${MONO}`;
      ctx.fillStyle = button.primary ? COLORS.primaryHint : COLORS.hint;
      ctx.fillText(button.keyHint, x + w / 2, y + h / 2 + 11);
    }
  }
  ctx.restore();
}
