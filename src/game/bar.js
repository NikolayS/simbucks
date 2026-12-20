import { createStock, pitcherFill, steamRate } from './supplies.js';
import { FOOD, SIZES } from './menu.js';
import { AIR, FLAVOURS, addLiquid, band, between, extraction, grade, newCup, practiceOrder,
  recipe, round, texture, unit } from './coffee.js';

const SINK = ['Hot water', 'Tea bag', 'Matcha whisk'];
const AUTO = ['Single', 'Decaf double', 'Double'];
const MILK = ['whole', 'oat'];
const cycle = (items, current, by) => items[(items.indexOf(current) + by + items.length) % items.length];
const percent = n => Math.round(n * 100) + '%';
const g = n => n.toFixed(1) + ' g';
const temp = n => Math.round(n) + ' °C';
const label = n => n.charAt(0).toUpperCase() + n.slice(1);
const ready = (station, title, hint) => ({ station, label: title, hint });
const dialNumber = v => v.toFixed(1);
const FACE = {
  cupStack: 'Cups', grinder: 'Grinder', espresso: 'Group 01', steamWand: 'Steam',
  sink: 'Water bar', pastry: 'Bakery', superauto: 'Automatic', syrupRack: 'Flavours',
  iceWell: 'Ice', coldBrewTap: 'Cold brew', blender: 'Blender', till: 'Till', handoff: 'Pickup',
};

