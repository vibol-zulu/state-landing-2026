// ---------------------------------------------------------------------------
// Scene: scroll-scrubbed video (section 3)
//
// Draws one still frame at a time, full screen (cropped to cover, like a
// background image). The frame shown follows the scroll position, so
// scrolling down plays the video and scrolling up plays it backwards.
//
// Frames load in the background once the page is ready: first and last
// frame, then a spread across the clip, then the gaps, so scrubbing works
// early on (showing the nearest loaded frame) and gets smoother as more arrive.
// ---------------------------------------------------------------------------

import { TIMELINE, FRAMES } from './config.js';

export function createVideoScene({ root, scroll }) {
  const canvas = root.querySelector('.video-canvas');
  const ctx = canvas.getContext('2d');
  const titleEls = [root.querySelector('.video-intro'), root.querySelector('.video-scrim')];

  const frames = new Array(FRAMES.count).fill(null);   // loaded images, by frame number
  let folder = null;         // frame folder in use
  let current = null;        // frame set in use { width, dir }
  let loadId = 0;            // bumps when the set changes, to drop stale loads
  let drawn = -1;            // frame currently on the canvas
  let loaded = 0;
  let debug = '';

  async function init() {
    // Nothing to wait for: frames start loading on the first resize,
    // after the rest of the page is ready.
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    drawn = -1;
    // Only ever step up to a sharper set (e.g. window made bigger), never down.
    const set = pickSet();
    if (!current || set.width > current.width) {
      current = set;
      load(set.dir);
    }
  }

  // Smallest frame set that covers the canvas at its real (device) pixel size.
  function pickSet() {
    const need = Math.max(canvas.width, canvas.height * FRAMES.aspect);   // cover-fit width
    const max = matchMedia('(pointer: coarse)').matches ? FRAMES.phoneMax : Infinity;
    const sets = FRAMES.sets.filter((s) => s.width <= max);
    return sets.find((s) => s.width >= need * 0.9) || sets[sets.length - 1];
  }

  function update() {
    // Skip until the stage is (nearly) on screen.
    if (scroll.y < scroll.at('video', 0) - innerHeight * 1.5) return;

    const title = scroll.between(...TIMELINE.title);
    titleEls.forEach((el) => { el.style.opacity = title; });

    const t = scroll.between(...TIMELINE.play);
    const target = Math.round(t * (FRAMES.count - 1));
    const frame = nearestLoaded(target);
    if (frame !== -1 && frame !== drawn) draw(frame);

    debug = `video frame ${target}/${FRAMES.count - 1}  loaded ${loaded}`;
  }

  function status() {
    return {
      debug,
      // True once the video covers the top of the screen (for light page UI, e.g. the wordmark).
      darkTop: window.scrollY >= scroll.at('video', 0) - 40,
    };
  }

  // -------------------------------------------------------------------------

  function draw(i) {
    const img = frames[i];
    const cw = canvas.width, ch = canvas.height;
    const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);   // cover
    ctx.imageSmoothingQuality = 'high';
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    drawn = i;
  }

  function nearestLoaded(i) {
    for (let d = 0; d < FRAMES.count; d++) {
      if (frames[i - d]) return i - d;
      if (frames[i + d]) return i + d;
    }
    return -1;
  }

  // First, last, then every 32nd, 16th, 8th ... frame.
  function loadOrder(n) {
    const order = [];
    const seen = new Set();
    const add = (i) => { if (!seen.has(i)) { seen.add(i); order.push(i); } };
    add(0);
    add(n - 1);
    for (let step = 32; step >= 1; step /= 2) for (let i = 0; i < n; i += step) add(i);
    return order;
  }

  function load(set) {
    if (set === folder) return;
    folder = set;
    const id = ++loadId;
    frames.fill(null);
    loaded = 0;
    drawn = -1;

    const queue = loadOrder(FRAMES.count);
    const next = () => {
      if (id !== loadId || !queue.length) return;
      const i = queue.shift();
      const img = new Image();
      img.decoding = 'async';
      img.fetchPriority = 'low';
      img.src = `${set}/${String(i).padStart(3, '0')}.${FRAMES.ext}`;
      img.decode()
        .then(() => {
          if (id !== loadId) return;
          frames[i] = img;
          loaded++;
        })
        .catch(() => {})     // a missing frame is skipped; neighbours fill in
        .finally(next);
    };
    for (let k = 0; k < FRAMES.parallel; k++) next();
  }

  return { name: 'video', init, resize, update, status };
}
