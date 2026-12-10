// ---------------------------------------------------------------------------
// Map data for the globe: loading, detail levels and culling.
//
// The 50m world map has ~80k points. Projecting all of them every frame is
// slow, so we keep simplified copies for smaller globe sizes ("levels of
// detail"), and skip any shape that is off screen, on the far side of the
// globe, or smaller than a pixel.
//
// Uses the global d3 + topojson scripts loaded in index.html.
// ---------------------------------------------------------------------------

import { CONFIG, DATA, HOTSPOTS, COUNTRIES } from './config.js';

/** Load everything the globe needs. `countries[id]` has each of COUNTRIES'
 *  outlines: `low` (the world map's) and `high` (detailed, once zoomed in). */
export async function loadGeo() {
  const ids = Object.keys(COUNTRIES);
  const [world, ...detailed] = await Promise.all([
    fetch(DATA.world).then((r) => r.json()),
    // Optional: if a detailed file can't load (e.g. page opened from Finder
    // via file://), fall back to the standard outline so the globe still draws.
    ...ids.map((id) => fetch(COUNTRIES[id].detailed).then((r) => (r.ok ? r.json() : null)).catch(() => null)),
  ]);
  if (detailed.some((d) => !d)) {
    console.warn('Detailed outline not loaded; using standard outline. Serve the folder over http to enable it.');
  }

  const all = world.objects.countries;
  const feature = (id) => topojson.feature(world, all.geometries.find((g) => g.id === id));
  const countries = {};
  ids.forEach((id, i) => {
    const low = trim(feature(id), COUNTRIES[id]);
    countries[id] = { low, high: detailed[i] ? trim(detailed[i], COUNTRIES[id]) : low };
  });

  return {
    countries,
    hotspots: Object.keys(HOTSPOTS).map(feature),   // full detail, for hit testing + hover
    lods: buildLods(world, ids),
  };
}

/** Pick the simplest level of detail that still looks right at this scale. */
export function pickLod(lods, scale) {
  return lods.find((l) => scale <= l.maxScale);
}

/** Only the parts that can be seen with this projection on a width × height screen. */
export function visibleParts(parts, type, minPx, projection, width, height) {
  const [rl, rp] = projection.rotate();
  const centre = [-rl, -rp];
  const s = projection.scale();
  const halfDiag = Math.hypot(width, height) / 2;
  const view = s > halfDiag ? Math.asin(halfDiag / s) : Math.PI / 2; // visible angular radius
  const minR = minPx / s;
  const out = [];
  for (const p of parts) {
    if (p.r >= minR && d3.geoDistance(centre, p.ct) - p.r < view) out.push(p.c);
  }
  return { type, coordinates: out };
}

// ---------------------------------------------------------------------------

// `hotspots` and `others` come once per country in `ids` (keyed by id),
// leaving that country out: the one being headed for is drawn on its own.
function buildLods(world, ids) {
  const per = (fn) => Object.fromEntries(ids.map((id) => [id, fn(id)]));
  const make = (t) => ({
    land: toParts(topojson.feature(t, t.objects.land)),
    hotspots: per((id) => toParts(topojson.feature(t, {
      type: 'GeometryCollection',
      // The UK's tint is drawn separately so it can use the detailed outline.
      geometries: t.objects.countries.geometries.filter((g) => g.id in HOTSPOTS && g.id !== id),
    }))),
    // All borders and coastlines except the UK's (the UK is drawn on its own).
    others: per((id) => toParts(topojson.mesh(t, t.objects.countries, (a, b) => a.id !== id && b.id !== id))),
  });

  const topo = topojson.presimplify(world, topojson.sphericalTriangleArea);
  const lods = CONFIG.lodScales.map((maxScale) => ({
    maxScale,
    ...make(topojson.simplify(topo, Math.pow(CONFIG.lodTolerance / maxScale, 2))),
  }));
  lods.push({ maxScale: Infinity, ...make(world) });
  return lods;
}

// The UK without the specks far out to the west (`westEdge`), which just
// look like mistakes on the map; with a `box`, only the land inside it.
function trim(f, { westEdge, box }) {
  const g = f.geometry;
  if (g?.type !== 'MultiPolygon') return f;
  const [w, s, e, n] = box || [westEdge, -90, 180, 90];
  const coordinates = g.coordinates.filter((poly) => poly[0].some(([x, y]) => x > w && x < e && y > s && y < n));
  return { ...f, geometry: { ...g, coordinates } };
}

// Split a geometry into parts, each with a centre and radius for culling.
function toParts(geo) {
  const geoms = geo.type === 'FeatureCollection' ? geo.features.map((f) => f.geometry)
    : geo.type === 'Feature' ? [geo.geometry] : [geo];
  const parts = [];
  for (const g of geoms) {
    const isPoly = g.type.endsWith('Polygon');
    const list = g.type.startsWith('Multi') ? g.coordinates : [g.coordinates];
    for (const c of list) {
      const ring = isPoly ? c[0] : c;
      const ct = d3.geoCentroid({ type: isPoly ? 'Polygon' : 'LineString', coordinates: c });
      let r = 0;
      if (isFinite(ct[0]) && isFinite(ct[1])) for (const p of ring) r = Math.max(r, d3.geoDistance(ct, p));
      else r = Math.PI; // can't place it: always draw
      parts.push({ c, ct, r });
    }
  }
  return parts;
}
