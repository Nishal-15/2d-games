/**
 * scoring.js — score rules and the per-level score breakdown.
 *
 * During a level:   + stage points          each time a plant sprouts / grows / matures
 *                   − wasted water penalty  water that overflowed a full plant
 *                   − wilt penalty          each plant that dies
 * At level end:     + water-left bonus      unused water in the tank and canister
 *                   + time-left bonus       whole seconds left on the timer
 *
 * A level's score lives in a plain "level score" object so it can be shown as a
 * breakdown and stored per level. All values come from CONFIG.scoring.
 */
import { CONFIG } from './config.js';

export function createLevelScore() {
  return {
    stagePoints: 0,
    stageCount: 0,
    debrisCaught: 0,
    debrisPoints: 0,
    wastedWater: 0,  // water units
    wastePenalty: 0, // points (positive number, subtracted)
    wiltCount: 0,
    wiltPenalty: 0,  // points (positive number, subtracted)
    waterLeft: 0,
    waterBonus: 0,
    timeLeft: 0,
    timeBonus: 0,
    finished: false, // end bonuses applied
    cheated: false,  // a dev-panel cheat was used this level (shown on the result screen)
  };
}

// ---------- Events during play (each returns the point change, for popups) ----------
export function scoreStage(levelScore, stage) {
  const points = CONFIG.scoring.stagePoints[stage] ?? 0;
  levelScore.stagePoints += points;
  levelScore.stageCount += 1;
  return points;
}

export function scoreDebrisCatch(levelScore) {
  const points = CONFIG.scoring.debrisCaught;
  levelScore.debrisCaught += 1;
  levelScore.debrisPoints += points;
  return points;
}

export function scoreWilt(levelScore) {
  const penalty = CONFIG.scoring.wiltPenalty;
  levelScore.wiltCount += 1;
  levelScore.wiltPenalty += penalty;
  return -penalty;
}

/** Penalty is recomputed from the running total so small spills still add up. */
export function scoreWaste(levelScore, wastedWater) {
  if (wastedWater <= 0) return 0;
  const before = levelScore.wastePenalty;
  levelScore.wastedWater += wastedWater;
  levelScore.wastePenalty = Math.round(levelScore.wastedWater * CONFIG.scoring.wastedWaterPenalty);
  return before - levelScore.wastePenalty;
}

// ---------- End of level ----------
/** Apply the water-left and time-left bonuses once. Returns the bonus added. */
export function scoreEndBonuses(levelScore, { waterLeft, timeLeft }) {
  if (levelScore.finished) return 0;
  levelScore.finished = true;
  levelScore.waterLeft = Math.floor(waterLeft);
  levelScore.waterBonus = Math.floor(waterLeft * CONFIG.scoring.waterLeftBonus);
  levelScore.timeLeft = Math.floor(timeLeft);
  levelScore.timeBonus = levelScore.timeLeft * CONFIG.scoring.timeLeftBonus;
  return levelScore.waterBonus + levelScore.timeBonus;
}

/**
 * A level's points never go below 0: penalties still show in full in the breakdown,
 * but a bad level can't eat into points banked from earlier levels (and the HUD
 * never has to display a negative score).
 */
export function levelTotal(levelScore) {
  const raw = levelScore.stagePoints + levelScore.debrisPoints + levelScore.waterBonus + levelScore.timeBonus
    - levelScore.wastePenalty - levelScore.wiltPenalty;
  return Math.max(0, raw);
}

/**
 * Rows for the score breakdown screen: { label, detail, points }.
 * End bonuses only appear once the level has been finished.
 */
export function breakdownRows(levelScore) {
  const rows = [
    { label: 'Growth stages', detail: `${levelScore.stageCount} reached`, points: levelScore.stagePoints },
  ];
  if (levelScore.debrisCaught > 0) {
    rows.push({ label: 'Debris caught', detail: `${levelScore.debrisCaught} pieces`, points: levelScore.debrisPoints });
  }
  if (levelScore.finished) {
    rows.push(
      { label: 'Water left', detail: `${levelScore.waterLeft} units`, points: levelScore.waterBonus },
      { label: 'Time left', detail: `${levelScore.timeLeft}s`, points: levelScore.timeBonus },
    );
  }
  rows.push(
    { label: 'Wasted water', detail: `${Math.round(levelScore.wastedWater)} units`, points: -levelScore.wastePenalty },
    { label: 'Wilted plants', detail: `${levelScore.wiltCount}`, points: -levelScore.wiltPenalty },
  );
  return rows;
}
