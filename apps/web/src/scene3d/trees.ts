import type { SceneTree } from '@spgs/yard';
import { world } from './coordinates';
import type { Parts } from './parts';

/** The same tree always looks the same. */
function random(seed: number) {
  let state = (Math.abs(Math.round(seed * 997)) % 2147483646) + 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** Leaves are flat cards cut out by the texture, spread through the crown. */
export function tree({ add, paint }: Parts, { at, kind, height, crown }: SceneTree) {
  const next = random(at.x * 31 + at.y);
  const bush = kind === 'bush';
  const conifer = kind === 'conifer';
  add('shade', paint('shadow'), world(at, 0.07), [crown * 1.25, 1, crown * 1.25]);
  if (!bush) add('trunk', paint('wood'), world(at, height * 0.3), [crown * 0.09, height * 0.6, crown * 0.09]);
  const low = bush ? 0.05 : conifer ? 0.18 : 0.42;
  const radius = crown / 2;
  const cards = Math.round(Math.min(160, 30 + crown * crown * (bush ? 14 : 7)));
  const color = paint(conifer ? 'pine' : 'leaf');
  for (let i = 0; i < cards; i++) {
    const rise = next();
    const turn = next() * Math.PI * 2;
    // Round crowns bulge in the middle, conifers narrow to the top.
    const reach = conifer ? (1 - rise) * 0.9 + 0.1 : Math.sqrt(Math.max(0.12, 1 - (rise * 2 - 1) ** 2));
    const out = radius * reach * Math.sqrt(0.2 + next() * 0.8);
    const size = Math.min(1.5, crown * 0.34) * (0.8 + next() * 0.5);
    add(
      'leaf',
      color.clone().multiplyScalar(0.75 + rise * 0.35 + next() * 0.2),
      [at.x + Math.cos(turn) * out, height * (low + rise * (1 - low)), at.y + Math.sin(turn) * out],
      [size, size, size],
      next() * Math.PI * 2,
    );
  }
}
