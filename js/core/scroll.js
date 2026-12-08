// ---------------------------------------------------------------------------
// Scroll engine
//
// Finds every section on the page (elements with data-section="name" inside a
// [data-scene]) and tracks a smoothed scroll position, so any part of the page
// can ask:
//
//   scroll.progress('uk')                       → 0–1 through the "uk" section
//   scroll.between(['globe', 0.5], ['uk', 0.6]) → 0–1 between two points
//   scroll.at('uk', 1)                          → scroll position (px) of a point
//   scroll.page                                 → 0–1 through the whole page
//
// Points are written as [sectionName, 0–1], so timings stay correct when
// sections are added, removed or change length.
// ---------------------------------------------------------------------------

import { clamp01, lerp, easeInOut } from './utils.js';

export function createScroll({ smoothing = 0.08, autoSmoothing = 0.35 } = {}) {
  const sections = new Map();   // name → { el, start, length } in px
  let y = window.scrollY;       // smoothed scroll position (px)
  let maxScroll = 0;
  let auto = null;              // active auto-scroll { from, to, start, duration, tag, ease }

  /** Re-measure section positions. Call on load and resize. */
  function measure() {
    sections.clear();
    document.querySelectorAll('[data-scene]').forEach((scene) => {
      let start = scene.getBoundingClientRect().top + window.scrollY;
      scene.querySelectorAll(':scope > [data-section]').forEach((el) => {
        const length = el.offsetHeight;
        sections.set(el.dataset.section, { el, start, length });
        start += length;
      });
    });
    maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  /** Scroll position (px) of a point: `t` (0–1) of the way through a section. */
  function at(name, t = 0) {
    const s = sections.get(name);
    if (!s) {
      console.warn(`scroll: unknown section "${name}"`);
      return 0;
    }
    return s.start + s.length * t;
  }

  /** 0–1 progress through a section. */
  function progress(name) {
    const s = sections.get(name);
    return s ? clamp01((y - s.start) / s.length) : 0;
  }

  /** 0–1 progress between two points, each written [sectionName, t]. */
  function between([nameA, tA], [nameB, tB]) {
    const a = at(nameA, tA);
    const b = at(nameB, tB);
    return b === a ? (y >= b ? 1 : 0) : clamp01((y - a) / (b - a));
  }

  /**
   * Glide the page to a scroll position. `tag` lets others ask what it's for.
   * `ease` shapes the glide (default: slow start and end).
   */
  function scrollTo(target, duration = 1.5, tag = null, ease = easeInOut) {
    auto = { from: window.scrollY, to: target, start: performance.now(), duration, tag, ease };
  }

  function cancel() {
    auto = null;
  }

  /** Call once per frame, before reading progress. */
  function update(now) {
    if (auto) {
      const t = clamp01((now - auto.start) / (auto.duration * 1000));
      window.scrollTo(0, lerp(auto.from, auto.to, auto.ease(t)));
      if (t >= 1) auto = null;
    }
    // Auto-scrolls are already smooth, so follow them closely (less lag).
    const raw = window.scrollY;
    y += (raw - y) * (auto ? autoSmoothing : smoothing);
    if (Math.abs(raw - y) < 0.5) y = raw;
  }

  // Any manual scroll input cancels an auto-scroll.
  ['wheel', 'touchstart', 'keydown'].forEach((type) =>
    addEventListener(type, cancel, { passive: true }));

  return {
    measure, update, at, progress, between, scrollTo, cancel,
    get y() { return y; },
    get page() { return maxScroll > 0 ? clamp01(y / maxScroll) : 0; },
    get autoTag() { return auto ? auto.tag : null; },
    get sections() { return [...sections.keys()]; },
  };
}
