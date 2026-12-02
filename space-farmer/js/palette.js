/**
 * palette.js — shared status colors and labels for the HUD and in-world UI.
 */
import { CONDITIONS } from './growth.js';

/** The three-step traffic-light scale used by every HUD bar. */
export const THRESHOLD_COLORS = Object.freeze({
  green: '#5dffa0',
  yellow: '#ffd35d',
  red: '#ff6b6b',
});

/**
 * Green while healthy, yellow below `warnAt`, red below `dangerAt` (ratios 0..1).
 */
export function thresholdColor(ratio, { warnAt = 0.5, dangerAt = 0.25 } = {}) {
  if (ratio < dangerAt) return THRESHOLD_COLORS.red;
  if (ratio < warnAt) return THRESHOLD_COLORS.yellow;
  return THRESHOLD_COLORS.green;
}

export const SEVERITY_COLORS = Object.freeze({
  good: THRESHOLD_COLORS.green,
  warn: THRESHOLD_COLORS.yellow,
  bad: THRESHOLD_COLORS.red,
  done: '#7dfcff',
  dead: '#6b6f8f',
});

/** Short player-facing description and severity for each plant condition. */
export const CONDITION_INFO = Object.freeze({
  [CONDITIONS.GROWING]: { text: 'Growing', severity: 'good' },
  [CONDITIONS.LOW_LIGHT]: { text: 'Slow: low light', severity: 'warn' },
  [CONDITIONS.OVERWATERED]: { text: 'Slow: too wet', severity: 'warn' },
  [CONDITIONS.THIRSTY]: { text: 'Stalled: needs water', severity: 'bad' },
  [CONDITIONS.DARK]: { text: 'Stalled: needs light', severity: 'bad' },
  [CONDITIONS.DRYING]: { text: 'Drying out!', severity: 'bad' },
  [CONDITIONS.COLD]: { text: 'Stalled: too cold (heater)', severity: 'bad' },
  [CONDITIONS.FLARE]: { text: 'Scorched: solar flare!', severity: 'bad' },
  [CONDITIONS.MATURE]: { text: 'Ready to harvest', severity: 'done' },
  [CONDITIONS.DEAD]: { text: 'Dead', severity: 'dead' },
});

export const STAGE_COLORS = Object.freeze({
  SEED: '#c9a26b',
  SPROUT: '#a6ff9d',
  GROWING: '#5dffa0',
  MATURE: '#7dfcff',
  WILTED: '#ff6b6b',
});
