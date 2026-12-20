import { coffeeSurface, drizzle } from '../gfx/coffee.js';
import { mulberry32 } from '../core/rng.js';

const tau = Math.PI * 2;
function circle(c, x, y, r, color, stroke = 0) {
  if (r <= 0) return;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (stroke) { c.lineWidth = stroke; c.strokeStyle = color; c.stroke(); }
  else { c.fillStyle = color; c.fill(); }
}
function gradient(grad, stops) {
  stops.forEach(([n, color]) => grad.addColorStop(n, color));
  return grad;
}
const linear = (c, d, colors) => gradient(c.createLinearGradient(-d, -d, d, d), colors);
const radial = (c, r, colors) => gradient(c.createRadialGradient(0, 0, 0, 0, 0, r), colors);
function shadow(c, color = 'transparent', blur = 0, dx = 0, dy = 0) {
  c.shadowColor = color;
  c.shadowBlur = blur;
  c.shadowOffsetX = dx;
  c.shadowOffsetY = dy;
}

function bean(c, x, y, angle, scale, rng) {
  c.save();
  c.translate(x, y); c.rotate(angle); c.scale(scale, scale * 0.69);
  shadow(c, '#030907ba', 13, 6, 10);
  circle(c, 0, 0, 30, '#24130b');
  shadow(c);
  const lit = gradient(c.createRadialGradient(-10,-13,0,0,0,30),
    [[0,'#b77951'],[0.4,'#79432b'],[0.75,'#452217'],[1,'#200f0a']]);
  circle(c, 0, 0, 30, lit);
  for (let i = 0; i < 220; i++) {
    const a = rng() * tau, r = rng() * 27;
    circle(c, r * Math.cos(a), r * Math.sin(a), 0.35 + rng() * 1.4, rng() > 0.6 ? '#fff1d322' : '#17080339');
  }
  c.beginPath();
  c.moveTo(-29,1); c.bezierCurveTo(-10, -14, 6, 16, 29, -3);
  c.strokeStyle = '#220e08'; c.lineWidth = 5; c.stroke();
  c.translate(0, 2.6); c.lineWidth = 1.8; c.strokeStyle = '#d79859ad'; c.stroke();
  c.restore();
}

// A top-down still life for the opening menu. Render once at boot, with
// ceramic glaze, directional shadows and a raking light across the counter.
export function drawTable(canvas) {
  canvas.width = canvas.height = 1200;
  const c = canvas.getContext('2d');
  const rng = mulberry32(903);
  c.translate(600, 600);
  c.save();
  c.rotate(-0.29);
  // Folded cotton service cloth.
  shadow(c, '#09141388', 30, 0, 23);
  c.fillStyle = '#b6aa8b';
  c.fillRect(-120, -820, 990, 1800);
  shadow(c);
  c.fillStyle = linear(c, 530, [[0,'#fff8de'],[0.44,'#e1d7bd'],[0.73,'#aa9e7e'],[1,'#f4eddb']]);
  c.fillRect(-126,-820,990,1800);
  for (const [x,w] of [[-102,3],[-94,3],[-86,13],[-65,4]]) {
    c.fillStyle = '#325749';
    c.fillRect(x,-820,w,1800);
  }
  for(let n = 0; n < 640; n++) {
    c.fillStyle = rng() > 0.5 ? '#f9f1cd35' : '#3b342411';
    c.fillRect(-126+n*2,-820,1,1800);
    c.fillRect(-126,-800+n*3,990,1);
  }
  c.restore();
  c.save();
  // A ridged, glazed stoneware saucer.
  shadow(c, '#000d0ade', 90, 60, 78);
  circle(c,0,0,463,'#0c1815');
  shadow(c, '#18130799', 18, 8, 20);
  circle(c,0,0,463,linear(c,365,[[0,'#fffff6'],[0.5,'#d6d5c3'],[1,'#6a685d']]));
  shadow(c);
  circle(c,0,0,457,linear(c,310,[[0,'#817e6d'],[0.18,'#d5cfb9'],[0.74,'#d6d4c5'],[1,'#fffdf8']]));
  circle(c,0,0,454,radial(c,455,[[0,'#0a0c0bb3'],[0.58,'#1a1c0e9a'],[0.76,'#38281433'],[0.93,'#fffde813'],[1,'#fef8e422']]));
  for (const r of [423,431]) circle(c,0,0,r,'#20433c',r === 423 ? 2 : 5);
  for (let n=0; n<3600; n++) {
    const a=rng()*tau, r=305+rng()*150;
    circle(c, r*Math.cos(a),r*Math.sin(a), rng()*1.4, '#35290729');
  }
  // Cup handle with a hollow centre.
  c.rotate(0.31);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(282,-74); c.bezierCurveTo(499,-136,524,113,282,72);
  shadow(c,'#1a190db5',25,14,28);
  c.lineWidth=59; c.strokeStyle='#937f65'; c.stroke(); shadow(c);
  c.lineWidth=52; c.strokeStyle='#d9d5c3'; c.stroke();
  c.lineWidth=42; c.strokeStyle='#eeeade'; c.stroke();
  c.lineWidth=23; c.strokeStyle='#fffcf1'; c.stroke();
  c.restore();
  shadow(c,'#170f07a8',34,47,58);
  circle(c,0,0,320,'#342719');
  shadow(c);
  circle(c,0,0,323,linear(c,229,[[0,'#fffef0'],[0.35,'#fbf7e9'],[0.68,'#c9c1ae'],[1,'#978976']]));
  circle(c,0,0,316,linear(c,222,[[0,'#fff'],[0.34,'#fdfdf7'],[1,'#eeebde']]));
  circle(c,0,0,307,linear(c,214,[[0,'#746146'],[0.3,'#b8a280'],[0.93,'#fff5da']]));
  circle(c,0,0,298,'#672805');
  c.save();
  c.rotate(-0.29);
  c.drawImage(coffeeSurface('rosetta',660),-296,-296,592,592);
  c.restore();
  circle(c,0,0,296,radial(c,296,[[0,'#69390900'],[0.87,'#50260200'],[1,'#2c0f0263']]));
  c.beginPath(); c.arc(0,0,291,0.08,1.45);
  c.strokeStyle='#fff5d98a'; c.lineWidth=2.8; c.stroke();
  // Flecks of chaff and stray beans.
  for (const [x,y,a,s] of [[-447,-284,0.9,1],[-502,-212,-0.6,1.07],[-418,320,0.7,1.12],
    [-366,377,-0.4,0.99],[-485,355,1.7,0.83],[356,-371,0.38,1],[440,-303,-1.3,0.9]]) {
    bean(c,x,y,a,s,rng);
  }
  for(let i=0;i<320;i++) {
    const a = rng() * tau, r = 474 + 70*rng();
    circle(c, Math.cos(a)*r,Math.sin(a)*r,rng()*2.3,'#9e663777');
  }
}

