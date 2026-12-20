// House recipes and small, deterministic process models. These are game tuning
// curves, not measurements of a particular grinder, boiler or roast.
import { practiceChanges } from './orders.js';
import { getDrink, recipeFor, SIZES, sizeDelta } from './menu.js';

export const between = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const unit = x => between(x, 0, 1);
export const round = x => Math.round(x * 10) / 10;
export const capacity = id => SIZES.find(size => size.id === id)?.ml ?? 354;
export const FLAVOURS = ['vanilla', 'caramel', 'mocha', 'chai', 'matcha', 'hazelnut', 'gingerbread'];
export const AIR = { none: [0, 3], wet: [14, 22], micro: [5, 11], dry: [27, 39] };
export const targetTemp = extra => extra ? [69, 73] : [60, 66];
export const foamFor = air => air < 4 ? 'none' : air < 12.5 ? 'micro' : air < 24.5 ? 'wet' : 'dry';

export function band(x, [a, b], tolerance) {
  return unit(1 - Math.max(0, a - x, x - b) / tolerance);
}

// Higher dial numbers open the burrs. Resistance increases with bed depth
// and compaction. A tilted/uneven bed leaks even when the mean dose is right.
export function extraction(puck, seconds) {
  const { dose, dial, zero, level, force } = puck;
  const leak = (level ? 0 : 0.31) + Math.max(0, 1 - force / 12) * 0.45;
  const resistance = between(Math.exp((zero - dial) * 0.20 + (dose - 18) * 0.155 - leak), 0.38, 3.8);
  const delay = 2 + 2 * resistance;
  const wet = Math.max(0, seconds - delay);
  const rate = 1.565 / resistance;
  // Ramp after pre-infusion, then accelerate slightly as solids dissolve.
  const flow = rate * (1 - Math.exp(-wet / 1.2)) * (1 + wet / 70);
  const grams = Math.min(90, rate * (wet - 1.2 * (1 - Math.exp(-wet / 1.2))
    + (wet * wet / 2 - 1.44 * (1 - (1 + wet / 1.2) * Math.exp(-wet / 1.2))) / 70));
  const bar = Math.min(10, 9 * Math.sqrt(resistance)) * unit(seconds / 4);
  const ratio = grams / Math.max(dose, 1);
  const quality = unit(1 - 0.38 * (1 - band(ratio, [1.85, 2.15], 0.75))
    - 0.29 * (1 - band(seconds, [24, 30], 9))
    - 0.18 * (1 - band(dose, [17.5, 18.5], 2.5)) - leak);
  const advice = !level ? 'Channeling · distribute before tamping'
    : force < 11 ? 'Loose puck · tamp to at least 12 kg'
    : dose < 17.4 ? 'Low dose · aim for 18 g'
    : dose > 18.6 ? 'High dose · aim for 18 g'
    : resistance < 0.86 ? 'Fast flow · grind finer'
    : resistance > 1.18 ? 'Slow flow · grind coarser'
    : ratio < 1.85 ? 'Short yield · let it run longer'
    : ratio > 2.15 ? 'Long yield · stop sooner'
    : seconds < 24 ? 'Quick extraction · try a finer grind'
    : seconds > 30 ? 'Long extraction · try a coarser grind' : 'Balanced · sweet finish';
  return { seconds, grams, bar, flow, ratio, quality, advice, leak, dose, dial, force, level };
}

export function texture(jug) {
  // Entrain less air with oat milk. Long stretching creates larger bubbles,
  // which the rolling phase can only partially break up.
  const air = jug.airSeconds * (jug.milk === 'oat' ? 8.5 : 10);
  const foam = foamFor(air);
  const separation = Math.max(0, (jug.restSeconds || 0) - 18) / 65;
  const rough = Math.max(0, air - 39) * 0.032 + Math.max(0, 1.4 - jug.rollSeconds) * 0.45 + separation;
  const temp = jug.temp;
  return { air, foam, temp, milk: jug.milk, silk: unit(1 - rough), separation, scorched: jug.scorched || temp >= 75 };
}

