/**
 * animation.js — frame timing and spritesheet slicing.
 * The same Animation drives both image spritesheets and procedural drawings,
 * so swapping shapes for art doesn't change any game logic.
 */

export class Animation {
  /**
   * @param {object} [options]
   * @param {number} [options.frames=1]    number of frames in the cycle
   * @param {number} [options.fps=8]       frames per second
   * @param {boolean} [options.loop=true]  false = stop on the last frame
   * @param {number} [options.startTime=0] seconds; offsets the cycle so copies don't move in sync
   */
  constructor({ frames = 1, fps = 8, loop = true, startTime = 0 } = {}) {
    this.frames = frames;
    this.fps = fps;
    this.loop = loop;
    this.time = startTime;
    this.frame = 0;
    this.finished = false;
    this.update(0);
  }

  update(dt) {
    if (this.frames <= 1 || this.finished) return;
    this.time += dt;
    const index = Math.floor(this.time * this.fps);

    if (this.loop) {
      this.frame = index % this.frames;
    } else {
      this.frame = Math.min(index, this.frames - 1);
      this.finished = index >= this.frames - 1;
    }
  }

  reset() {
    this.time = 0;
    this.frame = 0;
    this.finished = false;
  }
}

/**
 * Draw one frame of a spritesheet laid out left-to-right, top-to-bottom.
 * @param {object} sheet  { frameWidth, frameHeight, columns? } — columns defaults to image width / frameWidth
 */
export function drawSheetFrame(ctx, image, sheet, frame, dx, dy, dw, dh) {
  const columns = sheet.columns ?? Math.max(1, Math.floor(image.width / sheet.frameWidth));
  const sx = (frame % columns) * sheet.frameWidth;
  const sy = Math.floor(frame / columns) * sheet.frameHeight;
  ctx.drawImage(image, sx, sy, sheet.frameWidth, sheet.frameHeight, dx, dy, dw, dh);
}
