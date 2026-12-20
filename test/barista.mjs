import assert from 'node:assert/strict';
import { createBus } from '../src/core/bus.js';
import { mulberry32 } from '../src/core/rng.js';
import { DRINKS } from '../src/game/menu.js';
import { makeOrder, practiceOptions } from '../src/game/orders.js';
import { createBar } from '../src/game/bar.js';
import { AIR, extraction, practiceOrder } from '../src/game/coffee.js';

import { steamRate } from '../src/game/supplies.js';

const baseline = { level: true, dial: 5, zero: 5, force: 15, dose: 18 };
const shot = (patch = {}, t = 25) => extraction({ ...baseline, ...patch }, t);
assert.equal(shot({}, 2).grams, 0);
assert.ok(Math.abs(shot().grams - 36) < 0.4);
assert.equal(shot().quality, 1);
for (const [key, low, high] of [['dial', 3, 7], ['dose', 20, 16], ['force', 15, 5], ['level', true, false]]) {
  assert.ok(shot({ [key]: low }).grams < shot({ [key]: high }).grams, key);
  assert.ok(shot({ [key]: high }).quality < 1, key);
}
console.log('  ok   dial, dose, distribution, pressure, pre-infusion and yield');

function bench(order, realtime = false) {
  const bus = createBus();
  const ctx = { bus, session: { realtime }, state: { phase: 'playing' } };
  const bar = createBar(ctx);
  let report;
  bus.on('order:served', payload => { report = payload; });
  bus.emit('shift:start');
  bus.emit('order:new', { order });
  const act = (id, phase = 'tap') => bus.emit('interact', { id, phase });
  const change = id => bus.emit('bar:select', { by: 1, id });
  function select(id, want) {
    for (let n = 0; n < 9; n++) {
      if (bar.instrument(id).select.toLowerCase().startsWith(want.toLowerCase())) return;
      change(id);
    }
    assert.fail('Cannot select ' + want + ' at ' + id);
  }
  function hold(id, seconds, paint = false) {
    act(id, 'holdStart');
    if (paint) { bar.update(seconds * 0.6); change(id); }
    bar.update(seconds * (paint ? 0.4 : 1));
    act(id, 'holdEnd');
  }
  function double() {
    if (bar.view.dirtyGroup) act('espresso');
    act('espresso');
    hold('grinder', 3.19); act('grinder'); hold('grinder', 1.1);
    act('espresso'); act('espresso');
    bar.update(realtime ? 25 : 5);
    act('espresso'); act('espresso');
  }
  function brew() {
    const t = bar.target;
    select('cupStack', t.size);
    act('cupStack');
    if (t.iced) act('iceWell');
    if (t.pumps) {
      select('syrupRack', t.flavour);
      for (let i = 0; i < t.pumps; i++) act('syrupRack');
    }
    function coffee() {
      if (t.decaf) { select('superauto', 'decaf'); act('superauto'); bar.update(19); }
      else double();
      if (t.shots === 3) { select('superauto', 'single'); act('superauto'); bar.update(19); }
    }
    if (t.coffee && !t.onTop) coffee();
    if (t.water) hold('sink', 2.5);
    if (t.tea) {
      select('sink', 'tea'); act('sink'); bar.update(realtime ? 218 : 6); act('sink');
    }
    if (t.matcha) { select('sink', 'matcha'); hold('sink', 1.7); }
    if (t.coldBrew) hold('coldBrewTap', 2.8);
    if (t.milk) {
      select('steamWand', t.milk);
      act('steamWand');
      if (t.foam) {
        act('steamWand');
        const [min, max] = AIR[t.foam];
        const air = (min + max) / 2 / (t.milk === 'oat' ? 8.5 : 10);
        const heat = steamRate(bar.view.jug.volume, realtime);
        bar.update(air * 10 / heat);
        act('steamWand');
        bar.update(((t.temp[0] + t.temp[1]) / 2 - 7 - air * 10) / heat);
        act('steamWand'); act('steamWand');
      }
      hold('steamWand', 3.4, !!t.foam);
    }
    if (t.onTop) { coffee(); select('syrupRack','caramel'); hold('syrupRack', 2.4); }
    if (t.blended) hold('blender', 3.5);
    act('lid');
    if (t.food) { select('pastry', order.food.name); act('pastry'); }
    act('handoff');
    if (!report) act('handoff');
    const msg = () => JSON.stringify([order.short, order.mods, bar.guide, report?.notes, report?.built]);
    assert.ok(report, msg());
    assert.equal(report.score, 1, msg());
    assert.equal(bar.view.cup, null);
    assert.equal(bar.queue.length, 0);
  }
  return { act, hold, select, bar, ctx, double, brew, get report() { return report; } };
}
for (const drink of DRINKS) {
  for (const real of [false, true]) bench(practiceOrder(drink.id, 1, 0), real).brew();
}
console.log('  ok   13 menu drinks at service speed and with real-time extraction');
let drills = 0;
for (const drink of DRINKS) {
  for (const size of drink.size) {
    for (const mod of practiceOptions(drink)) {
      const order = practiceOrder(drink.id,1,0,{size,change:mod.id});
      assert.equal(order.mods[0].id,mod.id);
      assert.equal(order.size,size);
      bench(order).brew();
      drills++;
    }
  }
}
console.log('  ok  ',drills,'practice variations across sizes and special requests');
const rng = mulberry32(704);
const seen = new Set();
for (let n = 0; n < 500; n++) {
  const order = makeOrder({ rng }, 1);
  bench(order).brew();
  for (const mod of order.mods) seen.add(mod.id);
  if (order.food) seen.add(order.food.id);
}
assert.equal(seen.size, 10);
console.log('  ok   500 seeded tickets including all six modifiers and four food items');

