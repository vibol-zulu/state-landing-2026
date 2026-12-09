// ---------------------------------------------------------------------------
// Satellite picture of the UK, shown inside the UK outline from section 1.1
// (settings: `texture` in ./config.js).
//
// The picture (NASA Blue Marble) is a flat longitude/latitude grid, but the
// globe is curved. So once, after the page loads, the picture is redrawn the
// way the globe shows it when it faces the UK. That only has to happen once:
// from section 1.1 on the globe no longer turns, it only zooms, so after that
// the redrawn picture just moves and scales with the map.
//
// The redraw runs in the background (./uk-texture-worker.js), so scrolling
// stays smooth. Until it is ready, or if the browser can't do it, the map
// stays a line drawing.
// ---------------------------------------------------------------------------

export function createUkTexture({ src, bounds, rotate, shape, height, brightness = 1 }) {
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
      bounds, rotate, brightness,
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

  // Draw the picture, clipped to the UK outline, where `projection` puts it.
  // Only lines up once the globe has finished turning to face the UK.
  function draw(ctx, projection, tracePath, alpha) {
    if (!pic || alpha <= 0.001) return;
    const s = projection.scale();
    const [tx, ty] = projection.translate();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    tracePath();
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pic, tx + box.x * s, ty + box.y * s, (pic.width / box.k) * s, (pic.height / box.k) * s);
    ctx.restore();
  }

  return {
    draw,
    get ready() { return !!pic; },
  };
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
