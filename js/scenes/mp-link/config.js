// ---------------------------------------------------------------------------
// MP link: the dashed line that carries on from section 2 into section 3.
// It starts under the section 2 headline, runs down across the join between
// the two scenes and ends at the "Find your MP" button, which glows when the
// line reaches it.
//
// The line's look (colour, width, dashes, corners) is `link` in
// js/scenes/globe/config.js. The part over the video has its own colour
// (`videoColour` below).
// ---------------------------------------------------------------------------

// When things happen, as [section, progress 0–1] pairs.
export const TIMELINE = {
  draw: [['ukmap', 0.92], ['video', 0.10]],   // the line grows from the headline to the button
  fade: [['video', 0.16], ['video', 0.28]],   // then the line and the glow fade away
};

export const CONFIG = {
  videoColour: '--pink-bright',   // the part of the line in section 3: brighter, to show up on the dark video
  clear: 72,       // wide screens: how far right of the title block the line comes down (px)
  startIn: 2,      // how far in from the headline's left edge the line starts (px)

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
