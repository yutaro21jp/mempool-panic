// @vitest-environment jsdom
// Actual event handlers and clocks; canvas and sound are mocked, not visually tested.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BlockRun } from '../src/flow/app';
import { RunRecords } from '../src/flow/records';
import { rememberSceneryCity } from '../src/flow/cities';
import {courierSpeed,visiblePackets,type CourierState} from '../src/core/courier';
import { randomEffectSeed } from '../src/score/client';
import { shuffledPacketEffect } from '../src/core/tx-effects';

vi.mock('../src/score/client',async importOriginal=>({ ...await importOriginal<typeof import('../src/score/client')>(), randomEffectSeed:vi.fn() }));

const draws = vi.hoisted(() => ({ state: undefined as CourierState | undefined, scene:undefined as {city:string;landmarkDistance:number}|undefined }));
vi.mock('../src/flow/render', () => ({ RunRenderer: class { resize() {} draw(state: typeof draws.state,_active:boolean,_reduced:boolean,scene:typeof draws.scene) { draws.state = state;draws.scene=scene; } } }));
vi.mock('../src/game/audio', () => ({ ArcadeAudio: class {
  constructor(public enabled: boolean) {} music() {} destroy() {} unlock() {} play() {} toggle() { this.enabled = !this.enabled; return this.enabled; }
} }));

