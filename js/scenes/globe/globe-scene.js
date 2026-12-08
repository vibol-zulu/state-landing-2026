// ---------------------------------------------------------------------------
// Scene: globe → UK
//
// Section 1 (globe): a slowly spinning line-drawn globe you can drag, with
//   hover states on a few countries. Clicking the UK jumps to section 2.
// Section 2 (uk): the globe turns to face the UK, zooms in, everything else
//   fades out, and the UK outline fills in.
//
// Both sections share one canvas on the scene's pinned stage.
// Timings live in config.js (TIMELINE).
// ---------------------------------------------------------------------------

import { CONFIG, TIMELINE, HOTSPOTS, UK_ID } from './config.js';
import { loadGeo, pickLod, visibleParts } from './geo.js';
import { createUkCard } from './uk-card.js';
import {
  clamp, clamp01, lerp, easeInOut, easeOut, shortestAngle, cssVar, prefersReducedMotion,
} from '../../core/utils.js';

export function createGlobeScene({ root, scroll, toast }) {
  const canvas = root.querySelector('.globe-canvas');
  const introEl = root.querySelector('.intro');   // headline + how-to text
  const hintEl = root.querySelector('.scroll-hint');
  const labelEl = root.querySelector('.map-label');    // hover country name
  const ukIntroEl = root.querySelector('.uk-intro');   // section 2 headline + postcode search
  const eventEls = [...root.querySelectorAll('.uk-events li')];   // section 2 bullet points
  const ctx = canvas.getContext('2d');
  const cardEl = root.querySelector('.uk-card');
  const card = createUkCard(cardEl, CONFIG.card);   // pinned to the UK
  cardEl.hidden = !CONFIG.card.enabled;

  const projection = d3.geoOrthographic().clipAngle(90).precision(0.3);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule10();
  const sphere = { type: 'Sphere' };
  const reduceMotion = prefersReducedMotion();

  let geo = null;                         // loaded map data
  let width = 0, height = 0, dpr = 1, startScale = 1, endScale = 1;
  let target = CONFIG.target;             // UK centre, refined on load

  // Globe motion
  let spinLon = -CONFIG.target[0] - 140;  // start with the UK out of view
  let spinLat = -CONFIG.startTilt;        // globe tilt (rotation φ)
  let spinVel = 0;                        // degrees per second, longitude
  let tiltVel = 0;                        // degrees per second, latitude (flicks only)

  // Interaction
  let drag = null;                        // active drag
  let hovered = null;                     // hovered hotspot feature
  let overGlobe = false;
  let interactive = true;
  let pointer = null;                     // last mouse position { x, y } for the label
  let labelHidden = false;                // hide the label after a click until the hovered country changes
  let debug = '';

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  async function init() {
    geo = await loadGeo();
    target = centreOf(geo.ukHigh);
    bindPointer();
    bindPostcode();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    startScale = Math.min(width, height) * CONFIG.globeSize;
    if (geo) endScale = fitScale(geo.ukHigh);
  }

  function update(now, dt) {
    if (!geo) return;
    const past = (point) => scroll.y >= scroll.at(...point);

    interactive = !past(TIMELINE.buffer) && !scroll.autoTag;

    // Idle spin + drag inertia. Spin keeps going through most of the buffer,
    // then eases to a stop just before the turn to the UK begins.
    if (!drag) {
      const wantVel = !reduceMotion && !past(TIMELINE.spinStop) ? CONFIG.spinSpeed : 0;
      const ease = Math.abs(spinVel) > Math.abs(CONFIG.spinSpeed) * 1.5 ? 1 - CONFIG.dragInertia : 0.06;
      spinVel += (wantVel - spinVel) * ease;
      tiltVel *= CONFIG.dragInertia;
      spinLon += spinVel * dt;
      spinLat = clamp(spinLat + tiltVel * dt, -CONFIG.maxTilt, CONFIG.maxTilt);
    }

    // Timeline (0–1 each)
    const r = easeInOut(scroll.between(...TIMELINE.rotate));
    const z = easeInOut(scroll.between(...TIMELINE.zoom));
    const f = easeInOut(scroll.between(...TIMELINE.fade));
    const fill = easeInOut(scroll.between(...TIMELINE.ukFill));

    // Rotation: from wherever the globe is to the UK, the shortest way round.
    const lon = spinLon + shortestAngle(spinLon, -target[0]) * r;
    const lat = lerp(spinLat, -target[1], r);
    // Zoom: exponential so it feels like a steady fly-in.
    const scale = startScale * Math.pow(endScale / startScale, z);
    projection.rotate([lon, lat]).scale(scale).translate([width / 2, height / 2]);

    // UK card: follows the UK, fades as it turns away and as scrolling moves on.
    const anchor = CONFIG.card.anchor || target;
    const away = (d3.geoDistance(anchor, [-lon, -lat]) * 180) / Math.PI;   // 0 = facing us
    const facing = clamp01((CONFIG.card.hideAt - away) / (CONFIG.card.hideAt - CONFIG.card.showWithin));
    const cardAlpha = CONFIG.card.enabled ? facing * (1 - scroll.between(...TIMELINE.card)) : 0;
    const stem = card.update({ point: cardAlpha > 0.001 ? projection(anchor) : null, alpha: cardAlpha, width, height, dt, avoid: introRects() });

    // Section 1 text fades out as scrolling starts.
    introEl.style.opacity = 1 - scroll.between(...TIMELINE.intro);
    hintEl.style.opacity = 1 - scroll.between(...TIMELINE.hint);

    // Section 2 text fades in once the UK has landed; usable only once mostly visible.
    const ukIntro = scroll.between(...TIMELINE.ukIntro);
    ukIntroEl.style.opacity = ukIntro;
    ukIntroEl.inert = ukIntro < 0.5;
    updateEvents();

    if (!interactive) hovered = null;
    updateCursor();
    updateLabel();
    draw(f, fill, stem);

    debug = `rotate ${r.toFixed(2)}  zoom ${z.toFixed(2)}  fade ${f.toFixed(2)}`;
  }

  // Headline + intro text boxes (while visible), so the UK card stays off them.
  function introRects() {
    if (+introEl.style.opacity < 0.2) return [];
    return [...introEl.children].map((c) => ({
      x: introEl.offsetLeft + c.offsetLeft, y: introEl.offsetTop + c.offsetTop, w: c.offsetWidth, h: c.offsetHeight,
    }));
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

  /** What the page UI needs to know about this scene. */
  function status() {
    return {
      paused: scroll.y >= scroll.at(...TIMELINE.paused),          // globe no longer interactive
      captionOpacity: 1 - scroll.between(...TIMELINE.caption),    // "globe paused" label
      debug,
    };
  }

  // -------------------------------------------------------------------------
  // Drawing
  // -------------------------------------------------------------------------

  function draw(fade, ukFill, stem) {
    const line = cssVar('--line');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = line;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const globeAlpha = 1 - fade;
    const lod = globeAlpha > 0.001 ? pickLod(geo.lods, projection.scale()) : null;
    const visible = (parts, type, minPx) => visibleParts(parts, type, minPx, projection, width, height);
    // Switch to the detailed UK outline once zoomed in far enough to see it.
    const ukShape = projection.scale() > CONFIG.ukHighResScale ? geo.ukHigh : geo.ukLow;

    if (lod) {
      ctx.lineWidth = CONFIG.lineWidth;

      // Graticule (lat/long grid)
      ctx.globalAlpha = globeAlpha * CONFIG.gridOpacity;
      ctx.beginPath(); path(graticule); ctx.stroke();

      // Fill all land with the background colour so grid lines only show over the sea.
      ctx.globalAlpha = 1;
      ctx.fillStyle = cssVar(CONFIG.colours.land);
      ctx.beginPath(); path(visible(lod.land, 'MultiPolygon', 0.5)); ctx.fill();

      // Default tint on the countries that have hover states. Fades out with the globe.
      ctx.globalAlpha = globeAlpha;
      ctx.fillStyle = cssVar(CONFIG.colours.hotspot);
      ctx.beginPath(); path(visible(lod.hotspots, 'MultiPolygon', 0.5)); ctx.fill();
      ctx.beginPath(); path(ukShape); ctx.fill();
    }

    // Hover fill: over the grid (hiding it) but under the borders.
    if (hovered) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = cssVar(CONFIG.colours.hover);
      ctx.beginPath(); path(hovered); ctx.fill();
    }

    if (lod) {
      // Borders + coastlines, then the globe edge
      ctx.lineWidth = CONFIG.lineWidth;
      ctx.globalAlpha = globeAlpha;
      ctx.beginPath(); path(visible(lod.others, 'MultiLineString', 0.25)); ctx.stroke();
      ctx.beginPath(); path(sphere); ctx.stroke();
    }

    // Hover outline
    if (hovered) {
      ctx.globalAlpha = 1;
      ctx.lineWidth = CONFIG.hoverLineWidth;
      ctx.strokeStyle = cssVar(CONFIG.colours.hoverStroke);
      ctx.beginPath(); path(hovered); ctx.stroke();
      ctx.strokeStyle = line;
    }

    // UK fill fades in as we land on the UK.
    if (ukFill > 0.001) {
      ctx.globalAlpha = ukFill;
      ctx.fillStyle = cssVar(CONFIG.colours.ukFill);
      ctx.beginPath(); path(ukShape); ctx.fill();
    }

    // UK outline, always fully visible
    if (hovered?.id !== UK_ID) {
      ctx.globalAlpha = 1;
      ctx.lineWidth = lerp(CONFIG.lineWidth, CONFIG.ukLineWidth, fade);
      ctx.beginPath(); path(ukShape); ctx.stroke();
    }

    // Stem + dot linking the UK to its card
    if (stem) {
      ctx.globalAlpha = stem.alpha;
      ctx.lineWidth = 1;
      ctx.strokeStyle = line;
      ctx.fillStyle = line;
      ctx.beginPath(); ctx.moveTo(...stem.from); ctx.lineTo(...stem.to); ctx.stroke();
      ctx.beginPath(); ctx.arc(...stem.from, 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Scale at which the UK fills CONFIG.ukFit of the screen.
  function fitScale(shape) {
    projection.rotate([-target[0], -target[1]]).scale(1).translate([0, 0]);
    const [[x0, y0], [x1, y1]] = d3.geoPath(projection).bounds(shape);
    return Math.min((width * CONFIG.ukFit) / (x1 - x0), (height * CONFIG.ukFit) / (y1 - y0));
  }

  // Point to aim at so a shape's outline lands dead centre on screen.
  function centreOf(shape) {
    let t = CONFIG.target;
    for (let i = 0; i < 3; i++) {
      projection.rotate([-t[0], -t[1]]).scale(1).translate([0, 0]);
      const [[x0, y0], [x1, y1]] = d3.geoPath(projection).bounds(shape);
      t = projection.invert([(x0 + x1) / 2, (y0 + y1) / 2]);
    }
    return t;
  }

  // -------------------------------------------------------------------------
  // Interaction: drag to rotate, hover + click on hotspot countries
  // -------------------------------------------------------------------------

  function local(e) {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }

  function onGlobe(x, y) {
    const [cx, cy] = projection.translate();
    return Math.hypot(x - cx, y - cy) <= projection.scale();
  }

  function hitTest(x, y) {
    if (!onGlobe(x, y)) return null;   // only the visible side of the globe
    const lonLat = projection.invert([x, y]);
    if (!lonLat || !isFinite(lonLat[0]) || !isFinite(lonLat[1])) return null;
    return geo.hotspots.find((f) => d3.geoContains(f, lonLat)) || null;
  }

  function updateCursor() {
    canvas.classList.toggle('grabbing', interactive && !!drag?.moved);
    canvas.classList.toggle('hover', interactive && !drag?.moved && !!hovered);
    canvas.classList.toggle('grab', interactive && !drag && !hovered && overGlobe);
  }

  // Country name next to the pointer while a hotspot is hovered (mouse only).
  let labelText = '';
  function updateLabel() {
    const show = interactive && hovered && pointer && !drag?.moved && !labelHidden;
    labelEl.classList.toggle('show', !!show);
    if (!show) return;
    const text = HOTSPOTS[hovered.id].name;
    if (text !== labelText) labelEl.textContent = labelText = text;
    labelEl.style.setProperty('--x', `${pointer.x}px`);
    labelEl.style.setProperty('--y', `${pointer.y}px`);
  }

  function handleClick(e) {
    const hit = hitTest(...local(e));
    if (!hit) return;
    if (HOTSPOTS[hit.id].action === 'jump') {
      toast.hide();
      // Ease-out so the glide moves the moment the UK is clicked.
      scroll.scrollTo(scroll.at(...TIMELINE.landed), CONFIG.jumpDuration, 'uk', (t) => easeOut(t, CONFIG.jumpEase));
    } else {
      toast.show('Coming soon', e.clientX, e.clientY);
    }
  }

  function bindPointer() {
    canvas.addEventListener('pointerdown', (e) => {
      const [x, y] = local(e);
      if (!interactive || !onGlobe(x, y)) return;
      drag = { id: e.pointerId, x, y, lastX: x, lastY: y, lastT: performance.now(), moved: false, vx: 0, vy: 0 };
      canvas.setPointerCapture(e.pointerId);
      spinVel = 0;
      tiltVel = 0;
    });

    canvas.addEventListener('pointermove', (e) => {
      const [x, y] = local(e);
      overGlobe = onGlobe(x, y);
      pointer = e.pointerType === 'touch' ? null : { x, y };

      if (drag && e.pointerId === drag.id) {
        const dx = x - drag.lastX;
        const dy = y - drag.lastY;
        if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) > 4) {
          drag.moved = true;
          hovered = null;
        }
        if (drag.moved) {
          const k = 180 / Math.PI / projection.scale();   // degrees per pixel at the centre
          spinLon += dx * k;
          spinLat = clamp(spinLat - dy * k, -CONFIG.maxTilt, CONFIG.maxTilt);
          const now = performance.now();
          const dts = Math.max(1, now - drag.lastT) / 1000;
          drag.vx = lerp(drag.vx, (dx * k) / dts, 0.5);
          drag.vy = lerp(drag.vy, (-dy * k) / dts, 0.5);
          drag.lastT = now;
        }
        drag.lastX = x;
        drag.lastY = y;
        return;
      }

      const hit = interactive ? hitTest(x, y) : null;
      if (hit !== hovered) labelHidden = false;   // new country: show the label again
      hovered = hit;
    });

    const endDrag = (e, cancelled) => {
      if (!drag || e.pointerId !== drag.id) return;
      const wasClick = !drag.moved && !cancelled;
      if (drag.moved && performance.now() - drag.lastT < 80) {
        // Flick: carry the drag speed into inertia.
        spinVel = clamp(drag.vx, -CONFIG.maxFlick, CONFIG.maxFlick);
        tiltVel = clamp(drag.vy, -CONFIG.maxFlick / 3, CONFIG.maxFlick / 3);
      }
      drag = null;
      if (wasClick) {
        labelHidden = true;   // don't cover the "Coming soon" message
        handleClick(e);
      }
      hovered = interactive ? hitTest(...local(e)) : null;
    };
    canvas.addEventListener('pointerup', (e) => endDrag(e, false));
    canvas.addEventListener('pointercancel', (e) => endDrag(e, true));
    canvas.addEventListener('pointerleave', () => {
      overGlobe = false;
      pointer = null;
      if (!drag) hovered = null;
    });
  }

  // Postcode search: not wired to data yet.
  function bindPostcode() {
    const form = ukIntroEl.querySelector('.postcode-form');
    const btn = form.querySelector('.postcode-btn');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const r = btn.getBoundingClientRect();
      toast.show('Coming soon', r.left + r.width / 2, r.top);
    });
  }

  return { name: 'globe', init, resize, update, status, projection };
}
