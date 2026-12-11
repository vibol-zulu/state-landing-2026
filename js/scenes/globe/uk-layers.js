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
//   legal:      a light blue see-through slice, with an outline if
//               `legalOutline` is given (or, with no `legalSlice`, a slab
//               extruded from the sheet below, as in section 5)
//   people:     a dot per MP in the shape of the UK, each with a faint line
//               down to the layer below
//   voices:     Citizen Voices (no height of its own): the decision makers'
//               dots fade out and the satellite map comes back, with the
//               boundary lines on it (light, no sheet or outline), then small
//               pink squares bubble up from it, more where more people live
//
// One layer at a time: each rises straight up the screen out of the base,
// holds, then sinks back down onto it and becomes the base the next one
// rises from (the old base fades out as it lands). The base dims a little
// while a layer is up over it.
//
// With `slice`, the layers build up into a stack of thin slices as they
// land: each lands a little above the last (`slice.gap` px), and the ones
// underneath stay as thin edges (`slice.thick` px, `slice.colour`). The
// decision makers' dots turn into a slice as they land, and the Citizen
// Voices map sits on top of the stack.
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
export function createUkLayers({ shape, rotate, dotMax, count = LAYERS.people.count, build = null, legalSlice = null, legalOutline = null, landFade = 0.5, baseDim = 0.3, mapLines = null, lastMap = 1, squareStart = 1, squareEnd = 1, squareMore = 1, slice = null, squareDepth = null }) {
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

  // From how far each layer has risen and sunk back (0–1 each; the ground
  // always risen, never sunk), the gap between layers (px) and how high each
  // must rise at least (px, e.g. to clear the names beside it): how high each
  // sits above the base (px), the highest any has risen so far (`peak`, px),
  // how strong each is (0–1), and how far its dark lines have turned grey
  // (0–1; `sheet` and `outline`: the boundaries layer's sheet and outline,
  // which don't come back with its lines). `swap`: how far the dots have
  // gone and the satellite map and boundary lines come back, for Citizen
  // Voices (0–1); `after`: how far the Citizen Voices squares are in (0–1).
  // `sliceGap`: how far apart the landed layers sit in the stack (px; 0: all
  // land on the base). Also returns where each rests (`rest`, px), how
  // strong each one's thin edge is (`bands`, 0–1), the top of the stack
  // (`top`, px) and how high the map sits (`groundH`, px: on top of the
  // stack for Citizen Voices).
  function state({ rise, sink, swap = 0, after = 0, minUp = [] }, gap, sliceGap = 0) {
    const ip = STACK.indexOf('people');
    const rest = STACK.map((id, i) => (slice ? sliceGap * Math.min(i, ip) : 0));
    const up = STACK.map((id, i) => (i === 0 ? 0 : Math.max(gap * (layerOf(id)?.rise ?? 1), minUp[i] ?? 0)));
    const heights = STACK.map((id, i) => rest[i] + up[i] * rise[i] * (1 - sink[i]));
    const peak = Math.max(...STACK.map((id, i) => rest[i] + up[i] * rise[i]));
    // (how far each has landed, over the end of its sink)
    const landed = STACK.map((id, i) => (i === 0 ? 1 : easeInOut(clamp01((sink[i] - landFade) / (1 - landFade)))));
    // How far each layer has been covered: the next one landing on it, over
    // the end of that one's sink (0–1). Not by Citizen Voices (no layer).
    const next = (i) => (i + 1 < STACK.length && STACK[i + 1] !== 'voices' ? i + 1 : -1);
    const covered = STACK.map((id, i) => (next(i) < 0 ? 0 : easeInOut(clamp01((sink[next(i)] - landFade) / (1 - landFade)))));
    // (each base dims a little while the next layer is up over it)
    const under = STACK.map((id, i) => (next(i) < 0 ? 0 : rise[next(i)]));
    const soft = STACK.map((id, i) => (i === 0 ? under[0] * (1 - swap) : 0));
    const ib = STACK.indexOf('boundaries');
    const alpha = STACK.map((id, i) => {
      if (id === 'voices') return 1;
      let a = (i === 0 ? 1 : clamp01(rise[i] / LAYERS.fadeIn)) * (1 - baseDim * under[i]) * (1 - covered[i]);
      if (id === 'people') a *= (1 - swap) * (slice ? 1 - landed[i] : 1);   // (with slices: a red slice once landed)
      if (i === 0) a = Math.max(a, swap * lastMap);   // (the satellite map: back for Citizen Voices, `lastMap` strong)
      return a * (id === 'legal' ? LAYERS.colours.legal.opacity : 1);
    });
    const sheet = alpha[ib], outline = alpha[ib];
    alpha[ib] = Math.max(alpha[ib], swap);   // (its lines: back on the map for Citizen Voices)
    // The thin edges: the ground's always; the boundaries' and legal ones'
    // with their layer; the decision makers' once landed (the red slice).
    const bands = STACK.map((id, i) => (!slice || id === 'voices' ? 0
      : i === 0 ? 1 : id === 'people' ? landed[i] : clamp01(rise[i] / LAYERS.fadeIn)));
    const top = rest[ip], groundH = slice && swap > 0 ? top : 0;
    return { lifts: rise, sink, heights, peak, soft, alpha, sheet, outline, gap, swap, after, rest, bands, top, groundH };
  }

  // The thin edges of the stack (see `slice`), bottom to top: those resting
  // above `above` px and up to `upTo` px (globe-scene.js draws the ones under
  // the map first, then the map, then the rest). `groundIn`: how far the
  // map is in (0–1). Each is the UK's outline moved down `slice.thick` px,
  // less the UK itself: the side of a thin slice.
  function drawBands(ctx, st, { rings, dpr, groundIn = 1, above = -Infinity, upTo = Infinity }) {
    if (!slice || !rings) return;
    STACK.forEach((id, i) => {
      const a = st.bands[i] * (i === 0 ? groundIn : 1), h = st.heights[i];
      if (a <= 0.001 || h <= above || h > upTo) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, -h * dpr);
      ctx.beginPath();
      ctx.rect(-1e4, -1e4, 3e4, 3e4);
      trace(ctx, rings);
      ctx.clip('evenodd');   // (outside the UK)
      ctx.setTransform(dpr, 0, 0, dpr, 0, (slice.thick - h) * dpr);
      ctx.beginPath();
      trace(ctx, rings);
      ctx.globalAlpha = a;
      ctx.fillStyle = col(slice.colours?.[id] ?? slice.colour);
      ctx.fill();
      ctx.restore();
    });
  }

  // The layers above the ground. `path()` traces the UK where the map is;
  // `rings` is the same outline as lists of screen points.
  // `phone`: phones (smaller squares, fewer of them); `now`: the time (ms),
  // for the squares.
  function draw(ctx, { st, path, rings, projection, tilt, bounds, dpr, width, height, phone, now, groundIn = 1 }) {
    const C = LAYERS.colours;
    drawBands(ctx, st, { rings, dpr, groundIn, above: st.groundH + 0.5 });   // (those above the map)
    const faded = col(C.faded);
    const lift = (h) => ctx.setTransform(dpr, 0, 0, dpr, 0, -h * dpr);   // (straight up the screen)

    // Political & Civic Boundaries: a see-through sheet with a soft shadow,
    // the constituencies, the nation borders and the outline (for Citizen
    // Voices: the constituencies and nation borders only, light, on the map).
    const i1 = STACK.indexOf('boundaries');
    if (st.alpha[i1] > 0.001) {
      const a = st.alpha[i1];
      lift(st.heights[i1]);
      ctx.save();
      ctx.globalAlpha = st.sheet ?? a;
      ctx.shadowColor = C.shadow;
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = col(C.sheet);
      ctx.beginPath(); path(); ctx.fill();
      ctx.restore();
      // (on the satellite map, for Citizen Voices: light lines, `mapLines`)
      const onMap = mapLines ? st.swap : 0, light = mapLines ? col(mapLines.colour) : null;
      const tone = (c) => mix(c, light, onMap);
      // (the lines go on the map: on top of the stack for Citizen Voices)
      if (st.groundH > 0) lift(st.groundH);
      if (bounds?.ready) {
        bounds.draw(ctx, projection, tilt, path, {
          colour: tone(col(C.seats)), seatWidth: LAYERS.seatWidth,
          seatAlpha: a * lerp(LAYERS.seatAlpha, mapLines?.seatAlpha ?? LAYERS.seatAlpha, onMap), nationWidth: 0, nationAlpha: 0,
        });
        bounds.draw(ctx, projection, tilt, path, {
          colour: tone(mix(col(C.borders), faded, st.soft[i1])), nationWidth: LAYERS.borderWidth, nationAlpha: a, seatWidth: 0, seatAlpha: 0,
        });
      }
      ctx.globalAlpha = st.outline ?? a;
      ctx.strokeStyle = mix(col(C.outline), faded, st.soft[i1]);
      ctx.lineWidth = LAYERS.outlineWidth;
      ctx.beginPath(); path(); ctx.stroke();
    }

    // Legal & Knowledge: a thin light blue slice, `legalSlice` px thick (or,
    // without it, a slab extruded from the layer below: its bottom sits on
    // that layer, its top on this one, so it grows taller as it rises).
    // An outline only with `legalOutline`. Each island's whole shape, sides and all, is one outline:
    // its coast, with the stretches facing down the screen moved down by the
    // thickness. Drawn solid, then laid down see-through.
    const i2 = STACK.indexOf('legal');
    if (st.alpha[i2] > 0.001) {
      const L = C.legal, h = legalSlice ?? st.heights[i2];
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
      if (legalOutline) {
        sctx.strokeStyle = col(legalOutline);
        sctx.lineWidth = LAYERS.outlineWidth;
        sctx.lineJoin = 'round';
        sctx.stroke();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = st.alpha[i2];
      ctx.drawImage(solo, 0, 0);
    }

    // Representatives & Decision Makers: a dot per MP, lying on the layer,
    // each with a very thin line down to the base, fading out as it goes
    // down (in a few steps, each a little fainter). As Citizen Voices comes
    // in, they fade out.
    const i3 = STACK.indexOf('people');
    if (st.alpha[i3] > 0.001 && dots.length) {
      const Q = LAYERS.people, P = C.people, a = st.alpha[i3];
      const s = projection.scale();
      const [tx, ty] = projection.translate();
      const r = Math.min(dotMax, Q.dotSize * spacing * s);   // dot radius before leaning back (px)
      const up = st.heights[i3], drop = up;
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
        const cx = cx0, cy = cy0 - up;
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
    // dots have gone and the satellite map is back.
    const i4 = STACK.indexOf('voices');
    if (st.alpha[i4] * st.after > 0.001 && dots.length) {
      const V = LAYERS.voices, a = st.alpha[i4] * st.after * V.alpha;
      const s = projection.scale();
      const [tx, ty] = projection.translate();
      const seats = bounds?.spots;
      const count = Math.round((phone ? V.countPhone : V.count) * squareMore), size = phone ? V.sizePhone : V.size;
      const travel = st.gap * V.rise, t = now / 1000;
      const base = slice ? st.top : st.heights[STACK.indexOf('boundaries')];
      let top = Infinity, bottom = -Infinity;   // the map's north and south on screen (for the depth)
      for (const p of rings) for (const [, y] of p) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pink = col(C.voices), pale = squareDepth ? col(squareDepth.paleTo) : pink;
      ctx.fillStyle = pink;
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
        // (each grows from `squareStart` to `squareEnd` times its size as it
        // rises, fading out)
        const sz = size * (V.far + (V.near - V.far) * near) * lerp(squareStart, squareEnd, u);
        // (fadeIn false: starts at full strength and only fades out)
        const life = V.fadeIn ? Math.sin(Math.PI * u) : Math.cos((Math.PI / 2) * u);
        // (depth: further north, fainter and paler; `squareDepth`)
        let depth = 1;
        if (squareDepth) {
          depth = lerp(squareDepth.alpha, 1, near);
          ctx.fillStyle = mix(pink, pale, squareDepth.pale * (1 - near));
        }
        ctx.globalAlpha = Math.min(1, a * life * depth * (squareDepth?.strength ?? 1));
        ctx.fillRect(x - sz / 2, y - base - u * travel - sz / 2, sz, sz);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { state, draw, drawBands };
}

// Trace screen rings (lists of [x, y]) as closed shapes.
function trace(c, rings) {
  for (const p of rings) {
    p.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  }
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