export function practiceOrder(id, number, t0, options = {}) {
  const drink = getDrink(id) || getDrink('latte');
  const size = drink.size.includes(options.size) ? options.size : drink.size[0];
  const steps = recipeFor(drink, size).map(step => ({ ...step }));
  const mods = practiceChanges(drink, steps, options.change);
  return { id: 'bench-' + number, drink, name: 'PRACTICE', size, t0,
    price: drink.price + sizeDelta(size) + (mods[0]?.price || 0), patience: Infinity, patienceFrac: 1,
    steps, mods, food: null };
}

// The classic menu's "superauto" shortcut is a machine choice, not an
// ingredient. A barista can hand-pull the house double for every espresso
// drink. An extra shot is one additional single. Decaf uses its own hopper.
export function recipe(order) {
  const id = order.drink.id;
  const steps = order.steps;
  const steam = steps.find(s => s.param === 'steam');
  const syrup = steps.find(s => s.station === 'syrupRack');
  const mod = name => order.mods?.some(m => m.id === name);
  const coffee = order.drink.tags.includes('espresso');
  const flav = syrup?.note?.split(' ')[0];
  return {
    id, size: order.size, coffee, decaf: !!mod('decaf'), shots: coffee ? (mod('extraShot') ? 3 : 2) : 0,
    milk: order.drink.milk ? (mod('oat') ? 'oat' : 'whole') : null,
    foam: steam ? (mod('noFoam') ? 'none' : steam.foam ?? 'micro') : null,
    temp: targetTemp(mod('extraHot')), iced: !order.drink.hot, blended: id === 'caramelFrappuccino',
    flavour: flav, pumps: syrup?.param ?? 0, tea: id === 'breakfastTea', matcha: id === 'matchaLatte',
    water: steps.some(s => s.station === 'sink'), coldBrew: id === 'coldBrew',
    onTop: id === 'caramelMacchiato', food: order.food?.id,
  };
}

export function newCup(size) {
  return {
    size, capacity: capacity(size), volume: 0, fill: 0, foam: 0, iced: false, hot: true,
    contents: { espresso: 0, milk: 0, foam: 0, water: 0, tea: 0, ice: 0, coldBrew: 0, syrup: 0 },
    steps: [], shots: [], flavours: [], lidded: false, blended: false, art: 0, spill: 0,
  };
}

export function addLiquid(cup, ml, temp) {
  const total = ml + cup.volume;
  cup.temp = ((cup.temp ?? 20) * cup.volume + ml * temp) / Math.max(total, 1);
  cup.spill += Math.max(0, total - cup.capacity);
  cup.volume = Math.min(total, cup.capacity);
  cup.fill = cup.volume / cup.capacity;
  cup.hot = !cup.iced && cup.temp > 38;
}

