/**
 * levels.js — per-level layout configuration and scene building.
 *
 * Each level lists its pot slots as plain { x, y } positions (x = slot center,
 * y = floor line). Use slotRow() for an evenly spaced row, or write positions by hand.
 * `plants` gives the starting plant per slot: a stage name, a Plant options object
 * ({ stage, progress, hydration, light }), or null for an empty slot.
 * The current values are a showcase of every stage until growth rules arrive.
 */
import { FLOOR_Y, CEILING_Y, PLAY_AREA, CONFIG } from './config.js';
import { Player } from './player.js';
import { Plant, PLANT_STAGES } from './plant.js';
import { PlantPot, POT_WIDTH, POT_HEIGHT } from './pot.js';
import { WaterTank, Lamp } from './equipment.js';

const { SEED, SPROUT, GROWING, MATURE, WILTED } = PLANT_STAGES;

export const SLOT_COUNT_RANGE = Object.freeze({ min: 4, max: 6 });

/** Evenly spaced row of slot positions centered on `centerX`. */
export function slotRow({ count, centerX, spacing, y = FLOOR_Y }) {
  const start = centerX - ((count - 1) * spacing) / 2;
  return Array.from({ length: count }, (_, i) => ({ x: start + i * spacing, y }));
}

// ---------- Level layouts ----------
export const LEVEL_LAYOUTS = Object.freeze({
  1: {
    name: 'Tutorial Pod',
    slots: slotRow({ count: 4, centerX: 590, spacing: 110 }),
    plants: [SEED, SPROUT, GROWING, MATURE],
    tank: { x: 50 },
    player: { x: 180 },
    lamp: { y: 140, angle: 0 }, // pivot height; starting aim in degrees (+ = right)
    // Overrides for config.js RESOURCE_RULES:
    // { water: { max, start }, light: { max, start }, canister: { capacity, start } }
    resources: { water: { max: 250, start: 250 } }, // tutorial: a little extra water
  },
  2: {
    name: 'Rationed Bay',
    slots: slotRow({ count: 6, centerX: 590, spacing: 92 }),
    plants: [SEED, SPROUT, { stage: GROWING, hydration: 10 }, MATURE, null, { stage: WILTED, progress: 100 }],
    tank: { x: 50 },
    player: { x: 180 },
    lamp: { y: 140, angle: 0 },
    resources: {}, // defaults for now; the strict Level 2 cap comes with its own phase
  },
});

export function getLayout(level) {
  const layout = LEVEL_LAYOUTS[level];
  if (!layout) throw new Error(`[levels] No layout for level ${level}`);
  return layout;
}

/**
 * Build every sprite for `level`.
 * @returns {{ slots: object[], pots: PlantPot[], player: Player, tank: WaterTank, lamp: Lamp }}
 */
export function buildScene(level) {
  const layout = getLayout(level);
  validateSlots(level, layout.slots);

  const slots = layout.slots.map((pos, index) => {
    const plantConfig = layout.plants[index] ?? null;
    const pot = plantConfig === null
      ? null
      : new PlantPot(pos.x - POT_WIDTH / 2, pos.y - POT_HEIGHT, { plant: createPlant(plantConfig) });
    if (pot) pot.slotIndex = index;
    return { index, x: pos.x, y: pos.y, pot };
  });

  // One aimable lamp hanging over the middle of the slot row. Its narrow beam
  // lights only part of the row, so the player has to swing it between plants.
  const xs = slots.map((slot) => slot.x);
  const rowCenter = (Math.min(...xs) + Math.max(...xs)) / 2;
  const lamp = new Lamp(rowCenter, layout.lamp.y, {
    cordTop: CEILING_Y,
    angle: (layout.lamp.angle ?? 0) * (Math.PI / 180),
    tuning: CONFIG.lamp,
  });

  const tank = new WaterTank(layout.tank.x, 0, { level: 1 }); // gauge follows the reserve each frame
  tank.y = FLOOR_Y - tank.h;
  const player = new Player(layout.player.x, 0);
  player.y = FLOOR_Y - player.h;

  return {
    slots,
    pots: slots.map((slot) => slot.pot).filter(Boolean),
    player,
    tank,
    lamp,
  };
}

/** A stage name ('SEED') or a full options object ({ stage, hydration, … }). */
function createPlant(config) {
  return new Plant(typeof config === 'string' ? { stage: config } : config);
}

/** Catch layout mistakes early: wrong count, overlapping pots, slots outside the room. */
function validateSlots(level, slots) {
  const { min, max } = SLOT_COUNT_RANGE;
  if (slots.length < min || slots.length > max) {
    console.warn(`[levels] Level ${level} has ${slots.length} slots; expected ${min}-${max}`);
  }
  const sorted = [...slots].sort((a, b) => a.x - b.x);
  sorted.forEach((slot, i) => {
    if (slot.x - POT_WIDTH / 2 < PLAY_AREA.left || slot.x + POT_WIDTH / 2 > PLAY_AREA.right) {
      console.warn(`[levels] Level ${level} slot at x=${slot.x} is outside the play area`);
    }
    if (i > 0 && slot.x - sorted[i - 1].x < POT_WIDTH) {
      console.warn(`[levels] Level ${level} slots at x=${sorted[i - 1].x} and x=${slot.x} overlap`);
    }
  });
}
