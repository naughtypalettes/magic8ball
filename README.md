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

- `customization.js` is the one shared settings object (`localStorage` key `m8b.customization`): `get()`, `set(key, value)`, `onChange(fn)`. Keys: `color`, `halftone` (`cellScale`, `angle`, `ink`, `paper`), `glow`, `stickers`. `app.js` applies `color` and `halftone` live.
- `app.js` exports `THREE, scene, root, ball, shellMat, capMat, halftone, ask, custom` (also on `window.ask8`). Add decals to `ball`: the 8 faces +Z, the window faces -Z.
- After each answer is shown the page fires `window` event `m8b:ask` with `detail: { via: 'tap' | 'shake', answer }`.
- Collector balls: `collection.js` holds the series, unlock rules and usage stats (`localStorage` keys `m8b.stats`, `m8b.collection`); `rewards.js` counts `m8b:ask` events and draws the header button, Collection sheet and unlock card. Equipping a ball merges its `ink`/`paper` into `customization.js`'s `halftone`. `window.ask8.rewards` exposes the API for testing.
