/**
 * collision.js — axis-aligned bounding box (AABB) helpers.
 *
 * "Bounds" are the objects returned by Sprite.getBounds():
 *   { x, y, w, h, left, top, right, bottom }
 * Touching edges do NOT count as overlapping, so a sprite resting exactly on
 * top of another is not "inside" it.
 */
import { INTERACTION_RADIUS } from './config.js';

// Overlaps thinner than this are treated as touching (absorbs floating-point error
// after a push-out, so standing on a box never registers as a side hit).
const EPSILON = 0.01;

// Longest single movement step (px). Smaller than the thinnest solid (the 34px lamp
// head) and the player hitbox, so sub-stepped movement can't tunnel through anything.
const MAX_STEP = 6;

// ---------- Queries ----------
/** True if two bounds overlap with a positive area. */
export function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function boundsCenter(b) {
  return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
}

/** Distance from a point to the nearest point of a rectangle (0 if inside). */
export function distanceToRect(px, py, b) {
  const nearestX = Math.max(b.left, Math.min(px, b.right));
  const nearestY = Math.max(b.top, Math.min(py, b.bottom));
  return Math.hypot(px - nearestX, py - nearestY);
}

/** Distance from the player's hitbox center to a sprite's bounds. */
export function distanceToSprite(player, sprite) {
  const center = boundsCenter(player.getBounds());
  return distanceToRect(center.x, center.y, sprite.getBounds());
}

/** True if any sprite (tank, switch, …) is within the player's interaction radius. */
export function playerNearSprite(player, sprite, radius = INTERACTION_RADIUS) {
  return distanceToSprite(player, sprite) <= radius;
}

/** True if the pot is within the player's interaction radius. */
export function playerNearPot(player, pot, radius = INTERACTION_RADIUS) {
  return playerNearSprite(player, pot, radius);
}

/** Closest pot inside the interaction radius, or null. */
export function findNearestPot(player, pots, radius = INTERACTION_RADIUS) {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const pot of pots) {
    const distance = distanceToSprite(player, pot);
    if (distance <= radius && distance < nearestDistance) {
      nearest = pot;
      nearestDistance = distance;
    }
  }
  return nearest;
}

// ---------- Blocking ----------
/**
 * Move `body` by (dx, dy), stopping at solid obstacles and at the edges of `area`.
 * X and Y are resolved separately, so sliding along a surface works naturally.
 * Obstacles collide with the body's hitbox; `area` clamps the full sprite rectangle
 * (so the helmet can't poke through the ceiling).
 *
 * @param {Sprite} body
 * @param {Sprite[]} obstacles  sprites with a getBounds()
 * @param {{left,right,top,bottom}} [area]
 * @returns {{ hitX: boolean, hitCeiling: boolean, landed: boolean }}
 *          landed = came to rest on the floor or on top of an obstacle
 */
export function moveAndCollide(body, dx, dy, obstacles = [], area = null) {
  const result = { hitX: false, hitCeiling: false, landed: false };

  // Anti-tunneling: long moves are split into sub-steps no longer than MAX_STEP,
  // so a fast body can never jump clean over a thin obstacle in one frame.
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_STEP));
  for (let i = 0; i < steps; i++) {
    moveStep(body, result.hitX ? 0 : dx / steps, dy / steps, obstacles, result);
  }

  if (area) clampToArea(body, area, result);
  return result;
}

/** One sub-step of moveAndCollide: X then Y, each pushed out of any solid it entered. */
function moveStep(body, dx, dy, obstacles, result) {
  // Horizontal pass.
  body.x += dx;
  if (dx !== 0) {
    for (const obstacle of obstacles) {
      const a = body.getBounds();
      const b = obstacle.getBounds();
      if (!penetrates(a, b)) continue;
      body.x += dx > 0 ? b.left - a.right : b.right - a.left;
      result.hitX = true;
    }
  }

  // Vertical pass.
  body.y += dy;
  if (dy !== 0) {
    for (const obstacle of obstacles) {
      const a = body.getBounds();
      const b = obstacle.getBounds();
      if (!penetrates(a, b)) continue;
      if (dy > 0) {
        body.y += b.top - a.bottom;
        result.landed = true;
      } else {
        body.y += b.bottom - a.top;
        result.hitCeiling = true;
      }
    }
  }
}

/** Room walls, ceiling and floor. */
function clampToArea(body, area, result) {
  if (body.x < area.left) {
    body.x = area.left;
    result.hitX = true;
  } else if (body.x + body.w > area.right) {
    body.x = area.right - body.w;
    result.hitX = true;
  }

  if (body.y < area.top) {
    body.y = area.top;
    result.hitCeiling = true;
  } else if (body.y + body.h >= area.bottom) {
    body.y = area.bottom - body.h;
    result.landed = true;
  }
}

/** Overlap deeper than EPSILON on both axes. */
function penetrates(a, b) {
  return (
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > EPSILON &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > EPSILON
  );
}
