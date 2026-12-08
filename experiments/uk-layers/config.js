// ---------------------------------------------------------------------------
// Globe → UK scene settings.
//
// TIMELINE points are [section, 0–1]:
//   'globe' = section 1, the interactive globe
//   'uk'    = section 2, the zoom into the UK map
// Section lengths (in screen heights) are set in index.html with --length.
// ---------------------------------------------------------------------------

export const TIMELINE = {
  // Section 1 — interactive globe
  buffer:      ['globe', 0.16],                   // until here: globe spins, drag + hover work
  spinStop:    ['globe', 0.12],                   // idle spin eases to a stop from here
  paused:      ['globe', 0.18],                   // from here: show "globe paused" + back-to-start
  intro:       [['globe', 0.00], ['globe', 0.12]], // fade out the headline + how-to text
  hint:        [['globe', 0.00], ['globe', 0.12]], // fade out "scroll down"
  rotate:      [['globe', 0.16], ['globe', 1.00]], // turn the globe so the UK faces us

  // Spans both sections
  zoom:        [['globe', 0.52], ['uk', 0.32]],    // zoom from whole globe to the UK

  // Section 2 — UK map
  fade:        [['uk', 0.20], ['uk', 0.42]],       // fade out everything except the UK
  ukFill:      [['uk', 0.28], ['uk', 0.46]],       // fade in the UK fill colour
  caption:     [['uk', 0.28], ['uk', 0.40]],       // fade out "globe paused"
  landed:      ['uk', 0.46],                       // flat UK map done (clicking the UK jumps here)
  tilt:        [['uk', 0.46], ['uk', 0.60]],       // tilt the map to an isometric view
  layers:      [['uk', 0.55], ['uk', 0.90]],       // layers rise one after another (see CONFIG.layers)
  ukIntro:     [['uk', 0.84], ['uk', 0.96]],       // fade in the headline + postcode search
                                                   // uk 0.96 → 1.00: hold
};

export const CONFIG = {
  // Globe
  spinSpeed: 8,             // idle spin, degrees per second
  startTilt: 20,            // latitude facing the viewer at the start
  target: [-2.6, 54.6],     // UK centre [longitude, latitude] (refined on load)
  globeSize: 0.38,          // globe radius as a share of the smaller screen side
  ukFit: 0.72,              // UK height/width as a share of the screen at the end

  // Drawing
  lineWidth: 1,             // globe line width (CSS px)
  gridOpacity: 0.06,        // longitude/latitude line opacity (0–1)
  ukLineWidth: 1.5,         // UK line width once the rest has faded
  ukHighResScale: 700,      // globe scale above which the detailed UK outline is used

  // Colours (CSS variables from css/tokens.css)
  colours: {
    land: '--bg',           // land fill (hides grid lines on land)
    hotspot: '--pink-tint', // default fill on countries that have hover states
    hover: '--pink-deep',   // fill on a hovered country
    hoverStroke: '--grey-200', // outline on a hovered country
    ukFill: '--surface',    // UK fill once landed
  },
  hoverLineWidth: 1.75,     // outline width on a hovered country

  // Tilted view + layers (section 2)
  iso: {
    turn: -12,              // degrees the map turns as it tilts (negative = anticlockwise)
    squash: 0.6,            // height kept after tilting (1 = flat, lower = tilted further back)
    fit: 0.7,               // base + risen layers fit this share of the screen
    centre: [0.5, 0.52],    // where the map sits (share of screen width, height);
                            // nudged right if it would cover the headline
    centreNarrow: [0.5, 0.64], // same, on screens narrower than 700px (headline sits above)
  },
  layers: {
    gap: 0.075,             // rise between layers, as a share of screen height
    span: 0.45,             // share of TIMELINE.layers each layer takes to rise (rest is stagger)
    fillOpacity: 0.16,      // layer fill opacity (0–1)
    lineOpacity: 0.8,       // layer outline opacity (0–1)
    lineWidth: 1,
    // One entry per layer, bottom to top. Add or remove entries to change the count.
    colours: ['--blue', '--green', '--pink-deep'],
  },

  // Interaction
  dragInertia: 0.94,        // how long the globe keeps turning after a flick (0–1)
  maxTilt: 70,              // furthest you can tilt towards a pole (degrees)
  maxFlick: 360,            // fastest spin a flick can give (degrees per second)
  jumpDuration: 2.8,        // seconds for the auto-scroll when the UK is clicked
  jumpEase: 1.6,            // how fast that auto-scroll starts (1 = steady, higher = quicker start)

  // Performance
  lodScales: [400, 1000, 2500, 6000], // globe scales that get a simplified map (above → full detail)
  lodTolerance: 1.25,                 // simplification strength (higher = faster, coarser)
};

// Countries that react to hover / click (ISO numeric ids used by world-atlas).
export const UK_ID = '826';
export const HOTSPOTS = {
  '826': { name: 'United Kingdom', action: 'jump' },  // scrolls to the flat UK map (TIMELINE.landed)
  '840': { name: 'United States',  action: 'soon' },  // shows "Coming soon"
  '124': { name: 'Canada',         action: 'soon' },
  '036': { name: 'Australia',      action: 'soon' },
};

export const DATA = {
  world: 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json',
  ukDetailed: 'data/uk-10m.json',   // Natural Earth 1:10m UK outline, used once zoomed in
};
