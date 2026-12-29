// Takes the README screenshot from the throwaway test stack. The yard is fictional.
// Run it with `make screenshot`.
import { chromium } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { requireTestStack } from '../e2e/test-stack.ts';

const base = 'http://127.0.0.1:3090';
const output = 'docs/assets/editor.png';
await requireTestStack(base);
const p = (...a) => a.map(([x, y]) => ({ x, y })),
  box = (x, y, w, h) => p([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
const id = randomUUID(),
  hex = (x, y, r) =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      x: +(x + r * Math.cos((i * Math.PI) / 4)).toFixed(2),
      y: +(y + r * Math.sin((i * Math.PI) / 4)).toFixed(2),
    }));
const cars = [
  [5, 16.3, 0],
  [8, 16.3, 0],
  [11, 16.3, 0],
  [17, 16.3, 0],
  [20, 16.3, 0],
  [6, 2.7, 180],
  [9.2, 2.7, 180],
  [15.6, 2.7, 180],
  [31.2, 9, 90],
  [31.2, 12, 90],
];
const document = {
  yard: {
    schemaVersion: 1,
    id,
    name: 'Кленовий двір',
    boundary: { vertices: p([0, 0], [26, 0], [34, 5], [34, 20], [0, 20]) },
    entrances: [{ id: 'e1', kind: 'both', start: { x: 25, y: 20 }, end: { x: 30, y: 20 }, label: 'В’їзд' }],
    barriers: [{ id: 'b1', kind: 'fence', path: p([0.6, 13], [0.6, 19.4], [3, 19.4]) }],
    obstacles: [
      { id: 'o1', kind: 'building', polygon: box(3, 7.2, 13, 4.2), label: 'Будинок 1' },
      { id: 'o2', kind: 'tree', polygon: hex(21, 8.6, 1.3) },
      { id: 'o3', kind: 'tree', polygon: hex(24.4, 9.6, 1) },
      { id: 'o4', kind: 'pole', polygon: box(18, 1, 0.4, 0.4) },
    ],
    parkingZones: [
      { id: 'z1', kind: 'allowed', polygon: box(3.4, 13.4, 19, 5.8) },
      { id: 'z2', kind: 'allowed', polygon: box(4, 0.2, 13.4, 5) },
      { id: 'z3', kind: 'forbidden', polygon: box(24, 14.5, 7, 4.5), label: 'Не паркувати' },
    ],
  },
  snapshot: {
    schemaVersion: 1,
    yardId: id,
    vehicles: cars.map((_, i) => ({ id: 'c' + i, length: 4.4, width: 1.8 })),
    positions: cars.map(([x, y, h], i) => ({ vehicleId: 'c' + i, center: { x, y }, headingDeg: h })),
  },
};
const r = await fetch(base + '/api/yards', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ document }),
});
const j = await r.json();
console.log(r.status, JSON.stringify(j.error ?? j.warnings).slice(0, 600));
if (!r.ok) process.exit(1);
const b = await chromium.launch(),
  g = await b.newPage({ viewport: { width: 1360, height: 800 }, locale: 'uk-UA' });
await g.goto(base + '/yards/' + id, { waitUntil: 'networkidle' });
await g.waitForTimeout(400);
await g.screenshot({ path: output });
await b.close();
