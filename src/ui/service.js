import { drawTable, drawInstrument } from './bar-art.js';

function el(tag, cls, label) {
  const node = document.createElement(tag);
  node.className = cls;
  if (label) node.textContent = label;
  return node;
}

function button(cls, label, fn) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', () => { b.blur(); fn(); });
  return b;
}

function write(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function mountMenu(ctx, root) {
  const screen = root.querySelector('.sb-title-screen');
  const card = root.querySelector('.sb-title-card');
  const wordmark = card.querySelector('h1');
  const start = card.querySelector('.sb-primary-button');
  const training = card.querySelector('.sb-training-toggle');
  const source = card.querySelector('a');
  const hero = el('canvas','bar-table');
  hero.setAttribute('aria-hidden','true');
  drawTable(hero);
  screen.prepend(hero);
  const airport = el('div','bar-airport');
  airport.append(el('b','', 'LTN'), el('span','', 'LONDON LUTON   /   DEPARTURES'));
  const heading = el('p','bar-subtitle','BARISTA SIMULATOR');
  const choices = el('div','bar-choices');
  const mode = el('div','bar-mode');
  const detail = el('p','bar-description');
  const practice = el('select','bar-drinks');
  practice.setAttribute('aria-label','Practice drink');
  for (const drink of ctx.menu.DRINKS) {
    const option = el('option','',drink.name);
    option.value = drink.id;
    practice.append(option);
  }
  practice.value = 'latte';
  function choose(isPractice) {
    shift.setAttribute('aria-pressed',String(!isPractice));
    bench.setAttribute('aria-pressed',String(isPractice));
    practice.hidden = !isPractice;
    ctx.session.practice = isPractice ? practice.value : '';
    start.textContent = isPractice ? 'START PRACTICE' : 'START SHIFT';
    detail.textContent = isPractice ? 'Repeat one drink at your own pace. No queue or closing time.'
      : 'Run the bar from 07:00 to 15:00. Eight minutes, thirteen drinks and a morning rush.';
  }
  practice.addEventListener('change', () => choose(true));
  const shift = button('', 'Airport shift', () => choose(false));
  const bench = button('', 'Practice', () => choose(true));
  mode.append(shift,bench);
  const speed = button('bar-speed','', () => {
    ctx.session.realtime = !ctx.session.realtime;
    speed.setAttribute('aria-pressed',String(ctx.session.realtime));
    speed.lastChild.textContent = ctx.session.realtime ? 'Real time' : 'Fast';
  });
  speed.setAttribute('aria-pressed','false');
  speed.append(el('span','','Brew speed'),el('b','','Fast'));
  training.querySelector('.sb-training-toggle-label').textContent = 'Coach';
  const settings = el('div','bar-settings');
  settings.append(training, speed);
  choices.append(mode,detail,practice,settings,start);
  const footer = el('div','bar-foot');
  const classic = el('a','','Classic mode');
  classic.href = '?classic';
  source.textContent = 'GitHub';
  footer.append(classic, source);
  const keys = el('p','bar-keys');
  keys.append(el('span','bar-desktop','F   Walk to next station     /     E   Act     /     P   Pause & recipes'),
    el('span','bar-mobile','Go to walk     /     ACT to use equipment     /     Ⅱ to pause'));
  card.replaceChildren(airport, wordmark, heading, choices, keys, footer);
  choose(false);
}

function createBook(ctx, root, state) {
  const panel = el('div','bar-pause');
  panel.hidden = true;
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label','Shift paused');
  const body = el('section','bar-book');
  const sub = el('div', 'bar-book-sub','SHIFT PAUSED    /    HOUSE RECIPES');
  const title = el('h2','','At the bar');
  const recipes = el('div','bar-book-grid');
  const controls = el('p','bar-book-help',
    'Walk with WASD and aim with the mouse. F or Go walks you to the next task. Tap E or ACT once, or hold when prompted. Scroll, press Z / X or tap the arrows to select. Q discards the tool first, then the cup. L toggles the lid. R sets your cup aside and rotates open tickets. Tea keeps steeping and hot drinks cool while you work. T toggles coaching.');
  for (const [name,text] of [
    ['Espresso', 'Take the portafilter at the machine. Hold to grind 18 g, tap to distribute and hold to tamp. Lock in, start the pump, then stop at 36 g in 24–30 s. Transfer into the cup. Grind finer for fast flow, coarser for slow flow.'],
    ['Milk', 'Select whole or oat before filling. Tap once to stretch, again to submerge, then stop 2 °C early. Aim for 60–66 °C or 69–73 °C for extra hot. Wipe and purge. Hold to pour. Lower the spout with Space or the arrows around 60% and alternate Z and X for a rosetta, then release at 100%.'],
    ['Milk drinks', 'Latte takes 6–14% air, flat white 16–24%, cappuccino 27–39%. No foam takes 0–3%. Pour milk over a double. For an iced latte, scoop ice first and pour the milk cold. Decaf and extra singles use the automatic machine.'],
    ['Flavours', 'Mocha takes two measures of mocha, espresso and milk. For a caramel macchiato, add two vanilla pumps, milk, then espresso on top. Chai takes two measures plus milk. Use 16–24% air unless marked otherwise. Ticket changes override these defaults.'],
    ['Water bar', 'Top an americano with hot water. For tea, add hot water and select a tea bag. Lift it after 3–4½ minutes. Matcha takes three scoops, 45 ml water, a thorough whisk and steamed milk. Change tools at the sink.'],
    ['Cold bar', 'For cold brew, scoop ice and hold the tap to the fill line. For the caramel blend, use ice, three caramel pumps and cold milk, then blend. Finish all drinks with a lid, bag any food at the pastry case and tap the pickup tray.'],
  ]) {
    const part = el('div','');
    part.append(el('h3','',name),el('p','',text)); recipes.append(part);
  }
  const resume = button('sb-primary-button','RESUME', () => pause(false));
  const finish = button('bar-end','End session', () => {
    ctx.paused = false;
    panel.hidden = true;
    state.endShift(ctx, 'closed');
  });
  const nav = el('div','bar-book-nav');
  nav.append(resume,finish);
  body.append(sub,title,nav,controls,recipes);
  panel.append(body);
  root.append(panel);
  function pause(on) {
    if (ctx.state.phase !== 'playing' || ctx.paused === on) return;
    ctx.player.cancelInput();
    ctx.paused = on;
    panel.hidden = !on;
    ctx.bus.emit('bar:pause');
    if (on) {
      document.exitPointerLock?.();
      resume.focus({ preventScroll: true });
    } else if (!root.classList.contains('sb-touch')) {
      try { ctx.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch { /* keys still work */ }
    }
  }
  return pause;
}

function endStats(ctx, root, summary) {
  const { shots, dialled, art, best, discarded, waste } = ctx.bar.stats;
  const end = root.querySelector('.sb-end-card');
  const eyebrow = end.querySelector('.sb-end-eyebrow');
  eyebrow.textContent = ctx.session.practice ? 'PRACTICE COMPLETE'
    : summary.reason === 'walkouts' ? 'THREE WALK-OUTS' : 'END OF SHIFT';
  end.querySelectorAll('.sb-end-label')[1].textContent = 'DRINK QUALITY';
  const report = el('p','bar-summary');
  report.textContent = `${dialled} of ${shots} hand pulls dialled in    ·    ${art - ctx.bar.stats.rosettas} hearts and ${ctx.bar.stats.rosettas} rosettas    ·    Best streak ${best}    ·    ${discarded} cups and ${waste} batches discarded`;
  end.insertBefore(report, end.querySelector('.sb-primary-button'));
}

export function mountService(ctx, state) {
  const root = document.getElementById('hud');
  const { player, bus, bar } = ctx;
  root.classList.add('barista');
  mountMenu(ctx,root);
  const pause = createBook(ctx, root, state);
  const strip = el('div', 'bar-strip');
  const station = el('div','bar-station');
  const name = el('b','bar-name');
  const action = el('div','bar-action');
  const value = el('strong','bar-value');
  const detail = el('span','bar-detail');
  const track = el('div','bar-track');
  const zone = el('span','bar-band');
  const needle = el('b','bar-needle');
  track.append(zone,needle);
  const reading = el('div','bar-reading');
  reading.append(value,detail);
  const art = el('canvas','bar-dial');
  art.width = art.height = 256;
  art.setAttribute('aria-hidden','true');
  const choice = el('div','bar-select');
  const change = by => bus.emit('bar:select',{ by });
  const prev = button('','‹', () => change(-1));
  prev.setAttribute('aria-label','Previous setting');
  const next = button('','›', () => change(1));
  next.setAttribute('aria-label','Next setting');
  const setting = el('strong','');
  const switcher = button('bar-spout', 'Lower spout', () => change(1));
  choice.append(prev,setting,next);
  const line = el('div','bar-topline');
  line.append(name,choice,switcher);
  station.append(line, reading, track, action);
  strip.append(art,station);
  const panel = el('div','bar-panel');
  const go = button('bar-go', '', walk);
  const goKey = el('b','bar-shortcut','F');
  const destination = el('span','');
  go.append(goKey,destination);
  const help = button('bar-help','Ⅱ', () => pause(true));
  help.setAttribute('aria-label','Pause and recipes');
  const rotate = button('bar-rotate','R · Next ticket', () => bus.emit('bar:ticket'));
  const tools = el('div','bar-tools');
  const hints = el('span','bar-shortcuts','Z / X  Select     Q  Discard     L  Lid     P  Pause');
  tools.append(go,rotate,hints,help);
  panel.append(strip,tools); root.append(panel);
  let drawAt = -1, previousFace;
  const touch = () => root.classList.contains('sb-touch');
  const live = () => ctx.state.phase === 'playing' && !ctx.paused;
  function walk() {
    if (!live()) return;
    const id = bar.guide.station;
    if (id !== 'lid') player.focusStation(id);
  }
  bus.on('shift:start', () => {
    root.classList.toggle('bar-practice',!!ctx.session.practice);
    walk();
  });
  bus.on('shift:end', ({ summary }) => endStats(ctx,root,summary));
  addEventListener('keydown', e => {
    if (ctx.state.phase !== 'playing' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyP') { pause(!ctx.paused); e.preventDefault(); return; }
    if (!live()) return;
    if (e.code === 'KeyF') walk();
    else if (e.code === 'KeyR') bus.emit('bar:ticket');
    else if (e.code === 'KeyZ' || e.code === 'BracketLeft') change(-1);
    else if (e.code === 'KeyX' || e.code === 'BracketRight' || e.code === 'Space') change(1);
    else return;
    e.preventDefault();
  });
  let lastWheel = -Infinity;
  addEventListener('wheel', e => {
    if (!live() || !e.deltaY || e.ctrlKey || e.timeStamp - lastWheel < 100) return;
    lastWheel = e.timeStamp;
    change(Math.sign(e.deltaY));
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  window.addEventListener('blur', () => pause(true));

  function update() {
    if (!live()) return;
    const id = player.getHeldTargetId();
    const guide = bar.guide;
    const v = bar.view;
    const m = bar.instrument(id);
    const moving = player.isWalking();
    const aimed = id && !moving;
    const isMeter = Number.isFinite(m.progress);
    const painting = v.hold?.kind === 'milk' && v.jug?.stage === 'rest';
    const key = touch() ? 'ACT' : 'E';
    const showPreview = Boolean(m.visual) && (isMeter || v.cup?.volume || v.puck || v.jug);
    const nextStation = ctx.interactables.find(e => e.id === guide.station);
    go.hidden = guide.station === 'lid' || guide.station === 'wait';
    write(goKey, touch() ? 'Go' : 'F');
    write(destination, moving ? 'Walking…' : `${touch() ? 'To' : 'Walk to'} ${nextStation?.label ?? 'station'}`);
    rotate.hidden = bar.queue.length < 2 || !!v.hold;
    write(rotate, (touch() ? '' : 'R · ') + (v.cup ? 'Set aside' : 'Next ticket'));
    strip.hidden = !aimed && !isMeter && !v.jug && guide.station !== 'lid';
    if (strip.hidden) return;
    const lidStep = guide.station === 'lid' && ctx.state.training;
    write(name, lidStep ? 'Ready to close' : m.name || 'At the bar');
    const hold = m.action?.startsWith('Hold');
    const verb = m.action || '';
    const words = hold ? verb.replace('Hold', 'Hold ' + key)
      : /^(Tap|Release|Keep|Lower|Brewing)/.test(verb) || isMeter ? verb : key + '  ·  ' + verb;
    write(action, lidStep ? (touch() ? 'Tap LID' : 'L  ·  Snap on lid') : words);
    reading.hidden = !m.value && !m.detail;
    write(value,m.value);
    write(detail,m.detail);
    choice.hidden = !m.select || (painting && v.hold.lowered == null) || lidStep;
    if (!choice.hidden) write(setting, painting ? (v.hold.strokes >= 4 ? 'Rosetta' : 'Wiggle') : m.select);
    switcher.hidden = !painting || v.hold.lowered != null;
    if (painting) write(switcher, v.hold.lowered == null ? (touch() ? 'Lower spout' : 'Space · Lower spout') : 'Spout low');
    track.hidden = !isMeter;
    if (isMeter) {
      zone.style.left = m.zone[0]*100 + '%';
      zone.style.width = (m.zone[1]-m.zone[0])*100 + '%';
      needle.style.left = m.progress*100 + '%';
      track.classList.toggle('bar-good',m.good);
    }
    art.hidden = !showPreview;
    if (showPreview && (v.time >= drawAt || previousFace !== m.visual)) {
      drawInstrument(art,v,m.visual);
      previousFace = m.visual;
      drawAt = v.time + (isMeter ? 1/30 : 0.24);
    }
  }
  return { update };
}
