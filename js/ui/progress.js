// Scroll progress meter (right edge). The fill shows how far through the whole page you are.
// It fades out as `hideAt` (the top of the footer section) scrolls up to meet it,
// so it never sits on top of the footer content.

import { clamp01 } from '../core/utils.js';

const FADE_START = 96;   // px between the meter and `hideAt` when the fade begins
const FADE_END = 16;     // px between them when the meter is fully gone

export function createProgressMeter(el, { hideAt = null } = {}) {
  const fill = el.querySelector('.progress-fill');

  return {
    update(p) {
      fill.style.transform = `scaleY(${p})`;
      if (!hideAt) return;
      const gap = hideAt.getBoundingClientRect().top - el.getBoundingClientRect().bottom;
      el.style.opacity = clamp01((gap - FADE_END) / (FADE_START - FADE_END));
    },
  };
}
