// ---------------------------------------------------------------------------
// Globe → UK scene settings.
//
// TIMELINE points are [section, 0–1]:
//   'globe' = section 1, the interactive globe
//   'ukmap' = section 2, the UK map: the fly-in lands, everything but the
//             UK fades away, the page holds on the UK map with a headline,
//             then zooms in closer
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
  zoom:        [['globe', 0.56], ['ukmap', 0.16]], // fly in from the whole globe to the UK
  ukTilt:      [['globe', 0.45], ['ukmap', 0.20]], // the globe starts leaning back halfway through section 1 and
                                                   // carries on as it lands on the UK (CONFIG.ukTilt)
  push:        [['ukmap', 0.16], ['video', 0.00]], // slow push into the UK from the moment it lands: in to
                                                   // the stack as its layers build, and on while section 3
                                                   // scrolls in (it never zooms back out)

  // Section 2 — the UK map on its own
  fade:        [['ukmap', 0.066], ['ukmap', 0.17]], // fade out everything except the UK
  ukFill:      [['ukmap', 0.125], ['ukmap', 0.264]], // fade in the UK fill colour
  labels:      [['ukmap', 0.17], ['ukmap', 0.20]], // the layer names and their lines: only once the rest of the
                                                   // globe has faded out (`fade`): the map's own name first, on its
                                                   // own, then each of the others with its layer
  caption:     [['ukmap', 0.125], ['ukmap', 0.218]], // fade out "globe paused"
  ukTexture:   [['ukmap', 0.02], ['ukmap', 0.211]], // the line drawing turns into a satellite picture of the UK,
                                                   // and the section 2 headline fades in with it (it stays
                                                   // until section 3 scrolls in)
  cycle: {                                         // then section 5's layers, one at a time (uk-layers.js): each
                                                   // rises out of the base, holds, then sinks back down onto it and
                                                   // becomes the base the next one rises from (the old base fades
                                                   // out as it lands). Each name rides up with its layer, then
                                                   // settles on top of the names before it (after the map's own
                                                   // name is in)
    // (section 2 is 5 screens long, 4 on phones: 0.05 here is a quarter of a screen, a fifth on phones.
    // Each layer: rises over 0.05, holds at the top for 0.09 so its name can be read, sinks over 0.045)
    boundaries: { rise: [['ukmap', 0.240], ['ukmap', 0.290]], sink: [['ukmap', 0.380], ['ukmap', 0.425]] },
    legal:      { rise: [['ukmap', 0.435], ['ukmap', 0.485]], sink: [['ukmap', 0.575], ['ukmap', 0.620]] },
    people:     { rise: [['ukmap', 0.630], ['ukmap', 0.680]], sink: [['ukmap', 0.770], ['ukmap', 0.815]] },
  },
  swap:        [['ukmap', 0.815], ['ukmap', 0.855]], // the dots fade out; the satellite map comes back, with the
                                                     // boundary lines on it…
  voices:      [['ukmap', 0.855], ['ukmap', 0.905]], // …and Citizen Voices' pink squares bubble up from it
                                                   // (ukmap 0.905 → 1: hold)
  ukClose:     [['ukmap', 0.70], ['ukmap', 0.92]], // a closer look (CONFIG.ukCloser), only if the layers don't rise
                                                   // (they always do now: kept in case they're taken out)
  landed:      ['ukmap', 0.915],                   // everything in place (clicking the UK jumps here)
};

