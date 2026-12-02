/**
 * theme.js — the single art palette and shared drawing helpers.
 *
 * Style: flat vector. Every material has three tones (dark / base / light), and
 * every foreground object gets the same dark "ink" outline so it stands out
 * against the darker, cooler background at a glance.
 *
 * No imports: any module can use this without creating cycles.
 */
export const THEME = Object.freeze({
  // Outline + deep space
  ink: '#0b0d1f',
  spaceDeep: '#04050d',
  space: '#0b0f26',

  // Station background (kept dark and cool so the foreground pops)
  wallDark: '#10142b',
  wall: '#171c3a',
  wallLight: '#222a52',
  floorDark: '#121630',
  floor: '#1d2347',
  floorLight: '#2c3463',

  // Metal (equipment, frames, pipes)
  metalDark: '#363e6c',
  metal: '#56608e',
  metalLight: '#8a95c4',
  metalShine: '#c3cbef',

  // Plants
  stem: '#3fbf6a',
  leafDark: '#2a8f4f',
  leaf: '#4fd17a',
  leafLight: '#9cf0b4',
  leafDry: '#c2b25a',
  stemDry: '#a9a04a',
  bloom: '#7dfcff',
  bloomLight: '#e6feff',
  bud: '#3fd8c0',
  seed: '#d1a56a',
  wilt: '#8a7449',
  wiltDark: '#5e4c2e',

  // Pots and soil
  pot: '#c46a3d',
  potDark: '#94482a',
  potLight: '#e58c5a',
  soilDry: '#6b4a32',
  soilWet: '#2a1a10',

  // Water
  waterDark: '#1f6fd1',
  water: '#4fb4ff',
  waterLight: '#9fdcff',

  // Light and signals
  lampWarm: '#ffd35d',
  lampGlow: '#fff0a8',
  good: '#5dffa0',
  warn: '#ffd35d',
  bad: '#ff6b6b',
  alert: '#ffb15d',
  cold: '#bfe6ff',

  // Farmer suit
  suit: '#e8ecff',
  suitShade: '#9aa3c7',
  visor: '#1d2a5c',

  // Interface
  text: '#e8ecff',
  textSubtle: '#8f9bd6',
  textHint: '#5a6499',
  title: '#c8ffd9',
  panel: 'rgba(10, 13, 32, 0.9)',
  panelEdge: 'rgba(92, 110, 200, 0.5)',
});

/** Outline width used for every foreground object. */
export const INK_WIDTH = 2;

/** Stroke the current path with the shared ink outline. */
export function inkStroke(ctx, width = INK_WIDTH) {
  ctx.save();
  ctx.strokeStyle = THEME.ink;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Fill the current path, then outline it in ink. */
export function fillInk(ctx, color, width = INK_WIDTH) {
  ctx.fillStyle = color;
  ctx.fill();
  inkStroke(ctx, width);
}

/**
 * Soft additive glow (bloom) around a light source.
 * @param {number} intensity  0..1 brightness of the halo core
 */
export function drawGlow(ctx, x, y, radius, color, intensity = 0.6) {
  if (intensity <= 0 || radius <= 0) return;
  const [r, g, b] = hexToRgb(color);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${intensity})`);
  glow.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${intensity * 0.35})`);
  glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

/** Flat elliptical contact shadow that grounds an object on the floor. */
export function drawContactShadow(ctx, x, y, width, alpha = 0.35) {
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, width / 2, Math.max(2, width * 0.09), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
