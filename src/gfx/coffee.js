// The same procedural surface is sampled by the menu, the live pour view
// and the world-space drink. No external textures or random frame shimmer.
import { mulberry32 } from '../core/rng.js';

const clamp = x => Math.max(0, Math.min(1, x));
const sq = x => x * x;
const blend = (a, b, f) => a + (b - a) * clamp(f);
const cache = new Map();

function noiseField() {
  const rng = mulberry32(5921);
  const v = Float32Array.from({ length: 65536 }, () => rng() - 0.5);
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y);
    const u = x - i, w = y - j, k = (i + 256 * j) & 65535;
    return (v[k] * (1-u) + v[(k+1)&65535] * u) * (1-w)
      + (v[(k+256)&65535] * (1-u) + v[(k+257)&65535] * u) * w;
  };
}
const noise = noiseField();

// Signed edges of a heart pulled down through a series of ripples. The
// stroke spreads the foam at the lobes and leaves a thin stem at the tip.
function rosetta(x, y, grain, simple) {
  const wobble = noise(18*x, 18*y) * 0.009 + grain * 0.004;
  x += Math.sin(y * 6) * 0.012 + wobble;
  const a = Math.abs(x);
  const lift = Math.exp(-a * 10);
  y += 0.10 * Math.cos(x * 4) - 0.18 * lift + wobble;
  let ink = 0;
  const leaf = (centre, width, length, curl, soft) => {
    const t = a / width;
    const mid = centre - curl * t * t + lift * 0.045;
    const edge = 1 - t ** 2.6 - sq((y - mid) / length);
    return clamp(edge * soft);
  };
  if (!simple) {
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const spread = 0.335 + 0.38 * Math.sin((0.14 + 0.86*t) * Math.PI);
      const line = 0.67 - t * 0.75;
      const curl = 0.29 + 0.15 * Math.sin(2.85*t);
      ink = Math.max(ink, 0.51 * leaf(line, spread + 0.034, 0.061, curl, 2.9),
        leaf(line, spread, 0.046, curl, 5.5));
    }
  }
  const w = simple ? 0.54 : 0.33;
  const yy = (y + (simple ? -0.02 : 0.26)) / w;
  const xx = a / w;
  const h = 0.93 - xx*xx - sq(yy + 0.64 * Math.sqrt(xx));
  const rings = Math.sin(30 * h + grain * 0.35);
  ink = Math.max(ink, clamp((h + 0.13) * 9) * (0.48 + 0.15 * rings), clamp(h * 3.6));
  const stem = clamp((0.028 + 0.008 * Math.sin(y * 5) - a) * 220);
  return Math.max(ink, stem * clamp((0.70 - y)*24) * clamp((y + 0.23)*13));
}

export function surfacePixels(data, width, kind = 'rosetta') {
  const rng = mulberry32(0x315d);
  const espresso = kind === 'crema';
  const tea = kind === 'matcha';
  const foam = kind === 'foam';
  const art = !espresso && !foam && kind !== 'plain';
  let i = 0;
  for (let py = 0; py < width; py++) {
    const b = (py + 0.5) * 2 / width - 1;
    for (let px = 0; px < width; px++, i += 4) {
      const a = (px + 0.5) * 2 / width - 1;
      const r = Math.sqrt(a * a + b * b);
      if (r > 1.002) continue;
      const angle = Math.atan2(b, a);
      const grain = rng() - 0.5;
      const twist = (1 - r) * 1.7;
      const u = a * Math.cos(twist) - b * Math.sin(twist);
      const v = b * Math.cos(twist) + a * Math.sin(twist);
      const marbling = noise(u * 8, v * 8) + noise(u * 23, v * 23) * 0.43
        + noise(a * 95, b * 95) * 0.17;
      const ring = r + marbling * 0.04 + 0.014 * Math.sin(angle * 5 + r * 12);
      const ripple = Math.cos(109 * ring + Math.sin(angle * 3) * 2.6);
      const crema = Math.exp(-sq((ring - 0.91)*14));
      const shade = 0.94 - 0.09 * b - 0.035 * a - 0.23 * Math.exp((r - 1) * 18)
        + grain * 0.046 + 0.16 * Math.exp((r - 1) * 122);
      const t = clamp(0.42 + marbling * (espresso ? 0.86 : 0.44)
        + 0.12 * Math.sin(25 * ring + 3 * marbling + 2 * angle) + 0.09 * ripple + 0.29 * crema);
      const white = foam ? 0.94 : art ? rosetta(a, b, grain, kind !== 'rosetta') : 0;
      const reflect = Math.max(0, -a - b) * 12 + grain * 3;
      const red = tea ? 87 + 83*t : espresso ? 113 + 114*t : 153 + 96*t;
      const green = tea ? 121 + 64*t : espresso ? 44 + 89*t : 65 + 97*t;
      const blue = tea ? 44 + 42*t : espresso ? 9 + 38*t : 20 + 49*t;
      data[i] = blend(red, 265, white) * shade + reflect;
      data[i + 1] = blend(green, 254, white) * shade + reflect;
      data[i + 2] = blend(blue, 227, white) * shade + reflect;
      data[i + 3] = 255 * clamp((1.002 - r) * width / 2);
    }
  }
}

// Draw one continuous zig-zag, turn a quarter turn and cross it again.
// The two highlights follow the same centre line as the caramel.
export function drizzle(c, radius, amount) {
  c.save();
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.clip();
  c.rotate(-0.45);
  c.lineCap = c.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    const n = Math.floor(clamp(2 * amount - pass) * 224);
    if (n <= 0) break;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const x = 1.05 * Math.cos(7 * Math.PI * i / 224);
      const y = -1 + 2 * i / 224 + 0.019 * Math.sin(i / 4);
      if (i === 0) c.moveTo(radius * x, radius * y);
      else c.lineTo(radius * x, radius * y);
    }
    c.lineWidth = radius * 0.07;
    c.strokeStyle = '#984309c5'; c.stroke();
    c.lineWidth = radius * 0.046;
    c.strokeStyle = '#cf7024'; c.stroke();
    c.lineWidth = radius * 0.012;
    c.strokeStyle = '#ffcc83'; c.stroke();
    c.rotate(Math.PI / 2);
  }
  c.restore();
}

// Small specular beads over the crema. A higher density around the rim
// leaves the design crisp in the centre of the drink.
export function coffeeSurface(kind, width = 256) {
  const key = kind + width;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = width;
  const c = canvas.getContext('2d');
  const img = c.createImageData(width, width);
  surfacePixels(img.data, width, kind === 'caramel' ? 'foam' : kind);
  c.putImageData(img, 0, 0);
  const rand = mulberry32(342);
  for (let i = 0; i < width * 1.6; i++) {
    const a = rand() * Math.PI * 2;
    const r = (0.992 - Math.pow(rand(), 3.2) * 0.45) * width / 2;
    const x = width / 2 + r * Math.cos(a), y = width / 2 + r * Math.sin(a);
    const radius = (0.0006 + 0.0038 * rand() ** 5) * width;
    c.beginPath();
    c.arc(x, y, radius, 0, 2*Math.PI);
    c.fillStyle = 'rgba(70,32,10,0.28)';
    c.fill();
    c.beginPath();
    c.arc(x, y, radius * 0.78, 0.24, 2.3);
    c.lineWidth = radius * 0.31;
    c.strokeStyle = 'rgba(255,244,211,0.65)';
    c.stroke();
  }
  if (kind === 'caramel') {
    c.translate(width / 2, width / 2);
    drizzle(c, width / 2, 1);
  }
  cache.set(key, canvas);
  return canvas;
}