export function grade(order, cup, elapsed) {
  const target = recipe(order);
  const c = cup.contents;
  const issues = [];
  let score = 1;
  function fault(code, label, cost, advice) {
    issues.push({ code, label, cost, advice });
    score -= cost;
  }
  if (target.size !== cup.size) fault('wrongSize', 'Wrong size', 0.36, 'Check the cup size before filling.');
  if (!cup.lidded) fault('lid', 'Missing lid', 0.25, 'Snap on the lid before handoff.');
  if (!!c.ice !== target.iced) fault('ice', 'Ice', 0.35, target.iced ? 'Add ice before pouring.' : 'Leave ice out of this drink.');
  if (c.ice > 1) fault('iceCount', 'Too much ice', 0.14, 'Use a single scoop.');
  if (target.shots !== c.espresso) fault('shotCount', 'Shot count', Math.min(1, 0.35 * Math.abs(target.shots - c.espresso)),
    `Ticket wants ${target.shots} shots, cup has ${c.espresso}.`);
  if (cup.shots.some(s => !!s.decaf !== target.decaf)) fault('beans', 'Wrong beans', 1, 'Use the dedicated decaf setting for decaf orders.');
  for (const shot of cup.shots) {
    if (shot.quality < 0.995) fault('extraction', 'Extraction', 0.76 * (1 - shot.quality), shot.advice);
    if (shot.wait > 25) fault('crema', 'Faded crema', Math.min(0.15, (shot.wait - 25) / 180), 'Transfer the espresso sooner.');
  }
  if (target.milk && !cup.milk) fault('missingMilk', 'Missing milk', 1, 'Remove the lid and add milk.');
  else if ((cup.milk ?? null) !== target.milk) fault('wrongMilk', 'Wrong milk', 1, `Ticket wants ${target.milk ?? 'no'} milk.`);
  if (target.foam) {
    if (!cup.texture) fault('cold', 'Unsteamed milk', 0.5, 'Steam before pouring.');
    else {
      const m = cup.texture;
      if (m.foam !== target.foam) fault('wrongFoam', 'Foam depth', 0.24, `Aim for ${AIR[target.foam].join('–')}% air, you made ${Math.round(m.air)}%.`);
      if (m.separation) fault('silk','Separated milk', 0.18 * (1 - m.silk), 'Pour promptly after steaming.');
      else if (m.silk < 1) fault('silk', 'Large bubbles', 0.18 * (1 - m.silk), 'Submerge sooner and roll the milk.');
      const heat = m.scorched ? 0 : band(m.temp, target.temp, 12);
      if (heat < 1) fault('milkTemp', m.scorched ? 'Scorched milk' : 'Milk temperature', m.scorched ? 0.55 : 0.32 * (1 - heat),
        `Milk finished at ${Math.round(m.temp)} °C. Aim for ${target.temp.join('–')} °C including 2 °C carryover.`);
      if ((target.matcha || (target.coffee && !target.onTop)) && cup.art < 0.5 && !['none','dry'].includes(target.foam)) fault('pour', 'Pour control', 0.06, 'Lower the spout when the cup is about two-thirds full.');
    }
  } else if (cup.texture) fault('hot', 'Steamed milk', 0.35, 'Use cold milk over ice.');
  if (target.onTop && !cup.drizzle) fault('drizzle', 'Caramel finish', 0.22, 'After the shots, hold at the syrup rack to drizzle caramel over the foam.');
  if (target.onTop && !cup.onTop) fault('layers', 'Lost layers', 0.26, 'Pour the shots over the milk.');
  if (!target.onTop && cup.onTop) fault('layers', 'Shot on top', 0.14, 'Pour milk over the espresso.');
  if (c.syrup !== target.pumps || cup.flavours.some(f => f !== target.flavour))
    fault('syrup', 'Flavour or count', 0.35, target.pumps ? `Use ${target.pumps} measures of ${target.flavour}.` : 'Skip the syrup.');
  if (!!c.water !== target.water || (!!c.coldBrew !== target.coldBrew) || !!c.tea !== target.tea)
    fault('base', 'Wrong base', 0.65, 'Check water, tea and cold brew against the ticket.');
  if (target.tea && c.tea && (cup.steep < 180 || cup.steep > 270))
    fault('tea', 'Steep time', 0.26, 'Remove the bag between 3:00 and 4:30.');
  if (cup.blended !== target.blended || (target.matcha && !cup.whisked))
    fault('mix', 'Mixing', 0.28, target.matcha ? 'Whisk the matcha at the sink.' : 'Check the blender step.');
  if (target.id !== 'espresso' && cup.fill < 0.88) fault('fill', 'Short fill', Math.min(0.5, (0.88 - cup.fill) * 1.6), 'Leave only a little room under the lid.');
  if (cup.spill > 0) fault('spill', 'Overflow', Math.min(0.28, cup.spill / 150), 'Stop pouring before the rim.');
  if (cup.food !== target.food) fault('food', 'Pastry', 0.4, 'Bag the item on the ticket.');
  if (target.coffee && target.id !== 'espresso' && !target.iced && cup.temp < 48 && cup.volume > 0)
    fault('cool', 'Cold at pickup', 0.1, 'Finish and serve while hot.');
  issues.sort((a,b) => b.cost - a.cost);
  score = unit(score);
  const speed = unit(1 - elapsed / (order.patience || 90));
  const round2 = n => Math.round(n * 100) / 100;
  const payout = round2(order.price * (score >= 0.75 ? 1 : score >= 0.45 ? 0.5 : 0));
  const tip = round2(order.price * unit((score - 0.55) / 0.45) * (0.05 + speed * 0.19 + (cup.rosetta ? 0.035 : 0)));
  return { score, correct: score >= 0.8, tip, payout, paid: payout, notes: issues.map(f => f.label),
    faults: issues.map(({ code, label }) => ({ code, label })), tip_text: issues[0]?.advice || '' };
}
