// ---------------------------------------------------------------------------
// Section 5's first four layers, rising out of the section 2 UK map into a
// stack as it zooms in, the way they do in section 5. The look and timing
// rules come from section 5's own settings (../map-layers/config.js), so the
// two stay alike:
//
//   ground:     the map itself: the satellite picture (drawn by globe-scene.js
//               with uk-texture.js), on a thin slab
//   boundaries: a see-through sheet with the UK outline, the nation borders
//               and the 650 constituencies (uk-boundaries.js)
//   legal:      a light blue see-through slab, extruded from the sheet below
//   people:     a dot per MP in the shape of the UK, each with a faint line
//               down to the layer below
//   voices:     Citizen Voices (no height of its own): the decision makers'
//               dots slide left and fade out, then small pink squares bubble
//               up from the boundaries layer, more where more people live
//               (the decision makers' label and picture: globe-scene.js)
//
// Each layer rises straight up the screen out of the one below. The layers
// under it fade back as it does (as in section 5).
//
// Like the boundary lines, the dots are worked out once for the globe facing
// the UK; after that they only move, scale and lean back with the map.
// ---------------------------------------------------------------------------

import { CONFIG as LAYERS } from '../map-layers/config.js';
import { cssVar, lerp, clamp01, easeInOut } from '../../core/utils.js';

// Section 5's layers shown here, bottom to top.
export const STACK = ['ground', 'boundaries', 'legal', 'people', 'voices'];
const layerOf = (id) => LAYERS.layers.find((l) => l.id === id);
const col = (v) => (v.startsWith('--') ? cssVar(v) : v);

