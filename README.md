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
  sections/westminster.css Westminster scene: full-screen picture
  sections/map-layers.css  Map layers scene: canvas, headline, layer labels
  sections/spotlight.css   Spotlight scene: dark background, headline
  sections/footer.css      Footer
js/
  main.js                  Entry point: wires everything up, runs the frame loop
  core/scroll.js           Scroll engine: section progress + smoothed scrolling
  core/utils.js            Small helpers (lerp, easing, cssVar…)
  ui/                      Page UI behaviour (progress, back-to-start, toast)
  ui/keyed-video.js        Shows a white-background video as a cut-out (not used at the moment)
  ui/card-cycle.js         Shows a stack of cards one at a time (section 1 discussion cards)
  ui/footer-menu.js        Folds the footer link lists away on phones (tap a heading to open)
  ui/play-in-view.js       Plays a looping video only while it is on screen (footer street)
  scenes/globe/
    config.js              Globe scene timings (TIMELINE), colours, settings
    geo.js                 Map data loading, detail levels, culling
    globe-scene.js         Drawing + interaction
    uk-card.js             Campaign card pinned to the UK (switched off for now)
    uk-texture.js          Satellite picture inside the UK outline in section 2
    uk-texture-worker.js   Bends that picture to fit the globe, in the background
    uk-boundaries.js       Nation borders + 650 constituency lines over that picture
    tilt.js                Leans the map back in section 2 (perspective, drawn on the canvas)
  scenes/video/
    config.js              Video timing + frame settings
    video-scene.js         Loads frames, draws the one matching the scroll position
                           (one still frame only on weak connections)
  scenes/map-layers/
    config.js              Layer list, colours, timing + how the stack is seen
    map-layers-scene.js    Draws the UK as a stack of layers that lift apart
data/uk-10m.json           Detailed UK outline (Natural Earth 1:10m)
data/uk-constituencies.json  Westminster constituencies, July 2024 (ONS, simplified TopoJSON)
data/fr-10m.json           Mainland France + Corsica outline (Natural Earth 1:10m), for section 2 after a click on France
data/fr-constituencies.json  French circonscriptions, grouped by region (data.gouv.fr, simplified TopoJSON)
fonts/Mulish/              Local Mulish font
images/                    Card + intro images
media/tiltshift/           Video frames (960, 1280, 1920px wide), made from Media_Assets/
media/people/              Looping people animations (citizens + reps, MP4 + poster; not used at the moment)
media/uk/satellite.jpg     Satellite picture of the UK for section 2 (NASA Blue Marble, see Credits)
media/fr/satellite.jpg     The same for France (after a click on France)
media/uk/atlas.jpg, relief.jpg   Close-ups of the globe's atlas and relief pictures, for section 2's ground layer
                           when the globe uses that look (the same for France in media/fr/; Natural Earth)
