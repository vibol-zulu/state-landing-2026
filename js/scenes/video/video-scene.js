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
//
// Weak connections get one still frame instead of the clip (FRAMES.still in
// ./config.js): the first frame's download is timed, and if it is slow the
// rest is never loaded.
// ---------------------------------------------------------------------------

import { TIMELINE, FRAMES } from './config.js';
import { clamp01, easeInOut } from '../../core/utils.js';

export function createVideoScene({ root, scroll }) {
  const canvas = root.querySelector('.video-canvas');
  const ctx = canvas.getContext('2d');
  const introEl = root.querySelector('.video-intro');   // title, subtitle, postcode search (top left)
  const eventEls = [...root.querySelectorAll('.video-events li')];   // bullet list (top right)
  const titleEls = [introEl, root.querySelector('.video-scrim')];

  const frames = new Array(FRAMES.count).fill(null);   // loaded images, by frame number
  let folder = null;         // frame folder in use
  let current = null;        // frame set in use { width, dir }
  let loadId = 0;            // bumps when the set changes, to drop stale loads
  let drawn = -1;            // frame currently on the canvas
  let loaded = 0;
  let weak = null;           // weak connection (still frame only)? null = not known yet
  let weakWhy = '';          // how that was decided, for the ?debug readout
  let debug = '';

  async function init() {
    bindPostcode();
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
    introEl.inert = title < 0.5;   // postcode search usable only once mostly visible
    updateEvents();

    const t = scroll.between(...TIMELINE.play);
    const target = Math.round(t * (FRAMES.count - 1));
    const frame = nearestLoaded(target);
    if (frame !== -1 && frame !== drawn) draw(frame);

    debug = `video frame ${target}/${FRAMES.count - 1}  loaded ${loaded}` +
      (weak === null ? '' : `  ${weak ? 'still image' : 'full clip'} (${weakWhy})`);
  }

  // Bullet points: each fades + rises in during its share of TIMELINE.events.
  function updateEvents() {
    const a = scroll.at(...TIMELINE.events[0]);
    const b = scroll.at(...TIMELINE.events[1]);
    const step = (b - a) / eventEls.length;
    eventEls.forEach((el, i) => {
      const t = easeInOut(clamp01((scroll.y - (a + i * step)) / step));
      el.style.opacity = t;
      el.style.transform = `translateY(${((1 - t) * 10).toFixed(1)}px)`;
    });
  }

  // Postcode search: not wired to data yet, so the button does nothing
  // (this stops the form from reloading the page).
  function bindPostcode() {
    introEl.querySelector('.postcode-form').addEventListener('submit', (e) => e.preventDefault());
  }

  function status() {
    return { debug };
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

    const url = (i) => `${set}/${String(i).padStart(3, '0')}.${FRAMES.ext}`;
    const keep = (i, img) => {
      if (id !== loadId) return;
      frames[i] = img;
      loaded++;
    };

    // The rest of the clip, a few frames at a time.
    const loadRest = (skip) => {
      const queue = loadOrder(FRAMES.count).filter((i) => i !== skip);
      const next = () => {
        if (id !== loadId || !queue.length) return;
        const i = queue.shift();
        const img = new Image();
        img.decoding = 'async';
        img.fetchPriority = 'low';
        img.src = url(i);
        img.decode()
          .then(() => keep(i, img))
          .catch(() => {})     // a missing frame is skipped; neighbours fill in
          .finally(next);
      };
      for (let k = 0; k < FRAMES.parallel; k++) next();
    };

    // The still frame goes first. Unless the answer is already known, its
    // download is timed to tell whether the connection can take the whole clip.
    const still = FRAMES.still.frame;
    if (weak === null) [weak, weakWhy] = knownWeak();
    const timed = weak === null;
    loadTimed(url(still), timed)
      .then(({ img, kbps }) => {
        keep(still, img);
        if (!timed || id !== loadId) return;
        weak = kbps < FRAMES.still.minKbps;
        weakWhy = `${Math.round(kbps)} kbps`;
      })
      .catch(() => {
        if (timed) { weak = false; weakWhy = 'not measured'; }
        return true;           // the still frame did not arrive: try it again with the rest
      })
      .then((retry) => {
        if (id === loadId && !weak) loadRest(retry ? -1 : still);
      });
  }

  // Is the connection weak, going by what is known up front? [true/false/null, why]
  //   ?video=still / ?video=full in the address: forced, for testing
  //   data saver on, or a slow connection type (only some browsers report these)
  // null = not known: time a download instead.
  function knownWeak() {
    const forced = new URLSearchParams(location.search).get('video');
    if (forced === 'still') return [true, 'forced'];
    if (forced === 'full') return [false, 'forced'];
    const c = navigator.connection;
    if (c?.saveData) return [true, 'data saver'];
    if (c && FRAMES.still.slowTypes.includes(c.effectiveType)) return [true, c.effectiveType];
    if (!FRAMES.still.minKbps) return [false, 'check off'];
    return [null, ''];
  }

  // Loads one frame and works out how fast it came. `fresh` fetches it from
  // the network even if the browser has a saved copy, which would say nothing
  // about the connection.
  async function loadTimed(src, fresh) {
    const start = performance.now();
    const res = await fetch(src, { cache: fresh ? 'reload' : 'default' });
    if (!res.ok) throw new Error(res.status);
    const blob = await res.blob();
    let ms = performance.now() - start;
    // The browser's own timing is better: it leaves out time this page was busy.
    const entry = performance.getEntriesByName(res.url, 'resource').pop();
    if (entry && entry.responseEnd > 0) ms = entry.responseEnd - (entry.requestStart || entry.startTime);

    const img = new Image();
    img.decoding = 'async';
    img.src = URL.createObjectURL(blob);
    await img.decode();
    return { img, kbps: (blob.size * 8) / Math.max(ms, 1) };   // bytes × 8 ÷ ms = kilobits per second
  }

  return { name: 'video', init, resize, update, status };
}
