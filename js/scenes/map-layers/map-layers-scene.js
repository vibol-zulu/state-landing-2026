// ---------------------------------------------------------------------------
// Scene: map layers (section 5)
//
// The UK map as a stack of layers on a canvas, seen from above at an angle:
//   ground      the satellite picture of the UK (the same one as section 2)
//   boundaries  how the UK is governed: nation borders + 650 constituencies
//   people      a dot matrix in the shape of the UK, one dot per MP, with
//               faint lines down to the layer below; hover a dot for its card (not on phones; off for now: CONFIG.people.cards)
//   voices      Citizen Voices: the dots slide left and fade out, a big
//               square fades in over the headline; pink squares bubble up
//               from the layer 2 map
//   collective  Collective Intelligence: the pink squares rise on up into
//               three square blocks in a row, which build up pixel by pixel
//               (three shades: minority, majority, common ground) and start
//               again once full
//   bridge      Bridge Ranking: above each block, a counter of how much of
//               it is common ground
// As you scroll, the layers lift apart one by one and their labels fade in.
// The shapes come from one file of constituencies (ONS, July 2024): the first
// letter of each seat's code says which nation it is in.
// Settings and timings: ./config.js.
// ---------------------------------------------------------------------------

import { TIMELINE, CONFIG } from './config.js';
import { CONFIG as GLOBE } from '../globe/config.js';
import { createUkTexture } from '../globe/uk-texture.js';
import { clamp01, easeInOut, cssVar } from '../../core/utils.js';

const FLAT = { on: false };   // the satellite picture is drawn without the section 2 tilt

