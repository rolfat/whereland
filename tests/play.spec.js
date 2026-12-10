// @ts-check
// Plays Whereland in a headless browser: a few rounds on desktop, then one on a phone-sized screen.
const { test, expect } = require('@playwright/test');
const path = require('path');

// Serve D3 and topojson from node_modules instead of jsDelivr, and skip Google Fonts,
// so the test does not depend on outside networks.
const modules = path.join(__dirname, '..', 'node_modules');
const CDN = {
  'd3@7.9.0/dist/d3.min.js': path.join(modules, 'd3/dist/d3.min.js'),
  'topojson-client@3.1.0/dist/topojson-client.min.js': path.join(modules, 'topojson-client/dist/topojson-client.min.js'),
};

/** Load the page with a fixed country selection and collect any page errors. */
async function open(page, countries) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('https://cdn.jsdelivr.net/npm/**', route => {
    const key = Object.keys(CDN).find(k => route.request().url().endsWith(k));
    return key ? route.fulfill({ path: CDN[key], contentType: 'application/javascript' }) : route.abort();
  });
  await page.route(/fonts\.googleapis\.com/, route => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.addInitScript(sel => {
    // Only on the first load, so the test can check what the game saved.
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear();
      localStorage.setItem('whereland-sel', JSON.stringify(sel));
      sessionStorage.setItem('seeded', '1');
    }
    // Keep every feedback message: some only show for about a second before the game moves on.
    window.__fb = [];
    addEventListener('DOMContentLoaded', () => {
      const fb = document.getElementById('fb');
      new MutationObserver(() => { if (fb.textContent) window.__fb.push(fb.textContent); })
        .observe(fb, { childList: true, characterData: true, subtree: true });
    });
  }, countries);
  await page.goto('/index.html');
  await expect(page.locator('#intro')).toBeVisible();
  await expect(page.locator('#istart')).toHaveText('Start', { timeout: 15_000 });
  return errors;
}

/** Wait until the game has shown this feedback message. */
const said = (page, text) => expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__fb), { timeout: 5_000 })
  .toContain(text);

/** Name of the highlighted country (D3 keeps each country's data on its <path>). */
const target = page => page.evaluate(() => {
  const el = /** @type {any} */ (document.querySelector('#map path.c.tgt'));
  return el ? el.__data__.name : null;
});

/** Wait for the game to move on from `name` to a new country. */
async function nextCountry(page, name) {
  await expect.poll(() => target(page), { timeout: 5_000 }).not.toBe(name);
  return target(page);
}

test('plays a short game from the intro screen to the end screen', async ({ page }) => {
  const errors = await open(page, ['France', 'Japan', 'Brazil']);
  await expect(page.locator('#icount')).toHaveText('3 countries');
  await page.locator('#istart').click();
  await expect(page.locator('#intro')).toBeHidden();

  const input = page.locator('#in');
  const seen = [];

  // Round 1: a wrong guess, then the right answer picked from the suggestions.
  let name = await target(page);
  seen.push(name);
  await expect(page.locator('#qn')).toHaveText('Country 1 of 3');
  await expect(input).toBeFocused();
  await input.fill('Chile');
  await input.press('Enter');
  await said(page, 'Not Chile — try again.');
  await expect(page.locator('#sBad')).toHaveText('1');
  await input.pressSequentially(name.slice(0, 3));
  await expect(page.locator('#sug li', { hasText: name })).toBeVisible();
  await input.fill(name);
  await input.press('Enter');
  await said(page, `Correct — ${name} (after 1 wrong guess)`);
  await expect(page.locator('#sOk')).toHaveText('1');

  // Round 2: skip it.
  name = await nextCountry(page, name);
  seen.push(name);
  await expect(page.locator('#qn')).toHaveText('Country 2 of 3');
  await page.locator('#skip').click();
  await expect(page.locator('#sSkip')).toHaveText('1');

  // Round 3: give up.
  name = await nextCountry(page, name);
  seen.push(name);
  await expect(page.locator('#qn')).toHaveText('Country 3 of 3');
  await page.locator('#give').click();
  await said(page, `The answer is ${name}`);
  await expect(page.locator('#sGave')).toHaveText('1');

  // Each country came up once, then the end screen.
  expect(seen.sort()).toEqual(['Brazil', 'France', 'Japan']);
  await expect(page.locator('#end')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#endT')).toHaveText('1 of 3 named');
  await expect(page.locator('#endS')).toContainText('0 on the first try (0%) · 1 given up · 1 skipped');
  await expect(page.locator('#revisit')).toBeVisible();
  await expect(page.locator('#practice')).toBeVisible();

  // Stats were saved and show on the intro screen after a reload.
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('whereland-stats') || '{}'));
  expect(Object.keys(stats).sort()).toEqual(['Brazil', 'France', 'Japan']);
  await page.reload();
  await expect(page.locator('#istart')).toHaveText('Start', { timeout: 15_000 });
  await expect(page.locator('#icount')).toHaveText('3 countries');
  await expect(page.locator('.grp').first()).toContainText('0% win rate');

  expect(errors).toEqual([]);
});