const STEEL = [[0,'#202f34'],[0.09,'#afb7b8'],[0.17,'#fff'],[0.27,'#8f979b'],[0.48,'#252e30'],
  [0.56,'#666f6b'],[0.65,'#fff8e7'],[0.76,'#978671'],[0.96,'#d1dad9'],[1,'#3b403f']];
function ring(c, r) {
  circle(c,0,0,r,linear(c,r*0.67,STEEL));
  circle(c,0,0,r-4,linear(c,-r*0.67,STEEL));
  circle(c,0,0,r-9,'#231b15');
}
function disc(c, type, r) {
  c.drawImage(coffeeSurface(type), -r, -r, 2*r, 2*r);
}
function drawBasket(c, view) {
  const { hold, puck, time } = view;
  const dose = hold?.dose ?? puck?.dose ?? 0;
  c.fillStyle = '#151313';
  c.fillRect(-18,68,36,62);
  for (const dx of [-1,1]) {
    c.fillStyle = '#979892';
    c.fillRect(dx*91-10,-11,20,27);
  }
  ring(c,95);
  circle(c,0,0,84,radial(c,86,[[0,'#727c77'],[0.82,'#555753'],[1,'#141717']]));
  c.save();
  c.beginPath(); c.arc(0,0,83,0,tau); c.clip();
  for(let i=-80;i<81;i+=8) for(let j=-80;j<81;j+=8) circle(c,i,j,1.6,'#151c1a');
  const rand=mulberry32(1744);
  if (dose > 0) {
    const spread = Math.min(84, Math.sqrt(dose / 18) * 90);
    circle(c,0,0,spread,'#542911');
    for(let i=0; i<1900; i++) {
      const a=rand()*tau, r=Math.sqrt(rand()) * spread;
      const col = rand() > 0.6 ? '#bf764885' : '#1e0a0787';
      circle(c,r*Math.cos(a), r*Math.sin(a), rand()*2.3+0.35,col);
    }
    if (!puck?.level) circle(c,0,0,spread,radial(c,spread,[[0,'#ca774c55'],[1,'#12040195']]));
    if (hold?.kind === 'dose') for (let i=0;i<38;i++) {
      const p=(time*3+rand())%1;
      circle(c,(rand()-0.5)*(20+p*30),-132+p*145,rand()*3+1,'#ce935d');
    }
  }
  c.restore();
  if (hold?.kind === 'tamp' || puck?.force) {
    if (puck?.force) return;
    circle(c,0,0,80,linear(c,60,STEEL));
    circle(c,0,0,65,'#353733',3);
    circle(c,0,0,41,radial(c,43,[[0,'#cf8a56'],[0.7,'#703815'],[1,'#321206']]));
    circle(c,-10,-12,20,'#fff0cf26');
  }
}