media/earth/               Pictures for the section 1 globe's look (`earth` in js/scenes/globe/config.js; see Credits)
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
scroll.progress('ukmap')                     // 0–1 through the "ukmap" section
scroll.between(['globe', 0.5], ['ukmap', 0.6])  // 0–1 between two points
scroll.at('ukmap', 1)                        // scroll position (px) of a point
```

Current sections, in scroll order. The number is how we refer to a section; the
name in backticks is its `data-section` in index.html. A section added between
two others gets a decimal number (1.1, 1.2 …), so the numbers of the others
never change.

| # | Section | Scene | What happens |
|---|---------|-------|--------------|
| 1 | `globe` | globe | Spinning, draggable globe; hover states; turns to face the UK. Example discussion cards (hidden for now) |
| 2 | `ukmap` | globe | Zoom into the UK; rest fades out; UK fill fades in; then the page holds on the UK map on its own (its length sets how long the hold lasts), with a headline top left. As it zooms in, the line drawing turns into a satellite picture of the UK, and the headline fades in with it (`texture` in `js/scenes/globe/config.js`). The map is then the bottom layer (Geography) of a stack: section 5's next four layers rise out of it one by one, exactly as they do in section 5 (`lift` in the timeline, drawn by `uk-layers.js`; look, gaps and names from section 5's config): Political & Civic Boundaries (a see-through sheet with the nation borders and the 650 constituencies, from `boundaries` in the globe config), Legal & Knowledge (the light blue slab) and Representatives & Decision Makers (a dot per MP), then Citizen Voices: the dots slide right and fade, a big red dot comes in beside their name (which stays put), the Citizen Voices name comes in above it (as far above as it is above Legal & Knowledge), and small pink squares bubble up from the boundaries layer, more where more people live (random spots per constituency from `uk-boundaries.js`). Each layer's name sits beside it, out to the right; on phones the map shrinks and moves left to make room for them. The UK lands in the spot where the stack builds, then zooms slowly in to it as the layers build (`push`, which carries on into section 3; it never zooms back out): on desktop a little up and left of centre (`layers.raise`, `layers.left`), on phones leaving room for the names. As it lands, the map leans back so the north runs off into the distance; it leans further whenever needed to keep the north, and then the top of the stack, below the headline (`ukTilt`, drawn by `tilt.js`). (The slow zoom in closer, `ukCloser` / `ukClose`, only runs if the layers don't rise.) Clicking the UK on the globe jumps to the finished stack. The headline stays until section 3 scrolls in |
| 3 | `video` | video | Full-screen video that plays / reverses with scrolling (frames in `media/tiltshift/`); title, subtitle and postcode search top left; three placeholder bullets appear in turn top right (bottom left on phones). |
| 4 | `westminster` | westminster | Full-screen picture of Parliament. No other content yet |
| 5 | `map-layers` | map-layers | The UK map as a stack of layers, seen from above at an angle. 1: a thin slab in soft warm tones (one per nation; the section 2 satellite picture can go here instead: `satellite` in the config). 2: a see-through sheet with the nation borders and 650 constituencies. 3: Legal & Knowledge, a light blue see-through slab with no outlines, extruded from layer 2 (its bottom sits on it, its top rises with the layer; `colours.legal`). 4: decision makers, a dot matrix in the shape of the UK with one red dot per MP (650), rising 1.4 steps (`rise`), with very thin lines fading down to layer 3; the layers under it fade back. Hovering a dot (tapping on tablets; not on phones) shows a placeholder card with the MP and 2–4 councillors. Two small buttons, bottom left under the headline, glide back and forward through the layers. When the scrolling stops partway through a layer's rise, the page glides on to finish it (or back, if it had barely started; `snap` in the config). 5: Citizen Voices, where the dots slide left and fade out while the "Representatives & Decision Makers" label slides straight across until it sits left of the map (as far from it as the layer labels on the right; on phones it moves down under the map, its picture overlapping the bottom map), then a picture of an institution (`media/decision-makers/institution.png`) fades in above it, layer 2 comes back to full strength, and small pink squares (bigger in the south, smaller in the north) bubble up from random spots on it, more where more people live (most start in a random constituency, as each has about as many people), fading in and out as they rise (they and the "Citizen Voices" label, at the height the decision makers label left, come in once the dots have gone) (`voices` in the config). 6: Collective Intelligence, a layer higher up (`rise` 1.5), where the pink squares rise on up into three square blocks in a row, level with its label, each block fills in a random order with pixels in three shades of pink (light for minority, medium for majority, deep for common ground, in all three blocks); each block fills right up, holds for a moment, then starts again (`collective` in the config). 7: Bridge Ranking, one step higher: the pink squares stop rising and the blocks fade away, then new blocks fade in all pink and still, rising with it; once it's at the top they start at once and loop more slowly: each round fades in all pink, then its minority and majority pixels fade away one by one, so the pink common ground stands out, holds, then starts again, and the blocks rise to sit level with its label; under each block, on one small line, "Common ground" in grey and how much of that block it is in deep pink, counting up as the other pixels fade away; once it's counted, the common ground pixels fly one by one straight across, then straight down into one of the people in the decision makers' picture (`bridge` in the config). On phones the whole stack fits and centres in the space between the top bar and the headlines. Orkney and Shetland are faded on the map layers (`islands`). Layers lift apart as you scroll, each with a label on the right and its own placeholder headline bottom left, which crossfade as each layer rises. Layers, colours and timing: `js/scenes/map-layers/config.js` |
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

- Satellite pictures of the UK, France and the world (`media/uk/satellite.jpg`, `media/fr/satellite.jpg`,
  `media/earth/satellite.jpg`): NASA Blue Marble with
  shaded relief, from NASA's Global Imagery Browse Services (GIBS). NASA imagery
  is free to use; please credit NASA.
- Map outlines: Natural Earth (public domain).
- Globe pictures `media/earth/atlas.jpg` (Natural Earth II with shaded relief, by Tom Patterson) and
  `media/earth/relief.jpg` (shaded relief): Natural Earth (public domain).
- Constituency boundaries (`data/uk-constituencies.json`): Source: Office for
  National Statistics licensed under the Open Government Licence v.3.0.
  Contains OS data © Crown copyright and database right 2024.
- French constituencies (`data/fr-constituencies.json`): data.gouv.fr, Contours
  géographiques des circonscriptions législatives (Licence Ouverte 2.0); regions
  from geo.api.gouv.fr.
