// Small shared helpers.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const clamp01 = (v) => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Where `p` sits between a and b, as 0–1. */
export const between = (p, a, b) => (b === a ? (p >= b ? 1 : 0) : clamp01((p - a) / (b - a)));

/** Cubic ease in/out. */
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** "Easy ease": a gentle speed-up at the start and slow-down at the end. */
export const easyEase = (t) => t * t * (3 - 2 * t);
/** Starts moving at once, slows into the end. Higher `power` = faster start. */
export const easeOut = (t, power = 2) => 1 - Math.pow(1 - t, power);

/** Signed shortest turn from one angle to another, in degrees (−180…180). */
export const shortestAngle = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

/** Read a CSS custom property, e.g. cssVar('--pink-deep'). */
export const cssVar = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const prefersReducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches;
