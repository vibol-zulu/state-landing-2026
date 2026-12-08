// ---------------------------------------------------------------------------
// Video scene settings.
//
// The video is stored as numbered still frames (made from
// Media_Assets/State_TiltShift_Video_1.mp4) because browsers scrub image
// frames much more smoothly than a video file. Several sizes: each screen
// loads the smallest set that's sharp at its real pixel size.
//
// To swap the video: export new frames into media/<name>/<width>/
// (000.jpg, 001.jpg, ...) and update FRAMES below.
// ---------------------------------------------------------------------------

export const TIMELINE = {
  play:  [['video', 0.00], ['video', 0.90]],   // first → last frame; holds on the last frame after
  title: [['video', 0.00], ['video', 0.10]],   // fade in the title + subtitle (and the shade behind them)
  events: [['video', 0.12], ['video', 0.72]],  // the three bullet points appear one after another
};

export const FRAMES = {
  count: 94,                                   // frames used, 000 to 093 (the folders hold one more,
                                               // 094, which is left out of the scrub)
  aspect: 16 / 9,                              // frame width ÷ height
  // Frame sets, smallest first: width in px + folder.
  sets: [
    { width: 960,  dir: 'media/tiltshift/960' },    // ~5 MB
    { width: 1280, dir: 'media/tiltshift/1280' },   // ~7 MB
    { width: 1920, dir: 'media/tiltshift/1920' },   // ~11 MB (full size of the source video)
  ],
  phoneMax: 1280,                              // phones/tablets (touch screens) load at most this set, to save data
  ext: 'jpg',
  parallel: 6,                                 // frames downloading at once
};