// `dotMax`: the dots grow with the map, up to this radius (px). `count`: how
// many dots (default: section 5's). `build`: if given, the dots build up over
// time instead of all being there (see COUNTRIES in config.js).
export function createUkLayers({ shape, rotate, dotMax, dotsShift = 0.05, dotsShiftPhone = 0.03, count = LAYERS.people.count, build = null }) {
  const proj = d3.geoOrthographic().rotate(rotate).scale(1).translate([0, 0]);
  const { dots, spacing } = makeDots(shape, proj, count);
  // Still being mapped: the dots come in one by one, spreading out from a
  // few cities. Each dot's `order` says when it comes in (0 first);
  // `buildStart` is when the layer settled in place (it starts again after
  // the layer has gone).
  const B = build;
  let buildStart = null;
  if (B) {
    const seeds = B.seeds.map((p) => proj(p));
    const score = dots.map((d, j) => Math.min(...seeds.map(([sx, sy]) => Math.hypot(d.x - sx, d.y - sy)))
      * (1 - B.noise + 2 * B.noise * rand(j, 7.3)));
    const byScore = dots.map((_, j) => j).sort((p, q) => score[p] - score[q]);
    byScore.forEach((j, k) => { dots[j].order = k; });
  }
  const solo = document.createElement('canvas');   // the legal slab is drawn here first, then laid down see-through
  const sctx = solo.getContext('2d');

  // From how far each layer has risen (0–1, the ground always 1) and the gap
  // between layers (px): how high each sits above the map (px), how strong
  // each is (0–1), and how far its dark lines have turned grey (0–1). Also,
  // for Citizen Voices: `gather`, how far the decision makers' dots have
  // gone and their label has moved (0–1), and `after`, how far the squares,
  // the picture and the Citizen Voices label have come in once they have (0–1).
  function state(lifts, gap) {
    const heights = [0];
    for (let i = 1; i < STACK.length; i++) heights.push(heights[i - 1] + gap * (layerOf(STACK[i])?.rise ?? 1) * lifts[i]);
    const pi = STACK.indexOf('people');   // the layers under the decision makers fade back as it rises…
    const voicesUp = lifts[STACK.indexOf('voices')];
    // (a layer softens as the next one rises out of it; not under the legal
    // slab, which is see-through, nor under the decision makers, which have no map)
    const soft = STACK.map((id, i) => (STACK[i + 1] === 'boundaries' ? lifts[i + 1] : 0));
    const alpha = STACK.map((id, i) => (i === 0 ? 1 : clamp01(lifts[i] / LAYERS.fadeIn))
      * (1 - LAYERS.dimBelow * soft[i])
      // (…and the boundaries layer comes back up as Citizen Voices comes in)
      * (i < pi ? 1 - LAYERS.dimUnderPeople * lifts[pi] * (id === 'boundaries' ? 1 - voicesUp : 1) : 1)
      * (id === 'legal' ? LAYERS.colours.legal.opacity : 1));
    const V = LAYERS.voices;
    const gather = easeInOut(clamp01(voicesUp / V.gather));
    const after = clamp01((voicesUp - V.gather) / (1 - V.gather));
    return { lifts, heights, soft, alpha, gap, gather, after };
  }

  // The layers above the ground. `path()` traces the UK where the map is;
  // `rings` is the same outline as lists of screen points.
  // `phone`: phones (smaller squares, fewer of them); `now`: the time (ms),
  // for the squares.
  function draw(ctx, { st, path, rings, projection, tilt, bounds, dpr, width, height, phone, now }) {
    const C = LAYERS.colours;
    const faded = col(C.faded);
    const lift = (h) => ctx.setTransform(dpr, 0, 0, dpr, 0, -h * dpr);   // (straight up the screen)

    // Political & Civic Boundaries: a see-through sheet with a soft shadow,
    // the constituencies, the nation borders and the outline.
    const i1 = STACK.indexOf('boundaries');
    if (st.alpha[i1] > 0.001) {
      const a = st.alpha[i1];
      lift(st.heights[i1]);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.shadowColor = C.shadow;
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = col(C.sheet);
      ctx.beginPath(); path(); ctx.fill();
      ctx.restore();
      if (bounds?.ready) {
        bounds.draw(ctx, projection, tilt, path, {
          colour: col(C.seats), seatWidth: LAYERS.seatWidth, seatAlpha: a * LAYERS.seatAlpha, nationWidth: 0, nationAlpha: 0,
        });
        bounds.draw(ctx, projection, tilt, path, {
          colour: mix(col(C.borders), faded, st.soft[i1]), nationWidth: LAYERS.borderWidth, nationAlpha: a, seatWidth: 0, seatAlpha: 0,
        });
      }
      ctx.globalAlpha = a;
      ctx.strokeStyle = mix(col(C.outline), faded, st.soft[i1]);
      ctx.lineWidth = LAYERS.outlineWidth;
      ctx.beginPath(); path(); ctx.stroke();
    }

    // Legal & Knowledge: a light blue slab extruded from the layer below: its
    // bottom sits on that layer, its top on this one, so it grows taller as it
    // rises. No outlines. Each island's whole shape, sides and all, is one
    // outline: its coast, with the stretches facing down the screen moved down
    // to the bottom. Drawn solid, then laid down see-through.
    const i2 = STACK.indexOf('legal');
    if (st.alpha[i2] > 0.001) {
      const L = C.legal, h = st.heights[i2] - st.heights[i2 - 1];
      if (solo.width !== ctx.canvas.width || solo.height !== ctx.canvas.height) {
        solo.width = ctx.canvas.width; solo.height = ctx.canvas.height;
      }
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, solo.width, solo.height);
      sctx.setTransform(dpr, 0, 0, dpr, 0, -st.heights[i2] * dpr);
      if (h > 0.5) {
        sctx.beginPath();
        for (let p of rings) {
          // (no sides for the tiniest islands: they'd show as thin sticks)
          const xs = p.map(([x]) => x);
          if (Math.max(...xs) - Math.min(...xs) < L.minIsland) continue;
          if (turn(p) < 0) p = [...p].reverse();   // (all the same way round: then "facing down" is going left)
          for (let j = 0; j < p.length; j++) {
            const [x0, y0] = p[j], [x1, y1] = p[(j + 1) % p.length];
            const dy = x1 < x0 ? h : 0;
            if (j === 0) sctx.moveTo(x0, y0 + dy); else sctx.lineTo(x0, y0 + dy);
            sctx.lineTo(x1, y1 + dy);
          }
          sctx.closePath();
        }
        sctx.fillStyle = col(L.edge);
        sctx.fill();
      }
      sctx.beginPath();
      for (const p of rings) {
        p.forEach(([x, y], j) => (j ? sctx.lineTo(x, y) : sctx.moveTo(x, y)));
        sctx.closePath();
      }
      sctx.fillStyle = col(L.fill);
      sctx.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = st.alpha[i2];
      ctx.drawImage(solo, 0, 0);
    }

    // Representatives & Decision Makers: a dot per MP, lying on the layer,
    // each with a very thin line down to the layer below, fading out as it
    // goes down (in a few steps, each a little fainter). As Citizen Voices
    // comes in, they slide left and fade out.
    const i3 = STACK.indexOf('people');
    if (st.alpha[i3] * (1 - st.gather) > 0.001 && dots.length) {
      const Q = LAYERS.people, P = C.people, a = st.alpha[i3] * (1 - st.gather);
      const slide = width * (phone ? dotsShiftPhone : dotsShift) * st.gather;   // (right, towards their name)
      const s = projection.scale();
      const [tx, ty] = projection.translate();
      const r = Math.min(dotMax, Q.dotSize * spacing * s);   // dot radius before leaning back (px)
      const up = st.heights[i3], drop = up - st.heights[i3 - 1];
      // How many dots are in so far (see `build` above).
      let shown = Infinity;
      // It starts once the layer has settled in place, from no dots at all:
      // slowly at first (one, then a few), then faster, easing off at the end.
      if (B) {
        if (buildStart === null && st.lifts[i3] >= B.settled) buildStart = now;
        const t = buildStart === null ? 0 : clamp01((now - buildStart) / (B.time * 1000));
        shown = B.cap * dots.length * easeInOut(t);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pts = [], fading = [];   // dots fully in; dots still coming in
      for (const d of dots) {
        const w = B ? clamp01((shown - d.order) / B.fade) : 1;
        if (w <= 0) continue;
        const x = tx + d.x * s, y = ty + d.y * s;
        const [cx0, cy0] = tilt.point(x, y);
        const cx = cx0 + slide, cy = cy0 - up;
        if (cx < -r || cx > width + r || cy < -r - drop || cy > height + r) continue;
        // Leaning back squashes the dots; they keep some of their roundness.
        const rx = Math.abs(tilt.point(x + r, y)[0] - cx0);
        const ry = lerp(rx, Math.abs(cy0 - tilt.point(x, y - r)[1]), Q.dotFlat);
        (w < 1 ? fading : pts).push([cx, cy, rx, ry, w]);
      }
      if (drop > 1) {
        ctx.strokeStyle = col(P.line);
        ctx.lineWidth = Q.lineWidth;
        for (let k = 0; k < Q.lineSteps; k++) {
          ctx.globalAlpha = a * Q.lineAlpha * (1 - k / Q.lineSteps);
          const y0 = (drop * k) / Q.lineSteps, y1 = (drop * (k + 1)) / Q.lineSteps;
          ctx.beginPath();
          for (const [x, y] of pts) { ctx.moveTo(x, y + y0); ctx.lineTo(x, y + y1); }
          ctx.stroke();
          for (const [x, y, , , w] of fading) {
            ctx.globalAlpha = a * w * Q.lineAlpha * (1 - k / Q.lineSteps);
            ctx.beginPath(); ctx.moveTo(x, y + y0); ctx.lineTo(x, y + y1); ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = col(P.dot);
      ctx.beginPath();
      for (const [x, y, rx, ry] of pts) {
        ctx.moveTo(x + rx, y);
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      for (const [x, y, rx, ry, w] of fading) {
        ctx.globalAlpha = a * w;
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (st.alpha[i3] <= 0.001) {
      buildStart = null;   // the layer has gone: build again next time it comes in
    }

    // Citizen Voices: small pink squares rise from random spots on the
    // boundaries layer, more where more people live, fading as they go. Each
    // one loops on its own timer; where it starts changes every loop. Bigger
    // in the south (nearer), smaller in the north (further). Only once the
    // dots have gone.
    const i4 = STACK.indexOf('voices');
    if (st.alpha[i4] * st.after > 0.001 && dots.length) {
      const V = LAYERS.voices, a = st.alpha[i4] * st.after * V.alpha;
      const s = projection.scale();
      const [tx, ty] = projection.translate();
      const seats = bounds?.spots;
      const count = phone ? V.countPhone : V.count, size = phone ? V.sizePhone : V.size;
      const travel = st.gap * V.rise, t = now / 1000;
      const base = st.heights[STACK.indexOf('boundaries')];
      let top = Infinity, bottom = -Infinity;   // the map's north and south on screen (for the depth)
      for (const p of rings) for (const [, y] of p) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = col(C.voices);
      for (let q = 0; q < count; q++) {
        const tt = t / (V.periodMin + (V.periodMax - V.periodMin) * rand(q, 0.5)) + rand(q, 1.5);
        const loop = Math.floor(tt), u = tt - loop;
        // Most start in a random constituency (so more where more people
        // live), the rest anywhere on the land.
        let d, spread = spacing;
        if (seats && rand(q, loop + 0.4) < V.population) {
          const seat = seats[Math.floor(rand(q, loop) * seats.length)];
          d = seat.spots[Math.floor(rand(q, loop + 0.15) * seat.spots.length)];
          spread = Math.min(spacing, seat.size) / 2;
        } else d = dots[Math.floor(rand(q, loop) * dots.length)];
        const jx = (rand(q, loop + 0.25) - 0.5) * spread, jy = (rand(q, loop + 0.75) - 0.5) * spread;
        const [x, y] = tilt.point(tx + (d.x + jx) * s, ty + (d.y + jy) * s);
        const near = clamp01((y - top) / (bottom - top));
        const sz = size * (V.far + (V.near - V.far) * near);
        // (fadeIn false: starts at full strength and only fades out)
        const life = V.fadeIn ? Math.sin(Math.PI * u) : Math.cos((Math.PI / 2) * u);
        ctx.globalAlpha = a * life;
        ctx.fillRect(x - sz / 2, y - base - u * travel - sz / 2, sz, sz);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { state, draw };
}

// A steady random number from 0 to 1 for a pair of numbers (the same pair
// always gives the same number).
function rand(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Twice the area inside a ring of screen points (the sign says which way round it goes).
function turn(p) {
  let s = 0;
  for (let j = 0; j < p.length; j++) {
    const [x0, y0] = p[j], [x1, y1] = p[(j + 1) % p.length];
    s += x0 * y1 - x1 * y0;
  }
  return s;
}

// `a` turned part of the way (t, 0–1) to `b` (colours as #rrggbb).
export function mix(a, b, t) {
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

// A square grid of `count` dots inside the UK, on a globe of radius 1 facing
// the UK. Returns { dots: [{ x, y }], spacing }.
function makeDots(shape, proj, count) {
  const K = 1e5;   // the shape is tested at this scale (units are tiny)
  const outline = new Path2D();
  d3.geoPath(proj, {
    moveTo(x, y) { outline.moveTo(x * K, y * K); },
    lineTo(x, y) { outline.lineTo(x * K, y * K); },
    closePath() { outline.closePath(); },
    arc() {}, rect() {},
  })(shape);
  const [[x0, y0], [x1, y1]] = d3.geoPath(proj).bounds(shape);
  const test = document.createElement('canvas').getContext('2d');
  const grid = (d) => {
    const out = [];
    for (let y = y0 + d / 2; y < y1; y += d) {
      for (let x = x0 + d / 2; x < x1; x += d) {
        if (test.isPointInPath(outline, x * K, y * K)) out.push({ x, y });
      }
    }
    return out;
  };
  // The spacing that gives at least `count` dots, as few over as possible…
  let lo = (x1 - x0) / 400, hi = (x1 - x0) / 5;
  for (let n = 0; n < 30; n++) {
    const mid = (lo + hi) / 2;
    if (grid(mid).length >= count) lo = mid; else hi = mid;
  }
  let dots = grid(lo);
  // …then drop the extras, spread out, so there are exactly `count`.
  const extra = dots.length - count;
  if (extra > 0) {
    const step = dots.length / extra;
    const drop = new Set(Array.from({ length: extra }, (_, j) => Math.floor(j * step + step / 2)));
    dots = dots.filter((_, j) => !drop.has(j));
  }
  return { dots, spacing: lo };
}
