// Records the README video from the throwaway test stack. The yard is fictional.
// Run it with `make video`. Docker runs ffmpeg for the final MP4 file.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { requireTestStack, testAccount } from '../e2e/test-stack.ts';

const base = process.env.E2E_BASE_URL;
const size = { width: 1280, height: 720 };
await requireTestStack(base);

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: size,
  locale: 'en-GB',
  recordVideo: { dir: mkdtempSync(join(tmpdir(), 'spgs-video-')), size },
});
// A headless browser draws no pointer, and the captions belong to the video, not to the application.
await context.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.nonce = document.querySelector('script[nonce]')?.nonce ?? '';
    style.textContent = `
      #video-caption { position: fixed; left: 494px; bottom: 18px; transform: translateX(-50%); z-index: 99; pointer-events: none;
        max-width: 600px; width: max-content; padding: 10px 18px; border-radius: 6px; background: #21262d; color: #fff; font: 500 19px/1.35 system-ui; text-align: center; }
      #video-caption:empty { display: none; }
      #video-pointer { position: fixed; z-index: 100; pointer-events: none; width: 22px; height: 22px; margin: -2px 0 0 -3px; left: -50px; top: -50px; }`;
    document.head.append(style);
    const caption = Object.assign(document.createElement('div'), { id: 'video-caption' });
    const pointer = Object.assign(document.createElement('div'), { id: 'video-pointer' });
    pointer.innerHTML =
      '<svg viewBox="0 0 22 22"><path d="M3 2l14 8-6 1.6L8 18z" fill="#21262d" stroke="#fff" stroke-width="1.5"/></svg>';
    window.videoCaption = caption;
    document.body.append(caption, pointer);
    addEventListener(
      'pointermove',
      (e) => {
        pointer.style.left = e.clientX + 'px';
        pointer.style.top = e.clientY + 'px';
        // A modal dialog covers everything outside it.
        const parent = document.querySelector('dialog[open]') ?? document.body;
        if (pointer.parentElement !== parent || !pointer.isConnected) parent.append(caption, pointer);
      },
      true,
    );
  });
});
const page = await context.newPage();
page.setDefaultTimeout(10_000);
let at = { x: 640, y: 420 };

const wait = (seconds) => page.waitForTimeout(seconds * 1000);
/** Shows a caption long enough to read it. Actions after it run while it stays visible. */
async function say(text, seconds = 2.2) {
  // A closed dialog takes the caption with it, so it is put back first.
  await page.evaluate((value) => {
    if (!window.videoCaption.isConnected)
      (document.querySelector('dialog[open]') ?? document.body).append(window.videoCaption);
    window.videoCaption.textContent = value;
  }, text);
  await wait(seconds);
}
async function glide(x, y, steps = 22) {
  const from = at;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const eased = k * k * (3 - 2 * k);
    await page.mouse.move(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
    await page.waitForTimeout(12);
  }
  at = { x, y };
}
async function point(locator) {
  const box = await locator.boundingBox();
  await glide(box.x + box.width / 2, box.y + box.height / 2);
}
async function click(locator) {
  await point(locator);
  await wait(0.15);
  await page.mouse.click(at.x, at.y);
  await wait(0.35);
}
async function clickAt(x, y) {
  await glide(x, y);
  await page.mouse.click(x, y);
  await wait(0.25);
}
async function type(label, value) {
  const field = page.getByRole('textbox', { name: label, exact: true });
  await click(field);
  await field.fill('');
  await field.pressSequentially(value, { delay: 55 });
  await field.press('Enter');
  await wait(0.5);
}
const button = (name) => page.getByRole('button', { name, exact: true });
const tool = async (group, kind) => {
  await click(button(group));
  await click(page.getByRole('dialog').getByRole('button', { name: kind, exact: true }));
};

// Only the first request sees an empty list, so the recording starts on the first screen.
const signedIn = await page.request.post(base + '/api/auth/sign-in', { headers: { Origin: base }, data: testAccount });
if (!signedIn.ok()) throw new Error('Could not sign in to the test stack');
await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }), { times: 1 });
await page.goto(base);
await page.mouse.move(at.x, at.y);
await say('Smart Parking Green Street: a map editor for shared yards', 3);
await click(page.getByRole('link', { name: 'Yards', exact: true }));
await button('Create a yard').waitFor();

