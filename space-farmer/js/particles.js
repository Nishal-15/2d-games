/**
 * particles.js — tiny particle system for water droplets and splashes.
 * Particles are plain objects kept in GameState.particles; purely visual,
 * they never change game values.
 */
const DROP_GRAVITY = 700;   // px/s² — droplets fall faster than the low-gravity farmer
const SPLASH_GRAVITY = 500;
const COLORS = { drop: '#7dd3ff', dropCore: '#e6f7ff', splash: '#bfe9ff' };

/**
 * Arc a stream of droplets from `from` (canister spout) to `to` (soil).
 * Each droplet gets a ballistic velocity that lands it on target after its flight time.
 * @param {{ dropletCount?: number, pourDuration?: number }} [options]
 */
export function spawnPour(particles, from, to, { dropletCount = 10, pourDuration = 0.4 } = {}) {
  const streamTime = pourDuration * 0.7; // droplets leave over most of the pour animation
  for (let i = 0; i < dropletCount; i++) {
    const flight = 0.28 + Math.random() * 0.14;
    const targetX = to.x + (Math.random() - 0.5) * 16;
    particles.push({
      kind: 'drop',
      x: from.x,
      y: from.y,
      vx: (targetX - from.x) / flight,
      vy: (to.y - from.y) / flight - 0.5 * DROP_GRAVITY * flight,
      gravity: DROP_GRAVITY,
      delay: (i / dropletCount) * streamTime,
      life: flight,
      maxLife: flight,
      size: 2 + Math.random(),
    });
  }
}

function spawnSplash(particles, x, y) {
  for (let i = 0; i < 3; i++) {
    const life = 0.2 + Math.random() * 0.1;
    particles.push({
      kind: 'splash',
      x,
      y,
      vx: (Math.random() - 0.5) * 120,
      vy: -60 - Math.random() * 60,
      gravity: SPLASH_GRAVITY,
      delay: 0,
      life,
      maxLife: life,
      size: 1.5,
    });
  }
}

/** Burst of short-lived sparks (debris impacts). Visual only, so plain Math.random is fine. */
export function spawnSparks(particles, x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 120;
    const life = 0.25 + Math.random() * 0.25;
    particles.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      gravity: SPLASH_GRAVITY * 0.6,
      delay: 0,
      life,
      maxLife: life,
      size: 2,
      color,
    });
  }
}

export function updateParticles(particles, dt) {
  // Backwards so removal is safe; splashes added at the end start moving next frame.
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (p.delay > 0) {
      p.delay -= dt;
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      if (p.kind === 'drop') spawnSplash(particles, p.x, p.y);
    }
  }
}

export function drawParticles(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    if (p.delay > 0) continue;
    if (p.kind === 'drop') {
      ctx.globalAlpha = 1;
      ctx.fillStyle = COLORS.drop;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.dropCore; // highlight
      ctx.fillRect(p.x - 0.5, p.y - p.size * 0.6, 1, 1);
    } else {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color ?? COLORS.splash;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
  ctx.restore();
}
