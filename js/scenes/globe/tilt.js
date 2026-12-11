// ---------------------------------------------------------------------------
// Tilt: leans the flat map back, as if seen from further south, so the north
// runs off into the distance (section 2; settings: `ukTilt` in ./config.js).
//
// It is a perspective view of the canvas plane, tipped back about the bottom
// edge of the screen: the bottom row stays as it is, rows further up get
// smaller and closer together. Straight lines stay straight, and every row
// stays level, so:
//   - outlines and lines are tilted point by point (`stream`, `point`)
//   - the satellite picture is drawn in thin level strips, each one scaled
//     to its row (`rowY`, `canvasY`, `scaleAt`: see uk-texture.js)
//
// Positions are canvas px (y down). With no tilt everything passes through.
// ---------------------------------------------------------------------------

export function createTilt() {
  let sin = 0, cos = 1;     // of the tilt angle
  let dist = 1;             // viewing distance (px)
  let x0 = 0, y0 = 0;       // the point it leans back about: bottom middle of the screen

  // How much smaller things are `u` px up from the bottom edge.
  const shrink = (u) => dist / Math.max(dist * 0.05, dist + u * sin);

  const tilt = {
    set(angle, distance, originX, originY) {
      sin = Math.sin(angle);
      cos = Math.cos(angle);
      dist = distance;
      x0 = originX;
      y0 = originY;
    },
    get on() { return sin > 1e-4; },
    // The settings as they are now (for the earth texture, earth-texture.js).
    get state() { return { sin, cos, dist, x0, y0 }; },

    point(x, y) {
      if (sin <= 1e-4) return [x, y];
      const u = y0 - y;
      const k = shrink(u);
      return [x0 + (x - x0) * k, y0 - u * cos * k];
    },
    // A canvas row: where it lands on screen, and how much it shrinks there.
    rowY(y) { const u = y0 - y; return y0 - u * cos * shrink(u); },
    scaleAt(y) { return shrink(y0 - y); },
    // The reverse of rowY: which canvas row lands at screen row Y
    // (Infinity above the horizon, where no row lands).
    canvasY(Y) {
      const d = y0 - Y;
      const den = dist * cos - d * sin;
      return den > 0 ? y0 - (d * dist) / den : -Infinity;
    },
    // How far it must lean back for a point `u` px up from the bottom edge to
    // land no more than `h` px up from it (radians; 0 if it is already low enough).
    angleToFit(u, h) {
      if (u <= h) return 0;
      return Math.acos(Math.min(1, (h * dist) / (u * Math.hypot(dist, h)))) - Math.atan2(h, dist);
    },

    // d3 stream: tilts every point that passes through it.
    stream(out) {
      return {
        point(x, y) { const p = tilt.point(x, y); out.point(p[0], p[1]); },
        lineStart() { out.lineStart(); },
        lineEnd() { out.lineEnd(); },
        polygonStart() { out.polygonStart(); },
        polygonEnd() { out.polygonEnd(); },
        sphere() { out.sphere?.(); },
      };
    },
  };
  return tilt;
}