{
  const { act, hold, bar, ctx } = bench(practiceOrder('latte', 1, 0));
  act('cupStack'); act('espresso'); hold('grinder', 1); act('drop');
  assert.ok(bar.view.cup && !bar.view.puck);
  act('espresso'); hold('grinder', 3.19); act('grinder'); hold('grinder', 1);
  act('espresso'); act('espresso');
  ctx.paused = true;
  bar.update(12);
  assert.equal(bar.view.shot.reading.seconds, 0);
  ctx.paused = false;
  bar.update(11);
  assert.equal(bar.view.shot.running, false);
  act('drop'); act('steamWand'); act('steamWand'); bar.update(12);
  assert.ok(bar.view.dirtyWand && bar.view.jug.temp > 75);
  act('drop'); act('steamWand');
  assert.ok(!bar.view.jug && !bar.view.dirtyWand && bar.view.cup);
  ctx.bus.emit('order:lost', { order: bar.queue[0] });
  assert.equal(bar.view.cup, null);
  assert.equal(bar.queue.length, 0);
  console.log('  ok   pause, runaway pump, scorch, clean-up, tool discard and walkout');
}
{
  const order = practiceOrder('icedLatte', 1, 0);
  order.mods = [{ id: 'oat' }];
  const b = bench(order);
  b.act('cupStack'); b.act('iceWell'); b.double(); b.act('steamWand'); b.hold('steamWand', 3.4);
  b.act('lid'); b.act('handoff'); b.act('handoff');
  assert.equal(b.report, undefined);
  console.log('  ok   cannot hand off dairy on an oat ticket');
}

{
  const b = bench(practiceOrder('breakfastTea', 1, 0));
  b.act('cupStack'); b.hold('sink',2.5); b.select('sink','tea'); b.act('sink');
  const original = b.bar.view.cup;
  const initial = original.temp;
  b.ctx.bus.emit('order:new', { order: practiceOrder('espresso', 2, 0) });
  b.ctx.bus.emit('bar:ticket');
  assert.equal(b.bar.target.id,'espresso');
  assert.equal(b.bar.view.cup,null);
  b.bar.update(6);
  b.ctx.bus.emit('bar:ticket');
  assert.equal(b.bar.view.cup,original);
  assert.ok(original.temp < initial);
  b.act('sink');
  assert.equal(original.steep,216);
  console.log('  ok   parked drinks cool and tea steeps across ticket switches');
}
{
  const b = bench(practiceOrder('latte', 1, 0));
  b.select('cupStack','tall'); b.act('cupStack'); b.double();
  b.act('steamWand'); b.act('steamWand'); b.bar.update(1.65);
  b.act('steamWand'); b.bar.update(3.45); b.act('steamWand'); b.act('steamWand');
  b.act('steamWand','holdStart'); b.bar.update(2);
  for (const by of [1,-1,1,-1,1]) {
    b.ctx.bus.emit('bar:select',{ by, id:'steamWand' });
    b.bar.update(0.28);
  }
  b.act('steamWand','holdEnd');
  assert.ok(b.bar.view.cup.rosetta);
  b.act('lid'); b.act('handoff');
  assert.equal(b.bar.stats.rosettas,1);
  assert.equal(b.report.score,1);
  console.log('  ok   alternating pour strokes produce a rosetta');
}
{
  const order = practiceOrder('espresso', 1, 0);
  order.mods = [{ id:'decaf' }];
  const b = bench(order);
  b.select('cupStack','short'); b.act('cupStack'); b.double();
  b.act('lid'); b.act('handoff'); b.act('handoff');
  assert.equal(b.report,undefined);
  b.act('drop'); b.act('cupStack'); b.select('superauto','decaf');
  b.act('superauto'); b.bar.update(4); b.act('lid'); b.act('handoff');
  assert.equal(b.report.score,1);
  console.log('  ok   remaking a caffeinated cup on a decaf ticket');
}

