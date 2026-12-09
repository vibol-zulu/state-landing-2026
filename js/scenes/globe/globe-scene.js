// ---------------------------------------------------------------------------
// Scene: globe → UK
//
// Section 1 (globe): a slowly spinning line-drawn globe you can drag, with
//   hover states on a few countries. Clicking the UK jumps to the end of section 2.
//   As section 1 ends, the globe turns to face the UK.
// Section 1.1 (ukmap): it zooms in, everything else fades out, the UK outline
//   fills in, and the page holds on the UK map on its own.
// Section 2 (uk): headlines and animations fade in over the UK map.
//
// All three sections share one canvas on the scene's pinned stage.
// Timings live in config.js (TIMELINE).
// ---------------------------------------------------------------------------

import { CONFIG, TIMELINE as TIMELINE_WIDE, TIMELINE_PHONE, HOTSPOTS, UK_ID } from './config.js';
import { loadGeo, pickLod, visibleParts } from './geo.js';
import { createUkCard } from './uk-card.js';
import { createUkTexture } from './uk-texture.js';
import { createUkBoundaries } from './uk-boundaries.js';
import { createKeyedVideo } from '../../ui/keyed-video.js';
import {
  clamp, clamp01, lerp, easeInOut, easeOut, easyEase, shortestAngle, cssVar, prefersReducedMotion,
} from '../../core/utils.js';

