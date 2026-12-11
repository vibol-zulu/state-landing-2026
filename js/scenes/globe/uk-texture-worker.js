// ---------------------------------------------------------------------------
// Background worker for ./uk-texture.js: loads the flat satellite picture and
// redraws it the way the globe shows it when facing the UK. Runs off the main
// thread so the page keeps scrolling smoothly. Sends back the finished picture.
// ---------------------------------------------------------------------------

import { globeToLonLat } from './uk-texture.js';

self.onmessage = async ({ data: job }) => {
  try {
    const { src, bounds: [west, south, east, north], rotate, brightness, look = {}, x, y, k, w, h } = job;

    // Read the flat picture's pixels.
    const blob = await (await fetch(src)).blob();
    const img = await createImageBitmap(blob);
    const sw = img.width, sh = img.height;
    const read = new OffscreenCanvas(sw, sh).getContext('2d', { willReadFrequently: true });
    read.drawImage(img, 0, 0);
    const from = read.getImageData(0, 0, sw, sh).data;
    if (look.fillSea) fillSea(from, sw, sh);
    const tone = toner(look);

    // For each pixel of the new picture: where on Earth is it, and what colour
    // is the flat picture there (blended from the 4 nearest pixels)?
    const pic = new ImageData(w, h);
    const to = pic.data;
    const sx = (sw - 1) / (east - west), sy = (sh - 1) / (north - south);
    for (let row = 0; row < h; row++) {
      const gy = y + (row + 0.5) / k;
      for (let col = 0; col < w; col++) {
        const p = globeToLonLat(x + (col + 0.5) / k, gy, rotate);
        if (!p) continue;
        const fx = (p[0] - west) * sx, fy = (north - p[1]) * sy;
        if (fx < 0 || fy < 0 || fx >= sw - 1 || fy >= sh - 1) continue;
        const ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy;
        const i = (iy * sw + ix) * 4, j = i + sw * 4;
        const o = (row * w + col) * 4;
        for (let c = 0; c < 3; c++) {
          const top = from[i + c] + (from[i + 4 + c] - from[i + c]) * ax;
          const bot = from[j + c] + (from[j + 4 + c] - from[j + c]) * ax;
          to[o + c] = (top + (bot - top) * ay) * brightness;
        }
        tone(to, o);
        to[o + 3] = 255;
      }
    }

    const out = new OffscreenCanvas(w, h);
    out.getContext('2d').putImageData(pic, 0, 0);
    const bitmap = out.transferToImageBitmap();
    self.postMessage({ bitmap }, [bitmap]);
  } catch {
    self.postMessage({});   // no picture: the map stays a line drawing
  }
};

// The globe's colour changes (earth-texture.js), on one pixel at `o`:
//   lift: brightens the dark and middle tones; wash: softens towards white;
//   shade: a grey shaded relief turned into `colour` with the mountains in it.
//   overlay: the same light and shade as the globe's mix look, over `colour`.
function toner({ lift = 1, wash = 0, shade = null, overlay = null }) {
  return (px, o) => {
    if (overlay) {
      const l = (0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]) / 255;
      const v = l > 0.93 ? 0.5 : Math.min(1, Math.max(0, 0.5 + (l / overlay.flat - 1) * overlay.strength));
      for (let c = 0; c < 3; c++) px[o + c] = softLight(overlay.colour[c], v) * 255;
      return;
    }
    if (shade) {
      const g = 1 + (px[o] / 255 / shade.flat - 1) * shade.strength;
      for (let c = 0; c < 3; c++) px[o + c] = shade.colour[c] * 255 * g;
      return;
    }
    for (let c = 0; c < 3; c++) {
      let v = px[o + c] / 255;
      if (lift !== 1) v = Math.pow(v, 1 / lift);
      px[o + c] = Math.min(255, (v + (1 - v) * wash) * 255);
    }
  };
}

// The soft-light blend (as the canvas does it): `s` over `b`, both 0–1.
function softLight(b, s) {
  if (s <= 0.5) return b - (1 - 2 * s) * b * (1 - b);
  const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
  return b + (2 * s - 1) * (d - b);
}

// The atlas picture's sea is white, and its coast is coarser than the
// outline the picture is clipped to: spread the land's colours out over
// the sea, so no white shows along the coast.
function fillSea(px, w, h) {
  const sea = (i) => px[i] > 235 && px[i + 1] > 235 && px[i + 2] > 235;
  for (let pass = 0; pass < 12; pass++) {
    const next = px.slice();
    let left = 0;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const i = (yy * w + xx) * 4;
      if (!sea(i)) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = xx + dx, Y = yy + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = (Y * w + X) * 4;
        if (sea(j)) continue;
        r += px[j]; g += px[j + 1]; b += px[j + 2]; n++;
      }
      if (n) { next[i] = r / n; next[i + 1] = g / n; next[i + 2] = b / n; } else left++;
    }
    px.set(next);
    if (!left) break;
  }
}
