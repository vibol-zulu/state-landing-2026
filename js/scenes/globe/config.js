// ---------------------------------------------------------------------------
// Globe → UK scene settings.
//
// TIMELINE points are [section, 0–1]:
//   'globe' = section 1, the interactive globe
//   'ukmap' = section 1.1, the UK map: the fly-in lands, everything but the
//             UK fades away, then the page holds on the UK map on its own
//   'uk'    = section 2, the headlines and animations over the UK map
// Section lengths (in screen heights) are set in index.html with --length.
// The length of 'ukmap' sets how long the hold lasts.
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
  zoom:        [['globe', 0.56], ['ukmap', 0.24]], // fly in from the whole globe to the UK
  push:        [['ukmap', 0.12], ['video', 0.00]], // slow push into the UK that never stops: runs through
                                                   // section 1.1, section 2 and on while section 3 scrolls in

  // Section 1.1 — the UK map on its own
  fade:        [['ukmap', 0.10], ['ukmap', 0.36]], // fade out everything except the UK
  ukFill:      [['ukmap', 0.19], ['ukmap', 0.40]], // fade in the UK fill colour
  caption:     [['ukmap', 0.19], ['ukmap', 0.33]], // fade out "globe paused"
  ukTexture:   [['ukmap', 0.03], ['ukmap', 0.32]], // the line drawing turns into a satellite picture of the UK
  ukNations:   [['ukmap', 0.31], ['ukmap', 0.38]], // then the borders between England, Scotland and Wales fade in…
  ukSeats:     [['ukmap', 0.36], ['ukmap', 0.46]], // …then the 650 constituencies (they fade out as section 2 starts)
  ukmapTitle:    [['ukmap', 0.38], ['ukmap', 0.46]], // headline fades in as the UK is left on its own…
  ukmapTitleOut: [['ukmap', 0.88], ['ukmap', 0.96]], // …stays through the closer look, and goes near the end
                                                   // ukmap 0.46 → 0.66: hold on the whole UK
  ukClose:     [['ukmap', 0.66], ['ukmap', 0.97]], // then zoom in closer (CONFIG.ukCloser), around the
                                                   // middle of the screen; section 2 starts from there

  // Section 2 — headlines over the UK map
  ukSoften:    [['uk', 0.02], ['uk', 0.22]],       // soften the UK outline, just ahead of the text
  ukIntro:     [['uk', 0.06], ['uk', 0.34]],       // 1. citizens animation + first half of the headline fade in (left)
  ukLink:      [['uk', 0.34], ['uk', 0.62]],       // 2. pink dashed line draws from the citizens across to the reps
  ukOutro:     [['uk', 0.58], ['uk', 0.87]],       // 3. reps animation + second half of the headline fade in (right),
                                                   //    starting as the line comes down to land
  ukFadeOut:   [['uk', 0.41], ['uk', 1.00]],       // the UK map slowly fades away while it keeps zooming in
  landed:      ['uk', 0.89],                       // everything in place (clicking the UK jumps here)
                                                   // uk 0.89 → 1.00: hold, then section 3 scrolls in
};

// Phones: a shorter scroll from the globe to the UK and a shorter hold. The
// sections are shorter there (globe 1, ukmap 2.5 screens: see the phone rules
// in css/sections/globe.css), and these timings replace the ones above. The
// section 2 steps (text, line, text) take the same scrolling as on wide screens.
export const TIMELINE_PHONE = {
  zoom:        [['globe', 0.56], ['ukmap', 0.20]],
  push:        [['ukmap', 0.04], ['video', 0.00]],
  fade:        [['ukmap', 0.06], ['ukmap', 0.35]],
  ukFill:      [['ukmap', 0.12], ['ukmap', 0.42]],
  caption:     [['ukmap', 0.12], ['ukmap', 0.31]],
  ukTexture:   [['ukmap', 0.02], ['ukmap', 0.32]],
  ukSoften:    [['uk', 0.01], ['uk', 0.22]],
  ukIntro:     [['uk', 0.05], ['uk', 0.34]],
  ukLink:      [['uk', 0.34], ['uk', 0.62]],
  ukOutro:     [['uk', 0.59], ['uk', 0.87]],
  ukFadeOut:   [['uk', 0.40], ['uk', 1.00]],
  landed:      ['uk', 0.89],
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
  ukCloser: 1.8,            // section 1.1 ends with a closer look: the map zooms in this many times more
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

  // Satellite picture inside the UK outline, from section 1.1 (see uk-texture.js).
  // NASA Blue Marble with shaded relief, from NASA's GIBS image service
  // (free to use; credit NASA). Not loaded on weak connections or with data saver.
  texture: {
    src: 'media/uk/satellite.jpg',
    bounds: [-11, 49.5, 2.5, 61.2],   // the area the picture covers: west, south, east, north (degrees)
    height: 2400,                     // how big it is redrawn to fit the globe (px tall), sharp enough
    heightPhone: 1800,                // for the closer look at the end of section 1.1; phones use less memory
    brightness: 1.1,                  // 1 = as supplied; higher = lighter
    soft: 0.35,                       // its strength once the section 2 text is on top (0–1)…
    softPhone: 0.2,                   // …and on phones, where the text sits right over it
    skipOn: ['slow-2g', '2g', '3g'],  // connection types that skip it (only Chrome/Android report these)
  },

  // Political boundaries over the satellite picture, from section 1.1 (see
  // uk-boundaries.js). Westminster constituencies, July 2024, from the ONS
  // (Open Government Licence: credit in the README). Shown only with the
  // satellite picture, so they are skipped on weak connections too.
  boundaries: {
    src: 'data/uk-constituencies.json',
    colour: '--paper',                // light lines, to show on the satellite picture
    nationWidth: 1.5,                 // England / Scotland / Wales borders (px)…
    nationAlpha: 0.9,                 // …and their strength (0–1)
    seatWidth: 0.6,                   // constituency lines (px)…
    seatAlpha: 0.4,                   // …and their strength (0–1)…
    seatAlphaPhone: 0.22,             // …fainter on phones, where city seats crowd together
  },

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
  hintLeave: 40,            // after that jump a "scroll down" hint shows; it goes once scrolled this far away (px)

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