// Service is event-driven. The group, pitcher, tea and automatic machine have
// independent clocks. Steps are recorded only when ingredients reach the cup.
export function createBar(ctx) {
  const bus = ctx.bus;
  const queue = [];
  const parked = new Map();
  const log = [];
  const stock = createStock();
  let cup, puck, jug, shot, hold, auto, tea;
  let time = 0, sequence = 0, lastGuide = '', lastSound = '', voice;
  let cancelled = false;
  let dirtyGroup = false, dirtyWand = false, dial = 5, lastPull, result;
  let size = 'grande', milk = 'whole', flavour = 'vanilla', food = FOOD[0], sink = SINK[0], program = AUTO[0];
  const stats = { shots: 0, dialled: 0, art: 0, rosettas: 0, waste: 0, discarded: 0, points: 0, streak: 0, best: 0 };
  let target;
  let guide;
  let entries = [];
  let pendingPractice = 0;

  const practice = () => !!ctx.session.practice;
  const slow = () => ctx.session.realtime;
  const compress = () => slow() ? 1 : 5;
  const playing = () => ctx.state.phase === 'playing' && !ctx.paused;
  const sfx = (name, vol = 0.6) => bus.emit('sfx', { name, vol });
  const gesture = name => bus.emit('hand:gesture', { name });
  const say = (text, ok = true) => {
    bus.emit('station:feedback', { text, ok });
    if (!ok) sfx('thunk', 0.35);
  };

  function syncSound() {
    const live = !playing() ? '' : hold?.kind === 'dose' || auto ? 'grind'
      : hold?.kind === 'blend' ? 'blend' : jug?.stage === 'air' || jug?.stage === 'roll'
        ? 'steam' : shot?.running ? 'pump' : '';
    if (lastSound === live) return;
    voice?.stop?.();
    voice = live ? ctx.audio?.play?.(live, { loop: true, vol: live === 'pump' ? 0.36 : 0.65 }) : null;
    lastSound = live;
  }

  function showHands() {
    let item = null;
    if (jug) item = { kind: 'pitcher', milk: unit(jug.volume / 650 * (1 + texture(jug).air / 100)), temp: jug.temp, steaming: jug.temp > 42 };
    else if (puck && !puck.locked) item = { kind: 'portafilter', dosed: puck.dose > 0, quality: puck.level ? 1 : 0.5 };
    else if (cup && !auto) item = { ...cup, kind: 'cup' };
    bus.emit('hand:item', { item });
  }

  function syncCup() {
    if (cup) {
      const c = cup.contents;
      cup.color = c.milk ? (cup.flavours.includes('matcha') ? 0x98b36a : cup.flavours.includes('mocha') ? 0x945836
        : c.espresso || c.syrup ? 0xc58951 : 0xfaf2df) : c.tea ? 0xb05819
        : c.espresso || c.coldBrew ? 0x502415 : c.water ? 0xd9e3e1 : c.syrup ? 0xb77630 : 0xbce1ed;
      cup.foam = c.foam / cup.capacity;
      cup.crema = !!c.espresso && !c.milk && !c.water && !cup.iced;
    }
    bus.emit('cup:changed', { cup });
    showHands();
  }

  function resetWork() {
    if (jug && jug.stage !== 'cold') dirtyWand = true;
    if (jug) stock.wasteMilk += jug.volume;
    if (puck?.locked) dirtyGroup = true;
    cup = puck = jug = shot = hold = auto = tea = null;
    syncCup();
    syncSound();
  }

  function updateTicket() {
    target = queue.length ? recipe(queue[0]) : null;
    const stored = parked.get(queue[0]?.id);
    if (stored) {
      ({ cup, tea } = stored);
      parked.delete(queue[0].id);
      syncCup();
    }
    ctx.hud?.setTickets?.(queue.slice());
    refresh();
  }

  function newPracticeTicket() {
    pendingPractice = 0;
    bus.emit('order:new', { order: practiceOrder(ctx.session.practice, ++sequence, time, ctx.session.drill) });
  }

  bus.on('shift:start', () => {
    queue.length = 0;
    parked.clear();
    resetWork();
    log.length = 0;
    for (const key of Object.keys(stats)) stats[key] = 0;
    stock.reset();
    size = 'grande'; milk = MILK[0]; flavour = FLAVOURS[0]; food = FOOD[0]; sink = SINK[0]; program = AUTO[0];
    cancelled = false;
    sequence = pendingPractice = 0;
    dial = 5;
    lastPull = result = null;
    dirtyGroup = dirtyWand = false;
    time = 0;
    ctx.state.barStats = stats;
    if (practice()) newPracticeTicket();
    else updateTicket();
  });
  bus.on('shift:end', () => { ctx.player?.cancelInput?.(); syncSound(); });
  bus.on('bar:pause', syncSound);
  bus.on('order:new', ({ order }) => {
    if (!order || queue.some(o => o.id === order.id)) return;
    queue.push(order);
    updateTicket();
  });
  bus.on('order:lost', ({ order }) => {
    const i = queue.findIndex(o => o.id === order?.id);
    if (i < 0) return;
    if (i === 0) {
      if (cup) stats.discarded++;
      if (hold) cancelled = true;
      resetWork();
    }
    if (parked.delete(order.id)) stats.discarded++;
    stats.streak = 0;
    queue.splice(i, 1);
    updateTicket();
  });

  function chooseTicket() {
    if (jug || puck || auto || hold) return say('Finish the tool in use first', false);
    if (queue.length < 2) return say('No other open ticket', false);
    if (cup) {
      parked.set(queue[0].id, { cup, tea });
      cup = tea = null;
      syncCup();
    }
    queue.push(queue.shift());
    updateTicket();
    sfx('pageturn');
  }

  function change(id, by) {
    if (hold?.kind === 'milk') {
      if (hold.lowered == null) {
        hold.lowered = hold.value;
        hold.direction = by;
        hold.lastStroke = time;
        hold.strokes = 0;
        sfx('pour', 0.3);
      } else if (hold.direction !== by && time - hold.lastStroke >= 0.09 && hold.value <= 1.03) {
        hold.direction = by;
        hold.lastStroke = time;
        hold.strokes++;
      }
      return;
    }
    if (hold) return;
    if (id === 'cupStack') size = cycle(SIZES.map(s => s.id), size, by);
    else if (id === 'grinder' && !puck?.dose) dial = between(dial + 0.5 * by, 1, 9);
    else if (id === 'steamWand' && !jug && !dirtyWand) milk = cycle(MILK, milk, by);
    else if (id === 'steamWand' && jug?.stage === 'cold') {
      const volume = between(jug.volume + by * 25,150,600);
      if (volume > jug.volume && !stock.draw(milk,volume - jug.volume)) return say('Carton empty · use this fill or discard to restock', false);
      if (volume < jug.volume) stock.wasteMilk += jug.volume - volume;
      jug.volume = volume;
      showHands();
    }
    else if (id === 'syrupRack') flavour = cycle(FLAVOURS, flavour, by);
    else if (id === 'pastry') food = cycle(FOOD, food, by);
    else if (id === 'sink' && !tea) sink = cycle(SINK, sink, by);
    else if (id === 'superauto' && !auto) program = cycle(AUTO, program, by);
    else return;
    sfx('beep', 0.26);
  }

  function newPuck() {
    // Thermal drift is small and predictable over a shift. The dial persists.
    const zero = 5 - Math.min(1, Math.floor(time / 160) * 0.5);
    puck = { dose: 0, level: false, force: 0, dial, zero, locked: false };
    showHands();
    sfx('thunk');
  }

  function stopPump() {
    shot.running = false;
    shot.stopped = time;
    lastPull = shot.reading;
    stats.shots++;
    log.unshift({ ...lastPull, zero: puck.zero, drink: queue[0].drink.name, time, used: false });
    if (log.length > 8) log.pop();
    if (lastPull.quality >= 0.95) stats.dialled++;
    say(`${g(lastPull.grams)} · ${round(lastPull.seconds)} s · ${lastPull.advice}`, lastPull.quality >= 0.75);
    sfx('beep');
  }

  function transfer(reading, count, decaf = false, wait = 0) {
    cup.shots.push({ ...reading, count, decaf, wait });
    cup.contents.espresso += count;
    cup.onTop = !!cup.contents.milk && !cup.iced;
    cup.steps.push({ station: 'espresso', param: 'pull', quality: reading.quality, seconds: reading.seconds });
    addLiquid(cup, reading.grams, Math.max(42, 78 - 0.5 * wait));
    gesture('pour');
    syncCup();
    sfx('pour');
  }

  function espresso() {
    if (dirtyGroup) {
      dirtyGroup = false;
      gesture('tamp'); sfx('thunk'); sfx('pour', 0.3);
      return say('Puck out · group flushed');
    }
    if (!puck) return newPuck();
    if (!puck.force) return say('Dose, distribute and tamp at the grinder', false);
    if (!puck.locked) {
      puck.locked = true;
      showHands(); gesture('place'); sfx('thunk');
    } else if (!shot) {
      shot = { running: true, reading: extraction(puck, 0) };
      sfx('beep');
    } else if (shot.running) stopPump();
    else {
      if (shot.reading.grams < 5) return say('Almost no flow · discard with Q and grind coarser', false);
      const reading = shot.reading, wait = time - shot.stopped;
      shot = puck = null;
      if (log[0]) log[0].used = true;
      dirtyGroup = true;
      transfer(reading, 2, false, wait);
    }
  }

  function finishMilk() {
    jug.temp += 2;
    jug.stage = 'rest';
    jug.restSeconds = 0;
    jug.scorched = jug.temp >= 75;
    dirtyWand = true;
    showHands();
    sfx('beep');
  }

  function steam() {
    if (dirtyWand) {
      dirtyWand = false;
      gesture('shake'); sfx('pour', 0.35);
      return say('Wand wiped and purged');
    }
    if (!jug) {
      const volume = pitcherFill(fillLine('milk'), target.foam);
      if (stock.remaining[milk] < volume && practice()) stock.refill(milk);
      if (!stock.draw(milk,volume)) return say('Hold to open a fresh carton', false);
      jug = { milk, volume, temp: 5, stage: 'cold', airSeconds: 0, rollSeconds: 0 };
      showHands(); gesture('tap'); sfx('beep');
    } else if (jug.stage === 'cold') {
      if (cup.iced) return say('Hold to pour cold milk');
      jug.stage = 'air';
    } else if (jug.stage === 'air') {
      jug.stage = 'roll';
      sfx('pour', 0.28);
    } else if (jug.stage === 'roll') finishMilk();
    else say('Hold to pour');
  }

  function discard() {
    if (hold) hold = null;
    if (jug) {
      if (jug.stage !== 'cold') dirtyWand = true;
      stock.wasteMilk += jug.volume;
      jug = null;
      stats.waste++;
      say('Pitcher rinsed · cup kept');
    } else if (puck) {
      if (puck.dose) stats.waste++;
      if (puck.locked) dirtyGroup = true;
      shot = puck = null;
      say('Basket emptied · cup kept');
    } else if (cup) {
      stats.discarded++;
      resetWork();
      say('Cup discarded · remake this ticket');
    }
    showHands();
    sfx('thunk');
  }

  function lid() {
    if (!cup?.volume) return say('Fill the cup first', false);
    if (jug || puck || tea || auto || hold) return say('Finish the equipment step first', false);
    cup.lidded = !cup.lidded;
    sfx('pageturn'); gesture('place');
    syncCup();
  }

  function serve() {
    if (!cup?.lidded) return say('Snap the lid on first', false);
    const order = queue[0];
    if (target.milk && !cup.milk) return say('Remove lid and add ' + target.milk + ' milk', false);
    if (target.food !== cup.food) return say('Check the bakery item on the ticket', false);
    const report = grade(order, cup, time - order.t0);
    if (report.faults.some(f => f.code === 'beans' || f.code === 'wrongMilk')) {
      return say((report.faults.some(f => f.code === 'wrongMilk') ? 'Wrong milk.' : 'Wrong beans.') + ' Discard with Q and remake.', false);
    }
    // A bad cup can be remade before the passenger is charged.
    if (!report.correct && cup.warned !== true) {
      cup.warned = true;
      return say(`${report.tip_text} Q to remake or tap again to serve.`, false);
    }
    stats.points += report.score;
    stats.streak = report.score >= 0.9 ? stats.streak + 1 : 0;
    stats.best = Math.max(stats.best, stats.streak);
    if (cup.art >= 0.8) stats.art++;
    if (cup.rosetta) stats.rosettas++;
    result = { ...report, order, built: cup, until: time + 5 };
    queue.shift();
    resetWork();
    gesture('place');
    bus.emit('order:served', result);
    sfx(report.correct ? 'ding' : 'thunk');
    if (practice()) pendingPractice = 4;
    updateTicket();
  }

  function tap(id) {
    if (id === 'drop') return discard();
    if (id === 'lid') return lid();
    if (id === 'till') {
      if (!ctx.bar?.tillReady) say('Next passenger is on the way');
      return;
    }
    if (!target) return say('Take an order at the till first', false);
    if (id === 'cupStack') {
      if (cup) return lid();
      cup = newCup(size);
      gesture('place'); sfx('pageturn');
      return syncCup();
    }
    if (!cup) return say('Grab a cup first', false);
    if (id === 'handoff') return serve();
    if (id === 'pastry') {
      if (!target.food) return say('No food on this ticket');
      cup.food = food.id;
      sfx('pageturn'); gesture('tap');
      return say(food.name + ' bagged', food.id === target.food);
    }
    if (cup.lidded) return say('Remove the lid first', false);
    if (id === 'espresso' && (!jug || shot)) return espresso();
    if (id === 'grinder' && puck && !puck.locked) {
      if (!puck.dose) return say(replenish(id) ? 'Hold to refill beans' : 'Hold to dose');
      if (puck.force) return say('Lock in at the group head');
      puck.level = true;
      gesture('shake'); sfx('thunk', 0.4);
      return;
    }
    if (puck && !puck.locked) return say('Finish the basket first', false);
    if (id === 'steamWand') return steam();
    if (jug) return say('Finish the pitcher or discard it', false);
    switch (id) {
      case 'syrupRack':
        if (readyForDrizzle()) return say('Select caramel and hold to drizzle');
        if (cup.flavours.length >= 8) return say('Eight measures already', false);
        cup.flavours.push(flavour);
        cup.contents.syrup++;
        addLiquid(cup, flavour === 'matcha' ? 0 : 6, 20);
        sfx('beep', 0.3); gesture('tap');
        break;
      case 'iceWell':
        if (cup.contents.ice >= 2) return say('Ice bin limit reached', false);
        cup.contents.ice++;
        cup.iced = true;
        addLiquid(cup, cup.capacity * 0.32, 0);
        gesture('shake'); sfx('thunk');
        break;
      case 'superauto':
        auto = { remaining: slow() ? 18 : 3.6, program };
        break;
      case 'sink':
        if (tea) {
          cup.steep = tea.seconds;
          tea = null;
          sfx('pageturn');
        } else if (sink === 'Tea bag') {
          if (!cup.contents.water || cup.contents.tea) return say('Start with fresh hot water', false);
          cup.contents.tea = 1;
          tea = { seconds: 0 };
          sfx('pageturn');
        } else say('Hold to ' + (sink === 'Matcha whisk' ? 'whisk' : 'pour water'));
        break;
      default: return say(hint(id) || 'Aim at the equipment');
    }
    syncCup();
  }


  function readyForDrizzle() {
    return target?.onTop && cup?.contents.milk && cup.contents.espresso >= target.shots && !cup.drizzle;
  }

  function fillLine(kind) {
    if (kind === 'water' && target.matcha) return 45;
    const shotsLeft = Math.max(0, target.shots - cup.contents.espresso);
    const syrupLeft = Math.max(0, target.pumps - cup.contents.syrup);
    return Math.max(1, cup.capacity * 0.94 - cup.volume - shotsLeft * 18 - syrupLeft * 6);
  }

  function replenish(id) {
    if (practice() || !cup || cup.lidded) return null;
    if (id === 'grinder' && puck && !puck.dose && stock.remaining.beans < 24) return 'beans';
    if (id === 'steamWand' && (!puck || puck.locked) && !jug && !dirtyWand &&
        stock.remaining[milk] < pitcherFill(fillLine('milk'), target.foam)) return milk;
    return null;
  }

  function holdKind(id) {
    if (!cup || cup.lidded || auto) return null;
    if (replenish(id)) return 'refill';
    if (id === 'grinder' && puck && !puck.locked && !puck.force) return puck.dose ? 'tamp' : 'dose';
    if (puck && !puck.locked) return null;
    if (id === 'steamWand' && jug && !dirtyWand &&
        (jug.stage === 'rest' || (cup.iced && jug.stage === 'cold'))) return 'milk';
    if (jug) return null;
    if (id === 'syrupRack' && readyForDrizzle() && flavour === 'caramel') return 'drizzle';
    if (id === 'sink' && !tea) {
      if (sink === 'Hot water') return 'water';
      if (sink === 'Matcha whisk' && cup.contents.water && cup.flavours.includes('matcha')) return 'whisk';
    }
    if (id === 'blender' && cup.volume) return 'blend';
    if (id === 'coldBrewTap') return 'coldBrew';
    return null;
  }

  function beginHold(id, dt) {
    const kind = holdKind(id);
    if (!kind) return;
    const line = fillLine(kind);
    const seconds = {
      drizzle: 2.4, refill: 1.6, dose: 3.2, tamp: 1.2, milk: 3.4, water: 2.5, coldBrew: 2.8, whisk: 1.65, blend: 3.5,
    }[kind];
    hold = { id, kind, line, seconds, elapsed: between(dt || 0, 0, 0.25), value: 0 };
    if (kind === 'tamp') gesture('tamp');
    else if (kind === 'milk' || kind === 'water' || kind === 'coldBrew') {
      gesture('pour'); sfx('pour');
    } else gesture('shake');
    advanceHold(0);
  }

  function advanceHold(dt) {
    hold.elapsed += dt;
    hold.value = Math.min(1.28, hold.elapsed / hold.seconds);
    // Slow the grinder at the weigh-out point for the final few grams.
    if (hold.kind === 'dose') {
      hold.dose = Math.min(24, 7 * Math.min(hold.elapsed, 2.25) + 2.4 * Math.max(0, hold.elapsed - 2.25));
      hold.value = hold.dose / 18;
    }
    if (hold.kind === 'tamp') hold.force = Math.min(22, hold.elapsed * 13);
  }

  function finishHold() {
    const { id, kind, value, line, dose, force, lowered, strokes } = hold;
    hold = null;
    let ml = round(line * value);
    if (kind === 'refill') {
      const key = replenish(id);
      if (key && value >= 0.94) {
        stock.refill(key);
        sfx('pageturn');
        say(key === 'beans' ? 'Hopper refilled' : 'Fresh ' + key + ' carton open');
      } else say('Keep holding to restock', false);
    } else if (kind === 'drizzle') {
      cup.drizzleProgress = Math.min(1, (cup.drizzleProgress ?? 0) + value);
      cup.drizzle = cup.drizzleProgress >= 0.92;
      addLiquid(cup, 5 * value, 20);
      if (cup.drizzle) { say('Caramel lattice'); sfx('ding'); }
      else say('Hold again to complete the pattern');
      syncCup();
    } else if (kind === 'dose') {
      if (stock.remaining.beans < dose && practice()) stock.refill('beans');
      stock.draw('beans',round(dose));
      puck.dose = round(dose);
      puck.dial = dial;
      showHands();
      sfx('beep');
    } else if (kind === 'tamp') {
      puck.force = round(force);
      gesture('tamp'); sfx('thunk');
      if (!puck.level) say('Uneven bed · expect channeling', false);
    } else if (kind === 'milk') {
      const expansion = 1 + texture(jug).air / 100;
      const available = jug.volume * expansion;
      if (ml > available) {
        ml = available;
        if (ml < 0.93 * line) say('Pitcher empty · add more milk', false);
      }
      stock.wasteMilk += Math.max(0, jug.volume - ml / expansion);
      if (jug.stage === 'rest') {
        const m = texture(jug);
        cup.texture = m;
        cup.steps.push({ station: 'steamWand', param: 'steam', ...m });
        // Lower to paint, then lift through the centre on release.
        const contrast = cup.contents.espresso || cup.flavours.includes('matcha');
        cup.art = contrast && !cup.onTop && lowered != null && ['wet', 'micro'].includes(m.foam)
          ? m.silk * band(lowered, [0.52, 0.70], 0.32) * band(value, [0.94, 1.04], 0.2)
            * band(m.temp, [58, 73], 7) : 0;
        cup.contents.foam += round(ml * m.air / (100 + m.air));
      }
      cup.milk = cup.milk && cup.milk !== jug.milk ? 'mixed' : jug.milk;
      cup.contents.milk += ml;
      addLiquid(cup, ml, jug.temp);
      jug = null;
      if (cup.art >= 0.8 && strokes >= 4 && cup.contents.espresso) {
        cup.rosetta = true;
        say('Rosetta · clean pull-through');
      } else if (cup.art >= 0.8) say('Clean heart · silky finish');
      syncCup();
    } else if (kind === 'water' || kind === 'coldBrew') {
      cup.contents[kind] += ml;
      addLiquid(cup, ml, kind === 'water' ? 93 : 5);
      syncCup();
    } else if (kind === 'blend' || kind === 'whisk') {
      if (value >= 0.94) {
        if (kind === 'blend') cup.blended = true;
        else cup.whisked = true;
        gesture('shake'); sfx('ding');
        syncCup();
      } else say('Still lumpy · hold until smooth', false);
    }
  }

  function suggestion() {
    if (!target) return ready(practice() ? 'wait' : 'till', practice() ? 'Next round' : 'Take an order',
      practice() ? 'Review your last cup' : ctx.bar?.tillReady ? 'Tap the till to print a ticket' : 'Next passenger approaching');
    const t = target;
    if (!cup) return ready('cupStack', `Take a ${t.size} cup`, 'Select size, then tap to take');
    const c = cup.contents;
    if (cup.lidded) {
      if (t.food && t.food !== cup.food) return ready('pastry', queue[0].food.name, 'Select the item and tap to bag it');
      return ready('handoff', `Call ${queue[0].name}`, 'Tap the pickup tray to serve');
    }
    if (auto) return ready('superauto', 'Automatic running', 'Wait for the machine to finish');
    if (hold) return ready(hold.id, 'Keep holding', instrument(hold.id).action);
    if (shot?.running && jug && shot.reading.grams > 27)
      return ready('espresso', 'Stop at 36 g', 'Return to the group head and tap to stop');
    if (jug) {
      if (dirtyWand) return ready('steamWand', 'Clean the wand', 'Tap to wipe and purge before pouring');
      if (shot && !shot.running && !t.onTop && jug.stage === 'rest') return ready('espresso', 'Transfer shot', 'Pour the espresso before the milk');
      if (jug.stage === 'air') return ready('steamWand', 'Stretch the milk', `Tap at ${AIR[t.foam ?? 'micro'].join('–')}% air to submerge`);
      if (jug.stage === 'roll') return ready('steamWand', 'Roll to a gloss', `Tap at ${t.temp[0]-2}–${t.temp[1]-2} °C · allow 2 °C carryover`);
      if (jug.stage === 'cold' && !cup.iced) return ready('steamWand', 'Stretch the milk', 'Tap to start with the tip at the surface');
      return ready('steamWand', 'Pour the milk', cup.iced ? 'Hold to the fill line' : 'Hold to pour · lower spout at 60% for a heart');
    }
    if (puck) {
      if (replenish('grinder')) return ready('grinder','Refill beans','Hold to top up the hopper');
      if (!puck.dose) return ready('grinder', 'Weigh 18 g', 'Adjust grind if needed · hold to dose');
      if (!puck.force && !puck.level) return ready('grinder', 'Distribute', 'Tap to level the grounds');
      if (!puck.force) return ready('grinder', 'Tamp level', 'Hold to 12–18 kg, then release');
      if (!puck.locked) return ready('espresso', 'Lock in', 'Tap to seat the portafilter');
      if (!shot) return ready('espresso', 'Start extraction', 'Tap to start the pump');
      if (shot.running) return ready('espresso', 'Stop at 36 g', 'Tap again to stop · aim for 24–30 s');
      return ready('espresso', 'Transfer shot', 'Tap to pour or discard the shot to retry');
    }
    if (tea) return ready('sink', 'Steep the tea', 'Tap at 3:00–4:30 to remove the bag');
    if (t.iced && !c.ice) return ready('iceWell', 'Add ice', 'Tap for one scoop');
    if (c.syrup < t.pumps) return ready('syrupRack', `${label(t.flavour)} · ${c.syrup}/${t.pumps}`,
      'Select the flavour and tap once per measure');
    if (c.espresso < t.shots && (!t.onTop || c.milk)) {
      if (t.decaf || c.espresso) return ready('superauto', t.decaf ? 'Decaf double' : 'Extra single',
        'Select the programme and tap to brew');
      if (dirtyGroup) return ready('espresso', 'Clear the basket', 'Tap to knock out the puck and flush');
      return ready('espresso', 'Take portafilter', 'Tap the group head');
    }
    if (t.water && !c.water) return ready('sink', t.matcha ? 'Add 45 ml water' : 'Hot water', 'Select hot water and hold to pour');
    if (t.tea && !c.tea) return ready('sink', 'Add tea bag', 'Select tea bag and tap to steep');
    if (t.matcha && !cup.whisked) return ready('sink', 'Whisk the matcha', 'Select matcha whisk and hold until smooth');
    if (t.coldBrew && !c.coldBrew) return ready('coldBrewTap', 'Cold brew', 'Hold to the fill line');
    if (t.milk && (!c.milk || fillLine('milk') > 0.065 * cup.capacity)) {
      if (milk === t.milk && replenish('steamWand')) return ready('steamWand','Fresh carton','Hold to open the next carton');
      return ready('steamWand', dirtyWand ? 'Clean the wand' : `${label(t.milk)} milk`,
      dirtyWand ? 'Tap to wipe and purge' : 'Select milk and tap to fill the pitcher');
    }
    if (readyForDrizzle()) return ready('syrupRack', 'Caramel finish', 'Select caramel and hold to draw a lattice');
    if (t.blended && !cup.blended) return ready('blender', 'Blend', 'Hold until the ice is smooth');
    return ready('lid', 'Snap the lid on', 'Press L or tap Lid');
  }

  function selection(id) {
    if (hold?.kind === 'milk' && jug?.stage === 'rest') return hold.lowered == null ? 'Lower spout' : 'Spout low';
    if (hold || auto) return '';
    if (id === 'cupStack' && !cup) return label(size) + ' · ' + SIZES.find(s => s.id === size).ml + ' ml';
    if (id === 'grinder' && !puck?.dose) return 'Grind ' + dialNumber(dial);
    if (id === 'steamWand' && !jug && !dirtyWand) return label(milk) + ' milk';
    if (id === 'steamWand' && jug?.stage === 'cold') return jug.volume + ' ml';
    if (id === 'syrupRack') return label(flavour);
    if (id === 'sink' && !tea) return sink;
    if (id === 'pastry') return food.name;
    if (id === 'superauto') return program;
    return '';
  }

  function hint(id) {
    if (id === 'till') return ctx.bar?.tillReady ? 'Take order' : 'Waiting for passenger';
    if (!target) return 'Take an order first';
    if (id === 'cupStack') return cup ? (cup.lidded ? 'Remove lid' : 'Snap on lid') : 'Take cup';
    if (!cup) return 'Take a cup first';
    if (id === 'pastry') return 'Bag selection';
    if (id === 'handoff') return cup.lidded ? 'Call ' + queue[0].name : 'Lid the cup first';
    if (cup.lidded) return 'Remove lid to edit';
    if (auto) return 'Brewing…';
    if (replenish(id)) return id === 'grinder' ? 'Hold to refill hopper' : 'Hold to open carton';
    if (id === 'grinder') return !puck ? 'Take portafilter first' : !puck.dose ? 'Hold to dose'
      : puck.force ? 'Go to group head' : puck.level ? 'Hold to tamp' : 'Distribute grounds';
    if (id === 'espresso') return dirtyGroup ? 'Knock out & flush' : !puck ? 'Take portafilter'
      : !puck.force ? 'Grind and tamp first' : !puck.locked ? 'Lock in'
        : !shot ? 'Start pump' : shot.running ? 'Stop pump' : 'Transfer shot';
    if (id === 'steamWand') return dirtyWand ? 'Wipe & purge' : !jug ? 'Fill pitcher'
      : jug.stage === 'air' ? 'Submerge tip' : jug.stage === 'roll' ? 'Steam off'
        : jug.stage === 'rest' || cup.iced ? 'Hold to pour milk' : 'Start steam';
    if (id === 'sink') return tea ? 'Lift bag' : sink === SINK[0] ? 'Hold to pour' : sink === SINK[1] ? 'Add bag' : 'Hold to whisk';
    if (id === 'iceWell') return 'Scoop ice';
    if (id === 'syrupRack' && readyForDrizzle()) return flavour === 'caramel' ? 'Hold to drizzle' : 'Select caramel to finish';
    if (id === 'syrupRack') return 'Add one measure';
    if (id === 'coldBrewTap') return 'Hold to pour';
    if (id === 'blender') return 'Hold to blend';
    if (id === 'superauto') return 'Brew into cup';
    return '';
  }


  // A single readout feeds both the HUD and the equipment, so a keyboard
  // player and a touch player see the same physical quantities.
  function instrument(id) {
    const base = { name: FACE[id], action: hint(id), value: '', detail: '', visual: id, select: selection(id) };
    function gauge(visual, name, value, detail, action, n, max, zone) {
      return { ...base, visual, name, value, detail, action, progress: unit(n / max),
        zone: zone.map(v => unit(v / max)), good: n >= zone[0] && n <= zone[1] };
    }
    if (hold) {
      const h = hold;
      if (h.kind === 'refill') return gauge(h.id,'Restock',percent(unit(h.value)),
        h.id === 'grinder' ? 'House espresso' : label(milk) + ' milk',h.value >= 0.94 ? 'Release' : 'Keep holding',h.value,1,[0.94,1.28]);
      if (h.kind === 'drizzle') {
        const n = (cup.drizzleProgress ?? 0) + h.value;
        return gauge('drizzle','Caramel',percent(unit(n)),'Crosshatch',n >= 0.92 ? 'Release' : 'Keep holding',n,1,[0.92,1.28]);
      }
      if (h.kind === 'dose') return gauge('grinder','Dose', g(h.dose), 'Grind ' + dialNumber(dial),
        'Release at 18 g', h.dose, 24, [17.5, 18.5]);
      if (h.kind === 'tamp') return gauge('tamp','Tamp', round(h.force) + ' kg', puck.level ? 'Level bed' : 'Uneven bed',
        'Release at 12–18 kg', h.force, 22, [12, 18]);
      if (h.kind === 'whisk' || h.kind === 'blend') return gauge(h.kind, h.kind === 'whisk' ? 'Whisk' : 'Blend',
        percent(unit(h.value)), 'Mix until smooth', h.value >= 0.94 ? 'Release' : 'Keep holding', h.value, 1, [0.94, 1.28]);
      const paint = h.kind === 'milk' && jug.stage === 'rest' && !cup.iced;
      if (h.kind === 'milk' && h.line * h.value > jug.volume * (1 + texture(jug).air / 100)) {
        const actual = jug.volume * (1 + texture(jug).air / 100);
        return gauge('milk','Pitcher empty', Math.round(actual) + ' ml','Target ' + Math.round(h.line) + ' ml',
          'Release',actual,h.line*1.22,[h.line*0.945,h.line*1.04]);
      }
      return gauge(h.kind, h.kind === 'milk' ? 'Milk pour' : h.kind === 'water' ? 'Water' : 'Cold brew',
        Math.round(h.line * h.value) + ' ml', `${percent(h.value)} · ${Math.round(h.line)} ml target`,
        paint && h.lowered == null && h.value < 0.8 ? 'Lower spout at 60% · release at 100%' : h.lowered != null && paint
          ? 'Alternate left / right for a rosetta · release at 100%' : 'Release at 100%',
        h.value, 1.22, [0.945, 1.04]);
    }
    if (jug && !(shot && id === 'espresso')) {
      const m = texture(jug);
      const zone = AIR[target.foam || 'micro'];
      if (jug.stage === 'air') return gauge('air','Stretch', Math.round(m.air) + '% air',
        `${temp(m.temp)} · ${m.milk}`, `Tap at ${zone.join('–')}% to submerge`, m.air, 46, zone);
      if (jug.stage === 'roll') return gauge('roll','Roll', temp(m.temp), `${m.foam} · +2 °C after stop`,
        `Tap at ${target.temp[0]-2}–${target.temp[1]-2} °C`, m.temp, 82, target.temp.map(t => t - 2));
      return { ...base, visual: 'steamWand', name: label(m.milk) + ' milk', value: temp(m.temp),
        detail: jug.stage === 'cold' ? 'Chilled · ' + pitcherFill(fillLine('milk'),target.foam) + ' ml suggested' : m.scorched ? 'Scorched · discard' : m.foam + ' · ' + percent(m.silk) + ' silk',
        action: hint('steamWand') };
    }
    if (shot && (!id || id === 'espresso')) {
      const r = shot.reading;
      return gauge('espresso', shot.running ? (r.grams < 0.1 ? 'Pre-infusion' : 'Extraction') : 'Shot ready',
        g(r.grams), `${r.seconds.toFixed(1)} s · ${r.bar.toFixed(1)} bar · 1:${r.ratio.toFixed(1)}`,
        shot.running ? 'Tap to stop · 36 g in 24–30 s' : r.advice, r.grams, 55, [33.5, 38.5]);
    }
    if (auto) return gauge('espresso', auto.program, auto.remaining.toFixed(1) + ' s', 'Automatic', 'Brewing…',
      1 - auto.remaining / (slow() ? 18 : 3.6), 1, [0.95, 1]);
    if (tea && (!id || id === 'sink')) return gauge('tea','Steep', `${Math.floor(tea.seconds / 60)}:${String(Math.floor(tea.seconds % 60)).padStart(2,'0')}`,
      'English breakfast', 'Tap to lift at 3:00–4:30', tea.seconds, 330, [180, 270]);
    if (id === 'grinder' && puck) return { ...base, value: g(puck.dose), visual: puck.dose ? 'tamp' : 'grinder',
      detail: puck.dose ? (puck.level ? 'Level bed' : 'Loose grounds') : g(stock.remaining.beans) + ' left · ' + (lastPull?.advice || '← finer   coarser →') };
    if (id === 'steamWand' && !dirtyWand) base.detail = stock.remaining[milk] + ' ml left';
    if (id === 'syrupRack') base.detail = cup ? `${cup.flavours.length} measures in cup` : '';
    if (id === 'espresso' && puck) base.detail = `${g(puck.dose)} · ${puck.force} kg`;
    if (id === 'handoff' && cup) base.detail = `${Math.round(cup.volume)} ml · ${temp(cup.temp || 20)}`;
    if (id === 'pastry' && cup?.food) base.detail = 'Bagged · ' + FOOD.find(f => f.id === cup.food)?.name;
    return base;
  }

  function refresh() {
    guide = suggestion();
    const next = guide.station + guide.label + guide.hint;
    if (lastGuide !== next) {
      lastGuide = next;
      bus.emit('guide:step', guide);
    }
    for (const e of entries) e.hint = hint(e.id);
    syncSound();
  }

  bus.on('interact', ({ id, phase, dt }) => {
    if (!playing()) return;
    if (id === 'drop' && hold) cancelled = true;
    if (phase === 'holdStart') cancelled = false;
    if (phase === 'holdEnd' && cancelled) { cancelled = false; return; }
    if (hold && id !== hold.id && id !== 'drop') return;
    if (auto && id !== 'drop' && id !== 'till') return;
    if (phase === 'holdStart') beginHold(id, dt);
    else if (phase === 'holdEnd' && hold?.id === id && hold) finishHold();
    else if (phase === 'tap' || phase === 'holdEnd') tap(id);
    refresh();
  });

  bus.on('bar:select', ({ by, id }) => {
    if (!playing()) return;
    change(id ?? ctx.player?.getHeldTargetId(), Math.sign(by) || 1);
    refresh();
  });
  bus.on('bar:ticket', () => { if (playing()) chooseTicket(); });
  bus.on('bar:cancel', () => {
    if (hold) { hold = null; cancelled = true; refresh(); }
  });

  function advanceCup(drink, bag, dt) {
    if (drink?.volume) {
      const rate = drink.lidded ? 0.0016 : 0.0034;
      drink.temp = 20 + (drink.temp - 20) * Math.exp(-dt * rate);
    }
    if (bag) bag.seconds += dt * (slow() ? 1 : 36);
  }

  function update(dt) {
    if (!playing() || !(dt > 0) || !Number.isFinite(dt)) return;
    time += dt;
    if (pendingPractice > 0 && (pendingPractice -= dt) <= 0) newPracticeTicket();
    for (const slot of parked.values()) advanceCup(slot.cup, slot.tea, dt);
    advanceCup(cup, tea, dt);
    if (hold) advanceHold(dt);
    if (shot?.running) {
      const prev = shot.reading;
      shot.reading = extraction(puck, prev.seconds + dt * compress());
      if (prev.grams < 1 && shot.reading.grams >= 1) sfx('pour', 0.42);
      if (shot.reading.grams >= 75 || shot.reading.seconds >= 48) stopPump();
    }
    if (jug?.stage === 'rest' && hold?.kind !== 'milk') {
      jug.restSeconds += dt;
      jug.temp = 20 + (jug.temp-20) * Math.exp(-dt * 0.0035);
    }
    if (jug?.stage === 'air' || jug?.stage === 'roll') {
      const heat = steamRate(jug.volume,slow());
      jug.temp = Math.min(84, jug.temp + dt * heat);
      const delta = dt * heat / 10;
      if (jug.stage === 'air') jug.airSeconds += delta;
      else jug.rollSeconds += delta;
      if (jug.temp >= 84) finishMilk();
      showHands();
    }
    if (auto && (auto.remaining -= dt) <= 0) {
      const count = auto.program === 'Single' ? 1 : 2;
      const decaf = auto.program === 'Decaf double';
      auto = null;
      transfer({ quality: decaf || count === 1 ? 1 : 0.76, grams: 18 * count,
        seconds: 26, advice: 'Try a hand-pulled double for a fuller shot.' }, count, decaf);
    }
    refresh();
  }

  const api = {
    update,
    register(list) { entries = list; refresh(); },
    instrument, stats, stock, queue, log, tillReady: false,
    parkedCup: id => parked.get(id),
    get guide() { return guide; },
    get target() { return target; },
    get result() { return result?.until > time ? result : null; },
    get view() { return { cup, puck, jug, shot, hold, tea, dirtyGroup, dirtyWand, dial, lastPull, time, auto }; },
  };
  ctx.bar = api;
  return api;
}
