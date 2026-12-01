/**
 * levels.js — builds the sprites for each level.
 * Phase 5: both levels use the same showcase layout (all four growth stages).
 * Real per-level layouts, goals and limits come later.
 */
import { FLOOR_Y } from './config.js';
import { Farmer } from './player.js';
import { PlantPot } from './plant.js';
import { WaterTank, Lamp } from './resources.js';

const POT_XS = [340, 430, 520, 610];

/** @returns {{ farmer: Farmer, pots: PlantPot[], tank: WaterTank, lamp: Lamp }} */
export function buildScene(_level) {
  const pots = POT_XS.map((x, stage) => new PlantPot(x, FLOOR_Y - 80, { stage }));
  const potsCenter = (POT_XS[0] + POT_XS[POT_XS.length - 1] + pots[0].w) / 2;

  return {
    farmer: new Farmer(200, FLOOR_Y - 56),
    pots,
    tank: new WaterTank(70, FLOOR_Y - 104, { level: 0.75 }),
    lamp: new Lamp(potsCenter - 32, 150),
  };
}
