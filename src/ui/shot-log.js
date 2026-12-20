import { extraction } from '../game/coffee.js';

function part(tag, className, text) {
  const item = document.createElement(tag);
  item.className = className;
  item.textContent = text;
  return item;
}

// Reconstruct the trace from the settings at lock-in, including the drift at
// that moment. Adjusting the dial later cannot change the history.
function graph(shot) {
  const canvas = part('canvas', 'bar-trace', '');
  canvas.width = 460;
  canvas.height = 184;
  const c = canvas.getContext('2d');
  const x = s => 22 + s * 9;
  const y = g => 152 - Math.min(65,g) * 2.15;
  c.fillStyle = '#123a32';
  c.fillRect(0,0,460,184);
  c.fillStyle = '#235646';
  c.fillRect(x(24),8,x(30)-x(24),146);
  c.fillStyle = '#abfbc63b';
  c.fillRect(x(0),y(38.5),432,y(33.5)-y(38.5));
  c.font = '17px monospace';
  c.textAlign = 'center';
  c.fillStyle = '#d8e5d6';
  for (let n = 0; n <= 40; n += 10) c.fillText(n+'s',x(n),176);
  c.textAlign = 'left';
  c.fillText('36 g',28,y(36)-10);
  c.fillStyle = '#fcb17d';
  c.strokeStyle = '#fcb17d';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(x(0),y(0));
  for (let s = 0; s < shot.seconds; s += 0.25) c.lineTo(x(s),y(extraction(shot,s).grams));
  c.lineTo(x(shot.seconds),y(shot.grams));
  c.stroke();
  c.beginPath();
  c.arc(x(shot.seconds),y(shot.grams),6,0,2*Math.PI);
  c.fill();
  return canvas;
}

export function showShots(root, bar) {
  root.replaceChildren();
  root.append(part('p','bar-book-help',
    'Each trace shows espresso yield over time. Aim for the crossing of the green bands, about 36 g in 24–30 seconds. Compare consecutive shots and change one variable at a time.'));
  const { remaining, wasteMilk } = bar.stock;
  root.append(part('p','bar-stock',
    `${Math.round(remaining.beans)} g in hopper   ·   ${remaining.whole} ml whole   ·   ${remaining.oat} ml oat   ·   ${Math.round(wasteMilk)} ml milk left over`));
  if (!bar.log.length) {
    root.append(part('p','bar-book-help','Stop a manual shot to record its yield, timing and grind setting here.'));
  }
  for (const [index, shot] of bar.log.entries()) {
    const row = part('div','bar-shot','');
    const data = part('div','','');
    const score = Math.round(100 * shot.quality);
    const status = shot.used ? 'Transferred' : !index && bar.view.shot && !bar.view.shot.running ? 'At group' : 'Discarded';
    data.append(part('h3','',`${shot.drink}  ·  ${score}%  ·  ${status}`),
      part('p','',`Grind ${shot.dial.toFixed(1)}  ·  ${shot.dose.toFixed(1)} g in  ·  ${shot.grams.toFixed(1)} g out  ·  ${shot.seconds.toFixed(1)} s`),
      part('p','',`1:${shot.ratio.toFixed(2)}  ·  ${shot.bar.toFixed(1)} bar  ·  ${shot.force.toFixed(1)} kg tamp`),
      part('p','bar-advice',shot.advice));
    row.append(graph(shot),data);
    root.append(row);
  }
}
