// ---------------------------------------------------------------------------
// Entry point: sets up the scroll engine, page UI and scenes, and runs the
// frame loop. To add a scene, create it under js/scenes/ and add it to SCENES.
// ---------------------------------------------------------------------------

import { createScroll } from './core/scroll.js';
import { createProgressMeter } from './ui/progress.js';
import { playInView } from './ui/play-in-view.js';
import { cycleCards } from './ui/card-cycle.js';
import { footerMenu } from './ui/footer-menu.js';
import { createBackToStart } from './ui/back-to-start.js';
import { createToast } from './ui/toast.js';
import { createNotice } from './ui/notice.js';
import { createGlobeScene } from './scenes/globe/globe-scene.js';
import { createVideoScene } from './scenes/video/video-scene.js';
import { createMapLayersScene } from './scenes/map-layers/map-layers-scene.js';

const SETTINGS = {
  smoothing: 0.08,      // scroll easing (lower = softer, higher = snappier)
  resetDuration: 1.8,   // seconds for the glide back to the top
  toastDuration: 1.6,   // seconds a toast stays up
  cardInterval: 4,      // seconds each discussion card (section 1) stays up
};

// Core + page UI
const scroll = createScroll({ smoothing: SETTINGS.smoothing });
const toast = createToast(document.getElementById('toast'), { duration: SETTINGS.toastDuration });
const notice = createNotice(document.querySelector('.notice'));   // "Not live yet" (section 1)
const progress = createProgressMeter(document.querySelector('.progress'), {
  hideAt: document.querySelector('.footer-cta'),
});
const lightOnDark = [document.querySelector('.wordmark'), document.querySelector('.signin')];
const darkScenes = [...document.querySelectorAll('.scene[data-dark]')];   // scenes with a dark background
const backToStart = createBackToStart(document.querySelector('.reset'), {
  onClick: () => {
    toast.hide();
    notice.hide();
    scroll.scrollTo(0, SETTINGS.resetDuration, 'top');
  },
  stopAbove: document.querySelector('.footer-base'),
});

playInView(document.querySelector('.footer-houses'));
cycleCards(document.querySelector('.discussions'), { interval: SETTINGS.cardInterval });

// Footer postcode search: not wired to data yet, so the button does nothing
// (this stops the form from reloading the page).
document.querySelector('.footer-cta .postcode-form')?.addEventListener('submit', (e) => e.preventDefault());

// Footer link lists fold away on phones. Opening one changes the page's height.
footerMenu(document.querySelector('.footer'), { onChange: () => resize() });

// Footer links have no pages behind them yet.
document.querySelector('.footer')?.addEventListener('click', (e) => {
  const link = e.target.closest('a[href="#"]');
  if (!link) return;
  e.preventDefault();
  const r = link.getBoundingClientRect();
  toast.show('Coming soon', r.left + r.width / 2, r.top);
});

// Scenes (in page order)
const globe = createGlobeScene({
  root: document.querySelector('[data-scene="globe"]'),
  scroll,
  toast,
  notice,
});
const video = createVideoScene({
  root: document.querySelector('[data-scene="video"]'),
  scroll,
});
const mapLayers = createMapLayersScene({
  root: document.querySelector('[data-scene="map-layers"]'),
  scroll,
});
const SCENES = [globe, video, mapLayers];

// Optional timing readout: add ?debug to the URL (also exposes window.STATE for the console).
const DEBUG = new URLSearchParams(location.search).has('debug');
const debugEl = DEBUG
  ? document.body.appendChild(Object.assign(document.createElement('div'), { className: 'debug' }))
  : null;
if (DEBUG) window.STATE = { scroll, globe, video, mapLayers, toast };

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
  // Light wordmark + sign in while a dark scene covers the top of the screen:
  // from when it scrolls in until the next scene replaces it.
  const darkTop = darkScenes.some((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return top <= 40 && bottom > 40;
  });
  lightOnDark.forEach((el) => el.classList.toggle('on-dark', darkTop));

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