let game: BlockRun, root: HTMLDivElement;
const click = (action: string) => {
  const button = root.querySelector<HTMLElement>(`[data-run="${action}"]`);
  if (!button) throw new Error(`Missing ${action}`); button.click();
};
const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => document.dispatchEvent(new KeyboardEvent(type, { code, repeat, bubbles: true, cancelable: true }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(performance.now()), 16));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('Offline test')));
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  localStorage.clear();sessionStorage.clear(); history.replaceState(null, '', '/'); document.body.innerHTML = '<div id="app"></div>';
  vi.mocked(randomEffectSeed).mockReset().mockReturnValueOnce(42).mockReturnValue(43);
  root = document.querySelector<HTMLDivElement>('#app')!; game = new BlockRun(root);
});
afterEach(() => { game.destroy(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Block Run application', () => {
  it('starts free play immediately while registering the same seed asynchronously', async()=>{
    let resolve!: (response:Response)=>void;
    vi.mocked(fetch).mockImplementationOnce(()=>new Promise<Response>(done=>{resolve=done;}));
    click('start');
    expect(root.querySelector('#run-overlay')?.hasAttribute('hidden')).toBe(true);
    const [url,options]=vi.mocked(fetch).mock.calls[0];
    expect(url).toBe('/api/runs/start');
    const payload=JSON.parse(options!.body as string);
    expect(payload.effectSeed).toBe(draws.state!.effectSeed);expect(payload.rulesVersion).toBe(draws.state!.rulesVersion);
    vi.advanceTimersByTime(400);expect(draws.state!.elapsedMs).toBe(400);
    resolve(Response.json({id:'run-test',date:'2026-10-17',startedAt:Date.now(),effectSeed:payload.effectSeed,rulesVersion:payload.rulesVersion}));
    await Promise.resolve();
  });
  it('starts without a tutorial, fails at the first gap and retries the identical course immediately', () => {
    expect(document.documentElement.lang).toBe('en'); expect(root.querySelectorAll('.masthead')).toHaveLength(1);
    expect(root.querySelectorAll('select')).toHaveLength(0);
    expect(root.querySelectorAll('[data-run=about]')).toHaveLength(1);
    click('start'); vi.advanceTimersByTime(3500);
    expect(root.querySelector('[data-run=retry]')).not.toBeNull(); expect(root.querySelector('#run-score')?.textContent).toBe('00');expect(root.querySelector('.run-new-best')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#run-prompt-title'));
    const choices=root.querySelector('.run-result-choices')!;
    expect(choices.firstElementChild!.contains(root.querySelector('#score-panel'))).toBe(true);
    expect(choices.lastElementChild).toBe(root.querySelector('[data-run=retry]'));
    expect(root.querySelector('.run-cabinet > .run-overlay')).not.toBeNull();
    expect(root.querySelector('.run-controls')?.getAttribute('aria-hidden')).toBe('true');
    const x = draws.state!.x, seed = draws.state!.effectSeed;
    click('retry'); expect(draws.state!.elapsedMs).toBe(0); expect(draws.state!.effectSeed).not.toBe(seed);
    vi.advanceTimersByTime(3500); expect(draws.state!.x).toBe(x);
  });
  it('accepts one Space press, ignores held keys, and lands on blue without scoring an unconfirmed TX', () => {
    click('start'); vi.advanceTimersByTime(1088); key('keydown', 'Space');
    key('keydown', 'Space', true); key('keydown', 'Space');
    expect(draws.state!.jumps).toBe(1); vi.advanceTimersByTime(544);
    expect(draws.state!.blocks).toBe(1); expect(root.querySelector('#run-score')?.textContent).toBe('00');
    expect(root.querySelector('#courier-pending')?.textContent).toContain('2');
    key('keyup', 'Space'); key('keydown', 'Space'); expect(draws.state!.jumps).toBe(2);
  });
  it('shows a fixed stage-two badge in both languages after two matching envelopes',()=>{
    const seed=Array.from({length:1000},(_,n)=>n).find(seed=>shuffledPacketEffect(seed,0).tempo==='fast' && shuffledPacketEffect(seed,1).tempo==='fast')!;
    expect(seed).toBeDefined();vi.mocked(randomEffectSeed).mockReset().mockReturnValue(seed);
    click('start');
    for(let n=0;n<600 && draws.state!.status==='playing' && draws.state!.effect?.level!==2;n++){
      const s=draws.state!,platform=s.platforms.find(p=>p.index===s.landedIndex)!;
      if(s.grounded && platform.x+platform.width-s.x<=32){key('keydown','Space');key('keyup','Space');}
      vi.advanceTimersByTime(16);
    }
    expect(draws.state!.effect?.level).toBe(2);
    expect(root.querySelector('#courier-effect')?.textContent).toBe('» FAST ×2');
    click('language');expect(root.querySelector('#courier-effect')?.textContent).toBe('» 加速 ×2');
  });
  it('pauses on a hidden tab, requires explicit resume, and does not age the course while paused', () => {
    click('start'); vi.advanceTimersByTime(800);
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange')); const elapsed = draws.state!.elapsedMs;
    vi.advanceTimersByTime(60_000); expect(draws.state!.elapsedMs).toBe(elapsed);
    click('resume'); expect(root.querySelector('[data-run=resume]')).not.toBeNull();
    Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange'));
    expect(root.querySelector('[data-run=resume]')).not.toBeNull();
    click('resume'); vi.advanceTimersByTime(400); expect(draws.state!.elapsedMs).toBeGreaterThan(elapsed);
    expect(root.querySelector('[data-run=retry]')).toBeNull();
  });
  it('responds to touch-down immediately, ignores a second finger and does not also jump on its synthetic click', () => {
    click('start'); vi.advanceTimersByTime(1088);
    const field = root.querySelector('.run-hit')!;
    const touch = (type: string, pointerId: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId, pointerType: 'touch', button: 0 });
    field.dispatchEvent(touch('pointerdown', 1)); field.dispatchEvent(touch('pointerdown', 2));
    field.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(draws.state!.jumps).toBe(1);
    window.dispatchEvent(touch('pointerup', 1)); vi.advanceTimersByTime(544);
    root.querySelector('.run-jump')!.dispatchEvent(touch('pointerdown', 3));
    expect(draws.state!.jumps).toBe(2);
  });
  it('jumps on the HUD and blank play area as well as the field, while leaving utility controls independent', () => {
    click('start'); vi.advanceTimersByTime(1088);
    const touch = (type: string, pointerId: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId, pointerType: 'touch', button: 0 });
    root.querySelector('.run-score strong')!.dispatchEvent(touch('pointerdown', 1));
    expect(draws.state!.jumps).toBe(1);
    window.dispatchEvent(touch('pointerup', 1)); vi.advanceTimersByTime(544);
    root.querySelector('.courier-phase')!.dispatchEvent(touch('pointerdown', 2));
    expect(draws.state!.jumps).toBe(2); window.dispatchEvent(touch('pointerup', 2));
    const events = draws.state!.events.length;
    root.querySelector('[data-run=pause]')!.dispatchEvent(touch('pointerdown', 3));
    root.querySelector('[data-run=language]')!.dispatchEvent(touch('pointerdown', 4));
    expect(draws.state!.events).toHaveLength(events);
    click('pause'); root.querySelector('.run-score')!.dispatchEvent(touch('pointerdown', 5));
    expect(draws.state!.events).toHaveLength(events); expect(root.querySelector('[data-run=resume]')).not.toBeNull();
  });
  it('shows illustrated instructions before and after a run, and only its current effect during play', () => {
    expect(root.querySelector('.run-instructions .badger-portrait')).not.toBeNull();
    expect(root.querySelectorAll('.tx-effect-guide [role=listitem]')).toHaveLength(4);
    expect(root.querySelector('.tx-effect-guide')?.textContent).toBe('FASTSLOWBIGSMALL');
    expect(root.querySelector('.run-cabinet')!.contains(root.querySelector('.run-instructions'))).toBe(false);
    click('start'); expect(root.querySelector('.run-instructions')).toBeNull(); expect(root.querySelector('.courier-lesson')).toBeNull();
    expect(root.querySelector('.courier-flow')?.textContent).toContain('WAITING TXs');
    expect(root.querySelector('.courier-flow')?.textContent).toContain('NEXT BLOCK');
    vi.advanceTimersByTime(1088); key('keydown', 'Space'); vi.advanceTimersByTime(544);
    const badge = root.querySelector<HTMLElement>('#courier-effect')!;
    expect(badge.hidden).toBe(false); expect(badge.textContent).toMatch(/[»«+−]/);
    expect(root.querySelector('canvas')!.contains(badge)).toBe(false);
    click('language'); expect(root.querySelector('.run-instructions')).toBeNull();
    expect(root.querySelector('.courier-flow')?.textContent).toContain('次のブロック');
    vi.advanceTimersByTime(6000);
    expect(root.querySelector('[data-run=retry]')).not.toBeNull();
    const receipt=root.querySelector('.courier-receipt')!,instructions=root.querySelector('.run-instructions')!;
    expect(receipt.compareDocumentPosition(instructions)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(root.querySelector('.tx-effect-guide')?.textContent).toBe('加速減速大きく小さく');
    expect(root.querySelector('.run-instructions h2')?.textContent).toBe('遊び方');
    expect(root.querySelector('.run-instructions .badger-portrait')).not.toBeNull();
  });
  it('preserves live state on translation, keeps SOUND in English, and returns from the explanation through the brand', () => {
    click('start'); vi.advanceTimersByTime(800); const x = draws.state!.x;
    click('language'); expect(document.documentElement.lang).toBe('ja'); expect(draws.state!.x).toBe(x);
    expect(root.querySelector('[data-run=sound]')?.textContent).toBe('SOUND ON');
    click('sound'); expect(root.querySelector('[data-run=sound]')?.textContent).toBe('SOUND OFF');
    click('about'); expect(root.querySelector('.learning-screen')?.textContent).toContain('トランザクション');
    expect(root.querySelector('.badger-note')).not.toBeNull(); expect(root.querySelectorAll('.note-topics button')).toHaveLength(6);
    expect(root.querySelector('.run-stage')).toBeNull();
    expect(root.querySelectorAll('.masthead')).toHaveLength(1); expect(root.querySelectorAll('.app-footer')).toHaveLength(1);
    vi.advanceTimersByTime(20_000); click('home');
    expect(root.querySelector('[data-run=resume]')).not.toBeNull(); expect(draws.state!.x).toBe(x);
    click('resume'); vi.advanceTimersByTime(400); expect(draws.state!.x).toBeGreaterThan(x);
    const record = new RunRecords(); expect(record.language).toBe('ja'); expect(record.sound).toBe(false);
  });
  it('can run with storage denied and never writes old puzzle scores into its block count', () => {
    localStorage.setItem('mempool-panic:panic-1', JSON.stringify({ language: 'ja', sound: false, best: { '2026-10-17': 100000 } }));
    const migrated = new RunRecords(); expect(migrated.language).toBe('ja'); expect(migrated.best).toBe(0);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Denied'); });
    const denied = new RunRecords(); expect(denied.available).toBe(false); denied.best = 5; denied.save(); expect(denied.best).toBe(5);
    click('start'); vi.advanceTimersByTime(3500); expect(root.querySelector('[data-run=retry]')).not.toBeNull();
    click('retry'); expect(draws.state!.elapsedMs).toBe(0);
  });
  it('keeps a game lesson and its topic on reload, then returns to the game screen', () => {
    click('start'); click('about'); root.querySelector<HTMLElement>('[data-note="2"]')!.click();
    expect(location.search).toBe('?play=1'); expect(location.hash).toBe('#bitcoin/fees');
    game.destroy(); game = new BlockRun(root, true);
    expect(root.querySelector('.learning-screen')).not.toBeNull(); expect(root.querySelector('[aria-current=page]')?.textContent).toBe('Fees');
    expect(root.querySelector('.run-stage')).toBeNull(); click('home');
    expect(location.search).toBe('?play=1'); expect(location.hash).toBe('');
    expect(root.querySelector('[data-run=start]')).not.toBeNull(); expect(root.querySelector('.title-screen')).toBeNull();
  });
  it('opens the reader and changed topics at the page top, without resetting scroll on translation', () => {
    click('start'); click('about');
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
    vi.mocked(window.scrollTo).mockClear(); click('language'); expect(window.scrollTo).not.toHaveBeenCalled();
    root.querySelector<HTMLElement>('[data-note="4"]')!.click();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
    vi.mocked(window.scrollTo).mockClear(); click('close-about');
    expect(window.scrollTo).toHaveBeenCalledOnce(); expect(root.querySelector('[data-run=resume]')).not.toBeNull();
  });
  it('opens the lessons from game over and returns to the same finished result in either language',()=>{
    click('start');vi.advanceTimersByTime(3500);const finished=draws.state;
    const learn=root.querySelector<HTMLElement>('#run-overlay .run-result-learn')!;
    expect(learn.textContent).toBe('HOW TXs & MEMPOOLS WORK ↗');learn.click();
    expect(root.querySelector('.learning-screen')).not.toBeNull();
    expect(window.scrollTo).toHaveBeenLastCalledWith({top:0,left:0,behavior:'instant'});
    vi.advanceTimersByTime(60000);click('close-about');
    expect(draws.state).toBe(finished);expect(root.querySelector('[data-run=retry]')).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#run-prompt-title'));
    click('language');expect(root.querySelector('.run-result-learn')?.textContent).toBe('TXとメモリプールの仕組み ↗');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('inherits title scenery and holds the same landmark position while paused or showing results',()=>{
    game.destroy();rememberSceneryCity('new-york');game=new BlockRun(root);
    expect(root.querySelector('#courier-city')?.textContent).toBe('NEW YORK');expect(draws.scene?.city).toBe('new-york');
    click('start');vi.advanceTimersByTime(700);click('pause');const scene={...draws.scene};
    vi.advanceTimersByTime(10000);expect(draws.scene).toEqual(scene);click('language');expect(draws.scene).toEqual(scene);
    click('resume');vi.advanceTimersByTime(4000);expect(root.querySelector('[data-run=retry]')).not.toBeNull();
    expect(draws.scene?.city).toBe('new-york');const final={...draws.scene};vi.advanceTimersByTime(10000);expect(draws.scene).toEqual(final);
    game.destroy();game=new BlockRun(root);expect(draws.scene?.city).toBe('new-york');
  });

  it('celebrates a strict new best, keeps it through translation, and does not celebrate a tied retry',()=>{
    vi.mocked(randomEffectSeed).mockReset().mockReturnValue(42); // Controlled tie, independent of per-run shuffle.
    const finishRun=()=>{
      click(root.querySelector('[data-run=start]')?'start':'retry');
      for(let n=0;n<1500 && draws.state!.status==='playing' && draws.state!.confirmations<1;n++){
        const s=draws.state!,current=s.platforms.find(p=>p.index===s.landedIndex)!,next=s.platforms.find(p=>p.index===s.landedIndex+1)!;
        const reach=courierSpeed(s)*.512,gap=next.x-current.x-current.width;
        const offset=next.width<90?reach-gap-next.width*.45:gap>reach*.72?8:32;
        const interior=visiblePackets(s).find(p=>p.interior && p.platformIndex===s.landedIndex);
        if(s.grounded && (interior?s.x>=interior.x-courierSpeed(s)*.25:current.x+current.width-s.x<=offset)){key('keydown','Space');key('keyup','Space');}
        vi.advanceTimersByTime(16);
      }
      expect(draws.state!.score).toBeGreaterThan(0);vi.advanceTimersByTime(7000);expect(root.querySelector('[data-run=retry]')).not.toBeNull();return draws.state!.score;
    };
    const score=finishRun();expect(root.querySelector('.run-new-best')?.textContent).toContain('NEW BEST!');
    expect(root.querySelector('.share-button')?.getAttribute('href')).toContain('twitter.com/intent/tweet');expect(root.querySelector('.run-result-actions [data-donate]')).not.toBeNull();
    click('language');expect(root.querySelector('.run-new-best')?.textContent).toContain('自己ベスト更新');expect(new RunRecords().best).toBe(score);
    expect(finishRun()).toBe(score);expect(root.querySelector('.run-new-best')).toBeNull();expect(new RunRecords().best).toBe(score);
  });

  it('keeps the previous best through the rule upgrade without deleting the earlier record',()=>{
    localStorage.setItem('mempool-panic:block-run-5',JSON.stringify({best:94,language:'ja',sound:false}));
    const records=new RunRecords();
    expect(records.best).toBe(94);expect(records.language).toBe('ja');expect(records.sound).toBe(false);
    records.best=99;records.save();
    expect(new RunRecords().best).toBe(99);
    expect(JSON.parse(localStorage.getItem('mempool-panic:block-run-5')!).best).toBe(94);
  });
  it('carries the two-stage version best forward when pickup frequencies change',()=>{
    localStorage.setItem('mempool-panic:block-run-5',JSON.stringify({best:94}));
    localStorage.setItem('mempool-panic:block-run-6',JSON.stringify({best:99,language:'ja',sound:false}));
    const records=new RunRecords();
    expect(records.best).toBe(99);expect(records.language).toBe('ja');expect(records.sound).toBe(false);
    records.best=100;records.save();expect(new RunRecords().best).toBe(100);
    expect(JSON.parse(localStorage.getItem('mempool-panic:block-run-6')!).best).toBe(99);
  });
  it('carries the v7 best into split-envelope rules while retaining every prior record',()=>{
    localStorage.setItem('mempool-panic:block-run-7',JSON.stringify({best:123,language:'ja',sound:false}));
    const records=new RunRecords();expect(records.best).toBe(123);expect(records.language).toBe('ja');expect(records.sound).toBe(false);
    records.best=124;records.save();expect(new RunRecords().best).toBe(124);
    expect(JSON.parse(localStorage.getItem('mempool-panic:block-run-7')!).best).toBe(123);
    expect(JSON.parse(localStorage.getItem('mempool-panic:block-run-8')!).best).toBe(124);
  });

});
