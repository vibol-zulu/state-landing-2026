// ---------------------------------------------------------------------------
// Political boundaries inside the UK, drawn as fine light lines over the
// satellite picture in section 2 (settings: `boundaries` in ./config.js).
//
//   nations:        the borders between England, Scotland and Wales
//                   (Northern Ireland's border is the UK outline itself)
//   constituencies: the 650 Westminster seats, one per MP
//
// Both come from one file of constituency shapes (ONS, July 2024): the first
// letter of each seat's code says which nation it is in (E, S, W or N), so a
// line between seats in different nations is a nation border.
//
// Like the satellite picture, the lines are worked out once for the globe
// facing the UK; after that they only move and scale with the map.
// ---------------------------------------------------------------------------

// `spots`: how many random spots to keep in each constituency (for the
// Citizen Voices squares, uk-layers.js); none on islands wholly west of `westEdge`.
export function createUkBoundaries({ src, rotate, spots: perSeat = 6, westEdge = -Infinity }) {
  let nations = null;   // lines on a globe of radius 1 facing the UK: arrays of x, y, x, y…
  let seats = null;
  let spots = null;     // per constituency: { spots: [{ x, y }], size } on the same globe

  fetch(src)
    .then((r) => r.json())
    .then((topo) => {
      const obj = topo.objects.pcon;
      const nation = (g) => g.id[0];
      const proj = d3.geoOrthographic().rotate(rotate).scale(1).translate([0, 0]);
      // Record the projected lines as plain number lists, so each frame can
      // move, scale and tilt them quickly (see draw).
      const toLines = (mesh) => {
        const lines = [];
        let line = null;
        d3.geoPath(proj, {
          moveTo(x, y) { line = [x, y]; lines.push(line); },
          lineTo(x, y) { line.push(x, y); },
          closePath() { line.push(line[0], line[1]); },
          arc() {}, rect() {},
        })(mesh);
        return lines.map((l) => Float32Array.from(l));
      };
      // Only lines shared by two seats: the coast is already drawn as the UK outline.
      nations = toLines(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) !== nation(b)));
      seats = toLines(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) === nation(b)));
      // A few random spots in each constituency, and its size. Each has about
      // as many people as any other, so one picked at random follows where
      // people live.
      const path = d3.geoPath(proj), K = 1e5;   // (tested at this scale: units are tiny)
      const test = document.createElement('canvas').getContext('2d');
      spots = topojson.feature(topo, obj).features.map((f, s) => {
        const [[x0, y0], [x1, y1]] = path.bounds(f);
        const shape = new Path2D();
        d3.geoPath(proj, {
          moveTo(x, y) { shape.moveTo(x * K, y * K); }, lineTo(x, y) { shape.lineTo(x * K, y * K); },
          closePath() { shape.closePath(); }, arc() {}, rect() {},
        })(f);
        const out = [];
        for (let k = 0; k < 80 && out.length < perSeat; k++) {
          const x = x0 + (x1 - x0) * rand(s, k + 0.1), y = y0 + (y1 - y0) * rand(s, k + 0.6);
          if (!test.isPointInPath(shape, x * K, y * K) || proj.invert([x, y])[0] <= westEdge) continue;
          out.push({ x, y });
        }
        if (!out.length) { const [x, y] = path.centroid(f); out.push({ x, y }); }
        return { spots: out, size: Math.sqrt(path.area(f)) };
      });
    })
    .catch(() => {});   // no file: no boundary lines

  // Draw the lines, clipped to the UK outline, where `projection` puts them,
  // leaned back by `tilt` (see tilt.js). Only lines up once the globe has
  // finished turning to face the UK. Widths are in screen px; alphas 0–1.
  function draw(ctx, projection, tilt, tracePath, { colour, nationWidth, nationAlpha, seatWidth, seatAlpha }) {
    if (!nations || (nationAlpha <= 0.001 && seatAlpha <= 0.001)) return;
    const s = projection.scale();
    const [tx, ty] = projection.translate();
    const trace = (lines) => {
      ctx.beginPath();
      for (const l of lines) {
        let p = tilt.point(tx + l[0] * s, ty + l[1] * s);
        ctx.moveTo(p[0], p[1]);
        for (let i = 2; i < l.length; i += 2) {
          p = tilt.point(tx + l[i] * s, ty + l[i + 1] * s);
          ctx.lineTo(p[0], p[1]);
        }
      }
    };
    ctx.save();
    ctx.beginPath();
    tracePath();
    ctx.clip();
    ctx.strokeStyle = colour;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (seatAlpha > 0.001) {
      ctx.globalAlpha = seatAlpha;
      ctx.lineWidth = seatWidth;
      trace(seats);
      ctx.stroke();
    }
    if (nationAlpha > 0.001) {
      ctx.globalAlpha = nationAlpha;
      ctx.lineWidth = nationWidth;
      trace(nations);
      ctx.stroke();
    }
    ctx.restore();
  }

  return {
    draw,
    get ready() { return !!nations; },
    get spots() { return spots; },
  };
}

// A steady random number from 0 to 1 for a pair of numbers.
function rand(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
