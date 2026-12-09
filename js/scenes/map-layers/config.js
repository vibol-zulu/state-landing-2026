// ---------------------------------------------------------------------------
// Map layers scene settings (section 5, 'map-layers').
//
// The UK map as a stack of see-through layers, seen from above at an angle.
// As you scroll, the layers lift apart one by one, each with a label.
// Section length (in screen heights) is set in index.html with --length
// (phones: css/sections/map-layers.css).
// ---------------------------------------------------------------------------

// When things happen, as [section, progress 0–1] pairs. For each layer above
// the bottom one: when it lifts off the layer below (its label fades in as it
// goes). The bottom layer and its label are there from the start.
export const TIMELINE = {
  lift: {
    boundaries: [['map-layers', 0.05], ['map-layers', 0.40]],
    people:     [['map-layers', 0.45], ['map-layers', 0.80]],
    community:  [['map-layers', 0.70], ['map-layers', 0.95]],   // hidden for now
  },
  // then: hold with the layers apart until section 6 scrolls in
};

export const CONFIG = {
  src: 'data/uk-constituencies.json',   // ONS constituencies, July 2024 (also used in section 2)

  // The layers, bottom to top. `label` is the text beside each layer (empty: none);
  // `title` and `text` are the headline and subtext bottom left while that layer is the newest one;
  // `rise` is how far it rises above the layer below, in gaps (default 1);
  // `hidden: true` leaves a layer out (and its label) for now.
  //   ground      the satellite picture of the UK (the same one as section 2)
  //   boundaries  how the UK is governed: nation borders + 650 constituencies
  //   people      who decides: a dot matrix in the shape of the UK, one dot per
  //               MP (see `people` below)
  //   community   dots where people are talking (placeholder)
  layers: [
    { id: 'ground',     label: 'The United Kingdom',   title: 'Placeholder Headline 1',
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'boundaries', label: 'Wards & Constituents', title: 'Placeholder Headline 2',
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'people',     label: 'Decision makers',      title: 'Placeholder Headline 3', rise: 2,
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'community',  label: 'Your community',       title: 'Placeholder Headline 4',
      text: 'Placeholder subtext. A sentence or two about this layer goes here.', hidden: true },
  ],

  // Satellite picture on the ground layer: off for now (the ground layer uses
  // the warm colours below). The picture itself is set in
  // js/scenes/globe/config.js (texture); this is only how sharp it is redrawn.
  // Skipped on weak connections.
  satellite: false,
  textureHeight: 1400,          // px tall…
  textureHeightPhone: 1000,     // …on phones

  // Colours: CSS variables from css/tokens.css, or plain colours.
  colours: {
    slab: '--surface',          // fill of a layer
    sheet: 'rgba(252, 250, 246, 0.55)',   // the layers above the ground: see-through sheets
    // The ground layer: a thin slab in soft warm tones, with light lines
    // between the nations and a darker edge showing below it. The other
    // layers are thin sheets.
    ground: {
      nations: {                // fill of each nation (first letter of the ONS code)
        E: '#E3DBD1', S: '#EAE4DC', W: '#DCD3C8', N: '#D6CDC2',
      },
      edge: '#BCB1A3',          // the slab's edge, and its outline
      thickness: 5,             // how thick it looks (px)
      lines: '#F7F3EE',         // lines between the nations
      lineWidth: 1.6,           // (px)
    },
    outline: '--line',          // UK outline on each layer…
    faded: '--grey-500',        // …and the softer grey its lines turn as the next layer rises out of it
    // The decision makers layer
    people: {
      dot: '--red-base',                // one dot per MP…
      hover: '--red-base',              // …the one under the pointer (bigger and round)
      line: '--red-base',               // lines down to the layer below
    },
    borders: '--line',          // nation borders
    seats: '--grey-500',        // constituency lines
    dots: '--pink-bright',      // community dots
    shadow: 'rgba(30, 27, 23, 0.14)',
  },

  // How the stack is seen
  turn: -18,                    // turned this far on the table (degrees; minus = anticlockwise)
  squash: 0.42,                 // seen from above at an angle: heights shrink to this share (1 = straight down)
  gap: 0.1,                     // space between layers once apart (share of screen height)…
  gapPhone: 0.08,               // …on phones
  fadeIn: 0.3,                  // a layer is fully shown once it has risen this share of the gap
  dimBelow: 0.85,               // a layer fades by this much as the next one rises out of it (0 = not at all, 1 = gone)
  dimUnderPeople: 0.6,         // as the decision makers layer rises, the layers under it fade by this much more
  fit: 0.5,                     // the stack is at most this share of the screen wide (wide screens)…
  fitPhone: 0.7,                // …and on phones
  fitHeight: 0.74,              // …and at most this share of its height, with the layers apart
  centreX: 0.5,                 // where the stack sits across the screen (share of its width)…
  centreXPhone: 0.42,           // …on phones (leaves room for the labels on the right)
  centreY: 0.52,                // …and down it (share of its height): the middle of the stack once apart
  rightSpace: 80,               // keep the labels this far from the right edge (px; the progress meter is there)…
  rightSpacePhone: 36,          // …on phones

  // Decision makers layer: a dot matrix in the shape of the UK, one dot per
  // MP, with faint lines down to the layer below. Hovering a dot (tapping on
  // phones) shows a card.
  people: {
    count: 650,                 // how many dots (one per MP)
    dotSize: 0.22,              // dot radius, as a share of the space between dots
    dotFlat: 0.4,               // how flat the dots look on the tilted layer (0 = round, 1 = as flat as the layer)
    hoverScale: 1.8,            // the dot under the pointer is this much bigger
    lineWidth: 0.5,             // lines down to the layer below (px)…
    lineAlpha: 0.15,            // …how strong at the top (they fade to nothing at the bottom)…
    lineSteps: 6,               // …in this many steps
    role: 'MP',                 // card text (placeholders)
    name: 'Placeholder Name',
  },

  // Lines and dots (px)
  outlineWidth: 1,
  borderWidth: 1.2,             // nation borders
  seatWidth: 0.5,
  seatAlpha: 0.55,
  dotEvery: 9,                  // one community dot for every this many constituencies
  dotSize: 2.4,                 // dot radius
  dotGlow: 8,                   // glow around each dot (0 = none)
  labelGap: 28,                 // space between a layer's right edge and its label…
  labelGapPhone: 14,            // …on phones
};
