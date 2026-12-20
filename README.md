# SIM&#10033;BUCKS

Work the bar at a coffee kiosk in London Luton Airport. Take orders, dial in the
grinder, steam milk and get each passenger the right drink before their flight.
All 13 drinks are playable in first person.

[Play the published version](https://nikolays.github.io/simbucks/). For a branch
under development, run its files locally using the instructions below.

## Start here

**Airport shift** runs from 07:00 to 15:00 in eight minutes. Turn on **Coach**
for a guided first latte, more patient passengers and help finding each station.
With coaching off, three walkouts end the shift.

**Practice** repeats a drink, size and special request of your choice. There is
no queue or closing time, and supplies refill automatically. Press **P** to
review recent espresso shots, look up recipes or finish the session.

Choose **Fast** for a compressed service pace or **Real time** for a 24–30
second double and a 3–4½ minute tea steep. Both use the same eight-minute
shift clock. Real time slows the queue and adjusts the rank calculation.
The extraction, milk and cooling curves are game models tuned to these house
recipes. They are not calibrated to any specific equipment.

## Controls

| Input | Action |
|---|---|
| Mouse and **WASD** | Look around and move behind the bar |
| **F** | Walk to the next task and aim at it. You still operate the machine. |
| **E** or left click | Tap to act, or hold and release for a measured action |
| **Z / X** or mouse wheel | Change cup size, burr setting, milk, cold fill, flavour, programme or food |
| **Space** during a milk pour | Lower the spout to start a heart |
| **G** | Switch between the active shot and the steam wand |
| **N** | Walk to the till to take another order |
| **R** | Set the current cup aside and rotate through open tickets |
| **L** | Fit or remove the lid |
| **Q** | Discard the pitcher or basket first. With no tool out, discard the cup. |
| **P** | Pause, review the shot log, read recipes, change graphics or end the session |
| **T** | Toggle coaching |
| **Esc** | Release the pointer |

On touch screens, use **Go**, **ACT**, the setting arrows and the on-screen
spout button. Touch and hold **ACT** while using the arrows with a second finger
to draw a rosetta. The pause button also opens the recipe book.

## The first latte

1. Take the order at the till. Choose the size on the ticket and take a cup.
2. Take the portafilter from the espresso machine. At the grinder, hold for
   **18 g**, tap to distribute, then hold to tamp to **12–18 kg**.
3. Lock in, start the pump, stop near **36 g** and transfer the espresso.
   If the shot runs fast, dial finer. If it runs slowly, dial coarser. The
   grinder drifts as the shift progresses. Compare the last eight manual
   pulls in the shot log.
4. Select whole or oat milk before filling the pitcher. Adjust the cold fill
   in 25 ml steps. Too much takes longer to heat and leaves milk over.
   Tap to start steaming, tap at **14–22% air** to submerge the tip, then
   stop at **58–64 °C**. The milk gains another 2 °C after shutoff.
5. Wipe and purge the wand. Hold to pour. Lower the spout at roughly **60%**
   and release at **100%**. Alternate **Z / X** at least four times after
   lowering for a rosetta. A clean rosetta earns a tip bonus.
6. Fit the lid, bag any food at the pastry case and call the passenger at
   pickup. Knock out the puck and flush before the next manual shot.

For a flat white use 5–11% air, for cappuccino 27–39%, and for no foam 0–3%.
Extra-hot milk should finish at 69–73 °C. Decaf and extra singles have separate
automatic programmes. For a caramel macchiato, pour the espresso over the milk,
then hold at the syrup rack on caramel to finish the lattice.

A running shot keeps flowing while you steam. Parked tea keeps steeping and
drinks cool. Watch the other machine's readout while you work. Refill beans
and milk when prompted. Wrong milk or beans require a remake. Other faults
affect payment, tips and the end-of-shift report.

## Running it locally

Any static file server will do — there is nothing to build.

```bash
git clone https://github.com/NikolayS/simbucks.git
cd simbucks
python3 -m http.server 8123
# open http://localhost:8123
```

The game uses native ES modules and vendored three.js r180. All art is drawn
procedurally and sounds are synthesised with Web Audio. The default site needs
no build step or package installation. Use a browser that supports WebGL 2.

- `?classic` loads the original station controls and scoring.
- `?seed=37` sets a reproducible starting seed for the queue.
- `?debug` surfaces module errors on screen.

To build a single HTML file that also works offline, optionally run
`bun tools/standalone.mjs` from the repository root. Open
`scratch/Simbucks.html` in a WebGL 2 browser. The exporter uses the same
entry point, CSS and vendored modules as the site.

## Project map

| Location | Responsibility |
|---|---|
| `src/game/bar.js` | Ticket queue, equipment state, independent timers and handoff |
| `src/game/coffee.js`, `supplies.js` | Extraction, milk, quantities, cooling, supplies and grading |
| `src/game/menu.js`, `orders.js` | Shared menu and special requests |
| `src/game/customers.js`, `state.js` | Passenger flow, flight rushes and shift results |
| `src/game/stations.js` | Classic mode |
| `src/player/` | Movement, interaction, hands and two-handed pour |
| `src/ui/` | Coaching, tickets, readouts, shot log and menus |
| `src/gfx/`, `src/world/`, `src/entities/` | Textures, audio, rendering, airport, machines and people |
| `src/core/` | Layout, events and seeded random numbers |

## Tests

Run `node test/run-all.mjs`. The headless suite covers recipe permutations,
timing, physical station access, complete shifts, controls and classic-mode
regressions. See [test/README.md](test/README.md) for individual harnesses
and the remaining browser checks.

## About the setting

The kiosk is modelled from two photographs of a real airport coffee bar — the
coral tube frame, the painted coffee-branch mural, the pale oak joinery, the
menu wall and the black soffit sign. **SIM&#10033;BUCKS is an original parody and
is not affiliated with, endorsed by, or connected to Starbucks Corporation or
any other company.** All marks, signage and artwork in the game are drawn from
scratch; no third-party logo or asset is reproduced.

## Licence

Apache License 2.0 — see [LICENSE](LICENSE).
three.js is bundled under the MIT licence.
