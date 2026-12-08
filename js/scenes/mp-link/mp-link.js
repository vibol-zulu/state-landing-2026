// ---------------------------------------------------------------------------
// MP link: dashed line from the right headline of section 2 to the
// "Find your MP" button in section 3 (settings: ./config.js).
//
// It is drawn on its own full-screen canvas, fixed over the page, because it
// crosses from one scene's stage to the next. The line is made of two pieces:
//   upper: fixed to the globe stage (from the headline to that stage's bottom edge)
//   lower: fixed to the video stage (from that stage's top edge to the button)
// The two stages only ever part company off screen, so the pieces always look
// like one line, and the dashes never slide.
// ---------------------------------------------------------------------------

import { cssVar } from '../../core/utils.js';
import { CONFIG as GLOBE } from '../globe/config.js';
import { TIMELINE, CONFIG } from './config.js';

export function createMpLink({ canvas, globeRoot, videoRoot, scroll }) {
  const ctx = canvas.getContext('2d');
  const globeStage = globeRoot.querySelector('.scene-stage');
  const videoStage = videoRoot.querySelector('.scene-stage');
  const headline = globeRoot.querySelector('.uk-outro');          // right headline block (section 2)
  const headlineImg = headline.querySelector('.intro-img');
  const intro = videoRoot.querySelector('.video-intro');          // title block (section 3)
  const list = videoRoot.querySelector('.video-events');
  const button = intro.querySelector('.postcode-btn');
  const textEls = [intro.querySelector('.video-title'), intro.querySelector('.video-text')];
  const signin = document.querySelector('.signin');
  const range = document.createRange();   // for measuring lines of text

  let width = 0, height = 0, dpr = 1;
  let colour = '';        // the part over section 2
  let videoColour = '';   // the part over the video
  let inked = false;   // something is on the canvas

  function init() {}

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    colour = cssVar(GLOBE.link.colour);
    videoColour = cssVar(CONFIG.videoColour);
    inked = false;
  }

  function update() {
    const t = scroll.between(...TIMELINE.draw);
    const alpha = 1 - scroll.between(...TIMELINE.fade);
    button.classList.toggle('linked', t >= 1 && alpha > 0);   // glow: see css/sections/mp-link.css

    if (inked) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      inked = false;
    }
    if (t <= 0 || alpha <= 0) return;

    const [upper, lower] = route();
    const [dash, gap] = GLOBE.link.dash;
    const total = upper.length + lower.length;
    // Every dash is the same length and the line ends on a whole dash: the gaps
    // are stretched or squeezed a touch to make that fit.
    const count = Math.max(2, Math.round((total + gap) / (dash + gap)));
    const period = dash + (total - count * dash) / (count - 1);
    const drawn = total * t;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.lineWidth = GLOBE.link.width;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = colour;
    strokeDashes(upper, 0, drawn, dash, period);
    ctx.strokeStyle = videoColour;
    strokeDashes(lower, upper.length, drawn, dash, period);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    inked = true;
  }

  // Works out the two pieces of the line, in screen coordinates.
  function route() {
    const L = GLOBE.link;
    const g = globeStage.getBoundingClientRect();
    const v = videoStage.getBoundingClientRect();
    const h = headline.getBoundingClientRect();
    const img = headlineImg.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    const title = intro.getBoundingClientRect();
    const items = list.getBoundingClientRect();

    // Start: just under the headline, below the middle of its animation
    // (the same x as where the section 2 line lands above it).
    const sx = img.left + img.width / 2;
    const sy = h.bottom + L.gap;
    const turn = sy + L.rise;                 // where it turns to cross over

    // Where the line comes down into section 3.
    const room = width - b.right;             // space to the right of the button
    const phone = items.left <= title.right || room < CONFIG.edgeRoom;   // list not beside the title block
    const straight = phone ? straightDown(b) : null;
    const hooked = phone && straight === null;
    let down;
    if (straight !== null) down = straight;                        // straight down into the button
    else if (hooked) down = Math.min(b.right + room / 2, width - L.width);   // down the edge of the screen
    else down = Math.min(title.right + CONFIG.clear, (title.right + items.left) / 2);   // between the title block and the list
    if (Math.abs(sx - down) < L.radius * 2) down = sx;             // near enough: straight down

    const upper = down === sx
      ? [[sx, sy], [sx, g.bottom]]
      : [[sx, sy], [sx, turn], [down, turn], [down, g.bottom]];

    let lower;
    if (straight !== null) {
      // Down into the top of the button.
      lower = [[down, v.top], [down, b.top - L.gap / 2]];
    } else if (hooked) {
      // Past the button, back under it, then up into the middle of its bottom edge.
      const bx = b.left + b.width / 2;
      const under = b.bottom + L.gap + CONFIG.hook;
      lower = [[down, v.top], [down, under], [bx, under], [bx, b.bottom + L.gap / 2]];
    } else {
      // Level with the button, then in to its right-hand edge.
      const by = b.top + b.height / 2;
      lower = [[down, v.top], [down, by], [b.right + L.gap, by]];
    }
    return [polyline(upper, L.radius), polyline(lower, L.radius)];
  }

  // Phones: the x where the line can come straight down into the top of the
  // button without crossing the title, the text or "Sign in". As near the
  // middle of the button as that allows; null if there is no clear way.
  function straightDown(b) {
    let lo = b.left + CONFIG.inset;
    let hi = b.right - CONFIG.inset;
    for (const el of textEls) {
      range.selectNodeContents(el);
      for (const line of range.getClientRects()) lo = Math.max(lo, line.right + CONFIG.textClear);
    }
    hi = Math.min(hi, signin.getBoundingClientRect().left - CONFIG.signinClear);
    if (lo > hi) return null;
    return Math.min(Math.max(b.left + b.width / 2, lo), hi);
  }

  // A run of straight lines with rounded (right-angle) corners.
  function polyline(points, radius) {
    const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const radii = [];
    let length = 0;
    for (let i = 0; i < points.length - 1; i++) length += dist(points[i], points[i + 1]);
    for (let i = 1; i < points.length - 1; i++) {
      const r = Math.min(radius, dist(points[i - 1], points[i]) / 2, dist(points[i], points[i + 1]) / 2);
      radii.push(r);
      length -= 2 * r - (Math.PI * r) / 2;   // length saved by rounding the corner
    }
    return {
      length,
      trace() {
        ctx.moveTo(...points[0]);
        for (let i = 1; i < points.length - 1; i++) ctx.arcTo(...points[i], ...points[i + 1], radii[i - 1]);
        ctx.lineTo(...points[points.length - 1]);
      },
    };
  }

  // Stroke the dashes of one piece. `from` is how far along the whole line this
  // piece starts; `drawn` is how far along the whole line has been drawn.
  function strokeDashes(piece, from, drawn, dash, period) {
    const end = Math.min(piece.length, drawn - from);
    if (end <= 0) return;
    const pattern = [];
    let cursor = 0;
    for (let k = Math.floor(from / period); ; k++) {
      const a = k * period - from;          // this dash, measured along the piece
      if (a >= end) break;
      const start = Math.max(a, 0), stop = Math.min(a + dash, end);
      if (stop <= start) continue;
      if (!pattern.length && start > 0) pattern.push(0, start);   // the piece opens with a gap
      else if (pattern.length) pattern.push(start - cursor);
      pattern.push(stop - start);
      cursor = stop;
    }
    if (!pattern.length) return;
    pattern.push(piece.length + period);    // one long gap hides the rest
    ctx.setLineDash(pattern);
    ctx.beginPath();
    piece.trace();
    ctx.stroke();
  }

  return { init, resize, update };
}
