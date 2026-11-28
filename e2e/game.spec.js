import { test, expect } from '@playwright/test';

// Music APIs are mocked: CI has no business hitting Deezer/iTunes.
async function mockMusic(page) {
  await page.route('https://api.deezer.com/**', (r) => {
    const cb = new URL(r.request().url()).searchParams.get('callback');
    r.fulfill({ contentType: 'application/javascript', body: `${cb}(${JSON.stringify({ data: [{ title: 'Song', preview: 'https://cdn.test/p.mp3', artist: { name: 'Band' }, album: {} }] })})` });
  });
  await page.route('https://cdn.test/**', (r) => r.fulfill({ status: 404 }));
}
const state = (page) => page.evaluate(() => ({ mode: window.__app.game.mode, orbit: window.__app.game.orbit }));

test('fly by autopilot to a genre, orbit it, favourite it, share link, leave orbit', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await mockMusic(page);
  await page.goto('/?q=low');
  await expect(page.locator('#enter')).toBeEnabled({ timeout: 60_000 });
  await page.click('#enter');

  await page.fill('#search-input', 'k-pop');
  await page.press('#search-input', 'Enter');
  await expect(page.locator('#crumbs')).toContainText('k-pop');
  await expect.poll(async () => (await state(page)).mode, { timeout: 400_000 }).toBe('orbit');
  await expect(page.locator('#player-panel')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#pp-genre')).toHaveText('k-pop');
  await expect(page).toHaveURL(/genero=k-pop/);

  await page.click('#pp-fav');
  await expect(page.locator('#pp-fav')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#favs')).toContainText('k-pop');

  // the ship stays visible, circling the star; leaving orbit starts from there (no teleport)
  const near = () => page.evaluate(() => { const a = window.__app; return a.game.ship.position.distanceTo(a.network.position(a.network.genres.findIndex((g) => g.name === 'k-pop'))); });
  expect(await page.evaluate(() => window.__app.game.ship.group.visible)).toBe(true);
  expect(await near()).toBeLessThan(4);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await state(page)).mode, { timeout: 30_000 }).toBe('flight');
  await page.keyboard.up('KeyW');
  expect(await near()).toBeLessThan(5);
  await expect(page.locator('#player-panel')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a ?genero= link flies there; favourites and reveal mode survive a reload', async ({ page }) => {
  await mockMusic(page);
  await page.goto('/?q=low');
  await page.evaluate(() => {
    localStorage.setItem('everynoise3d:favorites', JSON.stringify(['rock']));
    localStorage.setItem('everynoise3d:revealAll', '1');
  });
  await page.goto('/?q=low&genero=rock');
  await expect(page.locator('#enter')).toBeEnabled({ timeout: 60_000 });
  await expect(page.locator('#reveal')).toBeChecked();
  await expect(page.locator('#favs')).toContainText('rock');
  await page.click('#enter');
  await expect.poll(async () => (await state(page)).mode).not.toBe('flight');
  await expect(page.locator('#g-found')).toHaveText('Universo completo');
});
