import { AIR, between } from './coffee.js';

// Stock is measured before aeration. Foam increases the volume in the jug
// but never the volume drawn from a carton.
export function pitcherFill(line, foam) {
  const [lo, hi] = AIR[foam] ?? [0, 0];
  const required = line / (1 + (lo + hi) / 200);
  return between(25 * Math.ceil((required + 14) / 25), 150, 600);
}

export function steamRate(ml, realtime) {
  // Larger quantities heat more slowly. Include a fixed thermal load for
  // the steel pitcher and allow for some change in wand power under load.
  return (realtime ? 2.7 : 10) * (400 / (ml + 75)) ** 0.7;
}

export function createStock() {
  const capacity = { beans: 180, whole: 2000, oat: 1000 };
  const remaining = { ...capacity };
  const used = { beans: 0, whole: 0, oat: 0 };
  const stock = {
    remaining, used, refills: 0, wasteMilk: 0,
    reset() {
      Object.assign(remaining, capacity);
      for (const key of Object.keys(used)) used[key] = 0;
      stock.refills = stock.wasteMilk = 0;
    },
    draw(key, amount) {
      if (amount > remaining[key] || amount < 0) return false;
      remaining[key] -= amount;
      used[key] += amount;
      return true;
    },
    refill(key) {
      remaining[key] += capacity[key];
      stock.refills++;
    },
  };
  return stock;
}
