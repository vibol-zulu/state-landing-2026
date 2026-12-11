// ---------------------------------------------------------------------------
// Satellite picture of the UK, shown inside the UK outline in section 2
// (settings: `texture` in ./config.js).
//
// It matches the globe's look (`earth` in ./config.js; globe-scene.js picks
// the picture and `look`): NASA Blue Marble, or a close-up of the atlas or
// relief picture, or dots drawn here (dotsPicture, below).
//
// The picture (NASA Blue Marble) is a flat longitude/latitude grid, but the
// globe is curved. So once, after the page loads, the picture is redrawn the
// way the globe shows it when it faces the UK. That only has to happen once:
// in section 2 the globe no longer turns, it only zooms, so after that
// the redrawn picture just moves and scales with the map.
//
// The redraw runs in the background (./uk-texture-worker.js), so scrolling
// stays smooth. Until it is ready, or if the browser can't do it, the map
// stays a line drawing.
// ---------------------------------------------------------------------------

const STRIP = 3;   // height of each strip when the map is tilted (screen px)

export function createUkTexture({ src, bounds, rotate, shape, height, brightness = 1, look = {} }) {
  let pic = null;       // the redrawn picture, once ready
  let box = null;       // where it sits on a globe of radius 1: { x, y, k } (k = picture px per unit)

  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    // The UK's box on a globe of radius 1 facing the UK, with a little room around it.
    const proj = d3.geoOrthographic().rotate(rotate).scale(1).translate([0, 0]);
    const [[x0, y0], [x1, y1]] = d3.geoPath(proj).bounds(shape);
    const pad = (y1 - y0) * 0.02;
    const k = height / (y1 - y0 + pad * 2);
    const job = {
      src: new URL(src, document.baseURI).href,
      bounds, rotate, brightness, look,
      x: x0 - pad, y: y0 - pad, k,
      w: Math.ceil((x1 - x0 + pad * 2) * k),
      h: Math.ceil(height),
    };
    const worker = new Worker(new URL('./uk-texture-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.bitmap) { pic = data.bitmap; box = { x: job.x, y: job.y, k }; }
      worker.terminate();
    };
    worker.onerror = () => worker.terminate();   // no picture: the map stays a line drawing
    worker.postMessage(job);
  }

  // Draw the picture, clipped to the UK outline, where `projection` puts it,
  // leaned back by `tilt` (see tilt.js). Only lines up once the globe has
  // finished turning to face the UK. `screenH` is the screen height (px).
  let flat = null;   // the tilted strips are drawn here first (see below)
  function draw(ctx, projection, tilt, tracePath, alpha, screenH) {
    if (!pic || alpha <= 0.001) return;
    const s = projection.scale();
    const [tx, ty] = projection.translate();
    const x = tx + box.x * s, y = ty + box.y * s;                      // where it goes, untilted
    const w = (pic.width / box.k) * s, h = (pic.height / box.k) * s;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    tracePath();
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    if (!tilt.on) {
      ctx.drawImage(pic, x, y, w, h);
    } else {
      // Tilted: level strips a few px tall, top to bottom of the screen. Each
      // one shows the rows of the picture that land there, shrunk to fit.
      // They overlap a little (no hairline gaps), so they're drawn solid on a
      // canvas of their own first, then laid down see-through in one go
      // (drawn see-through one by one, each overlap would show as a dark line).
      const C = ctx.canvas;
      if (!flat || flat.width !== C.width || flat.height !== C.height) {
        flat = flat ?? document.createElement('canvas');
        flat.width = C.width; flat.height = C.height;
      }
      const f = flat.getContext('2d');
      f.setTransform(1, 0, 0, 1, 0, 0);
      f.clearRect(0, 0, flat.width, flat.height);
      f.setTransform(ctx.getTransform());
      f.imageSmoothingQuality = 'high';
      const toSrc = pic.height / h;
      const top = Math.max(0, Math.floor(tilt.rowY(y)));
      const bottom = Math.min(screenH, Math.ceil(tilt.rowY(y + h)));
      for (let Y = top; Y < bottom; Y += STRIP) {
        const y1 = tilt.canvasY(Y), y2 = tilt.canvasY(Y + STRIP);
        if (!isFinite(y1)) continue;
        const sy1 = Math.max(0, (y1 - y) * toSrc), sy2 = Math.min(pic.height, (y2 - y) * toSrc);
        if (sy2 <= sy1) continue;
        const k = tilt.scaleAt((y1 + y2) / 2);
        const [sx] = tilt.point(x, (y1 + y2) / 2);
        f.drawImage(pic, 0, sy1, pic.width, sy2 - sy1, sx, Y, w * k, STRIP + 0.5);   // + 0.5: no hairline gaps
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);   // (the clip stays where it was set)
      ctx.drawImage(flat, 0, 0);
    }
    ctx.restore();
  }

  return {
    draw,
    get ready() { return !!pic; },
  };
}

