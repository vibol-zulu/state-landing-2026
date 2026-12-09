# STATE Landing 2026

A scroll-driven landing page. No build step: plain HTML, CSS and ES modules.

## Run it

The page uses ES modules and loads local data, so it must be served over http
(opening `index.html` from Finder won't work).

```bash
python3 serve.py
```

(`serve.py` is a plain local server that turns off browser caching, so a
normal refresh always shows your latest changes.)

Then open http://localhost:5173. Add `?debug` to see live section progress.

## Structure

```
index.html                 Page markup: page UI + scenes/sections
css/
  tokens.css               Colours, fonts, spacing (start here for styling)
  base.css                 Page + scene/section layout
  ui.css                   Page UI: wordmark, progress, back-to-start, tooltip, toast
  sections/globe.css       Globe scene: canvas, headline, scroll hint
  sections/video.css       Video scene: full-screen canvas
  sections/discussions.css Example discussion cards, bottom left in section 1
  sections/mp-link.css     Line from section 2 to the "Find your MP" button, and the button's glow
  sections/westminster.css Westminster scene: full-screen picture
  sections/spotlight.css   Spotlight scene: dark background, headline
  sections/footer.css      Footer
js/
  main.js                  Entry point: wires everything up, runs the frame loop
  core/scroll.js           Scroll engine: section progress + smoothed scrolling
  core/utils.js            Small helpers (lerp, easing, cssVar…)
  ui/                      Page UI behaviour (progress, back-to-start, toast)
  ui/keyed-video.js        Shows a white-background video as a cut-out (section 2 people)
  ui/card-cycle.js         Shows a stack of cards one at a time (section 1 discussion cards)
  ui/footer-menu.js        Folds the footer link lists away on phones (tap a heading to open)
  ui/play-in-view.js       Plays a looping video only while it is on screen (footer street)
  scenes/globe/
    config.js              Globe scene timings (TIMELINE), colours, settings
    geo.js                 Map data loading, detail levels, culling
    globe-scene.js         Drawing + interaction
    uk-card.js             Campaign card pinned to the UK (switched off for now)
    uk-texture.js          Satellite picture inside the UK outline from section 1.1
    uk-texture-worker.js   Bends that picture to fit the globe, in the background
    uk-boundaries.js       Nation borders + 650 constituency lines over that picture
  scenes/video/
    config.js              Video timing + frame settings
    video-scene.js         Loads frames, draws the one matching the scroll position
                           (one still frame only on weak connections)
  scenes/mp-link/
    config.js              Timing + settings for the line from section 2 to section 3
    mp-link.js             Draws the dashed line from the right headline to the
                           "Find your MP" button, and makes the button glow when it lands
data/uk-10m.json           Detailed UK outline (Natural Earth 1:10m)
data/uk-constituencies.json  Westminster constituencies, July 2024 (ONS, simplified TopoJSON)
fonts/Mulish/              Local Mulish font
images/                    Card + intro images
media/tiltshift/           Video frames (960, 1280, 1920px wide), made from Media_Assets/
media/people/              Looping people animations for section 2 (citizens + reps, MP4 + poster)
media/uk/satellite.jpg     Satellite picture of the UK for section 1.1 (NASA Blue Marble, see Credits)
media/westminster/         Background picture for section 4 (JPG made from Media_Assets/Westminster/)
media/footer/              Looping street animation above the footer (MP4 + poster), made from
                           Media_Assets/Terrace_Houses/Footer_Houses_4.mp4. Its sky is the page
                           colour (#F7F3EF), so remake it if --paper changes
experiments/               Parked ideas (e.g. UK map layers)
```

`Media_Assets/` holds the source files (PSDs, raw exports) and is not in the repo.
The site only uses the finished copies in `media/`.

### Weak connections (section 3 video)

The section 3 video is 5–11 MB of frames. On a weak connection the page shows
one still frame instead and never loads the rest. It decides by timing the
download of the first frame; it also goes straight to the still if the browser
reports data saver or a slow connection type. Settings: `FRAMES.still` in
`js/scenes/video/config.js`.

To try it, add `?video=still` to the address (`?video=full` forces the clip).
With `?debug`, the readout says which one is in use and why.

## How scrolling works

A **scene** is a pinned stage (`.scene-stage`) that stays on screen while the
**sections** inside it scroll past. Each section sets its scroll length with
`--length` (in screen heights):

```html
<div class="scene" data-scene="globe">
  <div class="scene-stage">…</div>
  <section class="scene-section" data-section="globe" style="--length: 2"></section>
  <section class="scene-section" data-section="uk"    style="--length: 2"></section>
</div>
```

In JS, timings are written as points `[sectionName, 0–1]`, so they stay right
when sections change length or new ones are added:

```js
scroll.progress('uk')                        // 0–1 through the "uk" section
scroll.between(['globe', 0.5], ['uk', 0.6])  // 0–1 between two points
scroll.at('uk', 1)                           // scroll position (px) of a point
```

Current sections, in scroll order. The number is how we refer to a section; the
name in backticks is its `data-section` in index.html. A section added between
two others gets a decimal number (1.1, 1.2 …), so the numbers of the others
never change.

| # | Section | Scene | What happens |
|---|---------|-------|--------------|
| 1 | `globe` | globe | Spinning, draggable globe; hover states; turns to face the UK. Example discussion cards (hidden for now) |
| 1.1 | `ukmap` | globe | Zoom into the UK; rest fades out; UK fill fades in; then the page holds on the UK map on its own (its length sets how long the hold lasts), with the headline "Strong democracies start with good discussions" top left. As it zooms in, the line drawing turns into a satellite picture of the UK (`texture` in `js/scenes/globe/config.js`), which fades back under the section 2 text. Fine light lines then show how the UK is governed: the borders between England, Scotland and Wales, and the 650 constituencies (`boundaries` in the same file). The section ends with a slow zoom in closer (`ukCloser` / `ukClose`), and section 2 starts from that closer view. The UK keeps zooming in slowly from here to section 3 |
| 2 | `uk`    | globe | Over the UK map: citizens animation + first half of the headline fade in on the left; a pink dashed line draws across to the right; reps animation + second half fade in on the right |
| 3 | `video` | video | Full-screen video that plays / reverses with scrolling (frames in `media/tiltshift/`); title, subtitle and postcode search top left; three placeholder bullets appear in turn top right (bottom left on phones). A dashed line carries on from section 2's right headline to the "Find your MP" button, which glows when the line reaches it (`js/scenes/mp-link/`) |
| 4 | `westminster` | westminster | Full-screen picture of Parliament. No other content yet |
| 5 | `map-layers` | map-layers | Empty for now, with a placeholder label |
| 6 | `spotlight` | spotlight | Dark background (`--ink`) with a headline and sub-title top left |
| 7 | `footer` | footer | Closing headline with a postcode search, a looping street animation, then the site footer at the bottom (brand, social links, link columns, legal line). Not pinned: a normal block at least one screen tall |

## Adding a section

**To an existing scene** (same canvas): add a `<section data-section="name"
style="--length: N">` inside the scene, then use `['name', t]` points in that
scene's timeline.

**As a new scene** (new visuals):

1. Add markup in `index.html` under "Add new scenes / sections below":
   ```html
   <div class="scene" data-scene="my-scene">
     <div class="scene-stage"><!-- visuals --></div>
     <section class="scene-section" data-section="my-section" style="--length: 2"></section>
   </div>
   ```
2. Add styles in `css/sections/my-scene.css` and link it in `index.html`.
   If the scene has a dark background, add `data-dark` to its `.scene` element:
   the wordmark and sign in turn light while it is at the top of the screen.
3. Create `js/scenes/my-scene/my-scene.js` returning
   `{ init, resize, update(now, dt) }` (see `globe-scene.js`).
4. Import it in `js/main.js` and add it to `SCENES`.

## Credits

- Satellite picture of the UK (`media/uk/satellite.jpg`): NASA Blue Marble with
  shaded relief, from NASA's Global Imagery Browse Services (GIBS). NASA imagery
  is free to use; please credit NASA.
- Map outlines: Natural Earth (public domain).
- Constituency boundaries (`data/uk-constituencies.json`): Source: Office for
  National Statistics licensed under the Open Government Licence v.3.0.
  Contains OS data © Crown copyright and database right 2024.
