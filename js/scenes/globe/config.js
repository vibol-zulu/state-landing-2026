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
  card:        [['globe', 0.40], ['globe', 0.52]], // fade out the UK card (it rides along until then)
  buffer:      ['globe', 0.16],                   // until here: globe spins, drag + hover work
  spinStop:    ['globe', 0.12],                   // idle spin eases to a stop from here
  paused:      ['globe', 0.18],                   // from here: show "globe paused" + back-to-start
  intro:       [['globe', 0.00], ['globe', 0.12]], // fade out the headline + how-to text
  hint:        [['globe', 0.00], ['globe', 0.12]], // fade out "scroll down"
  rotate:      [['globe', 0.16], ['globe', 1.00]], // turn the globe so the UK faces us

  // Spans both sections
  zoom:        [['globe', 0.52], ['uk', 0.43]],    // zoom from whole globe to the UK

  // Section 2 — UK map
  fade:        [['uk', 0.27], ['uk', 0.56]],       // fade out everything except the UK
  ukFill:      [['uk', 0.37], ['uk', 0.61]],       // fade in the UK fill colour
  caption:     [['uk', 0.37], ['uk', 0.53]],       // fade out "globe paused"
  ukIntro:     [['uk', 0.51], ['uk', 0.64]],       // fade in the headline + postcode search
  landed:      ['uk', 0.66],                       // UK + headline in place (clicking the UK jumps here)
  events:      [['uk', 0.70], ['uk', 0.94]],       // bullet points appear one after another
                                                   // uk 0.94 → 1.00: hold, then section 3 scrolls in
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

  // UK card (section 1): pinned to the UK, placed above it when there's room, else beside it
  card: {
    enabled: false,         // parked for now: set to true to show the card again
    anchor: null,           // [lon, lat] the card points at (null = UK centre)
    gap: 28,                // space between the UK and the card (px)
    top: 64,                // keep clear of the wordmark (px)
    follow: 0.3,            // how tightly the card follows the UK, per 60fps frame (0–1, 1 = no lag)
    showWithin: 70,         // fully visible while the UK is this close to facing us (degrees)
    hideAt: 86,             // hidden once the UK is this far round (degrees; 90 = edge of globe)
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
  '826': { name: 'United Kingdom', action: 'jump' },  // scrolls to the UK map (TIMELINE.landed)
  '840': { name: 'United States',  action: 'soon' },  // shows "Coming soon"
  '124': { name: 'Canada',         action: 'soon' },
  '036': { name: 'Australia',      action: 'soon' },
};

export const DATA = {
  world: 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json',
  ukDetailed: 'data/uk-10m.json',   // Natural Earth 1:10m UK outline, used once zoomed in
};
