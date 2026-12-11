// ---------------------------------------------------------------------------
// Scene: globe → UK
//
// Section 1 (globe): a slowly spinning line-drawn globe you can drag, with
//   hover states on a few countries. Clicking the UK jumps to the end of section 2.
//   As section 1 ends, the globe turns to face the UK.
//   Clicking France does the same, but section 2 is then France (COUNTRIES in
//   config.js); the code calls whichever country is in use "the UK".
// Section 2 (ukmap): it zooms in, everything else fades out, the UK turns into
//   a satellite picture with its political boundaries, a headline fades in,
//   and the map zooms in closer.
//
// Both sections share one canvas on the scene's pinned stage.
// Timings live in config.js (TIMELINE).
// ---------------------------------------------------------------------------

import { TIMELINE as TIMELINE_WIDE, TIMELINE_PHONE, HOTSPOTS, UK_ID, COUNTRIES, countryConfig } from './config.js';
import { loadGeo, pickLod, visibleParts } from './geo.js';
import { createUkCard } from './uk-card.js';
import { createUkTexture, dotsPicture } from './uk-texture.js';
import { createUkBoundaries } from './uk-boundaries.js';
import { createTilt } from './tilt.js';
import { createEarthTexture, createEarthDots, rgb as rgb01 } from './earth-texture.js';
import { createUkLayers, STACK, mix } from './uk-layers.js';
import { CONFIG as LAYERS } from '../map-layers/config.js';
import {
  clamp, clamp01, lerp, easeInOut, easyEase, easeOut, shortestAngle, cssVar, prefersReducedMotion,
} from '../../core/utils.js';

