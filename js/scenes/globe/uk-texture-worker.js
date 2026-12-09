// ---------------------------------------------------------------------------
// Background worker for ./uk-texture.js: loads the flat satellite picture and
// redraws it the way the globe shows it when facing the UK. Runs off the main
// thread so the page keeps scrolling smoothly. Sends back the finished picture.
// ---------------------------------------------------------------------------

import { globeToLonLat } from './uk-texture.js';

self.onmessage = async ({ data: job }) => {
  try {
    const { src, bounds: [west, south, east, north], rotate, brightness, x, y, k, w, h } = job;

    // Read the flat picture's pixels.
    const blob = await (await fetch(src)).blob();
    const img = await createImageBitmap(blob);
    const sw = img.width, sh = img.height;
    const read = new OffscreenCanvas(sw, sh).getContext('2d', { willReadFrequently: true });
    read.drawImage(img, 0, 0);
    const from = read.getImageData(0, 0, sw, sh).data;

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