test('accepts aliases and moves with Tab and Shift+Tab', async ({ page }) => {
  const errors = await open(page, ['United States', 'United Kingdom']);
  await page.locator('#istart').click();
  const input = page.locator('#in');

  const first = await target(page);
  await input.press('Tab');
  const second = await nextCountry(page, first);
  await expect(page.locator('#qn')).toHaveText('Country 2 of 2');
  await input.press('Shift+Tab');
  await expect.poll(() => target(page)).toBe(first);

  await input.fill(first === 'United States' ? 'USA' : 'UK');
  await input.press('Enter');
  await said(page, `Correct — ${first}`);
  await page.keyboard.press('Enter'); // Enter moves on once answered
  await expect.poll(() => target(page)).toBe(second);

  expect(errors).toEqual([]);
});

test('fits a phone screen and plays by tapping @mobile', async ({ page }) => {
  const errors = await open(page, ['Japan', 'Kenya']);
  const vw = page.viewportSize();
  if (!vw) throw new Error('no viewport');

  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const inView = async sel => {
    const b = await page.locator(sel).boundingBox();
    expect(b, sel).not.toBeNull();
    if (!b) return;
    expect(b.x, `${sel} left edge`).toBeGreaterThanOrEqual(0);
    expect(b.y, `${sel} top edge`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `${sel} right edge`).toBeLessThanOrEqual(vw.width);
    expect(b.y + b.height, `${sel} bottom edge`).toBeLessThanOrEqual(vw.height);
  };

  // Intro screen: fits, two columns of groups, Start reachable.
  expect(await noSideScroll()).toBe(true);
  await inView('#icard');
  await inView('#istart');
  const cols = await page.locator('#groups').evaluate(g => getComputedStyle(g).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(2);
  await page.locator('#istart').tap();
  await expect(page.locator('#intro')).toBeHidden();

  // Game screen: answer box on screen, below the top bar, with finger-sized buttons; the inset map is hidden.
  expect(await noSideScroll()).toBe(true);
  await inView('#box');
  await expect(page.locator('#inset')).toBeHidden();
  await expect(page.locator('#q .keys')).toBeHidden();
  const bar = await page.locator('#bar').boundingBox(), box = await page.locator('#box').boundingBox();
  expect(bar && box && bar.y + bar.height <= box.y).toBe(true);
  for (const id of ['#go', '#back', '#skip', '#give']) {
    const b = await page.locator(id).boundingBox();
    expect(b && b.height, `${id} height`).toBeGreaterThanOrEqual(44);
  }

  // Play a round by typing a few letters and tapping the suggestion.
  const name = await target(page);
  await page.locator('#in').tap();
  await page.locator('#in').pressSequentially(name.slice(0, 3));
  const pick = page.locator('#sug li', { hasText: name });
  await inView('#sug');
  await pick.tap();
  await said(page, `Correct — ${name}`);
  await expect(page.locator('#sOk')).toHaveText('1');
  await nextCountry(page, name);

  expect(errors).toEqual([]);
});
