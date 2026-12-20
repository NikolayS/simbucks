The suite drives the game modules against a stubbed DOM and the vendored
three.js. No packages need to be installed.

- `barista.mjs` plays all 13 drinks at both speeds, 141 size and special
  request combinations and 500 seeded orders. It also covers stock, remakes,
  overlapping machines, cooling, scorching, spills and latte art.
- `bar-walk.mjs` uses the actual kiosk meshes, station raycasts, first-person
  hands, key events, customer director and shift clock. Three runs exercise
  coached play, slower play with early extraction stops and real-time brewing.
  The scripted player reads the guide even when coaching is hidden.
- `service.mjs` checks the menu, practice loop, live readouts, pause,
  shot log and end report.
- The original harnesses cover classic recipes, movement, balance, coaching,
  syrup, foam, touch input and region boundaries.

Headless checks do not render WebGL or exercise browser pointer lock. For a
manual smoke test, start a guided shift, make the opening latte and verify
the machine display, stream and art at pickup. Check pause and the shot log
mid-shift. Try a smaller screen with touch controls, including holding ACT
and lowering the spout. Check classic mode with `?classic`.

## Running

From the repository root, run:

```sh
node test/run-all.mjs
```

To run a single harness, use:

```sh
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./test/loader.mjs ./test/run.mjs
```

`--disable-warning=MODULE_TYPELESS_PACKAGE_JSON` is optional and only silences Node's typeless-package warning for the `src/` files (the repo has no root `package.json` by design), while `--import` is required.

## Gotchas

1. The `--import ./test/loader.mjs` flag is mandatory when invoking a harness directly. `loader.mjs` installs a `node:module` resolve hook that maps the bare `three` specifier and `three/addons/` to `vendor/`. Without it the bare specifier does not resolve and the harness dies on its first import. There is no `node_modules` and none should be added.
2. `touchLookSensitivity` in `src/player/controls.js` (currently `0.0042`) is hard-coded into two assertions in `play2-touch.mjs`: `input:look turns the camera with no pointer lock` (line 81) and `dragging the bare canvas looks around` (line 346). Retuning that constant for real-device feel will fail both checks until the expected numbers in those two lines move with it.
3. Do not use bare `node --test`. Node's test runner auto-discovers every file under a `test/` directory and would run each harness without the loader, so they all fail on the `three` import. Use `run-all.mjs`.
