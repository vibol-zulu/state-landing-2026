# Experiment: UK map layers (parked)

Section 2 version where, after the UK lands, the map tilts back
(about 12° turn, 60% height) and three semi-transparent layers rise from it,
one after another. Parked because the scroll sequence needs rethinking.

## Files

- `globe-scene.js` – full scene with the tilt + layers drawing
- `config.js` – matching settings (`TIMELINE.tilt`, `TIMELINE.layers`, `CONFIG.iso`, `CONFIG.layers`)

## To try it again

1. Copy both files over `js/scenes/globe/`.
2. In `index.html`, set the UK section to `style="--length: 4"`.

Note: these files were saved alongside the other changes of the time
(hover label, quicker UK jump, headline + postcode search). If the live
scene has changed since, merge by hand instead of copying over.
