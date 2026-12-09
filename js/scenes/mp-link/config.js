// ---------------------------------------------------------------------------
// MP link: the dashed line that carries on from section 2 into section 3.
// It starts under the right headline of section 2, runs down across the join
// between the two scenes and ends at the "Find your MP" button, which glows
// when the line reaches it.
//
// The line's look (colour, width, dashes, corners) is shared with the dashed
// line in section 2: see `link` in js/scenes/globe/config.js. The one thing
// that differs is the colour of the part over the video (`videoColour` below).
// ---------------------------------------------------------------------------

// When things happen, as [section, progress 0–1] pairs.
export const TIMELINE = {
  draw: [['uk', 0.89], ['video', 0.10]],      // the line grows from the headline to the button
  fade: [['video', 0.16], ['video', 0.28]],   // then the line and the glow fade away
};

export const CONFIG = {
  videoColour: '--pink-bright',   // the part of the line in section 3: brighter, to show up on the dark video
  clear: 72,       // wide screens: how far right of the title block the line comes down (px)

  // Phones: the line comes straight down into the top of the button. It aims
  // for the middle of the button, but keeps clear of the text and "Sign in".
  // (css/sections/video.css keeps the title and text narrow to leave it a gap.)
  inset: 16,       // stays at least this far in from the button's ends (px)
  textClear: 14,   // gap kept from the title and text (px)
  signinClear: 16, // gap kept from the "Sign in" button (px)

  // Phones, if there is no clear way straight down: the line runs down the edge
  // of the screen and hooks up into the button from below.
  edgeRoom: 60,    // with less than this much room right of the button, the line can't arrive from the right
  hook: 16,        // how far below the button the hooked line passes before it turns up (px)
};
