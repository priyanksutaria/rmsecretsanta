import { randomInt } from 'node:crypto';

// Shuffles everyone into one loop, each person gifting the next. So nobody draws
// themselves, everybody gets exactly one gift, and no two people draw each other.
export function draw(ids) {
  if (ids.length < 3) throw new Error('Need at least 3 people');
  const loop = [...ids];
  for (let i = loop.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [loop[i], loop[j]] = [loop[j], loop[i]];
  }
  return new Map(loop.map((id, i) => [id, loop[(i + 1) % loop.length]]));
}
