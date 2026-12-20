// Actual Three geometry, collision boxes, movement keys, touch and raycasts.
import assert from 'node:assert/strict';
import { installDom } from './dom.js';
import * as THREE from 'three';
import { LAYOUT } from '../src/core/layout.js';
import { createBus } from '../src/core/bus.js';
import { mulberry32 } from '../src/core/rng.js';
import { createHands } from '../src/player/hands.js';
import { createPlayer } from '../src/player/controls.js';
import * as mat from '../src/gfx/materials.js';
import * as tex from '../src/gfx/textures.js';
import { buildKiosk } from '../src/world/kiosk.js';
import { buildEquipment } from '../src/world/equipment.js';
import { createBar } from '../src/game/bar.js';
import { createState, startShift, updateState } from '../src/game/state.js';
import { buildCustomers } from '../src/game/customers.js';

const dom = installDom();
const canvas = dom.makeElement('canvas');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.05, 220);
const bus = createBus();
const ctx = { THREE, scene, camera, bus, renderer: { domElement: canvas },
  mat, tex, rng: mulberry32(37), layout: LAYOUT, state: createState(), session: {} };
mat.initMaterials(ctx);
const kiosk = buildKiosk(ctx);
const equipment = buildEquipment(ctx);
ctx.interactables = equipment.interactables;
ctx.player = createPlayer(ctx, [...kiosk.colliders, ...equipment.colliders]);
scene.add(kiosk.group, equipment.group, ctx.player.object, camera);
const hands = createHands(ctx);
camera.add(hands.group);
const bar = createBar(ctx);
bar.register(ctx.interactables);
const customers = buildCustomers(ctx);
scene.add(customers.group);
scene.updateMatrixWorld(true);
startShift(ctx);
function frames(n) {
  for (let i = 0; i < n; i++) {
    ctx.player.update(1 / 60);
    hands.update(1 / 60);
    bar.update(1 / 60);
    updateState(ctx, 1 / 60);
    customers.update(1 / 60, ctx.state.tSec);
    equipment.update(1 / 60, ctx.state.tSec);
  }
}
function walk(id) {
  ctx.player.focusStation(id);
  for (let i = 0; i < 360 && ctx.player.isWalking(); i++) frames(1);
  frames(5);
  if (ctx.state.phase !== 'playing') return;
  assert.equal(ctx.player.getTargetId(), id, `${id} missed at ${camera.position.toArray()} · got ${ctx.player.getTargetId()}`);
}
for (const { id } of ctx.interactables) walk(id);
assert.equal(ctx.interactables.length, 13);
console.log('  ok   13 stations reachable through real geometry');
function key(code, down) {
  window.dispatchEvent({ type: down ? 'keydown' : 'keyup', code, preventDefault() {} });
}
function act(ticks = 3, paint = false) {
  key('KeyE', true);
  if (paint) { frames(120); bus.emit('bar:select', { by: 1 }); }
  frames(ticks - (paint ? 120 : 0));
  key('KeyE', false);
  frames(2);
}
walk('till');
act();
assert.equal(bar.queue[0]?.drink.id, 'latte');
walk('cupStack');
bus.emit('input:action', { action: 'interact', phase: 'tap' });
assert.equal(bar.view.cup.size, 'grande');
walk('espresso'); act();
walk('grinder'); act(190); act(); act(68);
walk('espresso'); act(); act(); frames(295); act(); act();
assert.equal(bar.view.cup.contents.espresso, 2);
walk('steamWand'); act(); act(); frames(109); act(); frames(235); act(); act();
const stream = hands.group.getObjectByName('pour.stream');
const surface = hands.group.getObjectByName('pour.surface');
key('KeyE',true); frames(120);
assert.ok(stream.visible && stream.scale.y > 0.1 && stream.scale.y < 0.18);
const high = stream.scale.y;
const before = surface.position.y;
bus.emit('bar:select', { by: 1 });
frames(57);
assert.ok(stream.scale.y < high * 0.5 && stream.scale.x > 1);
assert.ok(surface.position.y > before);
hands.group.updateMatrixWorld(true);
assert.ok(stream.matrixWorld.elements.every(Number.isFinite));
frames(25); key('KeyE',false); frames(2);
assert.ok(!stream.visible);
const cup = bar.view.cup;
assert.ok(cup.art >= 0.8, 'expected a painted heart');
key('KeyL', true); key('KeyL', false);
walk('handoff'); act();
assert.equal(ctx.state.served, 1);
assert.equal(bar.result.score, 1, JSON.stringify(bar.result.notes));
assert.equal(ctx.state.money, bar.result.paid);
assert.ok(ctx.state.tips > 0);
console.log('  ok   first latte from passenger to handoff, 100%, £' + ctx.state.tips + ' tip');

