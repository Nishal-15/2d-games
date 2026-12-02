/**
 * popups.js — floating "+25" / "−50" score text that rises and fades.
 * Popups are plain objects in GameState.popups; visual only.
 */
import { THEME } from './theme.js';

const RISE_SPEED = 34; // px per second
const LIFETIME = 1.3;  // seconds
const POP_TIME = 0.15; // quick scale-up at the start

export const POPUP_COLORS = Object.freeze({
  gain: THEME.good,
  loss: THEME.bad,
  waste: THEME.alert,
});

/** Add a popup. `points` picks the default sign/color; pass `text`/`color` to override. */
export function spawnPopup(popups, x, y, points, { text, color } = {}) {
  popups.push({
    x,
    y,
    text: text ?? formatPoints(points),
    color: color ?? (points >= 0 ? POPUP_COLORS.gain : POPUP_COLORS.loss),
    age: 0,
  });
}

export function formatPoints(points) {
  return points >= 0 ? `+${points}` : `−${Math.abs(points)}`;
}

export function updatePopups(popups, dt) {
  for (let i = popups.length - 1; i >= 0; i--) {
    const popup = popups[i];
    popup.age += dt;
    popup.y -= RISE_SPEED * dt;
    if (popup.age >= LIFETIME) popups.splice(i, 1);
  }
}

export function drawPopups(ctx, popups) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const popup of popups) {
    const fadeStart = LIFETIME * 0.6;
    const alpha = popup.age < fadeStart ? 1 : 1 - (popup.age - fadeStart) / (LIFETIME - fadeStart);
    const scale = popup.age < POP_TIME ? 0.6 + 0.4 * (popup.age / POP_TIME) : 1;

    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `bold ${Math.round(16 * scale)}px system-ui, sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(5, 6, 15, 0.85)'; // dark outline keeps it readable over the beam
    ctx.strokeText(popup.text, popup.x, popup.y);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, popup.x, popup.y);
  }
  ctx.restore();
}
