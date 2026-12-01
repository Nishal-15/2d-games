/**
 * levels.js — per-level layout configuration and scene building.
 *
 * Each level lists its pot slots as plain { x, y } positions (x = slot center,
 * y = floor line). Use slotRow() for an evenly spaced row, or write positions by hand.
 * `plants` gives the starting growth stage per slot (null = empty slot);
 * the current values are a showcase until growth rules arrive.
 */
import { WIDTH, FLOOR_Y } from './config.js';
import { CEILING_Y } from './station.js';
import { Farmer } from './player.js';
import { PlantPot, POT_WIDTH, POT_HEIGHT } from './plant.js';
import { WaterTank, Lamp } from './resources.js';

export const SLOT_COUNT_RANGE = Object.freeze({ min: 4, max: 6 });
const PLAY_AREA = Object.freeze({ left: 34, right: WIDTH - 34 }); // inside the side pillars
const LAMP_BEAM_MARGIN = 50; // beam reaches this far past the outer slots

/** Evenly spaced row of slot positions centered on `centerX`. */
export function slotRow({ count, centerX, spacing, y = FLOOR_Y }) {
  const start = centerX - ((count - 1) * spacing) / 2;
  return Array.from({ length: count }, (_, i) => ({ x: start + i * spacing, y }));
}

// ---------- Level layouts ----------
export const LEVEL_LAYOUTS = Object.freeze({
  1: {
    slots: slotRow({ count: 4, centerX: 590, spacing: 110 }),
    plants: [0, 1, 2, 3],
    tank: { x: 50 },
    farmer: { x: 180 },
    lamp: { y: 150 },
  },
  2: {
    slots: slotRow({ count: 6, centerX: 590, spacing: 92 }),
    plants: [0, 1, 2, 3, null, 1],
    tank: { x: 50 },
    farmer: { x: 180 },
    lamp: { y: 150 },
  },
});

export function getLayout(level) {
  const layout = LEVEL_LAYOUTS[level];
  if (!layout) throw new Error(`[levels] No layout for level ${level}`);
  return layout;
}

/**
 * Build every sprite for `level`.
 * @returns {{ slots: object[], pots: PlantPot[], farmer: Farmer, tank: WaterTank, lamp: Lamp }}
 */
export function buildScene(level) {
  const layout = getLayout(level);
  validateSlots(level, layout.slots);

  const slots = layout.slots.map((pos, index) => {
    const stage = layout.plants[index] ?? null;
    const pot = stage === null ? null : new PlantPot(pos.x - POT_WIDTH / 2, pos.y - POT_HEIGHT, { stage });
    return { index, x: pos.x, y: pos.y, pot };
  });

  // One lamp centered over the slot row, wide enough to cover every slot.
  const xs = slots.map((slot) => slot.x);
  const rowLeft = Math.min(...xs) - POT_WIDTH / 2;
  const rowRight = Math.max(...xs) + POT_WIDTH / 2;
  const lamp = new Lamp(0, layout.lamp.y, {
    cordTop: CEILING_Y,
    beamHalfWidth: (rowRight - rowLeft) / 2 + LAMP_BEAM_MARGIN,
  });
  lamp.x = (rowLeft + rowRight) / 2 - lamp.w / 2;

  const tank = new WaterTank(layout.tank.x, 0, { level: 0.75 });
  tank.y = FLOOR_Y - tank.h;
  const farmer = new Farmer(layout.farmer.x, 0);
  farmer.y = FLOOR_Y - farmer.h;

  return {
    slots,
    pots: slots.map((slot) => slot.pot).filter(Boolean),
    farmer,
    tank,
    lamp,
  };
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
