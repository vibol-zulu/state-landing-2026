// ---------------------------------------------------------------------------
// Card pinned to a point on the globe (the UK). Tries above the point first,
// then right, left and below, and takes the first spot that stays on screen
// without covering the point or anything in `avoid` (e.g. the headline).
// Glides between spots so it never jumps. Returns a short stem (line from the
// point to the card) for the scene to draw.
// ---------------------------------------------------------------------------

import { clamp, lerp } from '../../core/utils.js';

const EDGE = 16;          // min space from the screen edges (px)
const RIGHT = 56;         // keep clear of the progress meter on the right (px)
const POINT = 24;         // half-size of the area kept clear around the point (px)

// Overlap area of two rects { x, y, w, h }.
function overlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export function createUkCard(el, { gap = 28, top = 64, follow = 0.3 } = {}) {
  let pos = null;         // current top-left [x, y]

  function place(ax, ay, W, H, width, height, avoid) {
    const spots = [
      [ax - W / 2, ay - gap - H],   // above
      [ax + gap, ay - H / 2],       // right
      [ax - gap - W, ay - H / 2],   // left
      [ax - W / 2, ay + gap],       // below
    ];
    const keepClear = [{ x: ax - POINT, y: ay - POINT, w: POINT * 2, h: POINT * 2 }, ...avoid];
    let best = null;
    for (const [sx, sy] of spots) {
      // Keep on screen, then score how much it covers.
      const x = clamp(sx, EDGE, width - RIGHT - W);
      const y = clamp(sy, top, height - EDGE - H);
      const rect = { x, y, w: W, h: H };
      const score = keepClear.reduce((sum, r) => sum + overlap(rect, r), 0);
      if (score === 0) return [x, y];
      if (!best || score < best.score) best = { x, y, score };
    }
    return [best.x, best.y];
  }

  function hide() {
    el.style.opacity = 0;
    el.style.visibility = 'hidden';
    pos = null;
  }

  /**
   * point: [x, y] on screen, or null when hidden. alpha: 0–1. dt: seconds since last frame.
   * avoid: rects { x, y, w, h } the card should stay off.
   * Returns { from, to, alpha } for the stem, or null.
   */
  function update({ point, alpha, width, height, dt = 1 / 60, avoid = [] }) {
    if (!point || alpha <= 0.001) {
      hide();
      return null;
    }
    const [ax, ay] = point;
    const W = el.offsetWidth;
    const H = el.offsetHeight;
    const [tx, ty] = place(ax, ay, W, H, width, height, avoid);
    const k = 1 - Math.pow(1 - follow, dt * 60);   // same feel at any frame rate
    pos = pos ? [lerp(pos[0], tx, k), lerp(pos[1], ty, k)] : [tx, ty];
    const [x, y] = pos;

    el.style.visibility = 'visible';
    el.style.opacity = alpha;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;

    // Stem from the point to the nearest edge of the card.
    return { from: point, to: [clamp(ax, x, x + W), clamp(ay, y, y + H)], alpha };
  }

  return { update, hide };
}