export function createGlobeScene({ root, scroll, toast, notice }) {
  // The settings in use: CONFIG with the changes for the country being headed
  // for (the UK unless another was clicked; see useCountry).
  let CONFIG = countryConfig(UK_ID);
  let countryId = UK_ID;
  const canvas = root.querySelector('.globe-canvas');
  const introEl = root.querySelector('.intro');   // headline + how-to text
  const introTextEl = introEl.querySelector('.intro-text');
  const cardsEl = introEl.querySelector('.discussions');   // example discussion cards (may be hidden)
  const hintEl = root.querySelector('.scroll-hint');          // section 1
  const ukHintEl = root.querySelector('.uk-hint');            // section 2
  const labelEl = root.querySelector('.map-label');    // hover country name
  const ukmapTitleEl = root.querySelector('.ukmap-intro');   // section 2 headline…
  const ukmapHeadEl = ukmapTitleEl.querySelector('.headline');
  const ukmapSubEl = ukmapTitleEl.querySelector('.intro-text');   // …and its subtext (only some countries have one)
  const ukHeadline = ukmapHeadEl.textContent;                     // (the UK's)
  // The names of section 5's layers, beside each one as it rises (the names
  // come from section 5's settings)
  const labelEls = [...root.querySelectorAll('.ukmap-label')];
  labelEls.forEach((el, i) => {
    el.textContent = LAYERS.layers.find((l) => l.id === STACK[i])?.label ?? '';
    el.classList.toggle('is-people', STACK[i] === 'people');   // (gets the big red dot)
  });
  const ctx = canvas.getContext('2d');
  const cardEl = root.querySelector('.uk-card');
  const card = createUkCard(cardEl, CONFIG.card);   // pinned to the UK
  cardEl.hidden = !CONFIG.card.enabled;

  const projection = d3.geoOrthographic().clipAngle(90).precision(0.3);
  // Section 2 leans the map back (tilt.js). Everything is drawn through the
  // tilt; with no tilt it changes nothing.
  const tilt = createTilt();
  const path = d3.geoPath({ stream: (out) => projection.stream(tilt.stream(out)) }, ctx);
  const graticule = d3.geoGraticule10();
  const sphere = { type: 'Sphere' };
  const reduceMotion = prefersReducedMotion();
  const phone = matchMedia(`(max-width: ${CONFIG.interactiveAbove}px)`);   // phones
  const TIMELINE_NARROW = { ...TIMELINE_WIDE, ...TIMELINE_PHONE };
  let TIMELINE = TIMELINE_WIDE;   // the timings in use: set in resize()

  let geo = null;                         // loaded map data
  let width = 0, height = 0, dpr = 1;
  let startScale = 1, landScale = 1, endScale = 1;   // globe size at the start, UK size on arrival, UK size at the very end
  let ukEdge = null;                      // the UK's south-east tip (lon, lat), for the layer names
  let ukUnitH = 0, ukUnitW = 0;           // UK height and width at a scale of 1 (× scale = px)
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
  let ukTexture = null;                   // satellite picture of the UK (section 2), once set up
  let ukBounds = null;                    // nation + constituency lines over it
  let ukLayers = null;                    // section 5's layers, rising out of the map
  let stack = null;                       // …how far they have risen this frame (ukLayers.state)
  let ukJumped = false;                   // the UK was clicked: show the section 2 "scroll down" hint on arrival
  let zoomIn = 0;                         // fly-in progress (0–1), for fading the other countries' tint
  const built = {};                       // each country's map, layers, picture and lines, once set up
  let labelHidden = false;                // hide the label after a click until the hovered country changes
  let debug = '';

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  async function init() {
    geo = await loadGeo();
    setUpEarth();
    bindPointer();
    useCountry(UK_ID);
  }

  // Section 1's globe look (CONFIG.earth; ?earth=… in the address overrides
  // it): a painted picture (WebGL, earth-texture.js), dots, or the flat colours.
  let earthPic = null, earthDots = null, earthPlain = false, earthStyle = null;
  function setUpEarth() {
    const E = CONFIG.earth;
    const asked = new URLSearchParams(location.search).get('earth');   // (?earth=flat: the flat colours)
    let style = asked ?? E?.style;
    // (no picture on a weak connection, as with the satellite picture, unless asked for in the address)
    const c = navigator.connection;
    if (!asked && style !== 'dots' && (c?.saveData || CONFIG.texture.skipOn.includes(c?.effectiveType))) style = null;
    if (!style || style === 'flat') return;
    earthStyle = style;
    const land = { type: 'MultiPolygon', coordinates: geo.lods.at(-1).land.map((p) => p.c) };
    if (style === 'dots') earthDots = createEarthDots({ land, ...E.dots });
    else if (style === 'satellite-sea') earthPic = createEarthTexture({ style, land, ...E.satellite, seaPicture: true });
    else if (style === 'mix') earthPic = createEarthTexture({ style, land, src: E.atlas.src, ...E.mix });
    else if (E[style]) earthPic = createEarthTexture({ style, land, ...E[style] });
    if (asked && (earthPic || earthDots)) addEarthTest();
  }

  // For testing (only with ?earth=… in the address): a button that swaps
  // the look for the flat colours that weak connections get, and back.
  function addEarthTest() {
    const b = document.body.appendChild(Object.assign(document.createElement('button'), {
      className: 'earth-test', type: 'button',
    }));
    const label = () => { b.textContent = earthPlain ? 'Showing: flat colours (slow connection)' : 'Showing: texture'; };
    b.addEventListener('click', () => { earthPlain = !earthPlain; label(); });
    label();
  }

  // Head for this country (one of COUNTRIES): its settings, outline, layers,
  // satellite picture and boundary lines (set up the first time), and section
  // 2's text. Only while the globe is still spinning (section 1).
  function useCountry(id) {
    countryId = id;
    CONFIG = countryConfig(id);
    const C = COUNTRIES[id];
    const shape = geo.countries[id].high;
    if (!built[id]) {
      const frame = framing(shape);
      const t = centreOf(frame);
      const rotate = [-t[0], -t[1]];   // facing the UK, as the globe is from section 2 on
      const b = built[id] = { frame, target: t, texture: null, bounds: null };
      b.layers = createUkLayers({ shape, rotate, dotMax: CONFIG.layers.dotMax,
        count: C.people?.count, build: C.people?.build, legalSlice: CONFIG.layers.legalSlice, legalOutline: CONFIG.layers.legalOutline,
        landFade: CONFIG.layers.landFade, baseDim: CONFIG.layers.baseDim, mapLines: CONFIG.layers.mapLines,
        lastMap: CONFIG.layers.lastMap, squareStart: CONFIG.layers.squareStart, squareEnd: CONFIG.layers.squareEnd,
        squareMore: CONFIG.layers.squareMore, slice: CONFIG.layers.slice, squareDepth: CONFIG.layers.squareDepth });
      // Satellite picture and boundary lines for inside the UK, unless the connection is weak.
      const c = navigator.connection;
      const T = CONFIG.texture;
      if (!c?.saveData && !T.skipOn.includes(c?.effectiveType)) {
        const make = (pic) => createUkTexture({
          src: T.src, bounds: T.bounds, brightness: T.brightness, rotate, shape,
          height: phone.matches ? T.heightPhone : T.height, ...pic,
        });
        const pic = groundPicture(T);
        if (pic instanceof Promise) {
          // (dots: the picture is drawn first; until then, none)
          pic.then((p) => { b.texture = make(p); if (countryId === id) ukTexture = b.texture; });
        } else b.texture = make(pic);
        b.bounds = createUkBoundaries({ src: CONFIG.boundaries.src, rotate, spots: LAYERS.voices.spots, westEdge: C.westEdge });
      }
    }
    ({ frame: ukFrame, target, layers: ukLayers, texture: ukTexture, bounds: ukBounds } = built[id]);
    labelEls[0].textContent = C.groundLabel ?? LAYERS.layers.find((l) => l.id === STACK[0])?.label ?? '';
    ukmapHeadEl.textContent = C.headline ?? ukHeadline;
    ukmapSubEl.textContent = C.subtext ?? '';
    ukmapSubEl.hidden = !C.subtext;
    if (width) frameUk();
  }

  // The picture for section 2's ground layer, to match the globe's look
  // (CONFIG.earth): the atlas or relief close-up beside the satellite picture
  // (same folder, e.g. media/uk/atlas.jpg, same area), dots drawn to match,
  // or the satellite picture (lightened as on the globe). The mix look keeps
  // the satellite picture as it is (unless `earth.mix.ground`).
  function groundPicture(T) {
    const E = CONFIG.earth, s = earthStyle;
    const near = (name) => T.src.replace(/[^/]+$/, `${name}.jpg`);
    // (mix: section 2 keeps the satellite picture, as supplied)
    if (s === 'mix' && !E.mix.ground) return {};
    if (s === 'mix') {
      return { src: near('atlas'), brightness: 1, look: { fillSea: true, overlay: { colour: rgb01(cssVar(CONFIG.colours.land)), flat: E.mix.flat, strength: E.mix.strength } } };
    }
    if (s === 'atlas') return { src: near('atlas'), brightness: 1, look: { fillSea: true, wash: E.atlas.wash } };
    if (s === 'relief') {
      return { src: near('relief'), brightness: 1, look: { shade: { colour: rgb01(cssVar(CONFIG.colours.land)), flat: E.relief.flat, strength: E.relief.strength } } };
    }
    if (s === 'satellite' || s === 'satellite-sea') return { look: { lift: E.satellite.lift } };
    if (s === 'dots') {
      const D = E.dots;
      const land = { type: 'MultiPolygon', coordinates: geo.lods.at(-1).land.map((p) => p.c) };
      return dotsPicture({ land, bounds: T.bounds, gap: D.groundGap, size: D.size, colour: cssVar(D.colour), alpha: D.alpha, background: cssVar('--bg') })
        .then((src) => ({ src, brightness: 1 }));
    }
    return {};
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

  const glide = {};   // section 2's layer moves, as they trail the scroll (see update)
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
    zoomIn = z;
    const f = easeInOut(scroll.between(...TIMELINE.fade));
    const fill = easeInOut(scroll.between(...TIMELINE.ukFill));

    // Section 2: once landed, section 5's layers rise out of the map one at
    // a time, hold, and sink back down onto it (uk-layers.js). Each rises at
    // least high enough for its name to clear the names already stacked.
    // Each move trails the scroll a little (`layers.ease`), then eases in
    // and out, so the layers glide rather than snap, however fast the scroll.
    const follow = 1 - Math.exp(-dt / Math.max(0.001, reduceMotion ? 0.001 : CONFIG.layers.ease));
    const on = (key, span) => {
      const want = r >= 1 && span ? scroll.between(...span) : 0;
      const was = glide[key] ?? want;
      const v = Math.abs(want - was) < 0.0005 ? want : was + (want - was) * follow;
      glide[key] = v;
      return easyEase(v);
    };
    const C = TIMELINE.cycle;
    const slots = labelSlots();
    const clear = phone.matches ? CONFIG.layers.labelClearPhone : CONFIG.layers.labelClear;
    const prog = {
      rise: STACK.map((id, i) => (i === 0 ? 1 : on(`${id}-rise`, C[id]?.rise))),
      sink: STACK.map((id) => on(`${id}-sink`, C[id]?.sink)),
      swap: on('swap', TIMELINE.swap),
      after: on('voices', TIMELINE.voices),
      minUp: STACK.map((id, i) => (i === 0 ? 0 : slots.mid[i] + clear)),
    };
    const gap = height * (phone.matches ? LAYERS.gapPhone : LAYERS.gap);   // between layers (px)
    const S = CONFIG.layers.slice, sliceGap = S ? (phone.matches ? S.gapPhone : S.gap) : 0;   // (the landed layers' stack)
    stack = ukLayers ? ukLayers.state(prog, gap, sliceGap) : null;
    const stackTop = stack ? stack.peak : 0;   // how high any layer has risen so far (px)
    const lifts = stack ? stack.lifts : STACK.map(() => 0);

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
    let scale = globeScale * Math.pow(landScale / globeScale, z) * Math.pow(endScale / landScale, push);
    // Closer look at the end of section 2: it grows from a point a third of
    // the way up the screen (that point stays put). Not once section 5's
    // layers are up: it would push the stack and its names off the screen.
    const close = easeInOut(scroll.between(...TIMELINE.ukClose)) * (1 - lifts[1]);
    const k = Math.pow(CONFIG.ukCloser, close);
    // Desktop: it lands a little left of centre, where the stack builds.
    // Phones: it lands small enough to leave a column for the layer names on
    // the right, and to the left (as in section 5).
    const left = phone.matches ? 0 : width * CONFIG.layers.left * z;
    let cx = width / 2 - left;
    const room = phone.matches ? z : 0;
    if (room > 0) {
      const fitW = width - LAYERS.labelGapPhone - LAYERS.rightSpacePhone - (labelEls[0]?.offsetWidth ?? 0) - CONFIG.layers.leftPhone;
      // (…but never so wide that the names would have to move onto the map:
      // narrow phones shrink it to keep the space in front of them)
      const L = CONFIG.layers;
      const labelW = Math.max(0, ...labelEls.map((el) => el.offsetWidth));
      const maxW = width - LAYERS.rightSpacePhone - labelW - LAYERS.labelGapPhone - L.labelPadPhone - L.leftPhone - L.shiftPhone;
      scale = lerp(scale, Math.min(Math.min(scale, fitW / ukUnitW) * L.sizePhone, maxW / ukUnitW), room);
      cx = lerp(cx, L.leftPhone + L.shiftPhone + (ukUnitW * scale) / 2, room);
    }
    // Centre of the screen, until the UK gets too tall to fit. From then on it
    // grows upwards, so its south coast stays in view and the top runs off.
    const cy0 = Math.min(lerp(homeY, height / 2, z), height * (1 - CONFIG.ukBottomGap) - (ukUnitH * scale) / 2);
    const ay = height * CONFIG.ukCloseAt;
    // (desktop: …and a little higher, off the bottom of the screen)
    const raise = phone.matches ? 0 : height * CONFIG.layers.raise * z;
    // (phones: down by half the finished stack's height, so it's centred once
    // built, and the map needn't move while it builds)
    const fullTop = room > 0 && ukLayers
      ? Math.max(ukLayers.state({ ...prog, rise: STACK.map(() => 1), sink: STACK.map(() => 0) }, gap, sliceGap).peak, slots.top)
      : 0;
    const cy = ay + (cy0 - ay) * k + (fullTop / 2) * room - raise;
    projection.rotate([lon, lat]).scale(scale * k).translate([cx, cy]);

    // Section 2: the map leans back, so the north runs off into the distance.
    // It leans at least `min`, and further whenever that's needed to keep the
    // north of the UK below the headline as the map grows (up to `max`).
    // In the closer look it then dips back towards us and the depth deepens,
    // like a ship heading down towards the ground (`dive`).
    const T = CONFIG.ukTilt;
    const tiltIn = easeInOut(scroll.between(...TIMELINE.ukTilt));
    const dive = close;
    tilt.set(0, 1, 0, 0);
    if (tiltIn > 0) {
      const dist = height * lerp(T.perspective, T.dive.perspective, dive);
      const base = height - raise;   // it leans about this line (the bottom of the screen, moved up with the stack)
      tilt.set(0, dist, width / 2 - left, base);
      const north = base - (cy - (ukUnitH * scale * k) / 2);   // UK's north edge: px up from that line
      // (and so the top of the stack does too, as its layers rise)
      const below = Math.max(1, base - (ukmapTitleEl.offsetTop + ukmapTitleEl.offsetHeight + height * CONFIG.ukHeadlineGap) - stackTop);
      const rad = Math.PI / 180;
      const fit = Math.min(T.max * rad, Math.max(T.min * rad, tilt.angleToFit(north, below)));
      const angle = Math.max(T.min * rad, fit - T.dive.angle * rad * dive);
      tilt.set(angle * tiltIn, dist, width / 2 - left, base);
    }

    // UK card: follows the UK, fades as it turns away and as scrolling moves on.
    const anchor = CONFIG.card.anchor || target;
    const away = (d3.geoDistance(anchor, [-lon, -lat]) * 180) / Math.PI;   // 0 = facing us
    const facing = clamp01((CONFIG.card.hideAt - away) / (CONFIG.card.hideAt - CONFIG.card.showWithin));
    const cardAlpha = CONFIG.card.enabled ? facing * (1 - scroll.between(...TIMELINE.card)) : 0;
    const stem = card.update({ point: cardAlpha > 0.001 ? projection(anchor) : null, alpha: cardAlpha, width, height, dt, avoid: introRects() });

    // Section 1 text fades out as scrolling starts.
    introEl.style.opacity = 1 - scroll.between(...TIMELINE.intro);
    hintEl.style.opacity = 1 - scroll.between(...TIMELINE.hint);

    // Section 2 headline: in with the satellite picture (also when there is
    // no picture), then it stays (it scrolls away with the stage as section 3
    // comes in).
    ukmapTitleEl.style.opacity = easeInOut(scroll.between(...TIMELINE.ukTexture));

    // Section 2 "scroll down" hint: only after a click on the UK. The glide
    // stops on the landed frame, so the hint says there is more below. It goes
    // as soon as the page is scrolled away from that frame (or the glide is cut short).
    if (ukJumped && scroll.autoTag !== 'uk' &&
        Math.abs(scroll.y - scroll.at(...landedAt())) > CONFIG.hintLeave) ukJumped = false;
    ukHintEl.classList.toggle('show', ukJumped && scroll.autoTag !== 'uk');

    if (!interactive) hovered = null;
    updateCursor();
    updateLabel();
    // The satellite picture only lines up once the globe has finished turning.
    const tex = r >= 1 ? easeInOut(scroll.between(...TIMELINE.ukTexture)) : 0;
    draw(f, fill, stem, tex, now);

    debug = `rotate ${r.toFixed(2)}  zoom ${z.toFixed(2)}  push ${push.toFixed(2)}  fade ${f.toFixed(2)}`;
  }

  // Headline + intro text boxes (while visible), so the UK card stays off them.
  function introRects() {
    if (+introEl.style.opacity < 0.2) return [];
    return [...introEl.children].map((c) => ({
      x: introEl.offsetLeft + c.offsetLeft, y: introEl.offsetTop + c.offsetTop, w: c.offsetWidth, h: c.offsetHeight,
    }));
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

  // `tex` is how far the satellite picture has faded in (0–1);
  // section 5's layers rise out of the map as `stack` says.
  function draw(fade, ukFill, stem, tex, now) {
    const line = cssVar('--line');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = line;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const globeAlpha = 1 - fade;
    const lod = globeAlpha > 0.001 ? pickLod(geo.lods, projection.scale()) : null;
    // Leaning back brings in more of the map above the top edge, so look further.
    const reach = tilt.on ? Math.min(height * 4, 2 * (height - tilt.canvasY(0))) : height;
    const visible = (parts, type, minPx) => visibleParts(parts, type, minPx, projection, width, reach);
    // Switch to the detailed UK outline once zoomed in far enough to see it.
    const shapes = geo.countries[countryId];
    const ukShape = projection.scale() > CONFIG.ukHighResScale ? shapes.high : shapes.low;

    // The painted globe, if there is one (CONFIG.earth): sea and land. With
    // a picture or dots, the countries with hover states get a thin pink
    // outline (CONFIG.earth.active), so the land shows.
    const pic = lod && !earthPlain ? earthPic?.render({
      projection, tilt, tiltState: tilt.state, width, height, dpr,
      sea: cssVar(CONFIG.colours.sea), landColour: cssVar(CONFIG.colours.land),
    }) : null;
    const dots = earthPlain ? null : earthDots;
    // (mix: the flat colours, with the picture's light and shade laid over them)
    const shading = earthStyle === 'mix' ? pic : null;
    const full = shading ? null : pic;
    const styled = !!(full || dots), A = CONFIG.earth.active;
    const othersIn = globeAlpha * (1 - Math.min(1, zoomIn / CONFIG.othersFade));

    if (lod) {
      ctx.lineWidth = CONFIG.lineWidth;
      const layPic = (p = full) => {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = globeAlpha;
        ctx.drawImage(p, 0, 0);
        ctx.restore();
      };

      // Sea
      if (full) layPic();
      else {
        ctx.globalAlpha = globeAlpha;
        ctx.fillStyle = cssVar(CONFIG.colours.sea);
        ctx.beginPath(); path(sphere); ctx.fill();
      }

      // Graticule (lat/long grid)
      ctx.globalAlpha = globeAlpha * CONFIG.gridOpacity;
      ctx.beginPath(); path(graticule); ctx.stroke();

      // Fill all land with the background colour so grid lines only show over
      // the sea, then with the land colour, picture or dots (which fade out
      // with the globe).
      const land = visible(lod.land, 'MultiPolygon', 0.5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = cssVar('--bg');
      ctx.beginPath(); path(land); ctx.fill();
      if (full) {
        ctx.save();
        ctx.beginPath(); path(land); ctx.clip();
        layPic();
        ctx.restore();
      } else if (dots) {
        const D = CONFIG.earth.dots;
        dots.draw(ctx, projection, tilt, cssVar(D.colour), globeAlpha * D.alpha);
      } else {
        ctx.globalAlpha = globeAlpha;
        ctx.fillStyle = cssVar(CONFIG.colours.land);
        ctx.beginPath(); path(land); ctx.fill();
      }

      // Default tint on the countries that have hover states. Fades out with the globe.
      // The other countries' tint fades out as the fly-in starts (CONFIG.othersFade).
      // (With a picture or dots: a thin pink outline instead, below.)
      if (!styled) {
        ctx.globalAlpha = othersIn;
        ctx.fillStyle = cssVar(CONFIG.colours.hotspot);
        ctx.beginPath(); path(visible(lod.hotspots[countryId], 'MultiPolygon', 0.5)); ctx.fill();
        ctx.globalAlpha = globeAlpha;
        ctx.beginPath(); path(ukShape); ctx.fill();
      }
      // Mix: the picture's light and shade over the flat land and pink
      // countries (not the hovered one, drawn next, which stays solid).
      if (shading) {
        ctx.save();
        ctx.beginPath(); path(land); ctx.clip();
        ctx.globalCompositeOperation = 'soft-light';
        layPic(shading);
        ctx.restore();
      }
    }

    // Hover fill: over the grid (hiding it) but under the borders. (With a
    // picture or dots: a see-through tint, so the land shows.)
    if (hovered) {
      ctx.globalAlpha = styled ? A.hoverTint : 1;
      ctx.fillStyle = cssVar(CONFIG.colours.hover);
      ctx.beginPath(); path(hovered); ctx.fill();
    }

    if (lod) {
      // Borders + coastlines, then the globe edge
      ctx.lineWidth = CONFIG.lineWidth;
      ctx.globalAlpha = globeAlpha;
      ctx.beginPath(); path(visible(lod.others[countryId], 'MultiLineString', 0.25)); ctx.stroke();
      ctx.beginPath(); path(sphere); ctx.stroke();
      // The countries with hover states, outlined in thin pink (with a picture
      // or dots; this country's outline is drawn below, with the UK's)
      if (styled && othersIn > 0.001) {
        ctx.globalAlpha = othersIn;
        ctx.lineWidth = A.width;
        ctx.strokeStyle = cssVar(A.colour);
        ctx.beginPath(); path(visible(lod.hotspots[countryId], 'MultiPolygon', 0.5)); ctx.stroke();
        ctx.strokeStyle = line;
      }
    }

    // Hover outline
    if (hovered) {
      ctx.globalAlpha = 1;
      ctx.lineWidth = CONFIG.hoverLineWidth;
      ctx.strokeStyle = cssVar(CONFIG.colours.hoverStroke);
      ctx.beginPath(); path(hovered); ctx.stroke();
      ctx.strokeStyle = line;
    }

    // Once landed, the map is the bottom layer of a stack: section 5's
    // layers rise out of it and it fades back as they do (as in section 5).
    const st = stack, G = LAYERS.colours.ground;
    const a0 = st ? st.alpha[0] : 1, soft0 = st ? st.soft[0] : 0;
    const faded = cssVar(LAYERS.colours.faded);
    // (the map sits on top of the stack for Citizen Voices: `groundH` px up;
    // the stack's thin edges under it go first)
    const gh = st?.groundH ?? 0;
    const rings = st && (tex > 0.001 || st.lifts.some((l, i) => i > 0 && l > 0)) ? screenRings(ukShape) : null;
    if (rings) ukLayers.drawBands(ctx, st, { rings, dpr, groundIn: ukFill, upTo: gh + 0.5 });
    const upGround = () => ctx.setTransform(dpr, 0, 0, dpr, 0, -gh * dpr);

    // UK fill fades in as we land on the UK, on a thin slab with a soft
    // shadow: its edge shows below it.
    if (ukFill > 0.001) {
      ctx.save();
      // (no edge of its own on top of the stack: the red slice shows under it)
      ctx.globalAlpha = gh > 0 ? 0 : ukFill * a0;
      ctx.shadowColor = LAYERS.colours.shadow;
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      // (with the slice stack: its edge as thick and the same grey as the slices')
      const SL = CONFIG.layers.slice;
      ctx.setTransform(dpr, 0, 0, dpr, 0, ((SL ? SL.thick : G.thickness) - gh) * dpr);
      const slCol = SL && (SL.colours?.ground ?? SL.colour);
      ctx.fillStyle = SL ? (slCol.startsWith('--') ? cssVar(slCol) : slCol) : mix(G.edge, faded, soft0);
      ctx.beginPath(); path(ukShape); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = ukFill * a0;
      ctx.fillStyle = cssVar(CONFIG.colours.ukFill);
      upGround();
      ctx.beginPath(); path(ukShape); ctx.fill();
    }

    // Satellite picture inside the UK: over the fill, under the outline.
    if (ukTexture && tex > 0.001) {
      upGround();
      ukTexture.draw(ctx, projection, tilt, () => path(ukShape), tex * a0, height);
      // (Citizen Voices: lower contrast, by laying its average colour over it)
      const T = CONFIG.texture;
      if (T.voicesSoften && st?.swap > 0) {
        ctx.globalAlpha = T.voicesSoften * st.swap * tex * a0;
        ctx.fillStyle = T.voicesTone;
        upGround();
        ctx.beginPath(); path(ukShape); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    upGround();

    // UK outline (it turns a softer grey while a layer is up over the map,
    // and goes for Citizen Voices, whose map has no outline). With a picture
    // or dots it starts thin and pink, like the other countries with hover
    // states, and turns dark as the globe fades.
    if (hovered?.id !== countryId) {
      ctx.globalAlpha = a0 * (1 - (st?.swap ?? 0));
      const early = styled && fade < 1;
      ctx.strokeStyle = early ? mix(cssVar(A.colour), line, fade) : mix(line, faded, soft0);
      ctx.lineWidth = lerp(early ? A.width : CONFIG.lineWidth, CONFIG.ukLineWidth, fade);
      ctx.beginPath(); path(ukShape); ctx.stroke();
      ctx.strokeStyle = line;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Then the layers above it, each with its name beside it.
    if (rings) {
      ukLayers.draw(ctx, {
        st, path: () => path(ukShape), rings, projection, tilt, bounds: ukBounds, dpr, width, height, phone: phone.matches, now,
        groundIn: ukFill,
      });
    }
    placeLabels(st, rings, tex);
    ctx.globalAlpha = 1;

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

  // The UK outline where the map is now, as lists of screen points.
  const ringPath = d3.geoPath({ stream: (out) => projection.stream(tilt.stream(out)) });
  function screenRings(shape) {
    const rings = [];
    let ring = null;
    ringPath.context({
      moveTo(x, y) { ring = [[x, y]]; rings.push(ring); },
      lineTo(x, y) { ring.push([x, y]); },
      closePath() {}, arc() {}, rect() {},
    })(shape);
    return rings;
  }

  // Every [lon, lat] point of a GeoJSON shape.
  function* geoPoints(g) {
    if (!g) return;
    if (g.type === 'FeatureCollection') for (const f of g.features) yield* geoPoints(f);
    else if (g.type === 'Feature') yield* geoPoints(g.geometry);
    else if (g.type === 'GeometryCollection') for (const x of g.geometries) yield* geoPoints(x);
    else if (g.type === 'Polygon') for (const r of g.coordinates) yield* r;
    else if (g.type === 'MultiPolygon') for (const p of g.coordinates) for (const r of p) yield* r;
  }

  // Where each name sits in the packed stack of names: how far its middle is
  // above the map's name's middle (px), and how far the top of the stack is.
  function labelSlots() {
    const pad = phone.matches ? CONFIG.layers.labelStackPhone : CONFIG.layers.labelStack;
    const h = labelEls.map((el) => el.offsetHeight);
    const mid = [0];
    for (let i = 1; i < h.length; i++) mid.push(mid[i - 1] + (h[i - 1] + h[i]) / 2 + pad);
    return { mid, top: mid.at(-1) + h.at(-1) / 2 };
  }

  // Each layer's name, out to the right of the map (all in one column, as
  // in section 5). The map's name sits a little above the UK's south-east
  // tip and comes in with the satellite picture; the others pack into a
  // stack above it, each coming in as its layer reaches the top. While its layer is
  // up a name rides level with it, with a dashed line leading to it, then
  // settles back onto the stack as the layer sinks. Earlier names dim as
  // each new one comes in. Citizen Voices has no layer of its own: its name
  // goes on top as the squares come in, with a line that stays.
  function placeLabels(st, rings, texIn) {
    let ex = -Infinity;   // the map's right edge
    if (rings) for (const ring of rings) for (const [x] of ring) if (x > ex) ex = x;
    const pe = ukEdge && projection(ukEdge);
    // how high the UK's south-east tip is (the names sit a little above it)
    const ey = (pe ? tilt.point(pe[0], pe[1])[1] : 0) - (phone.matches ? CONFIG.layers.labelLiftPhone : CONFIG.layers.labelLift);
    const P = phone.matches;
    const right = width - (P ? LAYERS.rightSpacePhone : LAYERS.rightSpace);
    const gapX = P ? LAYERS.labelGapPhone + CONFIG.layers.labelPadPhone : LAYERS.labelGap;
    const LL = CONFIG.layers.labelLine;
    const labelsIn = easeInOut(scroll.between(...TIMELINE.labels));   // (not while the globe is fading out)
    const slots = labelSlots();
    const lines = [];   // [from, to, how far in (0–1)]
    const colW = Math.max(0, ...labelEls.map((el) => el.offsetWidth));
    const shows = labelEls.map((el, i) => {
      const id = STACK[i];
      // (a layer's name: only as it reaches the top)
      const top = easyEase(clamp01((st?.lifts[i] - CONFIG.layers.labelAt) / (1 - CONFIG.layers.labelAt)));
      return !rings || !st ? 0 : labelsIn * (i === 0 ? texIn : id === 'voices' ? st.after : top);
    });
    labelEls.forEach((el, i) => {
      const id = STACK[i], show = shows[i];
      const newer = Math.max(0, ...shows.slice(i + 1));   // (how far a later name has come in)
      el.style.opacity = (show * (1 - (1 - CONFIG.layers.labelDim) * newer)).toFixed(3);
      if (id === 'people') el.style.setProperty('--dot', '0');
      if (show <= 0.001) return;
      const x = Math.min(ex + gapX, right - colW);   // (one left edge for the whole column)
      const mid = ey - Math.max(st.heights[i], slots.mid[i]);
      const y = mid - el.offsetHeight / 2;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      // Its line, only while its layer is up: level with the middle of the
      // name, from just right of the map (clear of every layer) to just short
      // of the name. Drawn out as the layer rises, back in as it sinks.
      // (The map's own name: drawn out as it comes in, back in as the next
      // layer starts to rise. Citizen Voices: drawn out as the squares come
      // in, and it stays.)
      if (LL) {
        const g = P ? LL.gapPhone : LL.gap;
        const x0 = ex + g, x1 = x - g;
        const t = show * (i === 0 ? 1 - st.lifts[1] : 1 - (st.sink[i] ?? 0));
        if (x1 > x0) lines.push([[x0, mid], [x1, mid], t]);
      }
    });
    if (lines.length) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = cssVar(LL.colour);
      ctx.lineWidth = LL.width;
      ctx.setLineDash(LL.dash);
      for (const [[x0, y0], [x1, y1], t] of lines) {
        if (t <= 0.001) continue;
        ctx.globalAlpha = t;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(lerp(x0, x1, t), lerp(y0, y1, t));
        ctx.stroke();
      }
      ctx.restore();
    }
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
    ukUnitW = x1 - x0;
    // The UK's south-east tip (Kent), facing it straight on (lon, lat): the
    // map's name is level with it, the other names above. Picked once, so it
    // doesn't jump from one stretch of coast to another as the map leans back.
    // (France: the mainland's lowest point instead, not Corsica's.)
    const low = CONFIG.layers.labelAnchorLowest;
    let best = -Infinity;
    for (const pt of geoPoints(low ? mainland(geo.countries[countryId].low) : geo.countries[countryId].low)) {
      const p = projection(pt);
      const score = p && (low ? p[1] : p[0] + p[1]);   // (furthest right and down; or lowest)
      if (p && score > best) { best = score; ukEdge = pt; }
    }
    endScale = Math.min((width * (CONFIG.ukFitW ?? CONFIG.ukFit)) / (x1 - x0), (height * CONFIG.ukFit) / ukUnitH);
    landScale = endScale * CONFIG.ukArrive;
  }

  // A country's biggest piece of land.
  function mainland(shape) {
    const g = shape.geometry || shape;
    if (g.type !== 'MultiPolygon') return shape;
    const area = (c) => d3.geoArea({ type: 'Polygon', coordinates: c });
    return { type: 'Polygon', coordinates: g.coordinates.reduce((a, c) => (area(c) > area(a) ? c : a)) };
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

  // Where a click on the country glides to (France stops earlier: see COUNTRIES).
  function landedAt() {
    return CONFIG.landed ?? TIMELINE.landed;
  }

  function handleClick(e) {
    const hit = hitTest(...local(e));
    if (!hit) return;
    if (HOTSPOTS[hit.id].action === 'jump') {
      toast.hide();
      notice.hide();
      if (hit.id in COUNTRIES && hit.id !== countryId) useCountry(hit.id);
      ukJumped = true;
      // Ease-out so the glide moves the moment the UK is clicked.
      scroll.scrollTo(scroll.at(...landedAt()), CONFIG.jumpDuration, 'uk', (t) => easeOut(t, CONFIG.jumpEase));
    } else {
      notice.show(e.clientX, e.clientY);   // "Not live yet. Sign up to build State."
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
        labelHidden = true;   // don't cover the "Not live yet" card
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