{
  const b = bench(practiceOrder('latte',1,0));
  const stock = b.bar.stock;
  b.act('cupStack'); b.act('espresso');
  stock.remaining.beans = 8;
  b.hold('grinder',0.5);
  assert.equal(stock.refills,0);
  assert.equal(b.bar.view.puck.dose,0);
  b.hold('grinder',1.65);
  b.hold('grinder',3.19);
  assert.equal(stock.used.beans,18);
  assert.equal(stock.remaining.beans,170);
  b.act('drop');
  stock.remaining.whole = 15;
  b.act('steamWand');
  assert.ok(!b.bar.view.jug);
  b.hold('steamWand',1.65);
  b.act('steamWand');
  const start = b.bar.view.jug.volume;
  b.ctx.bus.emit('bar:select',{by:1,id:'steamWand'});
  assert.equal(b.bar.view.jug.volume,start+25);
  assert.ok(steamRate(start+25,false)<steamRate(start,false));
  for(let i=0;i<15;i++) b.ctx.bus.emit('bar:select',{by:-1,id:'steamWand'});
  assert.equal(b.bar.view.jug.volume,150);
  b.act('steamWand'); b.bar.update(1); b.act('steamWand'); b.bar.update(2.7);
  b.act('steamWand'); b.act('steamWand');
  b.hold('steamWand',3.4);
  assert.ok(b.bar.view.cup.volume < 210);
  assert.equal(b.bar.guide.station,'espresso');
  assert.equal(stock.refills,2);
  assert.equal(stock.used.whole - stock.wasteMilk,150);
  console.log('  ok   stock conservation, short fill, dose and refill thresholds');
}
{
  const b = bench(practiceOrder('latte',1,0,{size:'grande'}));
  b.act('cupStack'); b.act('espresso');
  b.hold('grinder',3.19); b.act('grinder'); b.hold('grinder',1.2);
  b.act('espresso'); b.act('espresso');
  b.act('steamWand'); b.act('steamWand'); b.bar.update(1.95);
  b.act('steamWand'); b.bar.update(3.05);
  assert.ok(b.bar.view.shot.running && b.bar.view.jug.temp>40);
  b.act('espresso'); b.act('espresso');
  const log = b.bar.log[0];
  assert.ok(log.used && Math.abs(log.grams - extraction(log,log.seconds).grams)<0.001);
  assert.ok(b.bar.view.jug.stage==='roll');
  b.bar.update(56/steamRate(b.bar.view.jug.volume,false)-5);
  b.act('steamWand'); b.act('steamWand'); b.hold('steamWand',3.4,true);
  b.act('lid'); b.act('handoff');
  assert.equal(b.report.score,1);
  console.log('  ok   overlapping extraction and milk, reproducible shot trace');
}

{
  const b = bench(practiceOrder('latte',1,0,{size:'grande'}));
  b.act('cupStack'); b.double();
  b.act('steamWand'); b.act('steamWand'); b.bar.update(1.95);
  b.act('steamWand'); b.bar.update(12); b.act('steamWand');
  b.bar.update(120);
  assert.ok(b.bar.view.jug.temp < 75);
  b.hold('steamWand',3.4,true);
  assert.ok(b.bar.view.cup.texture.scorched);
  assert.equal(b.bar.view.cup.texture.silk,0);
  b.act('lid'); b.act('handoff'); b.act('handoff');
  assert.ok(b.report.notes.includes('Scorched milk'));
  assert.ok(b.report.notes.includes('Separated milk'));
  console.log('  ok   cooling cannot undo a scorch');
}
{
  const b = bench(practiceOrder('coldBrew',1,0,{size:'grande'}));
  b.act('cupStack'); b.act('iceWell'); b.hold('coldBrewTap',4.2);
  assert.ok(b.bar.view.cup.spill > 0);
  assert.equal(b.bar.view.cup.volume,b.bar.view.cup.capacity);
  b.act('lid'); b.act('handoff');
  assert.equal(b.report,undefined);
  b.act('handoff'); // confirm the spill instead of remaking
  assert.ok(b.report.notes.includes('Overflow'));
  console.log('  ok   overflowing the rim loses points');
}