export function createGlobeScene({ root, scroll, toast }) {
  const canvas = root.querySelector('.globe-canvas');
  const introEl = root.querySelector('.intro');   // headline + how-to text
  const introTextEl = introEl.querySelector('.intro-text');
  const cardsEl = introEl.querySelector('.discussions');   // example discussion cards (may be hidden)
  const hintEl = root.querySelector('.scroll-hint');          // section 1
  const ukHintEl = root.querySelector('.uk-hint');            // section 2
  const labelEl = root.querySelector('.map-label');    // hover country name
  const ukmapTitleEl = root.querySelector('.ukmap-intro');   // section 1.1 headline
  const ukIntroEl = root.querySelector('.uk-intro');   // section 2 image + first half of the headline
  const ukOutroEl = root.querySelector('.uk-outro');   // section 2 second animation + second half of the headline
  const ctx = canvas.getContext('2d');
  const cardEl = root.querySelector('.uk-card');
  const card = createUkCard(cardEl, CONFIG.card);   // pinned to the UK
  cardEl.hidden = !CONFIG.card.enabled;

  const projection = d3.geoOrthographic().clipAngle(90).precision(0.3);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule10();
  const sphere = { type: 'Sphere' };
  const reduceMotion = prefersReducedMotion();
  const phone = matchMedia(`(max-width: ${CONFIG.interactiveAbove}px)`);   // phones: the globe is not interactive
  const TIMELINE_NARROW = { ...TIMELINE_WIDE, ...TIMELINE_PHONE };
  let TIMELINE = TIMELINE_WIDE;   // the timings in use: set in resize()

  // Section 2 animations: shown as cut-outs, with their white background removed.
  const keyed = new Map();   // text block → its cut-out player (null if WebGL is missing)
  for (const el of [ukIntroEl, ukOutroEl]) {
    const player = createKeyedVideo(el.querySelector('video'), CONFIG.key);
    keyed.set(el, player);
    el.classList.toggle('blend', !player);
  }

  let geo = null;                         // loaded map data
  let width = 0, height = 0, dpr = 1;
  let startScale = 1, landScale = 1, endScale = 1;   // globe size at the start, UK size on arrival, UK size at the very end
  let ukUnitH = 0;                        // UK height at a scale of 1 (× scale = height in px)
  let target = CONFIG.target;             // UK centre, refined on load
  let ukFrame = null;                     // UK shape used for centring + sizing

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
  let ukTexture = null;                   // satellite picture of the UK (section 1.1 on), once set up
  let ukBounds = null;                    // nation + constituency lines over it
  let ukJumped = false;                   // the UK was clicked: show the section 2 "scroll down" hint on arrival
  let labelHidden = false;                // hide the label after a click until the hovered country changes
  let debug = '';

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  async function init() {
    geo = await loadGeo();
    ukFrame = framing(geo.ukHigh);
    target = centreOf(ukFrame);
    bindPointer();
    // Satellite picture and boundary lines for inside the UK, unless the connection is weak.
    const c = navigator.connection;
    const T = CONFIG.texture;
    if (!c?.saveData && !T.skipOn.includes(c?.effectiveType)) {
      ukTexture = createUkTexture({
        src: T.src, bounds: T.bounds, brightness: T.brightness,
        rotate: [-target[0], -target[1]],            // facing the UK, as the globe is from section 1.1 on
        shape: geo.ukHigh,
        height: phone.matches ? T.heightPhone : T.height,
      });
      ukBounds = createUkBoundaries({ src: CONFIG.boundaries.src, rotate: [-target[0], -target[1]] });
    }
  }

  function resize() {
    TIMELINE = phone.matches ? TIMELINE_NARROW : TIMELINE_WIDE;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    startScale = Math.min(width, height) * CONFIG.globeSize;
    if (geo) frameUk();
  }

  function update(now, dt) {
    if (!geo) return;
    const past = (point) => scroll.y >= scroll.at(...point);

    interactive = !phone.matches && !past(TIMELINE.buffer) && !scroll.autoTag;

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
    // Zoom: a fly-in from the globe to the UK, plus a slow push in that keeps
    // going until section 3 has taken over. Exponential so both feel steady.
    const push = scroll.between(...TIMELINE.push);
    // Phones: the globe starts midway between the intro text and whatever sits
    // below it (the "scroll down" hint, or the cards), a little smaller if the
    // gap is tight. It drifts back to the middle of the screen as it flies in.
    let globeScale = startScale, homeY = height / 2;
    if (phone.matches) {
      const above = introEl.offsetTop + introTextEl.offsetTop + introTextEl.offsetHeight;
      const cardsShown = cardsEl && !cardsEl.hidden;
      const below = cardsShown ? introEl.offsetTop + cardsEl.offsetTop : hintEl.offsetTop;
      if (below > above) {
        homeY = (above + below) / 2;
        globeScale = Math.max(40, Math.min(startScale, (below - above) / 2 - CONFIG.phoneGap));
      }
    }
    const scale = globeScale * Math.pow(landScale / globeScale, z) * Math.pow(endScale / landScale, push);
    // Centre of the screen, until the UK gets too tall to fit. From then on it
    // grows upwards, so its south coast stays in view and the top runs off.
    const cy = Math.min(lerp(homeY, height / 2, z), height * (1 - CONFIG.ukBottomGap) - (ukUnitH * scale) / 2);
    // Closer look at the end of section 1.1: zoom in further around the middle
    // of the screen (the point there stays put).
    const k = Math.pow(CONFIG.ukCloser, easeInOut(scroll.between(...TIMELINE.ukClose)));
    projection.rotate([lon, lat]).scale(scale * k).translate([width / 2, height / 2 + (cy - height / 2) * k]);

    // UK card: follows the UK, fades as it turns away and as scrolling moves on.
    const anchor = CONFIG.card.anchor || target;
    const away = (d3.geoDistance(anchor, [-lon, -lat]) * 180) / Math.PI;   // 0 = facing us
    const facing = clamp01((CONFIG.card.hideAt - away) / (CONFIG.card.hideAt - CONFIG.card.showWithin));
    const cardAlpha = CONFIG.card.enabled ? facing * (1 - scroll.between(...TIMELINE.card)) : 0;
    const stem = card.update({ point: cardAlpha > 0.001 ? projection(anchor) : null, alpha: cardAlpha, width, height, dt, avoid: introRects() });

    // Section 1 text fades out as scrolling starts.
    introEl.style.opacity = 1 - scroll.between(...TIMELINE.intro);
    hintEl.style.opacity = 1 - scroll.between(...TIMELINE.hint);

    // Section 1.1 headline + text: in while the page holds on the UK map, then out.
    ukmapTitleEl.style.opacity = easeInOut(scroll.between(...TIMELINE.ukmapTitle) * (1 - scroll.between(...TIMELINE.ukmapTitleOut)));
    // The band behind it: always on phones (the headline sits over the map);
    // on wide screens only once the closer zoom brings the map up under it.
    ukmapTitleEl.style.setProperty('--band', phone.matches ? 1 : easeInOut(scroll.between(...TIMELINE.ukClose)));

    // Section 2 text fades in once the UK has landed.
    reveal(ukIntroEl, scroll.between(...TIMELINE.ukIntro));
    reveal(ukOutroEl, scroll.between(...TIMELINE.ukOutro));

    // Section 2 "scroll down" hint: only after a click on the UK. The glide
    // stops on the landed frame, so the hint says there is more below. It goes
    // as soon as the page is scrolled away from that frame (or the glide is cut short).
    if (ukJumped && scroll.autoTag !== 'uk' &&
        Math.abs(scroll.y - scroll.at(...TIMELINE.landed)) > CONFIG.hintLeave) ukJumped = false;
    ukHintEl.classList.toggle('show', ukJumped && scroll.autoTag !== 'uk');

    if (!interactive) hovered = null;
    updateCursor();
    updateLabel();
    // The satellite picture only lines up once the globe has finished turning.
    const tex = r >= 1 ? easeInOut(scroll.between(...TIMELINE.ukTexture)) : 0;
    const lines = r >= 1 ? [easeInOut(scroll.between(...TIMELINE.ukNations)), easeInOut(scroll.between(...TIMELINE.ukSeats))] : [0, 0];
    draw(f, fill, stem, scroll.between(...TIMELINE.ukSoften), 1 - scroll.between(...TIMELINE.ukFadeOut), tex, lines);
    drawLink(scroll.between(...TIMELINE.ukLink), now);

    debug = `rotate ${r.toFixed(2)}  zoom ${z.toFixed(2)}  push ${push.toFixed(2)}  fade ${f.toFixed(2)}`;
  }

  // Headline + intro text boxes (while visible), so the UK card stays off them.
  function introRects() {
    if (+introEl.style.opacity < 0.2) return [];
    return [...introEl.children].map((c) => ({
      x: introEl.offsetLeft + c.offsetLeft, y: introEl.offsetTop + c.offsetTop, w: c.offsetWidth, h: c.offsetHeight,
    }));
  }

  // Section 2 text block: fades in as `t` goes 0 → 1.
  // Its looping animation only plays while the block is showing.
  // With reduced motion the animation stays on its first frame (the poster).
  function reveal(el, t) {
    el.style.opacity = easeInOut(t);
    if (t > 0) keyed.get(el)?.draw();
    const video = el.querySelector('video');
    if (!video || reduceMotion) return;
    if (t > 0 && video.paused) video.play().catch(() => {});
    else if (t === 0 && !video.paused) video.pause();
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

  // `ukAlpha` is how visible the UK map is (1 = fully, 0 = faded away).
  // `tex` is how far the satellite picture has faded in (0–1);
  // `lines` how far the nation and constituency lines have ([0–1, 0–1]).
  function draw(fade, ukFill, stem, soften, ukAlpha, tex, lines) {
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
      // Phones have no hover states, so only the UK (where the globe is heading) is tinted.
      ctx.globalAlpha = globeAlpha;
      ctx.fillStyle = cssVar(CONFIG.colours.hotspot);
      if (!phone.matches) { ctx.beginPath(); path(visible(lod.hotspots, 'MultiPolygon', 0.5)); ctx.fill(); }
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
    // (softLine / softFill: how far the map fades back once the text is on top of it.)
    const softLine = phone.matches ? CONFIG.ukSoftPhone.line : CONFIG.ukSoftLine;
    const softFill = phone.matches ? CONFIG.ukSoftPhone.fill : 1;
    if (ukFill > 0.001) {
      ctx.globalAlpha = ukFill * lerp(1, softFill, soften) * ukAlpha;
      ctx.fillStyle = cssVar(CONFIG.colours.ukFill);
      ctx.beginPath(); path(ukShape); ctx.fill();
    }

    // Satellite picture inside the UK: over the fill, under the outline. It
    // fades back with the outline once the section 2 text arrives.
    if (ukTexture && tex > 0.001) {
      const soft = phone.matches ? CONFIG.texture.softPhone : CONFIG.texture.soft;
      ukTexture.draw(ctx, projection, () => path(ukShape), tex * lerp(1, soft, soften) * ukAlpha);
    }

    // Boundary lines on the satellite picture (only with it: they are light
    // lines). They go as the section 2 text arrives.
    if (ukBounds && ukTexture?.ready && (lines[0] > 0.001 || lines[1] > 0.001)) {
      const B = CONFIG.boundaries;
      const keep = (1 - soften) * ukAlpha;
      ukBounds.draw(ctx, projection, () => path(ukShape), {
        colour: cssVar(B.colour),
        nationWidth: B.nationWidth, nationAlpha: B.nationAlpha * lines[0] * keep,
        seatWidth: B.seatWidth, seatAlpha: (phone.matches ? B.seatAlphaPhone : B.seatAlpha) * lines[1] * keep,
      });
    }

    // UK outline. Full strength until the section 2 text arrives, then it
    // softens to a light grey so the words on top of it stay easy to read.
    if (hovered?.id !== UK_ID) {
      ctx.globalAlpha = lerp(1, softLine, soften) * ukAlpha;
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

  // Pink dashed line from the first section 2 animation to the second:
  // up a little, across, then down to land just above it. On phones the two
  // blocks are stacked, so it runs straight down from under the first block
  // to the second animation. `t` (0–1) is how much of the line has been drawn
  // so far. A grey box sits on the line, and the line stops either side of it.
  function drawLink(t, now) {
    if (t <= 0) return;
    const L = CONFIG.link;
    const B = L.box;
    const size = Math.min(B.size, Math.min(width, height) * B.maxShare);   // the box's width and height
    const stage = canvas.getBoundingClientRect();
    // Point just above the middle of a block's animation.
    const above = (block) => {
      const r = block.querySelector('.intro-img').getBoundingClientRect();
      return [r.left - stage.left + r.width / 2, r.top - stage.top - L.gap];
    };
    let [ax, ay] = above(ukIntroEl);
    let [bx, by] = above(ukOutroEl);
    let top = Math.min(ay, by) - L.rise;
    // Phones: the second block sits below the first. Start under the first
    // block instead, and go straight down (no climb, and no run across when
    // the two are in line).
    const first = ukIntroEl.getBoundingClientRect();
    if (by > first.bottom - stage.top) {
      ay = top = first.bottom - stage.top + L.gap;
      if (Math.abs(bx - ax) < 2) bx = ax;
    }
    const up = ay - top, across = Math.abs(bx - ax), down = by - top;
    const dir = Math.sign(bx - ax) || 1;
    const r = Math.min(L.radius, up / 2, across / 2, down / 2);
    const corner = 2 * r - (Math.PI * r) / 2;   // length saved by rounding one corner

    // The box sits in the middle of the line's longest straight run: the run
    // across on wide screens, the run down on phones.
    const onAcross = across >= down;
    const hole = size + B.gap * 2;   // the box plus a little clear space around it
    const [mx, my] = onAcross ? [(ax + bx) / 2, top] : [bx, top + down / 2];

    // The line is drawn as two pieces, one each side of the box.
    const before = onAcross
      ? { length: up + across / 2 - hole / 2 - corner,
          trace() { ctx.moveTo(ax, ay); ctx.arcTo(ax, top, bx, top, r); ctx.lineTo(mx - (dir * hole) / 2, top); } }
      : { length: up + across + (my - top) - hole / 2 - corner * 2,
          trace() { ctx.moveTo(ax, ay); ctx.arcTo(ax, top, bx, top, r); ctx.arcTo(bx, top, bx, by, r); ctx.lineTo(bx, my - hole / 2); } };
    const after = onAcross
      ? { length: across / 2 - hole / 2 + down - corner,
          trace() { ctx.moveTo(mx + (dir * hole) / 2, top); ctx.arcTo(bx, top, bx, by, r); ctx.lineTo(bx, by); } }
      : { length: by - my - hole / 2,
          trace() { ctx.moveTo(bx, my + hole / 2); ctx.lineTo(bx, by); } };

    const drawn = (before.length + hole + after.length) * t;   // how far the line has got

    ctx.globalAlpha = 1;
    ctx.lineWidth = L.width;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = cssVar(L.colour);
    strokeDashes(before, drawn);
    strokeDashes(after, drawn - before.length - hole);
    ctx.setLineDash([]);

    // Small glowing squares travel along the line, left to right, one at a time.
    // They are drawn before the box, so they slip behind it on the way through.
    const P = L.pulse;
    if (!reduceMotion) {
      const total = before.length + hole + after.length;
      const arc = (Math.PI * r) / 2;                     // length of one rounded corner
      // Where a point `d` px along the whole line is, following the corners.
      const pointAt = (d) => {
        if (d <= up - r) return [ax, ay - d];
        d -= up - r;
        if (d <= arc) { const a = d / r; return [ax + dir * r * (1 - Math.cos(a)), top + r * (1 - Math.sin(a))]; }
        d -= arc;
        if (d <= across - 2 * r) return [ax + dir * (r + d), top];
        d -= across - 2 * r;
        if (d <= arc) { const a = d / r; return [bx - dir * r * (1 - Math.sin(a)), top + r * (1 - Math.cos(a))]; }
        return [bx, top + r + (d - arc)];
      };
      // Speed along the line: slow round the corners and on the short end runs,
      // building to top speed on the long straight and braking before its far end.
      const straightFrom = up - r + arc, straightTo = straightFrom + across - 2 * r;
      const [fastFrom, fastTo] = onAcross ? [straightFrom, straightTo] : [straightTo + arc, total];
      const speedAt = (d) => {
        if (d <= fastFrom || d >= fastTo) return P.speed;
        const boost = easyEase(clamp01((d - fastFrom) / P.accel)) * easyEase(clamp01((fastTo - d) / P.brake));
        return lerp(P.speed, P.fastSpeed, boost);
      };
      // One crossing at a time, then a short rest before the next one sets off.
      // `times[i]` is how long the front square takes to get `i * step` px along.
      const run = total + (P.count - 1) * P.spacing;     // distance covered by one crossing
      const step = 2;
      const times = [0];
      for (let d = 0; d < run; d += step) times.push(times[times.length - 1] + step / speedAt(d + step / 2));
      const travel = times[times.length - 1];            // seconds for one crossing
      const clock = (now / 1000) % (travel + P.rest);
      let lead = run;                                    // how far the front square has got
      if (clock < travel) {
        let i = 1;
        while (times[i] < clock) i++;
        lead = (i - 1 + (clock - times[i - 1]) / (times[i] - times[i - 1])) * step;
      }
      ctx.fillStyle = cssVar(P.colour);
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = P.glow * dpr;                     // shadows ignore the canvas scale
      for (let i = 0; i < P.count; i++) {
        const d = lead - i * P.spacing;
        if (d < 0 || d > total) continue;
        if (d > before.length + B.gap && d < before.length + hole - B.gap) continue;   // behind the box
        // Fades in at the start, out at the end, and out where the line has not been drawn yet.
        const alpha = clamp01(Math.min(d, total - d, drawn - d) / P.fade);
        if (alpha <= 0) continue;
        const [x, y] = pointAt(d);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - P.size / 2, y - P.size / 2, P.size, P.size, P.radius);
        else ctx.rect(x - P.size / 2, y - P.size / 2, P.size, P.size);
        ctx.fill();
      }
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    // The box fades in once the line reaches it.
    const shown = clamp01((drawn - before.length) / B.fade);
    if (shown <= 0) return;
    ctx.globalAlpha = easeInOut(shown);
    ctx.fillStyle = cssVar(B.colour);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(mx - size / 2, my - size / 2, size, size, B.radius);
    else ctx.rect(mx - size / 2, my - size / 2, size, size);   // older browsers: square corners
    ctx.fill();
    if (B.label) {
      ctx.font = `${B.labelFont} ${cssVar('--font-sans')}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = cssVar(B.labelColour);
      ctx.fillText(B.label, mx, my + 0.5);
    }
    ctx.globalAlpha = 1;
  }

  // Stroke the first `drawn` px of one piece of the dashed line.
  // Every dash is the same length and the piece starts and ends on a whole
  // dash: the gaps are stretched or squeezed a touch to make that fit.
  function strokeDashes(piece, drawn) {
    if (drawn <= 0 || piece.length <= 0) return;
    const [dash, gap] = CONFIG.link.dash;
    const count = Math.max(1, Math.round((piece.length + gap) / (dash + gap)));   // dashes in this piece
    const fitted = count > 1 ? (piece.length - count * dash) / (count - 1) : 0;    // gap that makes them fit
    // Dashes for the drawn part, then one long gap that hides the rest.
    const pattern = [];
    for (let d = 0; d < Math.min(drawn, piece.length); d += dash + fitted) {
      pattern.push(Math.min(dash, drawn - d), fitted);
    }
    pattern[pattern.length - 1] = piece.length + dash;
    ctx.setLineDash(pattern);
    ctx.beginPath();
    piece.trace();
    ctx.stroke();
  }

  // The UK shape used for centring and sizing. Leaves out specks like Rockall,
  // far out in the Atlantic, which would pull the map off centre.
  function framing(shape) {
    const g = shape.geometry || shape;
    if (g.type !== 'MultiPolygon') return shape;
    const min = CONFIG.ukFrameMinKm2 / (6371 * 6371);   // km² → share of a sphere
    const keep = g.coordinates.filter((c) => d3.geoArea({ type: 'Polygon', coordinates: c }) >= min);
    return { type: 'MultiPolygon', coordinates: keep };
  }

  // How big the UK gets: on arrival, and at the very end of the push in.
  function frameUk() {
    projection.rotate([-target[0], -target[1]]).scale(1).translate([0, 0]);
    const [[x0, y0], [x1, y1]] = d3.geoPath(projection).bounds(ukFrame);
    ukUnitH = y1 - y0;
    endScale = Math.min((width * CONFIG.ukFit) / (x1 - x0), (height * CONFIG.ukFit) / ukUnitH);
    landScale = endScale * CONFIG.ukArrive;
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
      ukJumped = true;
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

  return { name: 'globe', init, resize, update, status, projection };
}