await say('Draw the outline of any yard, point by point', 1);
await click(button('Create a yard'));
const name = page.getByRole('textbox', { name: 'Yard name', exact: true });
await name.pressSequentially('Maple Court', { delay: 55 });
await click(button('Draw the outline'));
for (const [x, y] of [
  [230, 170],
  [690, 170],
  [830, 280],
  [830, 530],
  [230, 530],
])
  await clickAt(x, y);
await click(button('Done'));

await say('Set exact side lengths. Area and perimeter follow', 1);
await click(button('Side 5'));
await type('Side length', '20');
await click(button('Back to the object'));
await click(button('Fit to window'));
await wait(0.8);

await say('Add entrances, buildings and parking zones', 0.8);
const corner = async (i) => {
  const box = await page.getByTestId('vertex-' + i).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const [a, c] = [await corner(0), await corner(3)];
const inside = (fx, fy) => [a.x + (c.x - a.x) * fx, a.y + (c.y - a.y) * fy];
await tool('Entrances and exits', 'Entrance and exit');
await clickAt(...inside(0.7, 1));
await tool('Obstacles', 'Building');
await clickAt(...inside(0.3, 0.36));
await tool('Parking zones', 'Parking allowed');
await clickAt(...inside(0.25, 0.8));
await type('Width', '12');
await type('Label', 'Guests');
await wait(0.6);

await say('Save, and it is still there after a reload', 0.8);
await click(button('Save'));
await page.getByRole('status', { name: 'Saved', exact: true }).waitFor();
await wait(0.8);
await page.reload();
await page.getByTestId('edge-0').waitFor({ state: 'attached' });
await say('Save, and it is still there after a reload', 1.6);

await say('Mistakes are explained before they are saved', 0.8);
const vertex = await corner(0);
await glide(vertex.x, vertex.y);
await page.mouse.down();
await glide(...inside(0.55, 1.12), 34);
await page.mouse.up();
await wait(0.6);
await click(page.getByTestId('notices'));
await wait(2.2);
await click(button('Close'));
await click(button('Undo'));
await wait(0.6);
// Undo selects the moved vertex, and the yard name is one level up.
if (await button('Back to the object').isVisible()) await click(button('Back to the object'));

await say('Switch the language at any time. Unsaved edits stay', 0.8);
await type('Yard name', 'Maple Court 2');
await click(page.locator('header .languages'));
await click(page.getByRole('menuitemradio', { name: 'Українська' }));
await wait(2);
await click(page.locator('header .languages'));
await click(page.getByRole('menuitemradio', { name: 'English' }));
await wait(0.8);
await click(button('Save'));
await page.getByRole('status', { name: 'Saved', exact: true }).waitFor();
await wait(0.6);

await say('Or open the demo: a fictional yard with 19 cars', 0.8);
await click(button('Yards'));
await wait(0.6);
await click(button('Open the demo'));
await page.getByTestId('vehicle-car-8').waitFor();
await wait(1.4);
await say('No marked spaces. This car blocks two others', 0.8);
await click(page.getByTestId('vehicle-car-8'));
await wait(1.6);
const car = await page.getByTestId('vehicle-car-8').boundingBox();
await page.mouse.down();
await glide(car.x + car.width / 2 + 330, car.y + car.height / 2 - 6, 45);
await page.mouse.up();
await wait(1.4);
await say('Next: live parking status and statistics', 3.2);

const video = page.video();
await context.close();
const source = await video.path();
await browser.close();
const target = 'docs/assets/demo.mp4';
const docker = [
  'run',
  '--rm',
  '--network',
  'none',
  '-v',
  `${dirname(source)}:/in:ro`,
  '-v',
  `${resolve('docs/assets')}:/out`,
];
const ffmpeg = (entrypoint, ...args) =>
  execFileSync('docker', [...docker, '--entrypoint', entrypoint, 'mwader/static-ffmpeg:9.1', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
ffmpeg(
  '/ffmpeg',
  ...['-y', '-loglevel', 'error', '-i', `/in/${basename(source)}`, '-c:v', 'libx264', '-crf', '26', '-preset', 'slow'],
  ...['-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `/out/${basename(target)}`],
);
const probe = ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `/out/${basename(target)}`];
console.log(`${target}: ${Number(ffmpeg('/ffprobe', ...probe)).toFixed(1)} s`);