// Blend two colours (#rrggbb or #rgb): t = 0 gives a, 1 gives b.
function mix(a, b, t) {
  if (t <= 0) return a;
  const rgb = (c) => {
    let h = c.trim().replace('#', '');
    if (h.length === 3) h = [...h].map((x) => x + x).join('');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const A = rgb(a), B = rgb(b);
  if (A.some(isNaN) || B.some(isNaN)) return t < 0.5 ? a : b;
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

// A steady random number from 0 to 1 for a pair of numbers (the same pair
// always gives the same number).
function rand(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Mix two #rrggbb colours (t = 0: the first, 1: the second).
function mixHex(c1, c2, t) {
  if (t <= 0 || c1 === c2) return c1;
  if (t >= 1) return c2;
  const p = (c) => [1, 3, 5].map((i) => parseInt(c.trim().slice(i, i + 2), 16));
  const a = p(c1), b = p(c2);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}

export function createMapLayersScene({ root, scroll }) {
  const canvas = root.querySelector('.layers-canvas');
  const main = canvas.getContext('2d');
  let ctx = main;        // where drawing goes: the canvas, or `solo` for a fading layer
  // A fading layer is drawn here first, then onto the canvas faded as a whole
  // (so its overlapping parts don't add up and look darker).
  const soloCanvas = document.createElement('canvas');
  const solo = soloCanvas.getContext('2d');
  const phone = matchMedia('(max-width: 600px)');
  const layers = CONFIG.layers.filter((l) => !l.hidden);
  const labelEls = [...root.querySelectorAll('.layers-label')];
  const intro = root.querySelector('.layers-intro');
  const card = root.querySelector('.layers-card');
  const square = root.querySelector('.layers-square');
  const SHADES = Object.keys(CONFIG.collective.shades);   // shade names, in order (index = a pixel's type)
  // Bridge Ranking: a common ground counter above each block.
  const counters = layers.some((l) => l.id === 'bridge')
    ? CONFIG.collective.blocks.map(() => {
      const el = document.createElement('div');
      el.className = 'layers-counter';
      el.innerHTML = '<span class="layers-counter-label"></span><span class="layers-counter-value"></span>';
      el.firstChild.textContent = CONFIG.bridge.label;
      root.querySelector('.layers-counters').append(el);
      return el;
    }) : [];
  let titleEls = [];     // one headline + subtext block per shown layer

  let width = 0, height = 0, dpr = 1;
  let geo = null;        // shapes as lists of x, y in map units (see load)
  let texture = null;    // satellite picture for the ground layer (see uk-texture.js)
  let edge = null;       // the outline's right-most point once turned: { x, y } in units
  let box = null;        // the outline's extent once turned: { x0, x1, y0, y1 } in units
  let colours = null;
  let drawn = '';        // what was last drawn, so a still frame is not drawn again
  let heldAt = 0;        // Bridge Ranking: when its layer reached the top (ms; 0 = it isn't there)
  let blocksAt = 0;      // when Collective Intelligence last reached the top (ms; 0 = it isn't there)
  let pictureAt = null;  // the decision makers' picture, as last placed: { x, y, w, h } (top left, size)
  let dotXY = null;      // the decision makers' dots on screen (x, y, x, y …), once they can be hovered
  let hovered = -1;      // the dot under the pointer (or tapped): its card shows

  // -------------------------------------------------------------------------

  // Hovering a dot shows its card; on touch screens a tap
  // shows it, and a tap anywhere else hides it. Not on phones.
  // The nearest dot within a few px of the pointer, or -1.
  const dotAt = (e) => {
    if (!dotXY || phone.matches || !CONFIG.people.cards) return -1;   // (no cards on phones, or when turned off)
    const b = canvas.getBoundingClientRect();
    const px = e.clientX - b.left, py = e.clientY - b.top;
    let best = -1, bestD = 8;
    for (let j = 0; j < dotXY.length; j += 2) {
      const d = Math.hypot(dotXY[j] - px, dotXY[j + 1] - py);
      if (d < bestD) { bestD = d; best = j / 2; }
    }
    return best;
  };
  const setHover = (j) => { if (j !== hovered) { hovered = j; drawn = ''; } };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const j = dotAt(e);
    canvas.style.cursor = j >= 0 ? 'pointer' : '';
    setHover(j);
  });
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') { setHover(-1); canvas.style.cursor = ''; }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') setHover(dotAt(e));
  });

  // Back and forward: glide to where the previous or next layer has
  // finished rising (the bottom layer: the start of the section). During a
  // glide, the next press goes on from where it's heading.
  const navBtns = [...root.querySelectorAll('.layers-nav-btn')];
  const stops = layers.map((l, i) => (i === 0 ? 0 : TIMELINE.lift[l.id][1][1] + 0.004));
  let navTo = 0;   // where the last glide was heading (0–1 through the section)
  // (where the page really is: the smoothed scroll lags behind it)
  const navAt = () => {
    if (scroll.autoTag === 'layers') return navTo;
    const a = scroll.at('map-layers', 0), b = scroll.at('map-layers', 1);
    return (window.scrollY - a) / (b - a);
  };
  navBtns.forEach((btn) => btn.addEventListener('click', () => {
    const p = navAt(), forward = btn.dataset.step > 0;
    const to = forward ? stops.find((s) => s > p + 0.01) : stops.findLast((s) => s < p - 0.01);
    if (to === undefined) return;
    navTo = to;
    scroll.scrollTo(scroll.at('map-layers', to), CONFIG.nav.duration, 'layers');
  }));

  // Snap: when the scrolling stops partway through a layer's rise, glide on
  // to where it has finished rising (or, if it has barely started, back to
  // where the layer below finished), so a layer is never left half way.
  // Not while a finger is on the screen, or while the page is gliding.
  const SN = CONFIG.snap;
  let snapTimer = 0, touching = false;
  const realAt = () => {
    const a = scroll.at('map-layers', 0), b = scroll.at('map-layers', 1);
    return (window.scrollY - a) / (b - a);
  };
  const snap = () => {
    if (touching || scroll.autoTag) return;
    const p = realAt();
    layers.forEach((l, i) => {
      if (i === 0) return;
      const [[, a], [, b]] = TIMELINE.lift[l.id];
      // (partway through sinking into the stack: on down, or back up)
      const sk = CONFIG.slice && TIMELINE.sink?.[l.id];
      if (sk && p > sk[0][1] && p < sk[1][1]) {
        const [c, d] = [sk[0][1], sk[1][1]];
        const to = (p - c) / (d - c) >= SN.threshold ? d + 0.002 : stops[i];
        scroll.scrollTo(scroll.at('map-layers', to), SN.duration * Math.min(1, Math.abs(to - p) / (d - c) + 0.3), 'snap');
        return;
      }
      if (p <= a || p >= b) return;
      const to = (p - a) / (b - a) >= SN.threshold ? stops[i] : stops[i - 1];
      const duration = SN.duration * Math.min(1, Math.abs(to - p) / (b - a) + 0.3);
      scroll.scrollTo(scroll.at('map-layers', to), duration, 'snap');
    });
  };
  const armSnap = () => { clearTimeout(snapTimer); snapTimer = setTimeout(snap, SN.wait * 1000); };
  addEventListener('scroll', () => { if (!scroll.autoTag) armSnap(); }, { passive: true });
  addEventListener('touchstart', () => { touching = true; clearTimeout(snapTimer); }, { passive: true });
  addEventListener('touchend', () => { touching = false; armSnap(); }, { passive: true });
  addEventListener('touchcancel', () => { touching = false; armSnap(); }, { passive: true });

  // The card: one row for the MP, a small heading, then up to
  // CONFIG.people.councillors.max rows for councillors (how many show
  // depends on the dot: see showCard).
  let cllrRows = [];
  function buildCard() {
    const Q = CONFIG.people, Cl = Q.councillors;
    const row = (cls, name, badge, where) => {
      const r = document.createElement('div');
      r.className = `layers-card-row ${cls}`;
      r.innerHTML = '<span class="layers-card-photo"></span><span class="layers-card-text">'
        + '<span class="layers-card-name"></span><span class="layers-card-meta">'
        + '<span class="layers-card-role"></span><span class="layers-card-where"></span></span></span>';
      r.querySelector('.layers-card-name').textContent = name;
      r.querySelector('.layers-card-role').textContent = badge;
      r.querySelector('.layers-card-where').textContent = where.join(' · ');
      return r;
    };
    card.append(row('is-mp', Q.name, Q.role, [Q.seat, Q.party, Q.house]));
    const head = document.createElement('div');
    head.className = 'layers-card-heading';
    head.textContent = Cl.heading;
    card.append(head);
    cllrRows = Array.from({ length: Cl.max }, () => {
      const r = row('is-cllr', Cl.name, Cl.role, [Cl.ward, Cl.party, Cl.council]);
      card.append(r);
      return r;
    });
  }
  // Show the card for dot j: between min and max councillors (varies by dot).
  function showCard(j) {
    const { min, max } = CONFIG.people.councillors;
    const n = min + (j % (max - min + 1));
    cllrRows.forEach((r, i) => { r.hidden = i >= n; });
  }

  async function init() {
    // One headline per shown layer.
    titleEls = layers.map((l) => {
      const block = document.createElement('div');
      block.className = 'layers-copy';
      const h = document.createElement('h2');
      h.className = 'headline';
      h.textContent = l.title ?? '';
      block.append(h);
      if (l.text) {
        const p = document.createElement('p');
        p.className = 'layers-text';
        p.textContent = l.text;
        block.append(p);
      }
      intro.append(block);
      return block;
    });
    buildCard();
    card.hidden = !layers.some((l) => l.id === 'people');
    // One label per shown layer; spare or empty labels stay hidden.
    labelEls.forEach((el, i) => {
      el.textContent = layers[i]?.label ?? '';
      el.hidden = !el.textContent;
    });
    try {
      const topo = await (await fetch(CONFIG.src)).json();
      load(topo);
    } catch { /* no data: the stage stays empty */ }
  }

  // The map is the UK as the globe shows it facing the UK, on a globe of
  // radius 1 (so the section 2 satellite picture fits it as it is). Shapes
  // are stored as plain lists of numbers (x, y, x, y …) for quick drawing.
  function load(topo) {
    const obj = topo.objects.pcon;
    const nation = (g) => g.id[0];
    // (islands wholly west of `westEdge` are left off: St Kilda's specks)
    const trim = (shape) => ({ ...shape, coordinates: shape.coordinates
      .filter((poly) => poly[0].some(([x]) => x > CONFIG.westEdge)) });
    const outline = trim(topojson.merge(topo, obj.geometries));
    const [[w, s], [e, n]] = d3.geoBounds(outline);
    const rotate = [-(w + e) / 2, -(s + n) / 2];
    const proj = d3.geoOrthographic().rotate(rotate).scale(1).translate([0, 0]);
    const toLines = (shape) => {
      const lines = [];
      let line = null;
      d3.geoPath(proj, {
        moveTo(x, y) { line = [x, y]; lines.push(line); },
        lineTo(x, y) { line.push(x, y); },
        closePath() {},
        arc() {}, rect() {},
      })(shape);
      return lines.map((l) => Float32Array.from(l));
    };
    const nations = {};
    for (const code of ['E', 'S', 'W', 'N']) {
      nations[code] = toLines(trim(topojson.merge(topo, obj.geometries.filter((g) => nation(g) === code))));
    }
    const seats = topojson.feature(topo, obj).features;
    geo = {
      outline: toLines(outline),
      nations,
      borders: toLines(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) !== nation(b))),
      seats: toLines(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) === nation(b))),
    };

    // Satellite picture, unless the connection is weak.
    const c = navigator.connection;
    const T = GLOBE.texture;
    if (CONFIG.satellite && layers.some((l) => l.id === 'ground') && !c?.saveData && !T.skipOn.includes(c?.effectiveType)) {
      texture = createUkTexture({
        src: T.src, bounds: T.bounds, brightness: T.brightness, rotate, shape: outline,
        height: phone.matches ? CONFIG.textureHeightPhone : CONFIG.textureHeight,
      });
    }

    // The outline's right-most point and extent once turned.
    const [cs, sn] = turnCS();
    edge = { x: -Infinity, y: 0 };
    box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const l of geo.outline) {
      for (let i = 0; i < l.length; i += 2) {
        const x = l[i] * cs - l[i + 1] * sn, y = l[i] * sn + l[i + 1] * cs;
        if (x > edge.x) edge = { x, y };
        box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
        box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
      }
    }
    geo.people = makeDots(geo.outline);
    // Orkney and Shetland: everything north of this line (map units) is faded.
    geo.northY = proj([-3, CONFIG.islands.north])[1];
    geo.seatSpots = seatSpots(seats, proj, toLines);
  }

  // Citizen Voices: a few random spots in each seat (constituency), and its
  // size (units). Each seat has about as many people as any other, so a seat
  // picked at random follows where people live: small city seats are close
  // together, so their squares are too.
  function seatSpots(seats, proj, toLines) {
    const path = d3.geoPath(proj), K = 1000;   // (tested at this scale: map units are tiny)
    const test = document.createElement('canvas').getContext('2d');
    return seats.map((f, s) => {
      const [[x0, y0], [x1, y1]] = path.bounds(f);
      const shape = new Path2D();
      for (const l of toLines(f)) {
        shape.moveTo(l[0] * K, l[1] * K);
        for (let j = 2; j < l.length; j += 2) shape.lineTo(l[j] * K, l[j + 1] * K);
        shape.closePath();
      }
      const spots = [];
      for (let k = 0; k < 80 && spots.length < CONFIG.voices.spots; k++) {
        const x = x0 + (x1 - x0) * rand(s, k + 0.1), y = y0 + (y1 - y0) * rand(s, k + 0.6);
        if (!test.isPointInPath(shape, x * K, y * K)) continue;
        if (proj.invert([x, y])[0] <= CONFIG.westEdge) continue;   // (not on islands left off)
        spots.push({ x, y });
      }
      if (!spots.length) { const [x, y] = path.centroid(f); spots.push({ x, y }); }
      return { spots, size: Math.sqrt(path.area(f)) };
    });
  }

  // The decision makers layer: a grid of dots in the shape of the UK, one
  // per MP (650). The grid lines up with the screen once the map is turned,
  // and its rows are spaced so they look as far apart as its columns once
  // the layer is tilted.
  // Returns { dots: [{ x, y }] in map units, spacing (units) }.
  function makeDots(outline) {
    const [cs, sn] = turnCS();
    const K = 1000;   // the shape is tested at this scale (map units are tiny)
    const shape = new Path2D();
    for (const l of outline) {
      shape.moveTo(l[0] * K, l[1] * K);
      for (let j = 2; j < l.length; j += 2) shape.lineTo(l[j] * K, l[j + 1] * K);
      shape.closePath();
    }
    const test = document.createElement('canvas').getContext('2d');
    const grid = (d) => {
      const out = [];
      const dv = d / CONFIG.squash;
      for (let v = box.y0 + dv / 2; v < box.y1; v += dv) {
        for (let u = box.x0 + d / 2; u < box.x1; u += d) {
          const x = u * cs + v * sn, y = -u * sn + v * cs;   // back from turned to map units
          if (test.isPointInPath(shape, x * K, y * K)) out.push({ x, y });
        }
      }
      return out;
    };
    // Find the spacing that gives at least `count` dots, as few over as possible.
    const want = CONFIG.people.count;
    let lo = (box.x1 - box.x0) / 400, hi = (box.x1 - box.x0) / 5;
    for (let n = 0; n < 30; n++) {
      const mid = (lo + hi) / 2;
      if (grid(mid).length >= want) lo = mid; else hi = mid;
    }
    let dots = grid(lo);
    // Drop any extras, spread out, so there are exactly `count`.
    const extra = dots.length - want;
    if (extra > 0) {
      const step = dots.length / extra;
      const drop = new Set(Array.from({ length: extra }, (_, j) => Math.floor(j * step + step / 2)));
      dots = dots.filter((_, j) => !drop.has(j));
    }
    return { dots, spacing: lo };
  }

  const turnCS = () => {
    const a = (CONFIG.turn * Math.PI) / 180;
    return [Math.cos(a), Math.sin(a)];
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    soloCanvas.width = canvas.width;
    soloCanvas.height = canvas.height;
    for (const c of [main, solo]) { c.lineJoin = 'round'; c.lineCap = 'round'; }
    drawn = '';
    const C = CONFIG.colours;
    const col = (v) => (v.startsWith('--') ? cssVar(v) : v);
    colours = {
      ground: {
        ...C.ground, edge: col(C.ground.edge), lines: col(C.ground.lines),
        nations: Object.fromEntries(Object.entries(C.ground.nations).map(([k, v]) => [k, col(v)])),
      },
      legal: { ...C.legal, fill: col(C.legal.fill), edge: col(C.legal.edge), outline: C.legal.outline && col(C.legal.outline) },
      slab: col(C.slab), sheet: col(C.sheet), outline: col(C.outline), borders: col(C.borders), faded: col(C.faded),
      seats: col(C.seats), voices: col(C.voices), shadow: C.shadow,
      slice: CONFIG.slice && col(CONFIG.slice.colour), labelLine: CONFIG.labelLine && col(CONFIG.labelLine.colour),
      people: Object.fromEntries(Object.entries(C.people).map(([k, v]) => [k, col(v)])),
      shades: Object.fromEntries(Object.entries(CONFIG.collective.shades).map(([k, v]) => [k, col(v.colour)])),
      bridged: Object.fromEntries(Object.entries(CONFIG.collective.shades).map(([k, v]) => [k, col(v.bridged?.colour ?? v.colour)])),
      ghost: col(CONFIG.collective.ghostColour),
    };
  }

  function update(now = performance.now()) {
    // Only draw while the stage is on screen.
    const r = root.getBoundingClientRect();
    if (!geo || r.bottom <= 0 || r.top >= innerHeight) return;

    // (back: not before the first layer; forward: not past the last)
    const navP = navAt();
    navBtns[0].disabled = navP <= stops[0] + 0.01;
    navBtns[1].disabled = navP >= stops[stops.length - 1] - 0.01;

    const P = phone.matches;
    const n = layers.length;
    // How far each layer has lifted off the one below (the bottom one: always).
    const lifts = layers.map((l, i) => (i === 0 ? 1 : easeInOut(scroll.between(...TIMELINE.lift[l.id]))));
    // The thin slice stack (CONFIG.slice): the first `count` layers, and how
    // far each has sunk back down into it (0–1).
    const SL = CONFIG.slice;
    const stackN = SL ? Math.min(SL.count, n) : 0;
    const sinks = layers.map((l, i) => (i < stackN && TIMELINE.sink?.[l.id] ? easeInOut(scroll.between(...TIMELINE.sink[l.id])) : 0));
    // (how far each has landed, over the end of its sink)
    const landed = sinks.map((s) => easeInOut(clamp01((s - 0.5) / 0.5)));
    // Citizen Voices, and how far it has come in. While it is in, its squares
    // move all the time, so every frame is drawn.
    const vi = layers.findIndex((l) => l.id === 'voices');
    const voicesUp = vi > 0 ? lifts[vi] : 0;
    const key = lifts.map((l) => l.toFixed(4)).join() + sinks.map((l) => l.toFixed(4)).join() + width + 'x' + height + !!texture?.ready + hovered
      + (voicesUp > 0 ? now : '');
    if (key === drawn) return;
    drawn = key;

    // Headlines: each one shows while its layer is the newest. As the next
    // layer rises, this one fades out over the first half, the next fades in
    // over the second half (so they never overlap).
    titleEls.forEach((el, i) => {
      const inn = i === 0 ? 1 : clamp01(lifts[i] * 2 - 1);
      const out = clamp01((lifts[i + 1] ?? 0) * 2);
      el.style.opacity = (inn * (1 - out)).toFixed(3);
    });

    let gap = height * (P ? CONFIG.gapPhone : CONFIG.gap);   // the smallest gap (it can grow: below)
    // How far each layer rises, in gaps (layers can rise further: `rise`).
    const rise = (i) => layers[i].rise ?? 1;
    let totalRise = 0;
    for (let i = 1; i < n; i++) totalRise += rise(i);
    // The decision makers layer, and how far it has risen: the layers under
    // it fade back as it does.
    const pi = layers.findIndex((l) => l.id === 'people');
    const peopleUp = pi > 0 ? lifts[pi] : 0;
    const k = CONFIG.squash;
    // The labels sit in a column to the right of the stack; keep them clear
    // of the right edge (and the progress meter there).
    // (not the decision makers' label: it moves away, and it's the longest)
    const labelW = Math.max(0, ...labelEls.filter((el, i) => !el.hidden && i !== pi).map((el) => el.offsetWidth));
    const left = P ? 6 : 24;
    const LL = CONFIG.labelLine;
    const labelGap = P ? CONFIG.labelGapPhone + (LL?.padPhone ?? 0) : CONFIG.labelGap;
    const right = width - (P ? CONFIG.rightSpacePhone : CONFIG.rightSpace) - labelW - labelGap;
    // Size: as big as fits across (fit, and room for the labels) and down
    // (fitHeight, with all the gaps open). units → px.
    // What's drawn, once apart: the maps (up to the top layer with a map,
    // `mapRise` gaps up), and above them the rows of the layers without a
    // map (their dots, blocks and labels), level with the map's right-most
    // point, up to `totalRise` gaps up. Both must fit.
    const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
    let mapRise = 0;
    for (let i = 1; i < n && ['ground', 'boundaries', 'legal'].includes(layers[i].id); i++) mapRise += rise(i);
    // (with the slice stack: only one of its layers is up at a time, on a
    // stack `off` px tall; the layers above rise from the top of it)
    const sg = SL ? (P ? SL.gapPhone : SL.gap) : 0;
    const off = SL ? sg * (stackN - 1) : 0;
    if (SL) {
      mapRise = 0;
      for (let i = 1; i < stackN; i++) mapRise = Math.max(mapRise, rise(i));
      totalRise = 0;
      for (let i = stackN; i < n; i++) totalRise += rise(i);
    }
    // (on phones: the space between the top bar and the headlines, less
    // room just above the headlines for the decision makers' label and some
    // of their picture (the rest overlaps the bottom map); elsewhere:
    // fitHeight of the screen)
    const V = CONFIG.voices;
    const peopleEl = pi > 0 ? labelEls[pi] : null;   // (its lines once it moves: it can wrap more while it's in the column)
    const peopleRoom = P && peopleEl ? square.offsetHeight * (1 - V.overlapPhone) + V.squareSpace + parseFloat(getComputedStyle(peopleEl).lineHeight) * layers[pi].label.split('\n').length + V.headlineSpacePhone : 0;
    // (the blocks reach half their size above the top row)
    const C5 = CONFIG.collective;
    const zoneTop = P ? CONFIG.topSpacePhone + (C5.gridPhone * (C5.squarePhone + C5.spacePhone)) / 2 : 0;
    const zoneBottom = P ? intro.offsetTop - peopleRoom - CONFIG.headlineSpacePhone : height;
    const avail = P ? zoneBottom - zoneTop : height * CONFIG.fitHeight;
    const S = Math.min(
      (width * (P ? CONFIG.fitPhone : CONFIG.fit)) / bw,
      (right - left) / bw,
      (avail - off - gap * mapRise) / (k * bh),
      (avail - off - gap * totalRise) / (k * (box.y1 - edge.y)),
    );
    // When the width sets the size (wide screens), there's height to spare:
    // the gaps grow to fill it, up to gapMax.
    if (totalRise > 0) {
      const room = Math.min(
        mapRise > 0 ? (avail - off - S * k * bh) / mapRise : Infinity,
        (avail - off - S * k * (box.y1 - edge.y)) / totalRise,
      );
      gap = Math.max(gap, Math.min(room, height * (P ? CONFIG.gapMaxPhone : CONFIG.gapMax)));
    }
    // Centred at centreX, then pushed left if the labels would not fit.
    const mid = Math.min(width * (P ? CONFIG.centreXPhone : CONFIG.centreX), right - (S * bw) / 2);
    const cx = mid - (S * (box.x0 + box.x1)) / 2;
    const labelX = cx + S * box.x1 + labelGap;
    const [cs, sn] = turnCS();

    // How high each layer sits above the bottom one (px). Each layer rises out
    // of the one below it: it starts on top of it and lifts by up to `gap`.
    const heights = [0];
    for (let i = 1; i < n; i++) heights.push(heights[i - 1] + gap * rise(i) * lifts[i]);
    // With the slice stack: its layers' names stack up beside it (`stackOff`:
    // how far each name's slot is above the bottom one, px). Each of its
    // layers rests a little above the last, rises at least far enough for
    // its name to clear the stack of names, then sinks back. The layer above
    // the stack rises from its top, and at least above all their names.
    const stackOff = [0];
    const nameH = (i) => labelEls[i]?.offsetHeight ?? 0;
    const pad = SL ? (P ? SL.labelPadPhone : SL.labelPad) : 0;
    for (let i = 1; i <= stackN && i < n; i++) stackOff.push(stackOff[i - 1] + nameH(i - 1) / 2 + pad + nameH(i) / 2);
    if (SL) {
      const clear = P ? SL.clearPhone : SL.clear;
      for (let i = 1; i < n; i++) {
        if (i < stackN) {
          const up = Math.max(gap * rise(i), stackOff[i] + clear - sg * i);
          heights[i] = sg * i + up * lifts[i] * (1 - sinks[i]);
        } else if (i === stackN) {
          heights[i] = off + Math.max(gap * rise(i), stackOff[i] - off) * lifts[i];
        } else heights[i] = heights[i - 1] + gap * rise(i) * lifts[i];
      }
    }
    // (where each slice's edge sits; for Citizen Voices layer 2's map comes
    // back on top of the stack, where the layers above rise from)
    const bandH = [...heights];
    const bndI = layers.findIndex((l) => l.id === 'boundaries');
    if (SL && voicesUp > 0 && bndI > 0 && bndI < stackN) heights[bndI] = off;
    const lineY = [];   // where each name's dashed line goes (its middle, px)
    // The bottom layer stays put: placed so what's drawn is centred (at
    // centreY) once all the layers are up.
    const top = Math.min(S * k * box.y0 - off - gap * mapRise, S * k * edge.y - off - gap * totalRise);
    const base = (P ? (zoneTop + zoneBottom) / 2 : height * CONFIG.centreY) - (top + S * k * box.y1) / 2;

    ctx = main;
    const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    screen();
    ctx.clearRect(0, 0, width, height);

    // A map point on layer i, on screen.
    const put = (x, y, i, dx = 0) => [cx + dx + S * (x * cs - y * sn), base - heights[i] + S * k * (x * sn + y * cs)];
    // Citizen Voices: how far the dots have slid left (px).
    // First the dots slide left and fade out while their label moves over the
    // headline (`gather`); once it's there, the institution picture fades in above it.
    const gather = easeInOut(clamp01(voicesUp / V.gather));
    const after = clamp01((voicesUp - V.gather) / (1 - V.gather));   // 0→1 once the dots have gone
    const slide = -width * (P ? V.shiftPhone : V.shift) * gather;

    // Collective Intelligence: how far it has come in, and its blocks: three
    // squares of pixels in a row, level with the layer's label. Each one fills
    // up pixel by pixel in a random order, stays full for a moment, then
    // starts again (each on its own timer).
    const ci = layers.findIndex((l) => l.id === 'collective');
    const groupUp = ci > 0 ? lifts[ci] : 0;
    // The blocks only show once the layer (and its label) has risen all the
    // way: then they fade in quickly. The voices only head for them then too.
    if (groupUp < 1) blocksAt = 0;
    else blocksAt ||= now;
    const blocksIn = blocksAt ? easeInOut(clamp01((now - blocksAt) / 1000 / CONFIG.collective.appear)) : 0;
    const G5 = CONFIG.collective;
    const sq = P ? G5.squarePhone : G5.square, step = sq + (P ? G5.spacePhone : G5.space);
    const grid = P ? G5.gridPhone : G5.grid, cellsPer = grid * grid;
    // Bridge Ranking: how far it has come in.
    const bri = layers.findIndex((l) => l.id === 'bridge');
    const bridgeUp = bri > 0 ? lifts[bri] : 0;
    // Block g at a time (s): how many pixels are lit, in what order, and each
    // pixel's shade (an index into SHADES; a new mix each round).
    // A round's layout: the order the cells light in (sorted by a random
    // number each) and each cell's shade.
    const layout = (g, round) => {
      const order = Array.from({ length: cellsPer }, (_, c) => c)
        .sort((c1, c2) => rand(c1, round * 13 + g) - rand(c2, round * 13 + g));
      const mix = G5.blocks[g].mix;
      const type = Uint8Array.from({ length: cellsPer }, (_, c) => {
        let r = rand(c, round * 7 + g + 77), s = 0;
        while (s < SHADES.length - 1 && (r -= mix[SHADES[s]] ?? 0) > 0) s++;
        return s;
      });
      return { order, type };
    };
    const blockAt = (g, time) => {
      const p = time / G5.period + rand(g, 9.5);
      const round = Math.floor(p);
      const n = Math.floor(clamp01((p - round) / (1 - G5.hold)) * cellsPer);
      return { n, ...layout(g, round) };
    };
    // (They sit on Collective Intelligence, and rise with Bridge Ranking to
    // sit level with its label.)
    const blockLayer = bri > 0 ? bri : ci;
    const blocks = ci > 0 ? G5.blocks.map((B, g) => ({
      x: cx + S * (box.x0 + (P ? B.atPhone : B.at) * (box.x1 - box.x0)), y: base - heights[blockLayer] + S * k * edge.y,
      ...blockAt(g, now / 1000),
    })) : [];
    // Bridge Ranking: a longer loop. Each round a block starts all pink
    // (fading in quickly), then its minority and majority pixels fade away
    // one by one while common ground stays pink and the counter counts up;
    // once it's counted, the common ground pixels fly one by one to the
    // decision makers' picture; then it starts again. As the layer rises, the
    // Collective Intelligence blocks fade away, then the first round's blocks
    // fade in, all pink and still. The loop only starts once the layer has
    // risen all the way, going straight into the fading (scrolling back, it
    // stops at once, so nothing is sent on the way down).
    // Per block: `grey` (how far each cell has faded, 0–1), `fly` (how far
    // each has flown to the picture, 0–1), `count` (how far the counter has
    // counted, 0–1) and `show` (how far it has faded in, 0–1).
    const B6 = CONFIG.bridge;
    // (the Collective Intelligence blocks, while Bridge Ranking rises: fading away)
    const leaving = clamp01(1 - bridgeUp / B6.leave);
    const greyAt = B6.fill + B6.hold;
    if (bridgeUp < 1 || !blocks.length) {
      heldAt = 0;
      // (while it rises, once the old blocks have gone: the first round's
      // blocks, all pink and still, fade in and rise with it)
      const coming = clamp01((bridgeUp - B6.leave) / B6.enter);
      if (coming > 0) blocks.forEach((b, g) => Object.assign(b, {
        ...layout(g, 1000 + g * 0.31), n: cellsPer, show: coming,
        grey: new Float32Array(cellsPer), fly: new Float32Array(cellsPer), count: 0,
      }));
    } else {
      heldAt ||= now;
      const fade = B6.turn * B6.fade;
      blocks.forEach((b, g) => {
        // (the first round starts as they arrive: no time all pink, as
        // they've been all pink on the way up)
        const t = (now - heldAt) / 1000 / B6.period + greyAt;
        const round = Math.floor(t), u = t - round;
        const { order, type } = layout(g, round + 1000 + g * 0.31);
        const grey = new Float32Array(cellsPer), fly = new Float32Array(cellsPer);
        const flyAt = greyAt + B6.turn + B6.pause, trip = B6.deliver * B6.trip;
        for (let c = 0; c < cellsPer; c++) {
          if (SHADES[type[c]] === 'common') {
            const start = flyAt + rand(c, round * 5 + g + 3) * (B6.deliver - trip);
            fly[c] = clamp01((u - start) / trip);
            continue;
          }
          const start = greyAt + rand(c, round * 3 + g + 5) * (B6.turn - fade);
          grey[c] = easeInOut(clamp01((u - start) / fade));
        }
        Object.assign(b, {
          order, type, grey, fly,
          n: cellsPer,
          count: easeInOut(clamp01((u - greyAt) / B6.turn)),
          show: clamp01((u * B6.period) / B6.appear),
        });
      });
    }
    // A cell's place in a block, from its middle (px).
    const cellXY = (c) => [((c % grid) - (grid - 1) / 2) * step, (Math.floor(c / grid) - (grid - 1) / 2) * step];

    // Bridge Ranking: the height of this layer (level with its label): the
    // counters sit there.
    const bridgeY = bri > 0 ? base - heights[bri] + S * k * edge.y : 0;
    card.style.opacity = 0;
    dotXY = null;
    let peopleLabel = null;           // where the decision makers label is (its top middle)

    for (let i = 0; i < n; i++) {
      const cy = base - heights[i];
      // Map units → this layer on screen: turned, squashed, lifted. Shapes are
      // traced with this, then stroked on screen, so lines keep their width.
      // dy: shifted down this many px (for the layer's thickness).
      const onLayer = (dy = 0, dx = 0) => ctx.setTransform(
        dpr * S * cs, dpr * S * k * sn, -dpr * S * sn, dpr * S * k * cs, dpr * (cx + dx), dpr * (cy + dy));
      const trace = (lines, close) => {
        ctx.beginPath();
        for (const l of lines) {
          ctx.moveTo(l[0], l[1]);
          for (let j = 2; j < l.length; j += 2) ctx.lineTo(l[j], l[j + 1]);
          if (close) ctx.closePath();
        }
      };
      const stroke = (lines, close, colour, lineWidth) => {
        onLayer();
        trace(lines, close);
        screen();
        ctx.strokeStyle = colour;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      };
      const id = layers[i].id;
      // Dark lines turn a softer grey as the next layer rises out of this one.
      // (Not under the decision makers or Citizen Voices layers: they have no
      // map, so the layer below stays as it is.)
      const noMap = (l) => ['people', 'voices', 'collective', 'bridge'].includes(l?.id);
      // (the Legal & Knowledge slab doesn't count: it's see-through, so the
      // layer under it stays as it is)
      const next = noMap(layers[i + 1]) || layers[i + 1]?.id === 'legal' ? 0 : lifts[i + 1] ?? 0;
      const soften = (colour) => mix(colour, colours.faded, next);
      // Fades in as it rises out of the layer below (the bottom layer is always there).
      // …and fades back as the next layer rises out of it.
      // The slice stack: each layer's thin edge, where it rests (it stays
      // when the layer's map goes), under the map.
      if (i < stackN) {
        const ba = i === 0 ? 1 : clamp01(lifts[i] / CONFIG.fadeIn);
        if (ba > 0.001) {
          const by = base - bandH[i];
          const onBand = (dy) => ctx.setTransform(dpr * S * cs, dpr * S * k * sn, -dpr * S * sn, dpr * S * k * cs, dpr * cx, dpr * (by + dy));
          ctx.save();
          onBand(0);
          ctx.beginPath();
          ctx.rect(box.x0 - bw, box.y0 - bh, 3 * bw, 3 * bh);
          for (const l of geo.outline) {
            ctx.moveTo(l[0], l[1]);
            for (let j = 2; j < l.length; j += 2) ctx.lineTo(l[j], l[j + 1]);
            ctx.closePath();
          }
          ctx.clip('evenodd');   // (outside the UK)
          onBand(SL.thick);
          trace(geo.outline, true);
          screen();
          ctx.globalAlpha = ba;
          ctx.fillStyle = colours.slice;
          ctx.fill();
          ctx.restore();
        }
      }
      // (with the slice stack, a layer's map goes as the next one lands on
      // it; layer 2's comes back on top for Citizen Voices, and the top
      // one of the stack goes then)
      const covered = i >= stackN ? 0
        : i === stackN - 1 ? (i > 0 && i !== bndI ? voicesUp : 0)
        : landed[i + 1] * (i === bndI ? 1 - voicesUp : 1);
      const alpha = (i === 0 ? 1 : clamp01(lifts[i] / CONFIG.fadeIn)) * (1 - CONFIG.dimBelow * next) * (1 - covered)
        // The layers under the decision makers fade back as they rise; layer 2
        // comes back up as Citizen Voices comes in.
        * (i < pi ? 1 - CONFIG.dimUnderPeople * peopleUp * (id === 'boundaries' ? 1 - voicesUp : 1) : 1)
        // (the Legal & Knowledge slab is drawn solid, then laid down see-through)
        * (id === 'legal' ? colours.legal.opacity : 1);
      if (alpha <= 0.001) {           // not out yet: nothing to draw, label hidden
        const el = labelEls[i];
        // (a covered layer in the slice stack: its name stays in its slot)
        if (el && i < stackN && covered > 0 && (i === 0 || lifts[i] > 0)) {
          const ey = base + S * k * edge.y - stackOff[i];
          lineY[i] = ey;
          el.style.transform = `translate(${labelX.toFixed(1)}px, ${(ey - el.offsetHeight / 2).toFixed(1)}px)`;
          el.style.opacity = 1;
        } else if (el) el.style.opacity = 0;
        continue;
      }
      // Decision makers: a very thin line from each dot down to the layer
      // below, fading out as it goes down. Drawn in a few steps, each a
      // little fainter (one path per step, for speed).
      if (id === 'people' && i > 0) {
        const C = colours.people, Q = CONFIG.people, D = geo.people;
        const drop = heights[i] - heights[i - 1];
        if (drop > 1 && voicesUp < 1) {
          const tops = D.dots.map((d) => put(d.x, d.y, i, slide));
          screen();
          ctx.save();
          ctx.strokeStyle = C.line;
          ctx.lineWidth = Q.lineWidth;
          const steps = Q.lineSteps;
          for (let s = 0; s < steps; s++) {
            ctx.globalAlpha = alpha * Q.lineAlpha * (1 - s / steps) * (1 - gather);   // gone as the dots fade
            const y0 = (drop * s) / steps, y1 = (drop * (s + 1)) / steps;
            ctx.beginPath();
            for (const [x, y] of tops) { ctx.moveTo(x, y + y0); ctx.lineTo(x, y + y1); }
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Orkney and Shetland: how much they fade (the dots stay full strength).
      // On the bottom layer they start at full strength and fade as layer 2 rises.
      const islandsFade = noMap(layers[i]) ? 0 : (1 - CONFIG.islands.opacity) * (i === 0 ? lifts[1] ?? 0 : 1);
      const fadeIslands = islandsFade > 0.001;
      const own = alpha < 0.999 || fadeIslands || id === 'legal';   // drawn on its own first, then faded
      if (own) {
        ctx = solo;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, soloCanvas.width, soloCanvas.height);
      }
      const a = own ? 1 : alpha;      // opacity while drawing
      ctx.globalAlpha = a;

      // The layer itself: a sheet in the shape of the UK, with a soft shadow.
      // The base layer is a thin slab: its edge shows below it. (Legal &
      // Knowledge: see below.)
      const G = colours.ground, L = colours.legal;
      const thick = id === 'ground' ? (SL ? SL.thick : G.thickness) : 0;
      ctx.save();
      const map = !noMap(layers[i]);  // the decision makers and Citizen Voices layers have no map
      for (let t = thick; map && id !== 'legal' && t >= 0; t--) {
        onLayer(t);
        trace(geo.outline, true);
        screen();
        if (t === thick) {
          ctx.shadowColor = colours.shadow;
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 6;
        } else {
          ctx.shadowColor = 'transparent';
        }
        ctx.fillStyle = t > 0 ? (SL ? colours.slice : soften(G.edge)) : id === 'ground' ? colours.slab : colours.sheet;
        ctx.fill();
      }
      ctx.restore();

      // Legal & Knowledge: a thin light blue slice, `legal.slice` px thick
      // (0: flat), with an outline (`legal.outline`), as in section 2. Or,
      // with `slice` null, a slab extruded from the layer below: its bottom
      // sits on that layer, its top on this one, so it grows taller as the
      // layer rises. Each island's whole shape, sides and all, is one
      // outline: its coast, with the stretches facing down the screen moved
      // down to the bottom.
      if (id === 'legal') {
        const h = L.slice ?? heights[i] - heights[i - 1];
        const turn = (p) => { let s = 0; for (let j = 0; j < p.length; j++) { const [x0, y0] = p[j], [x1, y1] = p[(j + 1) % p.length]; s += x0 * y1 - x1 * y0; } return s; };
        screen();
        if (h > 0.5) {
          ctx.beginPath();
          for (const l of geo.outline) {
            let p = [];
            for (let j = 0; j < l.length; j += 2) p.push(put(l[j], l[j + 1], i));
            // (no sides for the tiniest islands: they'd show as thin sticks)
            const xs = p.map(([x]) => x);
            if (Math.max(...xs) - Math.min(...xs) < L.minIsland) continue;
            if (turn(p) < 0) p = p.reverse();   // (all the same way round: then "facing down" is going left)
            for (let j = 0; j < p.length; j++) {
              const [x0, y0] = p[j], [x1, y1] = p[(j + 1) % p.length];
              const dy = x1 < x0 ? h : 0;
              if (j === 0) ctx.moveTo(x0, y0 + dy); else ctx.lineTo(x0, y0 + dy);
              ctx.lineTo(x1, y1 + dy);
            }
            ctx.closePath();
          }
          ctx.fillStyle = L.edge;
          ctx.fill();
        }
        onLayer();
        trace(geo.outline, true);
        screen();
        ctx.fillStyle = L.fill;
        ctx.fill();
        if (L.outline) {
          ctx.lineJoin = 'round';
          stroke(geo.outline, true, L.outline, CONFIG.outlineWidth);
        }
      }

      if (id === 'ground') {
        if (texture?.ready) {
          onLayer();
          texture.draw(ctx, { scale: () => 1, translate: () => [0, 0] }, FLAT,
            () => trace(geo.outline, true), a * (CONFIG.textureOpacity ?? 1), height);
          // (lower contrast: its average colour laid over it)
          if (CONFIG.textureSoften > 0) {
            onLayer();
            trace(geo.outline, true);
            ctx.globalAlpha = a * CONFIG.textureSoften;
            ctx.fillStyle = CONFIG.textureTone;
            ctx.fill();
            ctx.globalAlpha = a;
          }
          screen();
        } else {
          // Soft warm tones per nation, with light lines between them.
          onLayer();
          for (const [code, lines] of Object.entries(geo.nations)) {
            ctx.fillStyle = G.nations[code];
            trace(lines, true);
            ctx.fill();
          }
          stroke(geo.borders, false, G.lines, G.lineWidth);
        }
      } else if (id === 'boundaries') {
        ctx.globalAlpha = a * CONFIG.seatAlpha;
        stroke(geo.seats, false, colours.seats, CONFIG.seatWidth);
        ctx.globalAlpha = a;
        stroke(geo.borders, false, soften(colours.borders), CONFIG.borderWidth);
      }

      // UK outline
      if (map && id !== 'legal') stroke(geo.outline, true, soften(id === 'ground' && !texture?.ready ? G.edge : colours.outline), CONFIG.outlineWidth);

      // Decision makers: a dot matrix in the shape of the UK, one dot per MP,
      // lying on this layer.
      if (id === 'people') {
        const C = colours.people, Q = CONFIG.people, D = geo.people;
        screen();
        // Citizen Voices: the dots slide left and fade out as they go.
        const r = Math.max(0.6, D.spacing * S * Q.dotSize);
        ctx.globalAlpha = a * (1 - gather);
        const flat = 1 - (1 - k) * Q.dotFlat;   // dots lie on the layer, but not fully squashed (easier to see)
        const xy = new Float32Array(D.dots.length * 2);
        ctx.fillStyle = C.dot;
        ctx.beginPath();
        D.dots.forEach((d, j) => {
          const [x, y] = put(d.x, d.y, i, slide);
          xy[j * 2] = x; xy[j * 2 + 1] = y;
          ctx.moveTo(x + r, y);
          ctx.ellipse(x, y, r, r * flat, 0, 0, Math.PI * 2);
        });
        ctx.fill();
        ctx.globalAlpha = a;
        // Hovering a dot (once the layer is up, before it fades) darkens it
        // and shows its card.
        const live = lifts[i] > 0.8 && alpha > 0.5 && voicesUp < 0.05;
        dotXY = live ? xy : null;
        const h = live ? hovered : -1;
        if (h >= 0 && h < D.dots.length) {
          const x = xy[h * 2], y = xy[h * 2 + 1], hr = r * Q.hoverScale;
          // A perfect circle (it pops up off the layer), with a light ring.
          ctx.fillStyle = colours.slab;
          ctx.beginPath();
          ctx.arc(x, y, hr + 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = C.hover;
          ctx.beginPath();
          ctx.arc(x, y, hr, 0, Math.PI * 2);
          ctx.fill();
          showCard(h);
          const cw = card.offsetWidth, ch = card.offsetHeight;
          const left = Math.max(8, Math.min(width - cw - 8, x - cw / 2));
          // Above the dot, or below it if there isn't room above.
          let top = y - hr - 10 - ch;
          if (top < 60) top = y + hr + 10;
          card.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
          card.style.opacity = 1;
        }
      }

      // Citizen Voices: small pink squares rise from random spots on the
      // layer 2 map, more where more people live, fading in and out as they go. Each one loops on its own
      // timer; where it starts changes every loop.
      // (They fade away as Bridge Ranking comes in.)
      if (id === 'voices' && bridgeUp < 1) {
        const D = geo.people;
        const bi = layers.findIndex((l) => l.id === 'boundaries');
        const count = P ? V.countPhone : V.count, size = P ? V.sizePhone : V.size;
        // A few more just from Orkney and Shetland (they have few spots of their own).
        const isles = D.isles ??= D.dots.filter((d) => d.y < geo.northY);
        const extra = isles.length ? (P ? V.islesPhone : V.isles) : 0;
        const travel = gap * V.rise, t = now / 1000;
        screen();
        ctx.fillStyle = colours.voices;
        for (let q = 0; q < count + extra; q++) {
          const from = q < count ? D.dots : isles;
          const tt = t / (V.periodMin + (V.periodMax - V.periodMin) * rand(q, 0.5)) + rand(q, 1.5);
          const loop = Math.floor(tt), u = tt - loop;
          // Most start in a random seat (so more where more people live), the
          // rest anywhere on the land.
          let d, spread = D.spacing;
          if (q < count && rand(q, loop + 0.4) < V.population) {
            const seat = geo.seatSpots[Math.floor(rand(q, loop) * geo.seatSpots.length)];
            d = seat.spots[Math.floor(rand(q, loop + 0.15) * seat.spots.length)];
            spread = Math.min(D.spacing, seat.size) / 2;
          } else d = from[Math.floor(rand(q, loop) * from.length)];
          const jx = (rand(q, loop + 0.25) - 0.5) * spread, jy = (rand(q, loop + 0.75) - 0.5) * spread;
          const [x, y] = put(d.x + jx, d.y + jy, Math.max(0, bi));
          // Depth: bigger in the south (nearer), smaller in the north (further).
          const near = clamp01(((d.x + jx) * sn + (d.y + jy) * cs - box.y0) / (box.y1 - box.y0));
          let sz = size * (V.far + (V.near - V.far) * near);
          // Fades in and out as it rises, or (fadeIn false) starts at full
          // strength and only fades out. (Only once the dots have gone.)
          let life = V.fadeIn ? Math.sin(Math.PI * u) : Math.cos((Math.PI / 2) * u);
          let px = x, py = y - u * travel;
          // Collective Intelligence: instead, it rises on up into one of the
          // blocks, shrinking to the block's pixel size, and fades just as it
          // lands.
          if (blocksIn > 0 && blocks.length) {
            const tp = blocks[Math.floor(rand(q, loop + 0.6) * blocks.length)];
            const [ox, oy] = cellXY(Math.floor(rand(q, loop + 0.9) * cellsPer));
            const nx = x + (tp.x + ox - x) * easeInOut(u), ny = y + (tp.y + oy - y) * u;
            px += (nx - px) * blocksIn;
            py += (ny - py) * blocksIn;
            sz += (sq - sz) * u * blocksIn;
            life += (1 - clamp01((u - 0.85) / 0.15) - life) * blocksIn;
          }
          ctx.globalAlpha = a * after * V.alpha * life * (1 - bridgeUp);
          ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
        }
        ctx.globalAlpha = a;
      }

      // Collective Intelligence: the three blocks, built up from soft pink
      // pixels, filling right up, then starting again. (On Bridge Ranking they
      // stay full; the empty cells show faintly while they fill.)
      if (id === 'collective') {
        screen();
        // Each pixel's colour and strength: its shade, or on Bridge Ranking
        // part way to grey (minority and majority only).
        const look = (name, grey) => {
          const from = G5.shades[name], to = from.bridged ?? from;
          return {
            fill: mixHex(colours.shades[name], colours.bridged[name], grey),
            alpha: from.alpha + ((to.alpha ?? from.alpha) - from.alpha) * grey,
          };
        };
        for (const b of blocks) {
          ctx.fillStyle = colours.ghost;
          ctx.globalAlpha = a * blocksIn * G5.ghost * bridgeUp;
          for (let c = 0; c < cellsPer; c++) {
            const [ox, oy] = cellXY(c);
            ctx.fillRect(b.x + ox - sq / 2, b.y + oy - sq / 2, sq, sq);
          }
          for (let j = 0; j < b.n; j++) {
            const c = b.order[j], { fill, alpha } = look(SHADES[b.type[c]], b.grey ? b.grey[c] : 0);
            ctx.fillStyle = fill;
            const [ox, oy] = cellXY(c);
            let x = b.x + ox, y = b.y + oy, sz = sq, fa = alpha;
            // Bridge Ranking: a common ground pixel on its way to one of the
            // people in the decision makers' picture (a random one each):
            // straight across to above them, then straight down into them
            // (at an even speed along the way); it grows a little, and fades
            // as it arrives.
            const f = b.fly ? b.fly[c] : 0;
            if (f > 0) {
              if (f >= 1 || !pictureAt) continue;
              const people = CONFIG.bridge.people;
              const who = people[Math.floor(rand(c, b.x + 0.37) * people.length)];
              const tx = pictureAt.x + who * pictureAt.w, ty = pictureAt.y + CONFIG.bridge.chest * pictureAt.h;
              const across = Math.abs(tx - x), down = Math.abs(ty - y);
              const d = easeInOut(f) * (across + down);
              if (d < across) x += Math.sign(tx - x) * d;
              else { x = tx; y += Math.sign(ty - y) * (d - across); }
              sz = sq * (1 + 0.5 * Math.sin(Math.PI * Math.min(1, f * 1.5)));
              fa *= 1 - clamp01((f - 0.75) / 0.25);
            }
            ctx.globalAlpha = a * blocksIn * fa * (b.show ?? leaving);
            ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
          }
        }
        ctx.globalAlpha = a;
      }

      // Orkney and Shetland: faded more than the rest of the layer.
      if (own && fadeIslands) {
        ctx.save();
        onLayer();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = islandsFade;
        ctx.fillRect(-10, -10, 20, geo.northY + 10);
        ctx.restore();
      }

      // A fading layer: now onto the canvas, faded as a whole.
      if (own) {
        ctx = main;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = alpha;
        ctx.drawImage(soloCanvas, 0, 0);
        screen();
      }

      // Label, out to the right of the layer.
      // (Citizen Voices: takes the decision makers label's place, at the same
      // height, once that label has moved off and the dots have gone.)
      const show = id === 'voices' ? after : i === 0 ? 1 : lifts[i];
      const ly = id === 'voices' && pi > 0 ? base - heights[pi] : cy;
      let ey = ly + S * k * edge.y;
      // (the slice stack's names: each rides level with its layer while
      // it's up, then settles into its slot in the stack of names)
      if (i < stackN) ey = Math.min(base - bandH[i] + S * k * edge.y, base + S * k * edge.y - stackOff[i]);
      lineY[i] = ey;
      const lx = labelX + (id === 'people' ? slide : 0);
      const el = labelEls[i];
      if (el && !el.hidden) {
        // (Its own line breaks only, once it moves: on phones the labels can wrap.)
        if (id === 'people') {
          // (halfway across it switches to how it sits under the picture)
          const under = gather >= 0.5;
          el.style.whiteSpace = under ? 'pre' : '';
          el.style.width = under ? 'auto' : '';   // (on phones the column is narrow)
          el.style.textAlign = under ? 'center' : '';   // (centred under the picture)
        }
        let x = lx, y = ey - el.offsetHeight / 2;
        // Decision makers: as its dots fade, the label slides straight across
        // (same height) until it's just left of the map (on phones: down to
        // just above the headlines, under the map). The institution picture
        // then comes in above it, centred on it.
        if (id === 'people') {
          if (gather > 0) {
            // (it and the picture, centred on each other, end the same
            // distance left of the map as the layer labels start right of it;
            // but never past the headline's left edge. On phones: lined up
            // with the headline's left edge.)
            const half = Math.max(el.offsetWidth, square.offsetWidth) / 2;
            const mid = P ? intro.offsetLeft + half : Math.max(cx + S * box.x0 - labelGap - half, intro.offsetLeft + half);
            x += (mid - el.offsetWidth / 2 - x) * gather;
            // (on phones: down under the map, its picture overlapping the
            // bottom map by overlapPhone; but always above the headlines)
            if (P) {
              const h = square.offsetHeight;
              const under = base + S * k * box.y1 - h * V.overlapPhone + h + V.squareSpace;
              y += (Math.min(under, intro.offsetTop - V.headlineSpacePhone - el.offsetHeight) - y) * gather;
            }
          }
          peopleLabel = { x: x + el.offsetWidth / 2, y };
        }
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        el.style.opacity = show;
      }
    }
    ctx.globalAlpha = 1;
    screen();

    // The pink dashed lines: from the map's right edge, level, to the name of
    // the layer in play, drawn out as it comes in and back as it goes. The
    // bottom one goes as the next rises; those in the stack as they sink;
    // the decision makers' as its name moves off.
    if (LL) {
      ctx.save();
      ctx.strokeStyle = colours.labelLine;
      ctx.lineWidth = LL.width;
      ctx.lineCap = 'butt';
      ctx.setLineDash(LL.dash);
      const x0 = cx + S * box.x1 + LL.gap, x1 = labelX - LL.gap;
      for (let i = 0; i < Math.min(LL.count, n); i++) {
        const t = i === 0 ? 1 - (lifts[1] ?? 0)
          : layers[i].id === 'people' ? lifts[i] * (1 - gather)
          : lifts[i] * (1 - sinks[i]) * (i < stackN ? 1 : 1 - (lifts[i + 1] ?? 0));
        if (t <= 0.001 || lineY[i] === undefined || x1 - x0 < 4) continue;
        const y = Math.round(lineY[i]) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + (x1 - x0) * t, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Citizen Voices: once the dots have gone and their label is in place,
    // the institution picture fades in just above the label.

    // Bridge Ranking: under each block, a small label, then how much of the
    // block is common ground (common ground pixels, as a share of the whole
    // block), counting up as the other pixels fade away.
    counters.forEach((el, g) => {
      const b = blocks[g];
      // (only while the loop runs: fading in as it starts)
      el.style.opacity = (b && heldAt ? clamp01((now - heldAt) / 1000 / B6.appear) : 0).toFixed(3);
      if (!b) return;
      let common = 0;
      for (let c = 0; c < cellsPer; c++) if (SHADES[b.type[c]] === 'common') common++;
      const text = `${b.grey ? Math.round((common / cellsPer) * 100 * b.count) : 0}%`;   // (0% until the loop runs)
      const value = el.lastChild;
      if (value.textContent !== text) value.textContent = text;
      el.style.transform = `translate(${(b.x - el.offsetWidth / 2).toFixed(1)}px, ${(b.y + (grid * step) / 2 + CONFIG.bridge.space).toFixed(1)}px)`;
    });

    square.style.opacity = after.toFixed(3);
    if (after > 0 && peopleLabel) {
      const sx = peopleLabel.x - square.offsetWidth / 2;
      const sy = peopleLabel.y - V.squareSpace - square.offsetHeight;
      square.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      pictureAt = { x: sx, y: sy, w: square.offsetWidth, h: square.offsetHeight };
    }

  }

  return { name: 'map-layers', init, resize, update, get geo() { return geo; } };
}
