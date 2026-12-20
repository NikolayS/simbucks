// DOM integration without a browser. Exercise the actual menu callbacks,
// keyboard routing, measurement view and pause/resume at a live station.
import assert from 'node:assert/strict';
import { installDom } from './dom.js';
import { createBus } from '../src/core/bus.js';
import * as menu from '../src/game/menu.js';
import * as state from '../src/game/state.js';
import * as hud from '../src/ui/hud.js';
import { createBar } from '../src/game/bar.js';
import { mountService } from '../src/ui/service.js';
import { LAYOUT } from '../src/core/layout.js';

const { makeElement, doc } = installDom();
const warnings = [];
console.warn = console.error = (...args) => warnings.push(args.join(' '));
function element(tag) {
  const e = makeElement(tag);
  const attributes = {};
  e.setAttribute = (key, text) => { attributes[key] = text; };
  e.getAttribute = key => attributes[key];
  e.classList.contains = name => e.className.split(' ').includes(name);
  e.classList.toggle = (name, active) => {
    const values = new Set(e.className.split(' '));
    if (active ?? !values.has(name)) values.add(name);
    else values.delete(name);
    e.className = [...values].join(' ');
  };
  e.classList.add = name => e.classList.toggle(name, true);
  e.classList.remove = name => e.classList.toggle(name, false);
  e.querySelectorAll = selector => e.children.flatMap(child => {
    const matches = selector[0] === '.' ? child.classList?.contains(selector.slice(1))
      : child.tagName?.toLowerCase() === selector;
    return [...(matches ? [child] : []), ...child.querySelectorAll?.(selector) ?? []];
  });
  e.querySelector = selector => e.querySelectorAll(selector)[0];
  e.append = (...items) => items.forEach(item => e.appendChild(item));
  e.prepend = item => e.children.unshift(item);
  e.replaceChildren = (...items) => { e.children.length = 0; e.append(...items); };
  e.insertBefore = (item, ref) => {
    e.children = e.children.filter(c => c !== item);
    const index = e.children.indexOf(ref);
    e.children.splice(index < 0 ? e.children.length : index,0,item);
    item.parentNode = e;
  };
  e.remove = () => e.parentNode?.removeChild(e);
  e.click = () => e.dispatchEvent({ type:'click', target:e });
  Object.defineProperty(e,'lastChild',{ get: () => e.children.at(-1) });
  return e;
}
doc.createElement = element;
const root = element('div');
doc.getElementById = id => id === 'hud' ? root : null;
const canvas = element('canvas');
let focus;
const bus = createBus();
const ctx = { bus, menu, hud, layout: LAYOUT, interactables: [], session: {}, state: state.createState(),
  renderer: { domElement: canvas },
  player: { focusStation(id) { focus = id; }, cancelInput(){}, isWalking: () => false, getHeldTargetId: () => focus } };
state.attachState(ctx);
hud.initHUD(ctx);
assert.deepEqual(warnings,[]);
const bar = createBar(ctx);
bar.register([]);
const service = mountService(ctx, state);
hud.showTitle(() => state.startShift(ctx));
const find = cls => root.querySelector('.'+cls);
const key = code => window.dispatchEvent({ type:'keydown', code, preventDefault(){} });
const act = (id=focus, phase='tap') => bus.emit('interact',{ id,phase });
function frame(seconds = 0.05) {
  bar.update(seconds);
  service.update(seconds);
  assert.deepEqual(warnings,[]);
}
find('bar-mode').children[1].click();
assert.equal(ctx.session.practice,'latte');
assert.equal(find('bar-drinks').children.length,13);
find('bar-speed').click();
assert.equal(ctx.session.realtime,true);
find('bar-speed').click();
find('sb-primary-button').click();
frame();
assert.equal(focus, 'cupStack');
assert.equal(bar.queue[0].drink.name, 'Latte');
assert.equal(find('sb-ticket-drink').textContent,'TALL  Latte');
key('KeyZ');
frame();
assert.ok(find('bar-select').children[1].textContent.startsWith('Tall'));
act();
key('KeyF');
act();
key('KeyF');
act(focus,'holdStart');
frame(3.19);
assert.equal(find('bar-value').textContent,'18.0 g');
act(focus,'holdEnd'); act(); act(focus,'holdStart'); frame(1.1); act(focus,'holdEnd');
key('KeyF'); act(); act();
frame(2); key('KeyP'); frame(20);
assert.equal(bar.view.shot.reading.seconds,10);
assert.equal(find('bar-pause').hidden,false);
key('KeyP'); frame(3);
act(); act();
key('KeyF'); act(); act(); frame(1.65); act(); frame(3.45); act(); act();
act(focus,'holdStart'); frame(2); key('Space'); frame(1.4); act(focus,'holdEnd');
act('lid'); key('KeyF'); act();
frame();
assert.equal(ctx.state.served,1);
assert.equal(bar.result.score,1);
assert.equal(bar.stats.art,1);
frame(4.1);
assert.equal(bar.queue.length,1);
assert.equal(bar.queue[0].id,'bench-2');
key('KeyP');
find('bar-log').click();
assert.equal(find('bar-journal').hidden,false);
assert.equal(find('bar-trace').width,460);
assert.ok(find('bar-advice').textContent.includes('Balanced'));
find('bar-log').click();
assert.equal(find('bar-journal').hidden,true);
find('bar-end').click();
assert.equal(ctx.state.phase,'over');
assert.ok(find('bar-summary').textContent.includes('1 of 1'));
assert.deepEqual(warnings,[]);
console.log('  ok   menu to practice, station readouts, pause, latte, repeat, end report');
