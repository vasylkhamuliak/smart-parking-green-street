/* global process, console */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2];
async function check() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    // Emulate browsers whose Canvas API ignores unresolved CSS color functions.
    await page.addInitScript(() => {
      const prototype = globalThis.CanvasRenderingContext2D.prototype;
      for (const key of ['strokeStyle', 'fillStyle']) {
        const descriptor = Object.getOwnPropertyDescriptor(prototype, key);
        Object.defineProperty(prototype, key, {
          ...descriptor,
          set(value) {
            if (typeof value === 'string' && value.includes('light-dark(')) return;
            descriptor.set.call(this, value);
          },
        });
      }
    });
    page.setDefaultTimeout(5000);
    const external = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://127.0.0.1:18765/')) external.push(r.url());
    });
    page.on('pageerror', (e) => console.error(e.message));
    assert.equal((await page.request.get('http://127.0.0.1:18765/image/0')).status(), 400);
    await page.goto(url);
    await page.waitForSelector('#counter:not(:empty)');
    async function tap(id, x, y) {
      const box = await page.locator('#' + id).boundingBox();
      await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
    }
    for (const id of ['photo', 'map']) {
      await page
        .locator('#' + id + 'Tools button')
        .nth(1)
        .click();
      const viewport = page.locator('#' + id).locator('..');
      const rect = await viewport.boundingBox();
      const x = rect.x + rect.width / 2,
        y = rect.y + rect.height / 2;
      const before = await viewport.evaluate((el) => el.scrollLeft);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 60, y);
      await page.mouse.up();
      assert((await viewport.evaluate((el) => el.scrollLeft)) > before);
      await page
        .locator('#' + id + 'Tools button')
        .last()
        .click();
    }
    for (const [x, y] of [
      [0.1, 0.1],
      [0.9, 0.1],
      [0.9, 0.9],
      [0.1, 0.9],
    ]) {
      await tap('photo', x, y);
      if (x === 0.9 && y === 0.9) {
        await tap('map', 0.5, 0.1);
        await page.getByText(/Пара 3:/).waitFor();
      }
      await tap('map', x, y);
      await page.waitForFunction(() => !globalThis.document.querySelector('#undo').disabled);
    }
    assert(await page.isDisabled('#save'));
    await tap('photo', 0.4, 0.25);
    await tap('map', 0.4, 0.25);
    await page.getByText(/Похибка точки 5/).waitFor();
    await page.click('#mode');
    for (const [x, y] of [
      [1 / 3, 1 / 3],
      [2 / 3, 1 / 3],
      [2 / 3, 5 / 9],
      [1 / 3, 5 / 9],
    ])
      await tap('photo', x, y);
    await tap('map', 0.5, 5 / 9);
    await page.selectOption('#pair', '1');
    await page.click('#redo');
    await tap('photo', 0.9, 0.1);
    await tap('map', 0.9, 0.1);
    await page.click('#save');
    await page.getByText('Збережено.').waitFor();
    const rejected = await page.request.post('http://127.0.0.1:18765/labels/0', {
      headers: { Origin: 'http://127.0.0.1:18765', 'X-Key': url.split('#')[1] },
      data: { pairs: [], cars: [] },
    });
    assert.equal(rejected.status(), 400);
    await page.goto('about:blank');
    await page.goto(url);
    await page.getByText(/Авто 1/).waitFor();
    for (const width of [320, 390, 1440]) {
      for (const colorScheme of ['light', 'dark']) {
        await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
        await page.emulateMedia({ colorScheme });
        await page.evaluate(() => globalThis.document.fonts.ready);
        assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
        // The fictional fence runs through x=600 from y=587 to y=769.
        await page.waitForFunction(() => {
          const map = globalThis.document.getElementById('map');
          const context = map.getContext('2d');
          const style = globalThis.getComputedStyle(map);
          const matches = (pixels, i, color) =>
            pixels[i + 3] === 255 && 'rgb(' + pixels.slice(i, i + 3).join(', ') + ')' === color;
          if (!matches(context.getImageData(600, 700, 1, 1).data, 0, style.outlineColor)) return false;
          const marker = context.getImageData(60, 30, 120, 120).data;
          for (let i = 0; i < marker.length; i += 4) if (matches(marker, i, style.color)) return true;
          return false;
        });
        if (width > 320)
          await page.screenshot({
            path: process.env.BROWSER_CHECK + '/' + width + colorScheme + '.png',
            fullPage: true,
          });
      }
    }
    assert.deepEqual(external, []);
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
