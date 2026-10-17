// Open the locally served build in a fresh Playwright CLI session before running.
async page => {
  const base = page.url().startsWith('http') ? new URL(page.url()).origin : 'http://localhost:5173';
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const number = value => Number((value ?? '').replace(/[^0-9]/g, ''));
  await page.clock.install({time:new Date('2026-10-16T12:00:00Z')});
  await page.goto(base); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate(() => { window.__sameDocument = true; });
  await page.locator('.title-learn').click();
  check(await page.locator('.note-terms dt').count() === 2, 'transaction/trade terms shown before the flow');
  await page.locator('.arcade-brand').click();
  check(await page.locator('.title-screen').isVisible(), 'brand returns to title');
  check(await page.evaluate(() => window.__sameDocument), 'no page reload');
  await page.locator('[data-action=skip]').click();
  const first = page.locator('#tx-grid button').first();
  const id = await first.getAttribute('data-tx-id'); const fee = Number(await first.getAttribute('data-fee'));
  await first.click(); await page.clock.fastForward(5000);
  const openNotes = async () => { await page.locator('[data-action=help]').click(); await page.locator('.help-footnote').click(); };
  await openNotes(); await page.clock.fastForward(5000);
  await page.locator('[data-action=language]').click(); await page.locator('.arcade-brand').click();
  check(number(await page.locator('#draft-fees').textContent()) === fee, 'draft preserved');
  check(await page.locator(`#tx-grid [data-tx-id="${id}"]`).getAttribute('aria-pressed') === 'true', 'selected card preserved');
  await openNotes(); await page.clock.fastForward(60_000);
  await page.locator('.learning-back').click();
  check(await page.locator('#final-stages').textContent() === '00', 'timeout caught up on return from reading');
  const runs = await page.evaluate(() => JSON.parse(localStorage.getItem('mempool-panic:panic-1')).runs);
  for (const exit of ['brand', 'bottom', 'escape']) {
    await page.locator('.learning-card [data-action=learn]').click();
    check(await page.locator('.masthead').count() === 1 && await page.locator('.app-footer').count() === 1, 'shared shell');
    if (exit === 'brand') await page.locator('.arcade-brand').click();
    else if (exit === 'bottom') await page.locator('.learning-return [data-action=back-notes]').click();
    else await page.keyboard.press('Escape');
    check(await page.locator('#final-score').isVisible(), 'returns to result');
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('mempool-panic:panic-1')).runs) === runs, 'no duplicate save');
  }
  await page.evaluate(() => { window.__navigationReport = {rules:'panic-1',exits:'brand, top, bottom, Escape',timeout:'queue overload',terms:2}; });
}
