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
    boundaries: [['map-layers', 0.027], ['map-layers', 0.105]],
    legal:      [['map-layers', 0.199], ['map-layers', 0.277]],
    people:     [['map-layers', 0.370], ['map-layers', 0.515]],
    voices:     [['map-layers', 0.551], ['map-layers', 0.678]],
    collective: [['map-layers', 0.714], ['map-layers', 0.789]],   // shorter: half a screen
    bridge:     [['map-layers', 0.826], ['map-layers', 0.954]],
  },
  // With `slice` (below): when each of these sinks back down into the stack
  // of thin slices, after holding at the top.
  sink: {
    boundaries: [['map-layers', 0.135], ['map-layers', 0.19]],
    legal:      [['map-layers', 0.307], ['map-layers', 0.362]],
  },
  // then: hold with the layers apart until section 6 scrolls in
};

export const CONFIG = {
  src: 'data/uk-constituencies.json',   // ONS constituencies, July 2024 (also used in section 2)
  westEdge: -8.3,               // islands wholly west of this longitude are left off (St Kilda's specks)

  // The layers, bottom to top. `label` is the text beside each layer (empty: none; \n: a line break);
  // `title` and `text` are the headline and subtext bottom left while that layer is the newest one;
  // `rise` is how far it rises above the layer below, in gaps (default 1);
  // `hidden: true` leaves a layer out (and its label) for now.
  //   ground      the satellite picture of the UK (the same one as section 2)
  //   boundaries  how the UK is governed: nation borders + 650 constituencies
  //   legal       Legal & Knowledge: a light blue see-through sheet with a
  //               blue outline (see `colours.legal`)
  //   people      who decides: a dot matrix in the shape of the UK, one dot per
  //               MP (see `people` below)
  //   voices      Citizen Voices: the dots slide left and fade out, a big
  //               square fades in over the headline, and small pink squares bubble up from the
  //               layer 2 map (see `voices` below)
  //   collective  Collective Intelligence: the pink squares rise on up to this
  //               layer into three square blocks that build up pixel by pixel
  //               (see `collective` below)
  //   bridge      Bridge Ranking: a common ground counter above each block
  layers: [
    { id: 'ground',     label: 'Geography (UK)',       title: 'Placeholder Headline 1',
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'boundaries', label: 'Political & Civic Boundaries', title: 'Placeholder Headline 2', rise: 0.6,
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'legal',      label: 'Legal & Knowledge', title: 'Placeholder Headline 3', rise: 0.6,
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'people',     label: 'Representatives &\nDecision Makers', title: 'Placeholder Headline 4', rise: 1.4,
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'voices',     label: 'Citizen Voices',       title: 'Placeholder Headline 5', rise: 0,
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'collective', label: 'Collective Intelligence', title: 'Placeholder Headline 6', rise: 1.5,
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
    { id: 'bridge',     label: 'Bridge Ranking',       title: 'Placeholder Headline 7', rise: 1.5,
      text: 'Placeholder subtext. A sentence or two about this layer goes here.' },
  ],

  // Satellite picture on the ground layer (the same one as section 2; on weak
  // connections the ground layer uses the warm colours below instead). The
  // picture itself is set in js/scenes/globe/config.js (texture); this is only
  // how sharp it is redrawn.
  satellite: true,
  textureHeight: 1400,          // px tall…
  textureHeightPhone: 1000,     // …on phones
  textureOpacity: 0.85,         // how strong the picture is (1 = solid; lower lets the layer show through)
  textureSoften: 0,             // lower the picture's contrast by this much (0 = as it is, 1 = flat colour)…
  textureTone: '#2F331A',       // …keeping its overall tone (about the picture's average colour)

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
      thickness: 3,             // how thick it looks (px)
      lines: '#F7F3EE',         // lines between the nations
      lineWidth: 1.6,           // (px)
    },
    // The Legal & Knowledge layer: a flat light blue sheet with a blue
    // outline, as in section 2 (or, with `slice` null, a slab extruded from
    // the boundaries layer, like a see-through container). Drawn solid, then
    // laid down at `opacity`.
    legal: {
      fill: '#DCEAF6',          // top
      edge: '#B9D2E8',          // sides
      minIsland: 6,             // islands narrower than this (px) get no sides
      opacity: 0.5,
      slice: 0,                 // a slice this thick (px; 0 = flat, no sides), as in section 2 (null = the slab)…
      outline: '--blue',        // …with an outline in this colour (null = none)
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
    voices: '--pink-bright',    // Citizen Voices: the squares that bubble up
    shadow: 'rgba(30, 27, 23, 0.14)',
  },

  // How the stack is seen
  turn: -18,                    // turned this far on the table (degrees; minus = anticlockwise)
  squash: 0.42,                 // seen from above at an angle: heights shrink to this share (1 = straight down)
  gap: 0.07,                    // space between layers once apart (share of screen height)…
  gapPhone: 0.06,               // …on phones. When there's room to spare (wide screens), the gaps
  gapMax: 0.12,                 //   grow to fill it, up to this…
  gapMaxPhone: 0.1,             //   …on phones
  fadeIn: 0.3,                  // a layer is fully shown once it has risen this share of the gap
  // The first layers build up into a stack of thin slices, as in section 2:
  // each rises, holds, then sinks back down (TIMELINE.sink), landing a
  // little above the last; the ones underneath stay as thin grey edges and
  // their maps go. (null: they lift apart and stay apart.)
  slice: {
    count: 3,                   // how many of the bottom layers (ground, boundaries, legal)
    gap: 1.75,                  // how far apart they sit (px)…
    gapPhone: 1.5,              // …on phones
    thick: 1,                   // each one's edge (px)
    colour: '#BFB9B0',
    labelPad: 10,               // their names stack up beside them, this far apart (px)…
    labelPadPhone: 7,
    clear: 55,                  // …and each layer rises at least this far above the stack of names (px)…
    clearPhone: 30,
  },
  // A pink dashed level line from the map to the name of the layer that's
  // in play, drawn out as it comes in and back as it goes (the first
  // `count` layers only). null: no lines.
  labelLine: { count: 4, colour: '--pink-bright', width: 1, dash: [3, 3], gap: 6, padPhone: 12 },
  dimBelow: 0.85,               // a layer fades by this much as the next one rises out of it (0 = not at all, 1 = gone)
  dimUnderPeople: 0.6,         // as the decision makers layer rises, the layers under it fade by this much more
  fit: 0.5,                     // the stack is at most this share of the screen wide (wide screens)…
  fitPhone: 0.8,                // …and on phones
  fitHeight: 0.74,              // …and at most this share of its height, with the layers apart
  centreX: 0.48,                // where the stack sits across the screen (share of its width)…
  centreXPhone: 0.41,           // …on phones (leaves room for the labels on the right)
  centreY: 0.56,                // …and down it (share of its height): the middle of the stack once apart
  nav: { duration: 1.6 },       // back and forward buttons: seconds to glide to the next layer
  // Snap: when the scrolling stops partway through a layer's rise, the page
  // glides on to where it has finished rising, or back if it had barely
  // started.
  snap: {
    wait: 0.3,                  // seconds of no scrolling before it snaps
    threshold: 0.35,            // past this share of the rise it goes on; before it, back (0–1)
    duration: 1.2,              // seconds for a whole rise (less for a shorter way)
  },
  topSpacePhone: 56,            // on phones the stack fills the space under the top bar (px)…
  headlineSpacePhone: 20,       // …down to this far above the headlines (px), centred in it
  rightSpace: 80,               // keep the labels this far from the right edge (px; the progress meter is there)…
  rightSpacePhone: 26,          // …on phones

  // Decision makers layer: a dot matrix in the shape of the UK, one dot per
  // MP, with faint lines down to the layer below. With `cards` on, hovering a
  // dot (tapping on tablets) shows a card; never on phones.
  people: {
    cards: false,               // hover cards on the dots (off for now; true brings them back)
    count: 650,                 // how many dots (one per MP)
    dotSize: 0.22,              // dot radius, as a share of the space between dots
    dotFlat: 0.4,               // how flat the dots look on the tilted layer (0 = round, 1 = as flat as the layer)
    hoverScale: 1.8,            // the dot under the pointer is this much bigger
    lineWidth: 0.5,             // lines down to the layer below (px)…
    lineAlpha: 0.15,            // …how strong at the top (they fade to nothing at the bottom)…
    lineSteps: 6,               // …in this many steps
    // Card text (placeholders): name, then a badge and "seat · party · house".
    name: 'Placeholder Name',
    role: 'MP',
    seat: 'Constituency',
    party: 'Party',
    house: 'House of Commons',
    // Then that area's councillors: between `min` and `max` rows (it varies by dot).
    councillors: {
      min: 2,
      max: 4,
      heading: 'Your councillors',
      name: 'Placeholder Name',
      role: 'Cllr',
      ward: 'Ward',
      party: 'Party',
      council: 'Council',
    },
  },

  // Citizen Voices layer: as it comes in, the decision makers' dots slide left
  // and fade out, a picture of an institution fades in above their label, left
  // of the map (as far from it as the layer labels on the right), layer 2 comes back to full strength, and
  // small pink squares bubble up from random spots on the layer 2 map, fading
  // in and out as they rise.
  voices: {
    shift: 0.2,                 // how far the dots slide left (share of the screen width)…
    shiftPhone: 0.03,           // …on phones (little room there)
    gather: 0.7,                // share of the layer's rise for the dots to fade and their label to move…
                                //   …the institution picture, the pink squares and the Citizen Voices label
                                //   fade in over the rest
    headlineSpacePhone: 14,     // on phones the label and picture move down to just above the headlines: this far (px)…
    overlapPhone: 0.75,         // …and this much of the picture's height may overlap the bottom map (0–1)
    squareSpace: 12,            // space between the decision makers label and the picture above it (px)
    count: 84,                  // squares in the air at once…
    countPhone: 48,             // …on phones
    population: 0.5,            // share of them that start where more people live (each picks a random
                                //   constituency: they all have about as many people); the rest start anywhere
    spots: 6,                   //   (random starting spots kept per constituency)
    isles: 6,                   // plus this many rising just from Orkney and Shetland…
    islesPhone: 4,              // …on phones
    size: 4,                    // square size (px)…
    sizePhone: 3,               // …on phones
    near: 1.7,                  // depth: size in the far south (× size)…
    far: 0.8,                   // …and in the far north (in between: in between)
    rise: 1.2,                  // how high they travel (in gaps)
    periodMin: 2.6,             // each takes between this…
    periodMax: 4.6,             // …and this many seconds to rise
    alpha: 0.9,                 // how strong they are at their brightest
    fadeIn: false,              // true: each fades in as it starts; false: starts at full strength, then fades out
  },

  // Collective Intelligence layer: as it comes in, the pink squares rise on
  // up to it (instead of fading out on the way) into three square blocks in a
  // row, level with the layer's label. Each block fills up pixel by pixel in a
  // random order, stays full for a moment, then starts again. Its pixels come
  // in three shades of pink: minority (light), majority (medium) and common
  // ground (deep, in all three blocks: what Bridge Ranking counts). On
  // Bridge Ranking, minority and majority fade away (see `bridge` below).
  collective: {
    // The blocks, left to right: `at` where it sits across the map (share of
    // its width), `atPhone` on phones; `mix` the share of its pixels in each shade.
    blocks: [
      { at: 0.26, atPhone: 0.2,  mix: { minority: 0.5,  majority: 0.32, common: 0.18 } },
      { at: 0.54, atPhone: 0.5,  mix: { minority: 0.3,  majority: 0.42, common: 0.28 } },
      { at: 0.82, atPhone: 0.8,  mix: { minority: 0.2,  majority: 0.58, common: 0.22 } },
    ],
    // The pixels' colours, and how strong (0–1).
    // `bridged`: what they turn into on Bridge Ranking (alpha 0: they fade away).
    shades: {
      minority: { colour: '--pink-bright', alpha: 0.22, bridged: { alpha: 0 } },
      majority: { colour: '--pink-bright', alpha: 0.5,  bridged: { alpha: 0 } },
      common:   { colour: '--pink-deep',   alpha: 1 },
    },
    grid: 9,                    // pixels along each side of a block…
    gridPhone: 7,               // …on phones
    square: 3.5,                // pixel size (px)…
    squarePhone: 3.5,           // …on phones
    space: 1.5,                 // space between pixels (px)…
    spacePhone: 1.2,            // …on phones
    appear: 0.5,                // seconds the blocks take to fade in, once the layer has risen all the way
    period: 7,                  // seconds for a block to fill and start again…
    hold: 0.15,                 // …the share of that it stays at its fullest
    ghost: 0,                   // on Bridge Ranking: how strong the empty pixels show while a block fills (0 = not at all)…
    ghostColour: '--grey-500',  // …in this colour
  },

  // Bridge Ranking layer: as it rises, the Collective Intelligence blocks
  // fade away, then its own blocks fade in, all pink and still, and rise with
  // it. Once it's at the top they start at once (level with its label) and
  // loop more slowly: each round a block fades in all pink, then its minority
  // and majority pixels fade away one by one (common ground stays pink) while
  // a counter under it counts how much of the block is common ground. Once
  // it's counted, the common ground pixels fly one by one straight across,
  // then straight down into one of the people in the decision makers'
  // picture; then it starts again. Style: .layers-counter in
  // css/sections/map-layers.css.
  bridge: {
    label: 'Common ground',     // the small label under each block, before its counter
    space: 10,                  // space between a block and its label (px)
    period: 6.35,               // seconds for one round…
    fill: 0.07,                 // …the share of it spent all pink…
    hold: 0.03,                 // …and a little more all pink…
    turn: 0.227,                // …the other pixels fading away, the counter counting…
    pause: 0.102,               // …holding, counted…
    deliver: 0.528,             // …the common ground pixels flying to the decision makers (the rest: empty)
    appear: 0.3,                // seconds each round's pink block takes to fade in
    leave: 0.3,                 // as the layer rises, the Collective Intelligence blocks fade away over this much of it (0–1)…
    enter: 0.25,                //   …then its own blocks (all pink, still) fade in over this much more, and rise with it
    fade: 0.3,                  // how long each pixel takes to fade away (share of `turn`)
    trip: 0.6,                  // how long each common ground pixel takes to get there (share of `deliver`)
    // Where the people are in the decision makers' picture (across it, 0–1),
    // and how far down it the pixels drop to (0–1): each pixel goes to one.
    people: [0.23, 0.35, 0.49, 0.63, 0.73, 0.84],
    chest: 0.6,
  },

  // Orkney and Shetland (the islands off the north of Scotland) are faded on
  // the map layers, so they don't pull the eye (not the decision makers' dots).
  // On the bottom layer they start at full strength and fade as layer 2 rises.
  islands: {
    north: 58.72,               // everything north of this latitude (just above mainland Scotland)…
    opacity: 0.4,               // …is shown this strong (1 = like the rest)
  },

  // Lines and dots (px)
  outlineWidth: 1,
  borderWidth: 1.2,             // nation borders
  seatWidth: 0.5,
  seatAlpha: 0.55,
  labelGap: 52,                 // space between a layer's right edge and its label…
  labelGapPhone: 8,             // …on phones
};
