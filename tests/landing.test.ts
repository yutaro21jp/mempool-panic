// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Landing } from '../src/flow/landing';
import { courierNotes, readerContent, showSelectedTopic } from '../src/flow/reader';
import { RunRecords } from '../src/flow/records';
import { ScoreClient } from '../src/score/client';

vi.mock('../src/flow/title-art', () => ({ createTitleArt: () => ({ destroy() {} }) }));
vi.mock('../src/game/audio', () => ({ ArcadeAudio: class {
  constructor(public enabled: boolean) {} music() {} destroy() {} unlock() {} toggle() { this.enabled = !this.enabled; return this.enabled; }
} }));
let landing: Landing, root: HTMLElement;
const click = (action: string) => root.querySelector<HTMLElement>(`[data-run=${action}]`)!.click();
beforeEach(() => { vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); localStorage.clear();sessionStorage.clear(); history.replaceState(null, '', '/'); document.body.innerHTML = '<div id="app"></div>'; root = document.querySelector('#app')!; landing = new Landing(root); });
afterEach(() => { landing.destroy(); vi.restoreAllMocks(); });

describe('single-game title and shared Bitcoin reader', () => {
  it('keeps the original title, three-block art and direct PLAY link without the retired games', () => {
    expect(root.querySelector('h1')?.textContent).toBe('MEMPOOLPANIC');
    expect(root.querySelector('.pixel-visual')?.getAttribute('aria-label')).toContain('three blocks');
    expect(root.querySelector('.title-actions a')?.getAttribute('href')).toBe('/?play=1');
    expect(root.querySelectorAll('[href*="prototype"]')).toHaveLength(0);
    expect(root.querySelector('.title-actions [data-run=about]')?.textContent).toContain('HOW TXs & MEMPOOLS WORK ↗');
    const feedback=root.querySelector<HTMLAnchorElement>('.footer-feedback a')!;
    expect(feedback.textContent).toBe('Suggest an idea or report a bug on GitHub ↗');
    expect(feedback.href).toBe('https://github.com/yutaro21jp/mempool-panic/issues');
    expect(feedback.target).toBe('_blank');expect(feedback.rel).toContain('noopener');
    expect(root.querySelector('.run-instructions h2')?.textContent).toBe('HOW TO PLAY');
    expect(root.querySelectorAll('.run-instructions .tx-effect-icon')).toHaveLength(4);
    expect(root.textContent).not.toMatch(/WAIT.*JUMP|Timing Hop|cards/i);
  });
  it('keeps header/footer once, restores title through the brand, and preserves language/sound', () => {
    click('language'); click('sound'); click('about');
    expect(root.querySelectorAll('.masthead')).toHaveLength(1); expect(root.querySelectorAll('.app-footer')).toHaveLength(1);
    expect(root.querySelector('.footer-feedback')?.textContent).toContain('ゲームや解説へのアイデア');
    expect(root.querySelector('.footer-feedback a')?.textContent).toBe('GitHubで提案・不具合を報告 ↗');
    expect(root.querySelector('.badger-note')?.textContent).toContain('TX');
    expect(root.querySelector('[data-run=sound]')?.textContent).toBe('SOUND OFF');
    root.querySelector<HTMLElement>('[data-note="5"]')!.click();
    expect(root.querySelector('[aria-current=page]')?.textContent).toBe('親子関係');
    click('home'); expect(root.querySelector('.title-screen')).not.toBeNull();
    expect(document.documentElement.lang).toBe('ja'); expect(new RunRecords().sound).toBe(false);
  });
  it('updates every game connection, defines transaction versus trade, and separates game points from fees', () => {
    for (const language of ['en','ja'] as const) {
      const notes = courierNotes(language);
      expect(notes).toHaveLength(6); expect(notes[0].terms).toHaveLength(2);
      expect(notes.map(note => note.connection).join(' ')).not.toMatch(/card|six.seconds|60 seconds|カード|6秒|60秒|1,000/);
      expect(notes.find(note => note.id === 'fees')!.connection).toContain('SCORE');
      expect(notes.find(note => note.id === 'confirmations')!.sources).not.toHaveLength(0);
      expect(notes.every(note => note.sources.length > 0)).toBe(true);
    }
  });
  it('scrolls the actual selected topic into view at either edge', () => {
    click('about'); const topics = root.querySelector<HTMLElement>('.note-topics')!;
    const active = root.querySelector<HTMLElement>('[aria-current=page]')!;
    Object.defineProperty(topics, 'offsetLeft', { value: 0 }); Object.defineProperty(topics, 'clientWidth', { value: 200 });
    Object.defineProperty(active, 'offsetLeft', { value: 480 }); Object.defineProperty(active, 'offsetWidth', { value: 120 });
    showSelectedTopic(root); expect(topics.scrollLeft).toBe(400);
    topics.scrollLeft = 800; showSelectedTopic(root); expect(topics.scrollLeft).toBe(480);
  });
  it('restores the selected lesson from its URL after reload, with a visible TX illustration', () => {
    click('about'); expect(root.querySelector('.tx-explainer svg')).not.toBeNull();
    expect(root.querySelector('.badger-note')?.textContent).not.toContain('That envelope');
    root.querySelector<HTMLElement>('[data-note="4"]')!.click(); expect(location.hash).toBe('#bitcoin/time');
    landing.destroy(); landing = new Landing(root);
    expect(root.querySelector('.title-screen')).toBeNull(); expect(root.querySelector('[aria-current=page]')?.textContent).toBe('Waiting');
    click('close-about'); expect(location.hash).toBe(''); expect(root.querySelector('.title-screen')).not.toBeNull();
  });
  it('isolates the new score from both previous score systems, while sharing preferences', () => {
    localStorage.setItem('mempool-panic:block-run-2', JSON.stringify({ best: 12345, language: 'ja', sound: false }));
    localStorage.setItem('mempool-panic:block-run-3', JSON.stringify({ best: 99999, language: 'ja', sound: false }));
    localStorage.setItem('mempool-panic:block-run-4', JSON.stringify({ best: 77777, language: 'ja', sound: false }));
    const records = new RunRecords(); expect(records.best).toBe(0); expect(records.language).toBe('ja');
    records.best = 10; records.save(); expect(new RunRecords().best).toBe(10);
    expect(JSON.parse(localStorage.getItem('mempool-panic:block-run-2')!).best).toBe(12345);
  });
  it('explains every topic with a labelled figure in both languages and spells out the Japanese reading', () => {
    for (const language of ['en','ja'] as const) for (let note = 0; note < 6; note++) {
      const page = document.createElement('div'); page.innerHTML = readerContent(language, note);
      expect(page.querySelectorAll('figure')).toHaveLength(1);
      expect(page.querySelector('figcaption')!.textContent!.length).toBeGreaterThan(20);
      if (note === 2) { expect(page.textContent).toContain('2,000 sats'); expect(page.textContent).toContain('8,000 sats'); }
      if (note === 5) expect(page.textContent).toContain('20 sat/vB');
      if (note === 0 && language === 'ja') expect(page.textContent).toContain('MEMPOOLは「メモリプール」と読みます');
    }
  });
  it('introduces the basics before its diagram and keeps the full explanation and calculations visible without an accordion', () => {
    for (const language of ['en','ja'] as const) for (let note = 0; note < 6; note++) {
      const page = document.createElement('div'); page.innerHTML = readerContent(language, note);
      const lead=page.querySelector('.note-lead')!,explanation=page.querySelector('.note-explanation')!;
      expect(lead.nextElementSibling?.tagName).toBe('FIGURE');
      expect(page.querySelector('details,summary,[hidden]')).toBeNull();
      expect(explanation.querySelector('h3')?.textContent).toBe(courierNotes(language)[note].explanation.title);
      for(const paragraph of courierNotes(language)[note].explanation.paragraphs)expect(explanation.textContent).toContain(paragraph);
      if(note===0){
        expect(lead.textContent).toMatch(/トランザクション|transaction/);
        expect(lead.textContent).toMatch(/ブロック|block/);
        expect(explanation.querySelectorAll('dt')).toHaveLength(2);
        expect(explanation.textContent).toContain('UTXO');
      }
      if(note===2)expect(explanation.querySelector('table')?.textContent).toContain('2,000 sats');
      if(note===5)expect(explanation.textContent).toContain('20 sat/vB');
      expect(lead.textContent).not.toMatch(/UTXO|sat\/vB|weight units|CPFP|4,000,000/);
    }
  });
  it('opens the explanation and its next topic at the top when entered from the title', () => {
    click('about'); expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
    vi.mocked(window.scrollTo).mockClear(); click('language'); expect(window.scrollTo).not.toHaveBeenCalled();
    root.querySelector<HTMLElement>('[data-note="1"]')!.click();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });
  it('opens the public leaderboard from the title, restores its URL and keeps shared chrome',async()=>{
    const challenge=vi.spyOn(ScoreClient.prototype,'challenge');
    const board=vi.spyOn(ScoreClient.prototype,'board').mockResolvedValue({entries:[{rank:1,nickname:'<badger>',score:94,postedAt:1,runId:'r'}],environment:{paymentMode:'mock',local:true}});
    expect(root.querySelector('[data-run=board]')?.getAttribute('href')).toBe('/#leaderboard');
    click('board');await Promise.resolve();await Promise.resolve();
    expect(location.hash).toBe('#leaderboard');expect(board).toHaveBeenCalledWith();
    expect(challenge).not.toHaveBeenCalled();expect(root.textContent).toContain('TEST MODE');
    expect(root.querySelectorAll('tbody tr')).toHaveLength(1);expect(root.querySelector('tbody')?.textContent).toContain('<badger>');
    expect(root.querySelector('badger')).toBeNull();expect(root.querySelectorAll('.masthead')).toHaveLength(1);
    landing.destroy();landing=new Landing(root);expect(root.querySelector('.leaderboard-page')).not.toBeNull();
    click('language');expect(root.querySelector('h1')?.textContent).toBe('ランキング');expect(location.hash).toBe('#leaderboard');
    click('home');expect(root.querySelector('.title-screen')).not.toBeNull();expect(location.hash).toBe('');
  });

});
