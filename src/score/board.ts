import type { RunLanguage } from '../flow/copy';
import { ScoreClient } from './client';
import { scoreCopy } from './copy';
import {leaderboardView} from './leaderboard-view';

/** Public read-only leaderboard. Local bests and pending payments never enter it. */
export class Leaderboard {
  readonly client=new ScoreClient();
  private destroyed=false;
  constructor(private readonly host:HTMLElement,private readonly language:RunLanguage) {void this.load();}
  destroy() {this.destroyed=true;}
  private async load() {
    const t=scoreCopy(this.language),ja=this.language==='ja';
    this.host.innerHTML=`<p role="status">${ja?'ランキングを読み込み中…':'LOADING SCORES…'}</p>`;
    try {
      const {entries,environment:env={paymentMode:'disabled'}}=await this.client.board();
      if(this.destroyed)return;
      this.host.innerHTML=`${env.paymentMode==='mock'?`<p class="payment-demo">${t.demo}</p>`:env.local?`<p class="payment-demo">${t.localReal}</p>`:''}${leaderboardView(entries,this.language)}${entries.length?'':`<div class="leaderboard-empty"><a class="primary-button arcade-button" href="/?play=1">${ja?'最初の記録をつくる':'SET THE FIRST SCORE'}</a></div>`}<details class="post-details"><summary>${t.details}</summary><p>${t.how}</p>${env.local?`<p>${env.paymentMode==='wos'?t.localNote:ja?'このランキングは動作確認用です。記録はこのPC内だけに保存されます。':'This test leaderboard is saved on this computer only.'}</p>`:''}</details>`;
    } catch {
      if(this.destroyed)return;
      this.host.innerHTML=`<p role="status">${t.boardError}</p><button class="secondary-button" data-board-retry>${t.retry}</button>`;
      this.host.querySelector('button')?.addEventListener('click',()=>void this.load(),{once:true});
    }
  }
}
export function leaderboardPage(language:RunLanguage):string {
  const ja=language==='ja';
  return `<main class="leaderboard-page"><div class="leaderboard-heading"><div><p class="game-number">MEMPOOL PANIC</p><h1 id="leaderboard-title" tabindex="-1">${ja?'ランキング':'LEADERBOARD'}</h1></div><button class="secondary-button" data-run="home">${ja?'← トップに戻る':'← BACK'}</button></div><div id="public-leaderboard" class="score-board"></div></main>`;
}
