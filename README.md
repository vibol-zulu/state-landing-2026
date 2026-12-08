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
js/
  main.js                  Entry point: wires everything up, runs the frame loop
  core/scroll.js           Scroll engine: section progress + smoothed scrolling
  core/utils.js            Small helpers (lerp, easing, cssVar…)
  ui/                      Page UI behaviour (progress, back-to-start, toast)
  scenes/globe/
    config.js              Globe scene timings (TIMELINE), colours, settings
    geo.js                 Map data loading, detail levels, culling
    globe-scene.js         Drawing + interaction
    uk-card.js             Campaign card pinned to the UK (switched off for now)
  scenes/video/
    config.js              Video timing + frame settings
    video-scene.js         Loads frames, draws the one matching the scroll position
data/uk-10m.json           Detailed UK outline (Natural Earth 1:10m)
fonts/Mulish/              Local Mulish font
images/                    Card + intro images
media/tiltshift/           Video frames (960, 1280, 1920px wide), made from Media_Assets/
experiments/               Parked ideas (e.g. UK map layers)
```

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

Current sections:

| # | Section | Scene | What happens |
|---|---------|-------|--------------|
| 1 | `globe` | globe | Spinning, draggable globe; hover states; turns to face the UK |
| 2 | `uk`    | globe | Zoom into the UK; rest fades out; UK fill fades in; headline + postcode search; three placeholder bullets appear |
| 3 | `video` | video | Full-screen video that plays / reverses with scrolling (frames in `media/tiltshift/`) |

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
3. Create `js/scenes/my-scene/my-scene.js` returning
   `{ init, resize, update(now, dt) }` (see `globe-scene.js`).
4. Import it in `js/main.js` and add it to `SCENES`.
