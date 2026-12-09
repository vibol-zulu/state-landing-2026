// ---------------------------------------------------------------------------
// Scene: map layers (section 5)
//
// The UK map as a stack of layers on a canvas, seen from above at an angle:
//   ground      the satellite picture of the UK (the same one as section 2)
//   boundaries  how the UK is governed: nation borders + 650 constituencies
//   people      a dot matrix in the shape of the UK, one dot per MP, with
//               faint lines down to the layer below; hover a dot for its card
//   community   dots where people are talking (placeholder, hidden for now)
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
  let titleEls = [];     // one headline + subtext block per shown layer

  let width = 0, height = 0, dpr = 1;
  let geo = null;        // shapes as lists of x, y in map units (see load)
  let texture = null;    // satellite picture for the ground layer (see uk-texture.js)
  let edge = null;       // the outline's right-most point once turned: { x, y } in units
  let box = null;        // the outline's extent once turned: { x0, x1, y0, y1 } in units
  let colours = null;
  let drawn = '';        // what was last drawn, so a still frame is not drawn again
  let dotXY = null;      // the decision makers' dots on screen (x, y, x, y …), once they can be hovered
  let hovered = -1;      // the dot under the pointer (or tapped): its card shows

  // -------------------------------------------------------------------------

  // Hovering a dot shows its card; on touch screens a tap
  // shows it, and a tap anywhere else hides it.
  // The nearest dot within a few px of the pointer, or -1.
  const dotAt = (e) => {
    if (!dotXY) return -1;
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
    card.querySelector('.layers-card-role').textContent = CONFIG.people.role;
    card.querySelector('.layers-card-name').textContent = CONFIG.people.name;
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
    const outline = topojson.merge(topo, obj.geometries);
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
      nations[code] = toLines(topojson.merge(topo, obj.geometries.filter((g) => nation(g) === code)));
    }
    const seats = topojson.feature(topo, obj).features;
    geo = {
      outline: toLines(outline),
      nations,
      borders: toLines(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) !== nation(b))),
      seats: toLines(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) === nation(b))),
      dots: seats.filter((_, i) => i % CONFIG.dotEvery === 0).map((f) => proj(d3.geoCentroid(f))),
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
      slab: col(C.slab), sheet: col(C.sheet), outline: col(C.outline), borders: col(C.borders), faded: col(C.faded),
      seats: col(C.seats), dots: col(C.dots), shadow: C.shadow,
      people: Object.fromEntries(Object.entries(C.people).map(([k, v]) => [k, col(v)])),
    };
  }

  function update() {
    // Only draw while the stage is on screen.
    const r = root.getBoundingClientRect();
    if (!geo || r.bottom <= 0 || r.top >= innerHeight) return;

    const P = phone.matches;
    const n = layers.length;
    // How far each layer has lifted off the one below (the bottom one: always).
    const lifts = layers.map((l, i) => (i === 0 ? 1 : easeInOut(scroll.between(...TIMELINE.lift[l.id]))));
    const key = lifts.map((l) => l.toFixed(4)).join() + width + 'x' + height + !!texture?.ready + hovered;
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

    const gap = height * (P ? CONFIG.gapPhone : CONFIG.gap);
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
    const labelW = Math.max(0, ...labelEls.filter((el) => !el.hidden).map((el) => el.offsetWidth));
    const left = P ? 12 : 24;
    const labelGap = P ? CONFIG.labelGapPhone : CONFIG.labelGap;
    const right = width - (P ? CONFIG.rightSpacePhone : CONFIG.rightSpace) - labelW - labelGap;
    // Size: as big as fits across (fit, and room for the labels) and down
    // (fitHeight, with all the gaps open). units → px.
    const bw = box.x1 - box.x0;
    const S = Math.min(
      (width * (P ? CONFIG.fitPhone : CONFIG.fit)) / bw,
      (right - left) / bw,
      (height * CONFIG.fitHeight - gap * totalRise) / (k * (box.y1 - box.y0)),
    );
    // Centred at centreX, then pushed left if the labels would not fit.
    const mid = Math.min(width * (P ? CONFIG.centreXPhone : CONFIG.centreX), right - (S * bw) / 2);
    const cx = mid - (S * (box.x0 + box.x1)) / 2;
    const middle = height * CONFIG.centreY - (S * k * (box.y0 + box.y1)) / 2;   // middle of the stack once apart
    const labelX = cx + S * box.x1 + labelGap;
    const [cs, sn] = turnCS();

    // How high each layer sits above the bottom one (px). Each layer rises out
    // of the one below it: it starts on top of it and lifts by up to `gap`.
    const heights = [0];
    for (let i = 1; i < n; i++) heights.push(heights[i - 1] + gap * rise(i) * lifts[i]);
    // The bottom layer stays put: placed so the stack is centred once all the
    // layers are up.
    const base = middle + (gap * totalRise) / 2;

    ctx = main;
    const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    screen();
    ctx.clearRect(0, 0, width, height);

    // A map point on layer i, on screen.
    const put = (x, y, i) => [cx + S * (x * cs - y * sn), base - heights[i] + S * k * (x * sn + y * cs)];
    card.style.opacity = 0;
    dotXY = null;

    for (let i = 0; i < n; i++) {
      const cy = base - heights[i];
      // Map units → this layer on screen: turned, squashed, lifted. Shapes are
      // traced with this, then stroked on screen, so lines keep their width.
      // dy: shifted down this many px (for the layer's thickness).
      const onLayer = (dy = 0) => ctx.setTransform(
        dpr * S * cs, dpr * S * k * sn, -dpr * S * sn, dpr * S * k * cs, dpr * cx, dpr * (cy + dy));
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
      // (Not under the decision makers layer: it has no map, so the layer
      // below stays as it is.)
      const next = layers[i + 1]?.id === 'people' ? 0 : lifts[i + 1] ?? 0;
      const soften = (colour) => mix(colour, colours.faded, next);
      // Fades in as it rises out of the layer below (the bottom layer is always there).
      // …and fades back as the next layer rises out of it.
      const alpha = (i === 0 ? 1 : clamp01(lifts[i] / CONFIG.fadeIn)) * (1 - CONFIG.dimBelow * next)
        * (i < pi ? 1 - CONFIG.dimUnderPeople * peopleUp : 1);
      if (alpha <= 0.001) {           // not out yet: nothing to draw, label hidden
        if (labelEls[i]) labelEls[i].style.opacity = 0;
        continue;
      }
      // Decision makers: a very thin line from each dot down to the layer
      // below, fading out as it goes down. Drawn in a few steps, each a
      // little fainter (one path per step, for speed).
      if (id === 'people' && i > 0) {
        const C = colours.people, Q = CONFIG.people, D = geo.people;
        const drop = heights[i] - heights[i - 1];
        if (drop > 1) {
          const tops = D.dots.map((d) => put(d.x, d.y, i));
          screen();
          ctx.save();
          ctx.strokeStyle = C.line;
          ctx.lineWidth = Q.lineWidth;
          const steps = Q.lineSteps;
          for (let s = 0; s < steps; s++) {
            ctx.globalAlpha = alpha * Q.lineAlpha * (1 - s / steps);
            const y0 = (drop * s) / steps, y1 = (drop * (s + 1)) / steps;
            ctx.beginPath();
            for (const [x, y] of tops) { ctx.moveTo(x, y + y0); ctx.lineTo(x, y + y1); }
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      const own = alpha < 0.999;      // fading: draw it on its own first
      if (own) {
        ctx = solo;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, soloCanvas.width, soloCanvas.height);
      }
      const a = own ? 1 : alpha;      // opacity while drawing
      ctx.globalAlpha = a;

      // The layer itself: a sheet in the shape of the UK, with a soft shadow.
      // The base layer is a thin slab: its edge shows below it.
      const G = colours.ground;
      const thick = id === 'ground' ? G.thickness : 0;
      ctx.save();
      const map = id !== 'people';    // the decision makers layer has no map: just its people
      for (let t = thick; map && t >= 0; t--) {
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
        ctx.fillStyle = t > 0 ? soften(G.edge) : id === 'ground' ? colours.slab : colours.sheet;
        ctx.fill();
      }
      ctx.restore();

      if (id === 'ground') {
        if (texture?.ready) {
          onLayer();
          texture.draw(ctx, { scale: () => 1, translate: () => [0, 0] }, FLAT,
            () => trace(geo.outline, true), a, height);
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
      } else if (id === 'community') {
        ctx.save();
        screen();
        ctx.fillStyle = colours.dots;
        ctx.shadowColor = colours.dots;
        ctx.shadowBlur = CONFIG.dotGlow * dpr;
        ctx.beginPath();
        for (const [x, y] of geo.dots) {
          const px = cx + S * (x * cs - y * sn), py = cy + S * k * (x * sn + y * cs);
          ctx.moveTo(px + CONFIG.dotSize, py);
          ctx.arc(px, py, CONFIG.dotSize, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      }

      // UK outline
      if (map) stroke(geo.outline, true, soften(id === 'ground' && !texture?.ready ? G.edge : colours.outline), CONFIG.outlineWidth);

      // Decision makers: a dot matrix in the shape of the UK, one dot per MP,
      // lying on this layer.
      if (id === 'people') {
        const C = colours.people, Q = CONFIG.people, D = geo.people;
        screen();
        const r = Math.max(0.6, D.spacing * S * Q.dotSize);
        const flat = 1 - (1 - k) * Q.dotFlat;   // dots lie on the layer, but not fully squashed (easier to see)
        const xy = new Float32Array(D.dots.length * 2);
        ctx.fillStyle = C.dot;
        ctx.beginPath();
        D.dots.forEach((d, j) => {
          const [x, y] = put(d.x, d.y, i);
          xy[j * 2] = x; xy[j * 2 + 1] = y;
          ctx.moveTo(x + r, y);
          ctx.ellipse(x, y, r, r * flat, 0, 0, Math.PI * 2);
        });
        ctx.fill();
        // Hovering a dot (once the layer is up) darkens it and shows its card.
        const live = lifts[i] > 0.8 && alpha > 0.5;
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
          const cw = card.offsetWidth, ch = card.offsetHeight;
          const left = Math.max(8, Math.min(width - cw - 8, x - cw / 2));
          card.style.transform = `translate(${left.toFixed(1)}px, ${(y - hr - 10 - ch).toFixed(1)}px)`;
          card.style.opacity = 1;
        }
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
      const show = i === 0 ? 1 : lifts[i];
      const ey = cy + S * k * edge.y;
      const el = labelEls[i];
      if (el && !el.hidden) {
        el.style.transform = `translate(${labelX.toFixed(1)}px, ${(ey - el.offsetHeight / 2).toFixed(1)}px)`;
        el.style.opacity = show;
      }
    }
    ctx.globalAlpha = 1;
    screen();
  }

  return { name: 'map-layers', init, resize, update, get geo() { return geo; } };
}
