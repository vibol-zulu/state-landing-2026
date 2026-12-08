// ---------------------------------------------------------------------------
// Entry point: sets up the scroll engine, page UI and scenes, and runs the
// frame loop. To add a scene, create it under js/scenes/ and add it to SCENES.
// ---------------------------------------------------------------------------

import { createScroll } from './core/scroll.js';
import { createProgressMeter } from './ui/progress.js';
import { createBackToStart } from './ui/back-to-start.js';
import { createToast } from './ui/toast.js';
import { createGlobeScene } from './scenes/globe/globe-scene.js';
import { createVideoScene } from './scenes/video/video-scene.js';

const SETTINGS = {
  smoothing: 0.08,      // scroll easing (lower = softer, higher = snappier)
  resetDuration: 1.8,   // seconds for the glide back to the top
  toastDuration: 1.6,   // seconds a toast stays up
};

// Core + page UI
const scroll = createScroll({ smoothing: SETTINGS.smoothing });
const toast = createToast(document.getElementById('toast'), { duration: SETTINGS.toastDuration });
const progress = createProgressMeter(document.querySelector('.progress'));
const lightOnDark = [document.querySelector('.wordmark'), document.querySelector('.signin')];
const backToStart = createBackToStart(document.querySelector('.reset'), {
  onClick: () => {
    toast.hide();
    scroll.scrollTo(0, SETTINGS.resetDuration, 'top');
  },
});

// Scenes (in page order)
const globe = createGlobeScene({
  root: document.querySelector('[data-scene="globe"]'),
  scroll,
  toast,
});
const video = createVideoScene({
  root: document.querySelector('[data-scene="video"]'),
  scroll,
});
const SCENES = [globe, video];

// Optional timing readout: add ?debug to the URL (also exposes window.STATE for the console).
const DEBUG = new URLSearchParams(location.search).has('debug');
const debugEl = DEBUG
  ? document.body.appendChild(Object.assign(document.createElement('div'), { className: 'debug' }))
  : null;
if (DEBUG) window.STATE = { scroll, globe, video, toast };

function resize() {
  scroll.measure();
  SCENES.forEach((s) => s.resize());
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  scroll.update(now);
  SCENES.forEach((s) => s.update(now, dt));

  progress.update(scroll.page);
  const g = globe.status();
  backToStart.update({
    visible: g.paused && scroll.autoTag !== 'top',
    captionOpacity: g.captionOpacity,
  });

  const v = video.status();
  lightOnDark.forEach((el) => el.classList.toggle('on-dark', v.darkTop));   // light wordmark + sign in over the video

  if (debugEl) {
    const sections = scroll.sections.map((n) => `${n} ${scroll.progress(n).toFixed(2)}`).join('  ');
    debugEl.textContent = `page ${scroll.page.toFixed(3)}  ${sections}\n${g.debug}\n${v.debug}`;
  }
  requestAnimationFrame(frame);
}

await Promise.all(SCENES.map((s) => s.init()));
resize();
addEventListener('resize', resize);
requestAnimationFrame(frame);
