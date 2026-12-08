// ---------------------------------------------------------------------------
// Globe → UK scene settings.
//
// TIMELINE points are [section, 0–1]:
//   'globe' = section 1, the interactive globe
//   'uk'    = section 2, the zoom into the UK map
// Section lengths (in screen heights) are set in index.html with --length.
// Phones use shorter sections and their own timings: see TIMELINE_PHONE below.
// ---------------------------------------------------------------------------

export const TIMELINE = {
  // Section 1 — interactive globe
  card:        [['globe', 0.43], ['globe', 0.56]], // fade out the UK card (it rides along until then)
  buffer:      ['globe', 0.23],                   // until here: globe spins, drag + hover work
  spinStop:    ['globe', 0.17],                   // idle spin eases to a stop from here
  paused:      ['globe', 0.26],                   // from here: show "globe paused" + back-to-start
  intro:       [['globe', 0.00], ['globe', 0.17]], // fade out the headline + how-to text
  hint:        [['globe', 0.00], ['globe', 0.17]], // fade out "scroll down"
  rotate:      [['globe', 0.23], ['globe', 1.00]], // turn the globe so the UK faces us

  // Spans sections
  zoom:        [['globe', 0.56], ['uk', 0.26]],    // fly in from the whole globe to the UK
  push:        [['uk', 0.13], ['video', 0.00]],    // slow push into the UK that never stops: runs through
                                                   // the rest of section 2 and on while section 3 scrolls in

  // Section 2 — UK map
  fade:        [['uk', 0.11], ['uk', 0.38]],       // fade out everything except the UK
  ukFill:      [['uk', 0.20], ['uk', 0.43]],       // fade in the UK fill colour
  caption:     [['uk', 0.20], ['uk', 0.35]],       // fade out "globe paused"
  ukSoften:    [['uk', 0.27], ['uk', 0.42]],       // soften the UK outline, just ahead of the text
  ukIntro:     [['uk', 0.30], ['uk', 0.51]],       // 1. citizens animation + first half of the headline fade in (left)
  ukLink:      [['uk', 0.51], ['uk', 0.72]],       // 2. pink dashed line draws from the citizens across to the reps
  ukHint:      [['uk', 0.45], ['uk', 0.51]],       //    "scroll down" fades in as the first half settles…
  ukHintOut:   [['uk', 0.62], ['uk', 0.69]],       //    …and out again just before the second half arrives
  ukOutro:     [['uk', 0.69], ['uk', 0.90]],       // 3. reps animation + second half of the headline fade in (right),
                                                   //    starting as the line comes down to land
  ukFadeOut:   [['uk', 0.56], ['uk', 1.00]],       // the UK map slowly fades away while it keeps zooming in
  landed:      ['uk', 0.92],                       // everything in place (clicking the UK jumps here)
                                                   // uk 0.92 → 1.00: hold, then section 3 scrolls in
};

// Phones: a shorter scroll from the globe to the UK. The two sections are
// shorter there (globe 1, uk 2.8 screens: see the phone rules in
// css/sections/globe.css), and these timings replace the ones above. They cut
// about a third of a screen out of the fly-in; the section 2 steps after it
// (text, line, text) take the same amount of scrolling as on wide screens.
export const TIMELINE_PHONE = {
  zoom:        [['globe', 0.56], ['uk', 0.18]],
  push:        [['uk', 0.04], ['video', 0.00]],
  fade:        [['uk', 0.05], ['uk', 0.31]],
  ukFill:      [['uk', 0.11], ['uk', 0.37]],
  caption:     [['uk', 0.11], ['uk', 0.28]],
  ukSoften:    [['uk', 0.19], ['uk', 0.36]],
  ukIntro:     [['uk', 0.22], ['uk', 0.46]],
  ukLink:      [['uk', 0.46], ['uk', 0.69]],
  ukHint:      [['uk', 0.40], ['uk', 0.46]],
  ukHintOut:   [['uk', 0.59], ['uk', 0.66]],       // gone before the second block fades in over the same spot
  ukOutro:     [['uk', 0.66], ['uk', 0.89]],
  ukFadeOut:   [['uk', 0.51], ['uk', 1.00]],
  landed:      ['uk', 0.91],
};