function drawJug(c, view) {
  const { jug, time } = view;
  const flow = ['air','roll'].includes(jug?.stage);
  ring(c,96);
  circle(c,0,0,84,'#e2dac6');
  const rand = mulberry32(433);
  c.save();
  if (flow) {
    c.rotate(time * 2.9);
    for(let i = 0; i < 22; i++) {
      const r = 10 + i * 3.25;
      c.beginPath(); c.arc(0,0,r,i*0.31,i*0.31+2.1);
      c.lineWidth=3; c.strokeStyle='#fffef8ad'; c.stroke();
    }
    circle(c,0,0,35,radial(c,35,[[0,'#867660'],[1,'#c7bca000']]));
  }
  const count = jug ? 12 + jug.airSeconds * 40 : 0;
  for(let i=0; i<count; i++) {
    const a = rand()*tau, r=35+rand()*43;
    const x=Math.cos(a)*r, y=Math.sin(a)*r;
    const bubble = (1 + rand()*3.8) / (1 + (jug?.rollSeconds ?? 0));
    circle(c,x,y,bubble,'#b4a488');
    circle(c,x,y,bubble*0.7,'#fffdf5');
  }
  c.restore();
  c.save();
  c.rotate(-0.8); c.translate(36,0);
  c.fillStyle = gradient(c.createLinearGradient(-10,0,10,0),STEEL);
  c.fillRect(-10,-151,20,123);
  circle(c,0,-28,13,linear(c,7,STEEL));
  circle(c,0,-25,4,'#222');
  c.restore();
}

function drawPour(c, view) {
  const { hold, cup, time } = view;
  const coffee = cup?.contents.espresso;
  const matcha = cup?.flavours.includes('matcha');
  const art = hold?.lowered ?? null;
  circle(c,0,0,99,linear(c,72,[[0,'#fff'],[1,'#b9ac90']]));
  circle(c,0,0,88,'#6d381e');
  if (hold?.kind === 'drizzle' || (cup?.drizzleProgress && !view.shot)) {
    disc(c,'foam',87);
    drizzle(c,87,(cup.drizzleProgress || 0) + (hold?.kind === 'drizzle' ? hold.value : 0));
  } else if (hold && hold.kind === 'milk') {
    disc(c, coffee ? 'plain' : matcha ? 'matcha' : 'foam',87);
    if (art != null && (coffee || matcha)) {
      const r = Math.min(87, (hold.value-art)*235);
      if (r > 0) {
        c.save(); c.beginPath(); c.arc(0,0,r,0,tau); c.clip();
        disc(c, matcha ? 'matcha' : hold.strokes >= 4 ? 'rosetta' : 'heart',87);
        c.restore();
      }
    }
    const tipX = art != null ? hold.direction * 10 : 3 * Math.sin(time*9);
    c.beginPath(); c.moveTo(88,-145); c.quadraticCurveTo(55,-74,tipX,0);
    c.lineCap='round'; c.lineWidth=art != null ? 16 : 7; c.strokeStyle='#fff8dd'; c.stroke();
    circle(c, tipX,0,13,'#fff9ddae');
  } else if (view.shot || view.auto) {
    const reading = view.shot?.reading;
    const pouring = view.shot?.running || view.auto;
    const amount = reading?.grams ?? 18;
    circle(c,0,0,87,'#cfc6b4');
    if(amount > 0.1) disc(c,'crema',Math.min(87, Math.sqrt(amount)*22));
    if (pouring && amount > 0.1) {
      for(const x of [-27,27]) {
        const phase=(time*3)%1;
        circle(c,x,3,8+phase*29,`rgba(255,225,147,${0.68*(1-phase)})`,2);
        circle(c,x,3,11,'#5a240c');
        c.fillStyle = amount > 41 ? '#d68a43' : '#883811';
        c.fillRect(x-4,-134,8,138);
        c.fillStyle='#fbe2a499'; c.fillRect(x-2,-134,2,138);
      }
    }
  } else if (cup && cup.volume) {
    if (cup.art > 0.4) disc(c,cup.rosetta ? 'rosetta' : matcha ? 'matcha' : 'heart',87);
    else if (cup.crema) disc(c,'crema',87);
    else if (cup.texture) disc(c,cup.texture.foam === 'dry' ? 'foam' : 'plain',87);
    else circle(c,0,0,87,'#'+cup.color.toString(16).padStart(6,'0'));
    if (cup.iced && !cup.blended) {
      for(let i=0;i<6;i++){
        c.rotate(tau / 6); c.fillStyle='#e3f6ff80'; c.fillRect(25,-20,42,42);
        c.strokeStyle='#fdffffc4'; c.lineWidth=2; c.strokeRect(25,-20,42,42);
      }
    }
  } else circle(c,0,0,87,'#dfd4be');
}

export function drawInstrument(canvas, view, face) {
  const c = canvas.getContext('2d');
  c.clearRect(0,0,256,256);
  c.save(); c.translate(128,128);
  if (['grinder','tamp'].includes(face)) drawBasket(c,view);
  else if (['steamWand','air','roll'].includes(face)) drawJug(c,view);
  else drawPour(c,view);
  c.restore();
}
