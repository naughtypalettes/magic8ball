# Ask The 8

A 3D eight ball for quick answers, drawn like a halftone print. Ask a yes-or-no question, then tap the ball or shake your phone: the ball turns to its window and a 20-sided die floats up with the answer.

- Three.js (vendored in `vendor/`, no build step)
- Halftone post-process shader: the scene renders to a texture, then each pixel becomes ink dots on a 45° grid, with hard edges (lettering, the 8, glints) kept sharp
- Shake detection through `DeviceMotion`, with the iOS permission prompt behind a "Turn on shake" button
- Sound (WebAudio slosh and chime) and haptics on Android, a sound toggle that is remembered
- Installable: add it to your home screen from the browser's share menu

## Run it locally

Any static server works:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. Shake detection needs HTTPS on a phone (GitHub Pages works).

## Change the answers

Edit the `ANSWERS` list at the top of `app.js`.

## Building on it

- `customization.js` is the one shared settings object (`localStorage` key `m8b.customization`): `get()`, `set(key, value)`, `onChange(fn)`. Keys: `color`, `halftone` (`preset`, `style`, `cellScale`, `angle`, `contrast`, `ink`, `paper`), `glow`, `stickers`. Halftone screen styles and presets are `HALFTONE_STYLES` and `HALFTONE_PRESETS` in the same file; the controls are in `halftone-ui.js`. `app.js` applies `color` and `halftone` live.
- `app.js` exports `THREE, scene, root, ball, shellMat, capMat, halftone, ask, custom` (also on `window.ask8`). Add decals to `ball`: the 8 faces +Z, the window faces -Z.
- `panel.js` is the shared Customize sheet (palette button in the header). Add your controls with `addSection({ id, title, order })`, which returns the `<section>` to fill (color uses order 10).
- `color.js` is the ball colour picker: preset swatches in `PALETTE` plus a custom colour, saved as `color`.
- The halftone pass prints two plates: a black key plate (from each pixel's value) and a colour spot plate (the pixel's hue, coverage from its saturation, screened 30° off the key). Grey things print exactly as before; anything coloured prints in colour.
- After each answer is shown the page fires `window` event `m8b:ask` with `detail: { via: 'tap' | 'shake', answer }`.
- Collector balls: `collection.js` holds the series, unlock rules and usage stats (`localStorage` keys `m8b.stats`, `m8b.collection`); `rewards.js` counts `m8b:ask` events and draws the header button, Collection sheet and unlock card. Equipping a ball merges its `ink`/`paper` into `customization.js`'s `halftone`. `window.ask8.rewards` exposes the API for testing.

## Glow

`glow.js` draws a coloured light around the ball (Customize → Glow): Halo, Rim or Neon, any colour, brightness, spread, a printed-dot or smooth finish, and an optional pulse. It flares when an answer appears. It is one transparent full-screen quad drawn after the halftone pass, on its own 15° screen so it prints like a second spot ink; the ball's outline is worked out from the camera, so there is no extra scene render. Settings live under `glow` in `customization.js` (`null` = off). `glow-ui.js` adds the controls as `#cz-glow` in the shared `<dialog id="customize">`.