export const CONFIG = {
  // Globe
  spinSpeed: 8,             // idle spin, degrees per second
  startTilt: 20,            // latitude facing the viewer at the start
  target: [-2.6, 54.6],     // UK centre [longitude, latitude] (refined on load)
  globeSize: 0.38,          // globe radius as a share of the smaller screen side
  phoneGap: 14,             // phones: the globe sits midway between the intro text and the "scroll down" hint,
                            // and shrinks if needed to keep at least this much clear space from each (px)
  ukFit: 2.0,               // UK height/width as a share of the screen at the very end of the push in
                            // (over 1 = bigger than the screen; higher = stronger zoom)
  ukArrive: 0.36,           // UK size when the fly-in ends, as a share of that final size
  ukBottomGap: 0.04,        // once the UK is too tall for the screen, its south coast stays this far
                            // above the bottom edge (share of screen height) and the top runs off instead
  ukFrameMinKm2: 1,         // islets smaller than this are ignored when centring the UK (e.g. Rockall)

  // Drawing
  lineWidth: 1,             // globe line width (CSS px)
  gridOpacity: 0.06,        // longitude/latitude line opacity (0–1)
  ukLineWidth: 1.5,         // UK line width once the rest has faded
  ukSoftLine: 0.22,         // UK outline strength once the section 2 text is on top of it (0–1)
  ukSoftPhone: {            // phones: the text sits right on top of the map, so the map fades back further
    line: 0.10,             // outline strength (0–1)
    fill: 0.45,             // fill strength (0–1; wide screens keep the fill at full strength)
  },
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

  // Section 2 animations: how their white background is cut out.
  // Each pixel is measured by how far it is from pure white (0 = white, 1 = black).
  key: {
    low: 0.03,              // this close to white or closer: removed
    high: 0.10,             // this far from white or further: fully solid (in between = soft edge)
  },

  // Dashed line that links the two section 2 animations
  link: {
    colour: '--pink-deep',
    width: 2,               // line width (px)
    dash: [6, 7],           // dash length, gap length (px). Dashes are always exactly this long;
                            // gaps flex a little so each run starts and ends on a whole dash
    gap: 10,                // space between each animation and the end of the line (px)
    rise: 34,               // how far the line climbs before it turns across (px)
    radius: 6,              // corner rounding (px)
    box: {                  // grey box in the middle of the line's longest straight run
      colour: '--grey-200',
      size: 96,             // width and height (px)
      maxShare: 0.24,       // ...but never more than this share of the screen's shorter side (phones)
      radius: 8,            // corner rounding (px)
      gap: 6,               // clear space between the box and the line on each side (px)
      label: 'logo',        // small text in the middle of the box ('' = none)
      labelFont: '500 14px', // weight + size of that text (uses the page's sans-serif font)
      labelColour: '--grey-500',
      fade: 120,            // fades in while the line travels this much further (px)
    },
    pulse: {                // small glowing squares that travel along the line, left to right,
                            // one at a time. They pass behind the box in the middle
      colour: '--pink-deep',
      size: 7,              // width and height of each square (px)
      radius: 1.5,          // corner rounding (px)
      glow: 10,             // how far each square's glow spreads (px; 0 = no glow)
      count: 1,             // squares sent each time (more than 1 = a burst)
      spacing: 20,          // gap between the squares when there is more than one (px)
      speed: 170,           // slow speed: around the corners and on the short runs at each end (px per second)
      fastSpeed: 950,       // top speed, reached on the line's long straight run (px per second)
      accel: 220,           // it builds up to top speed over this distance at the start of the straight (px)
      brake: 280,           // it slows back down over this distance before the far corner (px)
      rest: 0.5,            // pause after a square arrives before the next one sets off (seconds).
                            // Only one square (or burst) is ever on the line at a time
      fade: 28,             // squares fade in/out over this distance at the ends of the line (px)
    },
  },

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
  interactiveAbove: 600,    // screens this wide or narrower (phones): no drag, hover or tap. The globe
                            // still spins by itself and still zooms to the UK as you scroll (px)
                            // The same width switches to TIMELINE_PHONE (keep in step with the
                            // 600px phone rules in css/sections/globe.css)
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
