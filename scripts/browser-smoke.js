// Open the local build first, then Playwright CLI run-code --filename=scripts/browser-smoke.js.
// Clock-controlled functional and layout checks. Uses the opened page's origin.
async page => {
  const base = page.url().startsWith('http') ? new URL(page.url()).origin : 'http://localhost:5173';
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const number = value => Number((value ?? '').replace(/[^0-9]/g, ''));
  const points = async selector => number(await page.locator(selector).textContent());
  const errors = []; page.on('pageerror', error => errors.push(String(error)));
  await page.clock.install({time:new Date('2026-10-17T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-10-17T12:00:01Z'));
  await page.goto(base); await page.evaluate(()=>localStorage.clear()); await page.reload();
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('[data-action=play]').click();
  await page.clock.fastForward(100_000);
  check(await points('#tutorial-fee')===0,'practice waits');
  await page.locator('[data-tx-id=A]').click(); await page.locator('[data-action=tutorial-next]').click();
  await page.locator('[data-tx-id=B]').click(); await page.locator('[data-tx-id=C]').click(); await page.locator('[data-action=tutorial-next]').click();
  check((await page.locator('#practice-pressure').innerText()).includes('7 / 6'),'practice backlog');
  await page.locator('[data-action=practice-seal]').click(); check(await points('#practice-banked')===20_000,'practice fees banked');
  await page.locator('[data-action=tutorial-next]').click(); await page.locator('[data-action=practice-rival]').click();
  check(await points('#tutorial-fee')===0&&await points('#practice-banked')===20_000,'rival takes draft without past fees');
  await page.locator('[data-action=tutorial-next]').click(); await page.locator('[data-action=practice-overflow]').click();
  await page.locator('[data-action=tutorial-next]').click();
  const initial = await page.locator('#tx-grid button').evaluateAll(nodes=>nodes.map(el=>[el.dataset.txId,el.dataset.size,el.dataset.fee]));
  check(initial.length===4,'four initial cards'); check(await page.locator('.tx-slot').count()===6,'six fixed slots');
  check(await page.locator('select,.rival-risk').count()===0,'no sorting or recommendations');
  const layouts=[];
  for(const language of ['en','ja']) {
    if(await page.locator('html').getAttribute('lang')!==language) await page.locator('[data-action=language]').click();
    for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[700,850],[701,850],[1024,768],[1440,1000]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(resolve));});
      const result=await page.evaluate(()=>({language:document.documentElement.lang,width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,slots:[...document.querySelectorAll('.tx-slot')].map(el=>el.getBoundingClientRect().toJSON()),send:document.querySelector('[data-action=seal]').getBoundingClientRect().toJSON()}));
      check(!result.overflow&&result.send.bottom<=height+1&&result.slots.every(r=>r.left>=0&&r.right<=width&&r.bottom<=result.send.top+1),`layout ${JSON.stringify(result)}`);
      layouts.push(result);
    }
  }
  const fillBest = async()=>{
    const cards=await page.locator('#tx-grid button').evaluateAll(nodes=>nodes.map(el=>({id:el.dataset.txId,size:Number(el.dataset.size),fee:Number(el.dataset.fee),selected:el.getAttribute('aria-pressed')==='true'})));
    const best=Array.from({length:1001},()=>({fee:0,ids:[]}));
    for(const card of cards) for(let size=1000;size>=card.size;size--) {const fee=best[size-card.size].fee+card.fee;if(fee>best[size].fee)best[size]={fee,ids:[...best[size-card.size].ids,card.id]};}
    const ids=best[1000].ids;
    for(const card of [...cards.filter(c=>c.selected&&!ids.includes(c.id)),...cards.filter(c=>!c.selected&&ids.includes(c.id))])await page.locator(`#tx-grid [data-tx-id="${card.id}"]`).click();
  };
  await page.setViewportSize({width:390,height:844});
  await page.clock.fastForward(12_000);
  check(await page.locator('#panic-pressure.is-danger').count()===1,'real overflow warning');
  await page.screenshot({path:'output/playwright/panic-danger-mobile-r1.png'});
  await page.setViewportSize({width:1440,height:1000}); await page.screenshot({path:'output/playwright/panic-danger-desktop-r1.png'});
  await fillBest(); const firstBank=await points('#draft-fees'); await page.locator('[data-action=seal]').click();
  check(await points('#score')===firstBank,'seal exact fee');
  check((await page.locator('#seal-label').innerText()).includes('00:04'),'seal recovery');
  check(await page.locator('.stage-clear-screen').count()===0,'sealing no longer ends a stage');
  for(let i=0;i<49&&!await page.locator('.stage-clear-screen').count();i++){
    if(await page.locator('#tx-grid button').count()>=5){await fillBest();if(!await page.locator('[data-action=seal]').isDisabled())await page.locator('[data-action=seal]').click();}
    await page.clock.fastForward(1000);
    check(await page.locator('#final-score').count()===0,'active processing survives');
  }
  check(await page.locator('.stage-clear-screen').isVisible(),'60 seconds clears stage');
  await page.clock.fastForward(120_000); check(await page.locator('.stage-clear-screen').isVisible(),'intermission freezes');
  await page.locator('[data-action=next-stage]').click(); check(await points('#round')===2,'next stage');
  await page.clock.fastForward(60_000); await page.locator('#final-score').waitFor();
  check(await points('#final-stages')===1,'idle next stage jams');
  const runs=await page.evaluate(()=>JSON.parse(localStorage.getItem('mempool-panic:panic-1')).runs);
  await page.locator('[data-action=language]').click();await page.locator('[data-action=language]').click();
  check(await page.evaluate(()=>JSON.parse(localStorage.getItem('mempool-panic:panic-1')).runs)===runs,'no duplicate record');
  for(let i=0;i<10;i++){
    await page.locator('[data-action=retry]').click();
    const hand=await page.locator('#tx-grid button').evaluateAll(nodes=>nodes.map(el=>[el.dataset.txId,el.dataset.size,el.dataset.fee]));
    check(JSON.stringify(hand)===JSON.stringify(initial),'same daily initial cards');
    await page.clock.fastForward(18_000);check(await points('#final-score')===0,'idle retry loses without ghost fees');
  }
  check(!errors.length,errors.join('; '));
  await page.evaluate(report=>{window.__smokeReport=report;},{rules:'panic-1',layouts,retries:10,practice:5,errors});
}