// Play out the rest of the shift with the same key and movement path. The
// player reads the coaching prompts and the gauges, without editing the cup,
// the machines, customer patience, inventory or the shift clock.
function choose(want) {
  const id = ctx.player.getTargetId();
  for (let n=0; n<10; n++) {
    if (bar.instrument(id).select.toLowerCase().startsWith(want.toLowerCase())) return;
    bus.emit('bar:select', {by:1});
    frames(7);
  }
  assert.fail('Missing ' + want + ' at ' + id);
}
function waitFor(done) {
  for (let n=0; n<16500; n++) {
    if (done() || ctx.state.phase !== 'playing') return;
    frames(1);
  }
  assert.fail('Timed out waiting for ' + bar.guide.label);
}
function work() {
  const {station: id} = bar.guide;
  if (id === 'lid') {
    key('KeyL',true); key('KeyL',false);
    frames(12);
    return;
  }
  if (ctx.player.getTargetId() !== id) walk(id);
  if (ctx.state.phase !== 'playing') return;
  const t = bar.target;
  const { puck, shot, tea, jug, dirtyWand, auto } = bar.view;
  if (id === 'till') {
    waitFor(() => bar.tillReady);
    return act();
  }
  if (id === 'cupStack') choose(t.size);
  if (id === 'pastry') choose(bar.queue[0].food.name);
  if (id === 'syrupRack' && bar.view.cup.contents.syrup >= t.pumps) { choose('caramel'); return act(145); }
  if (id === 'syrupRack') choose(t.flavour);
  if (id === 'espresso' && shot?.running) {
    const early = !ctx.state.training && bar.stats.shots % 4 === 1;
    waitFor(() => shot.reading.grams > (early ? 28 : 35.4) || !shot.running);
  }
  if (id === 'grinder') {
    if (!puck.dose) {
      if (bar.instrument(id).action.includes('refill')) return act(100);
      const dial = 5 - Math.min(1,Math.floor(ctx.state.tSec / 160)*0.5);
      if (bar.view.dial > dial) bus.emit('bar:select',{by:-1});
      return act(190);
    }
    if (puck.level) return act(68);
  }
  if (id === 'steamWand' && !dirtyWand) {
    if (!jug) {
      choose(t.milk);
      if (bar.instrument(id).action.includes('carton')) return act(100);
    } else if (jug.stage === 'air' || jug.stage === 'roll') {
      waitFor(() => {
        const m = bar.instrument(id);
        return m.progress >= (m.zone[0] + m.zone[1]) / 2 - 0.01;
      });
    } else if (jug.stage === 'rest' || t.iced) return act(202, !t.iced);
  }
  if (id === 'sink') {
    if (tea) waitFor(() => tea.seconds >= 210);
    else if (!bar.view.cup.contents.water) { choose('hot'); return act(148); }
    else if (t.matcha) { choose('matcha'); return act(100); }
    else choose('tea');
  }
  if (id === 'superauto') {
    if (auto) return waitFor(() => !bar.view.auto);
    choose(t.decaf ? 'decaf' : 'single');
  }
  if (id === 'blender') return act(215);
  if (id === 'coldBrewTap') return act(166);
  act();
}
let summary;
bus.on('shift:end', event => { summary = event.summary; });
function finishShift(reactionFrames) {
  summary = null;
  while (ctx.state.phase === 'playing') {
    frames(reactionFrames);
    if (ctx.state.phase === 'playing') work();
  }
}
finishShift(10);
console.log('  full shift', summary.served, 'served,', summary.lost, 'lost,', summary.accuracy,
  'quality,', bar.stock.refills, 'refills,', summary.rank);
assert.equal(summary.reason,'time');
assert.ok(summary.served >= 10);
assert.ok(summary.accuracy > 0.9);
assert.ok(bar.stock.refills > 0);

startShift(ctx);
ctx.state.training = false;
assert.equal(bar.stock.refills,0);
assert.equal(bar.log.length,0);
finishShift(48);
console.log('  coach off, early stops, 800 ms between steps',summary.served,'served,',summary.lost,
  'lost,', summary.accuracy, 'quality,', summary.reason, summary.rank);
assert.equal(summary.reason,'time');
assert.ok(summary.served >= 7);
assert.ok(summary.accuracy >= 0.7 && summary.accuracy < 1);

ctx.session.realtime = true;
startShift(ctx);
ctx.state.training = false;
finishShift(22);
console.log('  real time',summary.served,'served,',summary.lost,'lost,',summary.accuracy,'quality,',summary.reason);
assert.equal(summary.reason,'time');
assert.ok(summary.served >= 2);