// A picture of the land in `bounds` as an even grid of dots (the globe's
// dots look), `gap` degrees apart, on the page colour. Returns a link to it.
export async function dotsPicture({ land, bounds: [west, south, east, north], gap, size, colour, alpha, background, pxPerDeg = 200 }) {
  const w = Math.round((east - west) * pxPerDeg), h = Math.round((north - south) * pxPerDeg);
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
  // (the land, to test each dot against)
  const proj = d3.geoEquirectangular().scale(pxPerDeg * 180 / Math.PI).translate([0, 0]);
  const off = proj([west, north]);
  proj.translate([-off[0], -off[1]]);
  g.fillStyle = '#000';
  g.beginPath(); d3.geoPath(proj, g)(land); g.fill();
  const mask = g.getImageData(0, 0, w, h).data;
  g.fillStyle = background; g.fillRect(0, 0, w, h);
  g.globalAlpha = alpha; g.fillStyle = colour;
  g.beginPath();
  for (let lat = north - gap / 2; lat > south; lat -= gap) {
    const step = gap / Math.cos(lat * Math.PI / 180);   // (even on the ground, not on the grid)
    const r = (size * gap * pxPerDeg) / 2;
    for (let lon = west + step / 2; lon < east; lon += step) {
      const x = Math.round((lon - west) * pxPerDeg), y = Math.round((north - lat) * pxPerDeg);
      if (mask[(y * w + x) * 4 + 3] < 128) continue;
      g.moveTo(x + r * Math.cos(lat * Math.PI / 180), y);
      g.ellipse(x, y, r * Math.cos(lat * Math.PI / 180), r, 0, 0, Math.PI * 2);
    }
  }
  g.fill();
  return URL.createObjectURL(await c.convertToBlob({ type: 'image/png' }));
}

// Where on Earth a point of the globe is: the reverse of what
// d3.geoOrthographic().rotate([lon, lat]).scale(1).translate([0, 0]) does.
// Takes x, y on that globe (radius 1, y down); returns [longitude, latitude]
// in degrees, or null if the point is off the globe.
export function globeToLonLat(x, y, [rotLon, rotLat]) {
  const r = x * x + y * y;
  if (r > 1) return null;
  const rad = Math.PI / 180;
  // Unproject (orthographic), on the turned globe.
  const l1 = Math.atan2(x, Math.sqrt(1 - r));
  const p1 = Math.asin(-y);
  // Turn it back.
  const cp = Math.cos(p1);
  const X = Math.cos(l1) * cp, Y = Math.sin(l1) * cp, Z = Math.sin(p1);
  const cd = Math.cos(rotLat * rad), sd = Math.sin(rotLat * rad);
  let lon = Math.atan2(Y, X * cd + Z * sd) / rad - rotLon;
  const lat = Math.asin(Math.max(-1, Math.min(1, Z * cd - X * sd))) / rad;
  lon = ((lon + 540) % 360) - 180;
  return [lon, lat];
}