// Phones: a shorter scroll from the globe to the UK and a shorter hold. The
// sections are shorter there (globe 1, ukmap 4 screens: see the phone rules
// in css/sections/globe.css), and these timings replace the ones above.
export const TIMELINE_PHONE = {
  zoom:        [['globe', 0.56], ['ukmap', 0.125]],
  push:        [['ukmap', 0.125], ['video', 0.00]],
  fade:        [['ukmap', 0.0375], ['ukmap', 0.17]],
  ukFill:      [['ukmap', 0.075], ['ukmap', 0.26]],
  caption:     [['ukmap', 0.075], ['ukmap', 0.194]],
  ukTexture:   [['ukmap', 0.0125], ['ukmap', 0.2]],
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
  ukArrive: 0.45,           // UK size when the fly-in ends, as a share of that final size
  othersFade: 0.25,         // the other countries' pink (e.g. France's, on the way to the UK) is gone
                            // this far into the fly-in (share of it)
  ukCloser: 2.8,            // section 2 ends with a closer look: the map zooms in this many times more…
  ukCloseAt: 0.67,          // …growing from this point on the screen (share of its height from the top:
                            // 0.67 = the bottom third), which stays put
  ukHeadlineGap: 0.03,      // section 2: the north of the UK stays at least this far below the headline
                            // (share of screen height): the map leans back further to keep it there
  ukTilt: {                 // section 2: the map leans back about the bottom of the screen, so the north runs
                            // off into the distance and the top of the screen stays clear for the headline
    min: 18,                // it always leans at least this far once landed (degrees; 0 = flat on)…
    max: 62,                // …and further when needed to keep the north below the headline, up to this
    perspective: 1.5,       // viewing distance, as a share of the screen height (lower = stronger depth)
    dive: {                 // during the closer look it dips towards us, like heading down to the ground:
      angle: 3,             // it leans this much less by the end (degrees; the north may come up a little)…
      perspective: 1.0,     // …and the depth deepens to this viewing distance (share of screen height)
    },
  },
  ukBottomGap: 0.04,        // once the UK is too tall for the screen, its south coast stays this far
                            // above the bottom edge (share of screen height) and the top runs off instead
  ukFrameMinKm2: 1,         // islets smaller than this are ignored when centring the UK (e.g. Rockall)

  // Drawing
  lineWidth: 1,             // globe line width (CSS px)
  gridOpacity: 0.06,        // longitude/latitude line opacity (0–1)
  earth: {                  // section 1: the globe's look (earth-texture.js). To try one, add ?earth=atlas (or
                            // relief, dots) to the address
    style: 'mix',           // null = the flat sea and land colours; 'mix', 'atlas', 'satellite', 'relief' or 'dots' (flat colours
                            // on a weak connection: see `texture.skipOn`)
    active: {               // with a picture or dots, the countries with hover states get a thin pink outline:
      colour: '--pink-bright',
      width: 0.75,          // (px)
      hoverTint: 1,         // and a pink fill this strong when hovered (0–1; 1 = solid, the texture hidden)
    },
    mix: { flat: 0.81, strength: 4, ground: false },   // the flat colours with the atlas's light and shade over
                                        // them: flat: the atlas's average brightness (0–1); strength: how strong the
                                        // shading is; ground: section 2's map in the same look too (false: it
                                        // keeps the satellite picture)
    atlas: { src: 'media/earth/atlas.jpg', wash: 0.15 },   // painted atlas (Natural Earth II); wash: softened
                                                           // towards white this much (0–1)
    satellite: { src: 'media/earth/satellite.jpg', brightness: 1, lift: 1.8, wash: 0, seaPicture: false },   // NASA
                                                           // Blue Marble (as the UK's): brightness 1 = as supplied;
                                                           // lift: brightens the darker tones (1 = as supplied);
                                                           // seaPicture: its own deep blue sea, not the brand's
                                                           // (?earth=satellite-sea to try)
    relief: { src: 'media/earth/relief.jpg', flat: 0.81, strength: 1 },   // the land colour with mountain shading
                                                           // (Natural Earth); flat: the shading's grey on flat
                                                           // ground (0–1); strength: how strong the shading is
    dots: { count: 14000, size: 0.5, max: 3, colour: '--green', alpha: 0.65, groundGap: 0.12 },   // the land as dots: about
                                                           // `count` over the whole globe, each `size` of the gap
                                                           // across (at most `max` px)
  },
  ukLineWidth: 1.5,         // UK line width once the rest has faded
  ukHighResScale: 700,      // globe scale above which the detailed UK outline is used

  // Satellite picture inside the UK outline, in section 2 (see uk-texture.js).
  // NASA Blue Marble with shaded relief, from NASA's GIBS image service
  // (free to use; credit NASA). Not loaded on weak connections or with data saver.
  texture: {
    src: 'media/uk/satellite.jpg',
    bounds: [-11, 49.5, 2.5, 61.2],   // the area the picture covers: west, south, east, north (degrees)
    height: 2400,                     // how big it is redrawn to fit the globe (px tall), sharp enough
    heightPhone: 1800,                // for the closer look at the end of section 2; phones use less memory
    brightness: 1.1,                  // 1 = as supplied; higher = lighter
    skipOn: ['slow-2g', '2g', '3g'],  // connection types that skip it (only Chrome/Android report these)
    voicesSoften: null,               // Citizen Voices: lower the picture's contrast by this much (0–1) as that
                                      // layer comes in, keeping its overall tone (`voicesTone`, about the
                                      // picture's average colour). null = as it is
    voicesTone: null,
  },

  // Political boundaries on the Political & Civic Boundaries layer, in
  // section 2 (see uk-boundaries.js; their look comes from section 5's
  // settings). Westminster constituencies, July 2024, from the ONS (Open
  // Government Licence: credit in the README). Skipped on weak connections,
  // like the satellite picture.
  boundaries: {
    src: 'data/uk-constituencies.json',
  },

  // Section 5's first layers, rising out of the map in section 2 (see
  // uk-layers.js; timing: `lift` above). Their look, gaps and names come
  // from section 5's settings.
  layers: {
    raise: 0.18,                      // desktop: the UK lands this much higher than it would (share of the
                                      // screen height), where the stack builds, off the bottom of the screen…
    left: 0.01,                       // …and this much to the left (share of the screen width)
    ease: 0.45,                       // the layers' rise and sink trail the scroll by about this long (seconds;
                                      // higher = softer, slower to settle), easing in and out
    landFade: 0.5,                    // a layer fades out as it lands back on the map, over this last share of its sink
    baseDim: 0.3,                     // the base fades by this much while the next layer is up over it (0–1)
    squareMore: 2,                    // Citizen Voices: this many times as many pink squares as section 5 has…
    squareStart: 1,                   // …each grows from this many times section 5's square size…
    squareEnd: 1,                     // …to this many times it as it rises (and fades out; both 1: one size)…
    squareDepth: {                    // …and, for depth, fainter and paler the further north they are:
      strength: 1,                    // all of them this many times as strong (up to full strength)
      alpha: 0.35,                    // strength in the far north (× their strength in the far south)
      pale: 0.5,                      // how far their colour turns towards `paleTo` in the far north (0–1)
      paleTo: '--pink-tint',
    },
    lastMap: 0.85,
    slice: {                  // the landed layers build up into a stack of thin slices (null: each lands on the base)
      gap: 1.75,              // how far apart they sit (px)
      gapPhone: 1.5,
      thick: 1,               // each one's edge (px; the map's own edge too)
      colour: '#BFB9B0',      // all the same light grey (or `colours: { ground, boundaries, legal, people }`)
    },                    // …how strong the satellite map is when it comes back (0–1)…
    mapLines: {                       // …and the boundary lines on it, in this colour…
      colour: '--surface',
      seatAlpha: 0.45,                // …the constituency lines this strong (0–1)
    },
    labelStack: 10,                   // the names pack into a stack, this far apart (px)…
    labelStackPhone: 7,               // …on phones
    labelClear: 55,                   // each layer rises at least high enough for its name to clear the names
    labelClearPhone: 30,              // already in the stack by this much (px; phones)
    labelAt: 0.85,                    // a layer's name and line only come in once it has risen this far (0–1)
    labelDim: 0.4,                    // earlier names fade to this strength as each new one comes in
    labelLift: 14,                    // the map's name sits this far above the UK's south-east tip, and the
    labelLiftPhone: 8,                //   other names with it (px; phones)
    leftPhone: 8,                     // phones: as the layers rise the map shrinks to leave room for their
                                      // names on the right, and sits this far from the left edge (px)…
    sizePhone: 0.85,                  // …then is this much bigger (over 1) or smaller (under 1)…
    shiftPhone: 24,                   // …and the whole stack, names included, moves this far right (px)
    labelPadPhone: 12,                // phones: extra space between the map and the layer names (px; on top of
                                      // section 5's labelGapPhone)
    legalSlice: 0,                    // Legal & Knowledge: a slice this thick (px; 0 = flat, no sides), not a slab
                                      // rising out of the layer below (null = the slab, as in section 5)…
    legalOutline: '--blue',           // …with an outline in this colour (null = none)
    labelLine: {                      // a level dashed line leading from the map to each layer's name, drawn
      colour: '--pink-bright',        // out as the layer comes in (null instead of this block = no lines)
      width: 1,                       // (px)
      dash: [3, 3],                   // dash, gap (px)
      gap: 6,                         // space between the line and the map, and the line and the name (px)…
      gapPhone: 3,                    // …on phones
    },
    dotMax: 2.5,                      // decision makers: the dots grow with the map up to this radius (px), so
                                      // they stay small in the closer look
  },

  // Colours (CSS variables from css/tokens.css)
  colours: {
    sea: '--blue-tint',     // the globe's sea (fades out with the globe on the way to the UK)
    land: '--green-tint',   // land fill: countries that aren't pink (fades out with the globe)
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
  interactiveAbove: 600,    // screens this wide or narrower are phones (px): they use TIMELINE_PHONE
                            // and the phone layouts (keep in step with the 600px phone rules in
                            // css/sections/globe.css). The globe can be turned and tapped there too.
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
// 'jump' countries scroll to their own map (TIMELINE.landed): see COUNTRIES below.
export const UK_ID = '826';   // the country sections 1 and 2 head for unless another is clicked
export const HOTSPOTS = {
  '826': { name: 'United Kingdom', action: 'jump' },  // scrolls to the UK map (TIMELINE.landed)
  '250': { name: 'France',         action: 'jump' },  // scrolls to the France map instead
  '840': { name: 'United States',  action: 'soon' },  // shows "Not live yet" (js/ui/notice.js)
  '124': { name: 'Canada',         action: 'soon' },
  '036': { name: 'Australia',      action: 'soon' },
};

export const DATA = {
  world: 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json',
  ukDetailed: 'data/uk-10m.json',   // Natural Earth 1:10m UK outline, used once zoomed in…
  ukWestEdge: -8.3,                 // …without islands wholly west of this longitude (St Kilda's specks, Rockall)
};

// The countries section 2 can land on. The UK uses the settings above as they
// are; a click on another 'jump' country lands there instead, with these
// changes to them (the code calls whichever is in use "the UK"). It stays
// that country until another is clicked or the page reloads.
//   detailed / westEdge / box: its detailed outline, without land wholly west
//     of westEdge or outside box [west, south, east, north] (degrees)
//   config: changes to CONFIG (one level deep: `layers: { left }` changes only `left`)
//   groundLabel: the map layer's name; people: changes to section 5's `people`
//     settings, for the dots (map-layers/config.js)
//   headline / subtext: section 2's text (no subtext = none shown)
export const COUNTRIES = {
  '826': {
    detailed: DATA.ukDetailed,
    westEdge: DATA.ukWestEdge,
    config: {},
  },
  // France: "still mapping".
  // Outline: Natural Earth 1:10m. Satellite picture: NASA Blue Marble with
  // shaded relief (GIBS). Constituencies: data.gouv.fr (Licence Ouverte 2.0).
  '250': {
    detailed: 'data/fr-10m.json',     // mainland France and Corsica
    westEdge: -6,
    box: [-6, 41, 10, 52],            // (leaves out the overseas departments)
    config: {
      target: [2.4, 46.6],
      ukFitW: 0.8,                    // at most this share of the screen wide at the very end (France is wide, the UK tall)
      ukHeadlineGap: 0.02,
      landed: ['ukmap', 0.73],        // a click stops while the dots are up (before they sink and Citizen
                                      // Voices replaces them); TIMELINE.landed otherwise
      texture: { src: 'media/fr/satellite.jpg', bounds: [-6, 41, 10, 51.6], voicesSoften: 0.5, voicesTone: '#636546' },
      boundaries: { src: 'data/fr-constituencies.json' },   // 539 mainland circonscriptions, grouped by region
      layers: {
        raise: 0.11,
        left: 0.03,
        sizePhone: 1.25,              // (wide, so it fits the phone column small: grow it)
        shiftPhone: 16,
        labelAnchorLowest: true,      // the names line up with the mainland's lowest point (the Pyrenees coast)
        labelLift: -20,               // (below 0 = lower)
        labelLiftPhone: -6,
        squareDepth: { strength: 1.6, alpha: 0.45, pale: 0.4, paleTo: '--pink-tint' },   // (stronger: they're harder to see here)
      },
    },
    groundLabel: 'Geography (France)',
    people: {
      count: 577,                     // one dot per deputy
      // The dots come in as the UK's do. (Rename `buildOff` to `build` to have
      // them appear one by one instead, once the layer has settled, spreading
      // out from these cities, until `cap` of them are in.)
      buildOff: {
        cap: 1,                       // share of the dots that come in (1 = all of France)
        time: 5,                      // seconds to get there (slow at first, then faster, easing off at the end)
        settled: 0.98,                // starts once the layer has risen this far (0–1)
        fade: 6,                      // each dot fades in while this many more come in
        noise: 0.35,                  // how ragged the spread is (0 = neat circles)
        // Paris, Lyon, Marseille, Lille, Toulouse, Bordeaux, Nantes, Strasbourg [lon, lat]
        seeds: [[2.35, 48.86], [4.84, 45.76], [5.37, 43.3], [3.06, 50.63], [1.44, 43.6], [-0.58, 44.84], [-1.55, 47.22], [7.75, 48.58]],
      },
    },
    headline: 'We’re still mapping France’s political landscape; help us make it great.',
    subtext: 'Know how things work locally? Help us build the map so French citizens can join the conversation.',
  },
};

// CONFIG with one country's changes (see COUNTRIES).
export function countryConfig(id) {
  const out = { ...CONFIG };
  for (const [k, v] of Object.entries(COUNTRIES[id]?.config ?? {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...CONFIG[k], ...v } : v;
  }
  return out;
}
