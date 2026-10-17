// Fresh Playwright CLI session, local build. Real wall time; no clock or game internals.
// Survive one 60-second stage, finish from its intermission, compare visible fees and record.
async page => {
  const base=page.url().startsWith('http')?new URL(page.url()).origin:'http://localhost:5173';
  await page.goto(base);await page.setViewportSize({width:390,height:844});
  await page.locator('[data-action=play]').click();if(await page.locator('[data-action=skip]').count())await page.locator('[data-action=skip]').click();
  const started=Date.now(),samples=[];
  while(Date.now()-started<64_000&&!await page.locator('.stage-clear-screen,#final-score').count()){
    const cards=await page.locator('#tx-grid button').evaluateAll(nodes=>nodes.map(el=>({id:el.dataset.txId,size:Number(el.dataset.size),fee:Number(el.dataset.fee),selected:el.getAttribute('aria-pressed')==='true'})));
    if(cards.length>=5){
      const best=Array.from({length:1001},()=>({fee:0,ids:[]}));
      for(const card of cards)for(let size=1000;size>=card.size;size--){const fee=best[size-card.size].fee+card.fee;if(fee>best[size].fee)best[size]={fee,ids:[...best[size-card.size].ids,card.id]};}
      const ids=best[1000].ids;
      for(const card of [...cards.filter(c=>c.selected&&!ids.includes(c.id)),...cards.filter(c=>!c.selected&&ids.includes(c.id))]){
        const node=page.locator(`#tx-grid [data-tx-id="${card.id}"]`);if(await node.count())await node.click({timeout:700}).catch(()=>{});
      }
      if(await page.locator('[data-action=seal]').count()&&!await page.locator('[data-action=seal]').isDisabled())await page.locator('[data-action=seal]').click();
    }
    if(await page.locator('#score').count())samples.push({elapsedMs:Date.now()-started,score:await page.locator('#score').innerText(),pool:await page.locator('#pool-count').innerText()});
    if(samples.length===15){await page.screenshot({path:'output/playwright/panic-real-mobile.png'});await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'output/playwright/panic-real-desktop.png'});await page.setViewportSize({width:390,height:844});}
    await page.waitForTimeout(700);
  }
  if(!await page.locator('.stage-clear-screen').count())throw new Error('Active run jammed before stage clear');
  await page.locator('[data-action=finish-run]').click();
  const result=await page.evaluate(()=>({cleared:Number(document.querySelector('#final-stages').textContent),score:Number(document.querySelector('#final-score').textContent.replace(/[^0-9]/g,'')),overflow:document.documentElement.scrollWidth>innerWidth,saved:JSON.parse(localStorage.getItem('mempool-panic:panic-1'))}));
  if(result.cleared!==1||result.score<=0||result.overflow)throw new Error('Wrong real-run result or layout');
  await page.screenshot({path:'output/playwright/panic-real-result.png',fullPage:true});
  await page.evaluate(report=>{window.__realRunReport=report;},{elapsedMs:Date.now()-started,samples,...result});
}
