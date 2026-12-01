/**
 * loop.js — requestAnimationFrame loop with delta time, an FPS cap and
 * an FPS meter. Knows nothing about the game; it just calls update/render.
 */
import { FPS_CAP, MAX_DT } from './config.js';

const FPS_SAMPLE_WINDOW = 0.5; // seconds between FPS readings
const CAP_TOLERANCE_MS = 1;    // absorbs vsync jitter so a 60Hz display isn't throttled to 30

/**
 * @param {object} options
 * @param {(dt: number) => void} options.update  called with seconds since last frame
 * @param {() => void} options.render
 * @param {number} [options.fpsCap]
 */
export function createLoop({ update, render, fpsCap = FPS_CAP }) {
  const minFrameMs = 1000 / fpsCap;

  let lastTime = 0;
  let rafId = null;

  // FPS meter: count frames over a short window, then publish the average.
  let sampleFrames = 0;
  let sampleTime = 0;
  let fps = 0;

  function frame(now) {
    rafId = requestAnimationFrame(frame);

    const elapsedMs = now - lastTime;
    if (elapsedMs < minFrameMs - CAP_TOLERANCE_MS) return; // too early: skip this display refresh

    // Carry the leftover time forward so high-refresh displays average out to the cap
    // (e.g. 144Hz → ~60fps, not 48fps).
    lastTime = elapsedMs >= minFrameMs ? now - (elapsedMs % minFrameMs) : now;

    const dt = Math.min(elapsedMs / 1000, MAX_DT);

    sampleFrames += 1;
    sampleTime += elapsedMs / 1000;
    if (sampleTime >= FPS_SAMPLE_WINDOW) {
      fps = Math.round(sampleFrames / sampleTime);
      sampleFrames = 0;
      sampleTime = 0;
    }

    update(dt);
    render();
  }

  return {
    start() {
      if (rafId !== null) return;
      rafId = requestAnimationFrame((now) => {
        lastTime = now;
        rafId = requestAnimationFrame(frame);
      });
    },
    stop() {
      cancelAnimationFrame(rafId);
      rafId = null;
    },
    get fps() {
      return fps;
    },
  };
}
