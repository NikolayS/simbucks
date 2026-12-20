// Actual Three geometry, collision boxes, movement keys, touch and raycasts.
import assert from 'node:assert/strict';
import { installDom } from './dom.js';
import * as THREE from 'three';
import { LAYOUT } from '../src/core/layout.js';
import { createBus } from '../src/core/bus.js';
import { mulberry32 } from '../src/core/rng.js';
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
const bar = createBar(ctx);
bar.register(ctx.interactables);
const customers = buildCustomers(ctx);
scene.add(customers.group);
scene.updateMatrixWorld(true);
startShift(ctx);
function frames(n) {
  for (let i = 0; i < n; i++) {
    ctx.player.update(1 / 60);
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
walk('steamWand'); act(); act(); frames(55); act(); frames(270); act(); act();
act(202, true);
const cup = bar.view.cup;
assert.ok(cup.art >= 0.8, 'expected a painted heart');
key('KeyL', true); key('KeyL', false);
walk('handoff'); act();
assert.equal(ctx.state.served, 1);
assert.equal(bar.result.score, 1, JSON.stringify(bar.result.notes));
assert.equal(ctx.state.money, bar.result.paid);
assert.ok(ctx.state.tips > 0);
console.log('  ok   first latte from passenger to handoff, 100%, £' + ctx.state.tips + ' tip');
