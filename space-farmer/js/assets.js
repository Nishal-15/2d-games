/**
 * assets.js — image manifest and loader.
 *
 * To swap a procedural shape for real art:
 *   1. Put the image in /assets (a single image or a horizontal/grid spritesheet).
 *   2. Set `src` below and the frame size.
 * Sprites with a matching `imageKey` switch to the image automatically once it loads.
 * If `src` is null or the file fails to load, the procedural drawing is used instead.
 */
export const ASSET_MANIFEST = Object.freeze({
  player:    { src: null, frameWidth: 36, frameHeight: 56 }, // frames: idle 0-1, walk 2-5, float 6-7
  plantPot:  { src: null, frameWidth: 56, frameHeight: 80 }, // frames: seed, sprout, growing, mature, wilted
  waterTank: { src: null, frameWidth: 64, frameHeight: 104 },
  lamp:      { src: null, frameWidth: 64, frameHeight: 34 },
});

const loaded = new Map(); // key -> HTMLImageElement

/** Load every manifest entry that has a `src`. Resolves even if some fail. */
export function loadAssets() {
  const jobs = Object.entries(ASSET_MANIFEST)
    .filter(([, entry]) => entry.src)
    .map(([key, entry]) => new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        loaded.set(key, image);
        resolve();
      };
      image.onerror = () => {
        console.warn(`[assets] Could not load "${entry.src}", using procedural art for "${key}"`);
        resolve();
      };
      image.src = entry.src;
    }));
  return Promise.all(jobs);
}

/** @returns {{ image: HTMLImageElement, sheet: object } | null} */
export function getAsset(key) {
  const image = loaded.get(key);
  return image ? { image, sheet: ASSET_MANIFEST[key] } : null;
}
