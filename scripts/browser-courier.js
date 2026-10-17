// Playwright CLI run-code file; use an isolated local-browser session.
// Uses real browser time for idle failure. No injected game state or score.
async page => {
  const origin = page.url().startsWith('http') ? new URL(page.url()).origin : 'http://localhost:5174';
  const samples = [];
  const dimensions = async () => page.evaluate(() => {
    const box = selector => { const r=document.querySelector(selector).getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; };
    return {header:box('.arcade-header'),brand:box('.arcade-brand'),sound:box('[data-run=sound]'),overflow:document.documentElement.scrollWidth>innerWidth};
  });
  const compare = (a,b) => {
    for (const name of ['header','brand','sound']) for (const axis of ['x','y','width','height']) if(Math.abs(a[name][axis]-b[name][axis])>1) throw new Error(`Header shifted: ${name}.${axis}`);
    if(a.overflow||b.overflow) throw new Error('Horizontal overflow');
  };
  for (const [width,height] of [[1440,900],[390,844],[320,568]]) for (const language of ['en','ja']) {
    await page.setViewportSize({width,height}); await page.goto(origin);
    await page.evaluate(language => localStorage.setItem('mempool-panic:arcade-prefs',JSON.stringify({language,sound:false})),language);
    await page.reload(); await page.locator('.title-screen').waitFor(); await page.evaluate(()=>document.fonts.ready);
    const title = await dimensions();
    if(await page.locator('.run-instructions .tx-effect-icon').count()!==4) throw new Error('Missing title pickup guide');
    await page.screenshot({path:`output/playwright/courier-title-${language}-${width}.png`,fullPage:true});
    await page.locator('.title-actions a').click(); await page.locator('.run-cabinet').waitFor();
    const game = await dimensions(); compare(title,game);
    if(await page.locator('.run-instructions').count()) throw new Error('Instructions shown during live play');
    const play = await page.evaluate(()=>({cabinetTop:document.querySelector('.run-cabinet').getBoundingClientRect().top,jumpBottom:document.querySelector('.run-jump').getBoundingClientRect().bottom,height:innerHeight}));
    if(play.cabinetTop>140||play.jumpBottom>play.height) throw new Error('Play controls pushed below viewport');
    await page.locator('[data-run=retry]').waitFor({timeout:6000});
    if(await page.locator('.run-instructions .tx-effect-icon').count()!==4) throw new Error('Missing result pickup guide');
    const result = await page.evaluate(()=>{const stage=document.querySelector('.run-stage').getBoundingClientRect(),retry=document.querySelector('[data-run=retry]').getBoundingClientRect();return {stageBottom:stage.bottom,retryBottom:retry.bottom,retryRight:retry.right,stageRight:stage.right};});
    if(result.retryBottom>result.stageBottom||result.retryRight>result.stageRight) throw new Error('Retry is clipped');
    await page.screenshot({path:`output/playwright/courier-result-${language}-${width}.png`,fullPage:true});
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    await page.locator('[data-run=about]').click();
    if(await page.evaluate(()=>window.scrollY)!==0) throw new Error('Reader did not open at top');
    compare(title,await dimensions());
    for(let note=0;note<6;note++) {
      await page.locator(`.note-topics [data-note="${note}"]`).click();
      if(await page.locator('figure').count()!==1) throw new Error('Missing topic diagram');
      const selected = await page.evaluate(()=>{const active=document.querySelector('.note-topics [aria-current=page]').getBoundingClientRect(),nav=document.querySelector('.note-topics').getBoundingClientRect();return active.left>=nav.left-1&&active.right<=nav.right+1;});
      if(!selected) throw new Error('Selected topic scrolled out');
      const url=page.url(); await page.reload(); await page.locator('.learning-screen').waitFor();
      if(page.url()!==url||await page.locator('.note-topics [aria-current=page]').getAttribute('data-note')!==String(note)) throw new Error('Reload lost the lesson');
      await page.screenshot({path:`output/playwright/courier-note-${note}-${language}-${width}.png`,fullPage:true});
    }
    await page.locator('.arcade-brand').click(); await page.locator('.run-cabinet').waitFor();
    if(await page.locator('.title-screen').count()) throw new Error('Reader returned to title instead of game');
    await page.reload(); await page.locator('.run-cabinet').waitFor();
    if(await page.locator('[data-run=about]').count()!==1) throw new Error('Duplicate basics links');
    samples.push({width,height,language,title,game,result});
  }
  await page.evaluate(samples=>{window.__courierLayoutReport=samples;},samples);
}
