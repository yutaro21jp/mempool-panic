import {DonationLauncher} from '../donate/launcher';
import { ArcadeAudio } from '../game/audio';
import { header, footer } from './chrome';
import { runCopy } from './copy';
import { RunRecords } from './records';
import { readerContent, scrollReaderToTop, showSelectedTopic } from './reader';
import { createTitleArt } from './title-art';
import { clearNoteLocation, noteFromLocation, setNoteLocation } from './routes';
import { howToPlay } from './instructions';
import { arcadeIcon } from './buttons';
import { cityName } from './cities';
import { Leaderboard, leaderboardPage } from '../score/board';

export class Landing {
  private readonly records = new RunRecords();
  private readonly audio = new ArcadeAudio(this.records.sound);
  private readonly listeners = new AbortController();
  private art?: ReturnType<typeof createTitleArt>;
  private learning = false;
  private ranking = location.hash === '#leaderboard';
  private board?: Leaderboard;
  private note = 0;
  private readonly donations:DonationLauncher;
  constructor(private readonly root: HTMLElement) {
    this.donations=new DonationLauncher(root,()=>this.records.language);
    const initialNote = noteFromLocation();
    if (initialNote !== undefined) { this.note = initialNote; this.learning = true; }
    root.addEventListener('pointerdown',event=>{if(!(event.target instanceof Element && event.target.closest('[data-run=sound]')))this.audio.unlock();},{signal:this.listeners.signal});
    document.addEventListener('keydown',event=>{if(!event.ctrlKey && !event.metaKey && !event.altKey && !(event.target instanceof Element && event.target.closest('[data-run=sound]')))this.audio.unlock();},{signal:this.listeners.signal});
    root.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-run]') : null;
      const action = target?.dataset.run; if (!action) return;
      event.preventDefault();
      switch (action) {
        case 'language': this.records.language = this.records.language === 'en' ? 'ja' : 'en'; this.records.save(); break;
        case 'sound': this.records.sound = this.audio.toggle(); this.records.save(); break;
        case 'about': this.ranking=false; if (!this.learning) setNoteLocation(this.note); this.learning = true; break;
        case 'board': history.pushState(null,'','#leaderboard'); this.ranking=true;this.learning=false;break;
        case 'close-about': case 'home': clearNoteLocation(); this.learning = false; this.ranking=false;break;
        case 'note': this.note = Math.max(0, Math.min(5, Number(target!.dataset.note) || 0)); setNoteLocation(this.note, true); break;
        default: return;
      }
      this.render();
      const focus = action === 'language' || action === 'sound' ? `[data-run=${action}]` : action === 'note' ? '.note-topics [aria-current=page]' : this.ranking?'#leaderboard-title':this.learning ? '#note-title' : '.title-actions a';
      root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      if (['about', 'note', 'close-about', 'home','board'].includes(action)) scrollReaderToTop();
    }, { signal: this.listeners.signal });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && this.learning) { clearNoteLocation(); this.learning = false; this.render(); root.querySelector<HTMLElement>('.title-actions a')?.focus(); } }, { signal: this.listeners.signal });
    window.addEventListener('resize', () => showSelectedTopic(root), { signal: this.listeners.signal });
    const navigate = () => {
      const note = noteFromLocation(), learning = note !== undefined, ranking=location.hash==='#leaderboard';
      if (ranking !== this.ranking || learning !== this.learning || (learning && note !== this.note)) { this.ranking=ranking;this.learning = learning; this.note = note ?? this.note; this.render(); }
    };
    window.addEventListener('popstate', navigate, { signal: this.listeners.signal });
    window.addEventListener('hashchange', navigate, { signal: this.listeners.signal });
    this.render();
  }
  destroy(): void { this.art?.destroy(); this.board?.destroy();this.listeners.abort();this.donations.destroy(); this.audio.destroy(); }
  private render(): void {
    this.art?.destroy(); this.art = undefined;this.board?.destroy();this.board=undefined;
    this.audio.music(this.learning || this.ranking?'none':'title');
    const t = runCopy(this.records.language);
    document.documentElement.lang = this.records.language;
    this.root.innerHTML = `<div class="app-shell title-shell">${header(this.records.language, this.audio.enabled)}${this.ranking?leaderboardPage(this.records.language):this.learning ? readerContent(this.records.language, this.note) : `<main class="title-screen"><div class="title-topline"><span class="status-dot" aria-hidden="true"></span>${t.titleReady}<span class="challenge-date" id="title-city">${cityName('tokyo',this.records.language)}</span></div><div class="title-hero"><div class="title-copy"><p class="game-number">${t.titleEyebrow}</p><h1>MEMPOOL<br><span>PANIC</span></h1><p class="tagline">${t.ready}</p><p class="intro">${t.readyCopy}</p><div class="title-actions"><a class="primary-button arcade-button" href="/?play=1"><span>${t.playAction}</span>${arcadeIcon('play')}</a><a class="text-button title-board-link" href="/#leaderboard" data-run="board">${this.records.language==='ja'?'ランキング':'LEADERBOARD'} ↗</a><button class="text-button" data-run="about">${t.basics} ↗</button></div><p class="free-note">${t.free}</p></div><div class="title-art"><div class="pixel-visual" role="img" aria-label="${this.records.language === 'ja' ? '左の待機中の青いブロックから、右のオレンジのブロックに向かって走るバッジャーくん' : 'Badger running across three blocks, from blue waiting blocks on the left to the orange Bitcoin block on the right'}"></div></div></div><div class="rule-strip"><div><strong>${t.oneButton}</strong><span>${t.buttonDetail}</span></div><div><strong>${t.endless}</strong><span>${t.endlessDetail}</span></div><div><strong>PANIC RUSH</strong><span>${t.rushDetail}</span></div><div class="best-readout"><span>${t.best}</span><strong>${this.records.best.toString().padStart(2,'0')}</strong></div></div>${howToPlay(this.records.language)}<div class="title-bottom"><span>${t.scoreHelp}</span><span>v0.7</span></div></main>`}${footer(this.records.language)}</div>`;
    if(this.ranking)this.board=new Leaderboard(this.root.querySelector('#public-leaderboard')!,this.records.language);
    else if (this.learning) showSelectedTopic(this.root);
    else this.art = createTitleArt(this.root.querySelector('.pixel-visual')!,city=>{const label=this.root.querySelector('#title-city');if(label)label.textContent=cityName(city,this.records.language);});
  }
}
