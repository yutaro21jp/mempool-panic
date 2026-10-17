// Checks the responsive title art, sound language, and selected reading-tab visibility.
async page => {
  const check = (value, message) => { if (!value) throw new Error(message); };
  const currentTab = async () => {
    const result = await page.locator('.note-topics').evaluate(strip => {
      const current = strip.querySelector('[aria-current="page"]');
      const outer = strip.getBoundingClientRect(), inner = current.getBoundingClientRect();
      return {visible:inner.left >= outer.left - 1 && inner.right <= outer.right + 1, scroll:strip.scrollLeft};
    });
    check(result.visible, 'selected note tab is fully visible');
    return result;
  };
  await page.goto(page.url().startsWith('http') ? new URL(page.url()).origin : 'http://localhost:5173');
  const layouts = [];
  for (const language of ['en', 'ja']) {
    if (await page.locator('html').getAttribute('lang') !== language) await page.locator('[data-action=language]').click();
    for (const width of [320, 375, 390, 430, 700, 701, 800, 1024, 1440]) {
      await page.setViewportSize({width, height:900});
      await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
      const result = await page.evaluate(() => {
        const box = el => { const r=el.getBoundingClientRect(); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}; };
        const frame = box(document.querySelector('.title-art'));
        const illustration = box(document.querySelector('.title-art .pixel-visual'));
        const canvas = box(document.querySelector('.title-art canvas'));
        return {language:document.documentElement.lang,width:innerWidth,frame,illustration,canvas,pageOverflow:document.documentElement.scrollWidth>innerWidth};
      });
      check(!result.pageOverflow, `${language} ${width}: horizontal page overflow`);
      check(result.illustration.top >= result.frame.top && result.illustration.bottom <= result.frame.bottom + 1, `${language} ${width}: art stays within its frame`);
      check(result.illustration.left >= result.frame.left && result.illustration.right <= result.frame.right + 1, `${language} ${width}: art fits horizontally`);
      check(result.illustration.right - result.illustration.left >= Math.min(260, result.frame.right - result.frame.left - 40), `${language} ${width}: illustration fills its panel`);
      check(Math.abs(result.canvas.right - result.illustration.right) < 2, `${language} ${width}: canvas scale matches frame`);
      check((await page.locator('[data-action=sound]').innerText()).includes('SOUND'), 'sound uses English in both languages');
      layouts.push(result);
      if (width === 390 || width === 1440) await page.screenshot({path:`output/playwright/title-fixed-${language}-${width}.png`,fullPage:true});
    }
  }
  await page.locator('.title-learn').click();
  check(await page.locator('.learning-screen').isVisible(), 'notes open from title');
  check(await page.locator('.transaction-flow li').count() === 3, 'start with the transaction flow');
  check(await page.locator('.note-terms dt').count() === 2, 'define transaction and distinguish a trade');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'output/playwright/transaction-terms-ja.png',fullPage:true});
  check((await page.locator('#note-title').innerText()).includes('メモリプール'), 'explain mempool before fees');
  for (let index=0; index<5; index++) {
    await page.locator(`.note-topics [data-note="${index}"]`).click();
    check(await page.locator('.note-sources a').count() > 0, `note ${index}: sources`);
    check((await page.locator('.bitcoin-note .note-lead').innerText()).length > 30, `note ${index}: real lead`);
    await currentTab();
  }
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'output/playwright/bitcoin-note-ja.png'});
  await page.locator('.masthead [data-action=language]').click();
  check(await page.locator('.learning-screen').isVisible(), 'language keeps notes open');
  check((await page.locator('#note-title').innerText()).includes('depend on each other'), 'same article in English');
  check((await currentTab()).scroll > 0, 'language switch keeps the later tab visible');
  await page.screenshot({path:'output/playwright/bitcoin-note-en.png'});
  for (const width of [320, 390, 800]) {
    await page.setViewportSize({width,height:844});
    for (let i=0; i<4; i++) {
      await page.locator('.note-pagination [data-action=note]').first().click();
      await currentTab();
    }
    check(await page.locator('.transaction-flow li').count() === 3, 'return to basics with previous buttons');
    for (let i=0; i<4; i++) {
      await page.locator('.note-pagination [data-action=note]').last().click();
      await currentTab();
    }
  }
  await page.keyboard.press('Escape');
  await page.evaluate(report=>{window.__layoutNotesReport=report;},{layouts,notes:5,languageSwitch:'preserves article'});
}
