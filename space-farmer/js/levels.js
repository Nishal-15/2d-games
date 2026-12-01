/**
 * levels.js — per-level layout configuration and scene building.
 *
 * Each level lists its pot slots as plain { x, y } positions (x = slot center,
 * y = floor line). Use slotRow() for an evenly spaced row, or write positions by hand.
 * `plants` gives the starting growth stage per slot (null = empty slot);
 * the current values are a showcase until growth rules arrive.
 */
import { FLOOR_Y, CEILING_Y, PLAY_AREA } from './config.js';
import { Player } from './player.js';
import { PlantPot, POT_WIDTH, POT_HEIGHT } from './plant.js';
import { WaterTank, Lamp } from './equipment.js';

export const SLOT_COUNT_RANGE = Object.freeze({ min: 4, max: 6 });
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
    player: { x: 180 },
    lamp: { y: 150 },
    // Overrides for config.js RESOURCE_RULES:
    // { water: { max, start }, light: { max, start }, canister: { capacity, start } }
    resources: { water: { max: 250, start: 250 } }, // tutorial: a little extra water
  },
  2: {
    slots: slotRow({ count: 6, centerX: 590, spacing: 92 }),
    plants: [0, 1, 2, 3, null, 1],
    tank: { x: 50 },
    player: { x: 180 },
    lamp: { y: 150 },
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
    const stage = layout.plants[index] ?? null;
    const pot = stage === null ? null : new PlantPot(pos.x - POT_WIDTH / 2, pos.y - POT_HEIGHT, { stage });
    if (pot) pot.slotIndex = index;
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
