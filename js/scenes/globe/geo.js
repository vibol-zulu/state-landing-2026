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

import { CONFIG, DATA, HOTSPOTS, UK_ID } from './config.js';

/** Load everything the globe needs. */
export async function loadGeo() {
  const [world, ukDetailed] = await Promise.all([
    fetch(DATA.world).then((r) => r.json()),
    // Optional: if the detailed file can't load (e.g. page opened from Finder
    // via file://), fall back to the standard outline so the globe still draws.
    fetch(DATA.ukDetailed).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (!ukDetailed) {
    console.warn('Detailed UK outline not loaded; using standard outline. Serve the folder over http to enable it.');
  }

  const countries = world.objects.countries;
  const feature = (id) => topojson.feature(world, countries.geometries.find((g) => g.id === id));
  const ukLow = trimWest(feature(UK_ID));

  return {
    ukLow,
    ukHigh: ukDetailed ? trimWest(ukDetailed) : ukLow,
    hotspots: Object.keys(HOTSPOTS).map(feature),   // full detail, for hit testing + hover
    lods: buildLods(world),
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

function buildLods(world) {
  const notUK = (a, b) => a.id !== UK_ID && b.id !== UK_ID;
  const make = (t) => ({
    land: toParts(topojson.feature(t, t.objects.land)),
    hotspots: toParts(topojson.feature(t, {
      type: 'GeometryCollection',
      // The UK's tint is drawn separately so it can use the detailed outline.
      geometries: t.objects.countries.geometries.filter((g) => g.id in HOTSPOTS && g.id !== UK_ID),
    })),
    // All borders and coastlines except the UK's (the UK is drawn on its own).
    others: toParts(topojson.mesh(t, t.objects.countries, notUK)),
  });

  const topo = topojson.presimplify(world, topojson.sphericalTriangleArea);
  const lods = CONFIG.lodScales.map((maxScale) => ({
    maxScale,
    ...make(topojson.simplify(topo, Math.pow(CONFIG.lodTolerance / maxScale, 2))),
  }));
  lods.push({ maxScale: Infinity, ...make(world) });
  return lods;
}

// The UK without the specks far out to the west (DATA.ukWestEdge), which
// just look like mistakes on the map.
function trimWest(f) {
  const g = f.geometry;
  if (g?.type !== 'MultiPolygon') return f;
  const coordinates = g.coordinates.filter((poly) => poly[0].some(([x]) => x > DATA.ukWestEdge));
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
