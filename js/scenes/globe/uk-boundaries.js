// ---------------------------------------------------------------------------
// Political boundaries inside the UK, drawn as fine light lines over the
// satellite picture from section 1.1 (settings: `boundaries` in ./config.js).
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

export function createUkBoundaries({ src, rotate }) {
  let nations = null;   // Path2D on a globe of radius 1 facing the UK
  let seats = null;

  fetch(src)
    .then((r) => r.json())
    .then((topo) => {
      const obj = topo.objects.pcon;
      const nation = (g) => g.id[0];
      const proj = d3.geoOrthographic().rotate(rotate).scale(1).translate([0, 0]);
      const toPath = (mesh) => {
        const p = new Path2D();
        d3.geoPath(proj, p)(mesh);
        return p;
      };
      // Only lines shared by two seats: the coast is already drawn as the UK outline.
      nations = toPath(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) !== nation(b)));
      seats = toPath(topojson.mesh(topo, obj, (a, b) => a !== b && nation(a) === nation(b)));
    })
    .catch(() => {});   // no file: no boundary lines

  // Draw the lines, clipped to the UK outline, where `projection` puts them.
  // Only lines up once the globe has finished turning to face the UK.
  // Widths are in screen px; alphas 0–1.
  function draw(ctx, projection, tracePath, { colour, nationWidth, nationAlpha, seatWidth, seatAlpha }) {
    if (!nations || (nationAlpha <= 0.001 && seatAlpha <= 0.001)) return;
    const s = projection.scale();
    const [tx, ty] = projection.translate();
    ctx.save();
    ctx.beginPath();
    tracePath();
    ctx.clip();
    ctx.transform(s, 0, 0, s, tx, ty);   // globe of radius 1 → screen
    ctx.strokeStyle = colour;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (seatAlpha > 0.001) {
      ctx.globalAlpha = seatAlpha;
      ctx.lineWidth = seatWidth / s;
      ctx.stroke(seats);
    }
    if (nationAlpha > 0.001) {
      ctx.globalAlpha = nationAlpha;
      ctx.lineWidth = nationWidth / s;
      ctx.stroke(nations);
    }
    ctx.restore();
  }

  return {
    draw,
    get ready() { return !!nations; },
  };
}
