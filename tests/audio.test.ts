// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArcadeAudio } from '../src/game/audio';
let audio:ArcadeAudio;
const oscillators:{start:ReturnType<typeof vi.fn>;stop:ReturnType<typeof vi.fn>;frequency:{value:number}}[]=[];
const close=vi.fn().mockResolvedValue(undefined);
class FakeAudioContext {
  state='running';destination={};get currentTime(){return performance.now()/1000;}
  onstatechange:((event:Event)=>void)|null=null;
  changeState(state:string){this.state=state;this.onstatechange?.(new Event('statechange'));}
  resume=vi.fn(async()=>{this.changeState('running');});
  suspend=vi.fn(async()=>{this.changeState('suspended');});
  close=()=>{close();this.changeState('closed');return Promise.resolve();};
  createOscillator(){const node={type:'square',frequency:{value:0},connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn(),onended:null};oscillators.push(node);return node;}
  createGain(){return {gain:{setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn(),cancelScheduledValues:vi.fn()},connect:vi.fn(),disconnect:vi.fn()};}
}
let contexts:ReturnType<typeof vi.fn>;
const created:FakeAudioContext[]=[];
beforeEach(()=>{
  vi.useFakeTimers();oscillators.length=0;created.length=0;close.mockClear();
  Object.defineProperty(document,'hidden',{configurable:true,value:false});
  contexts=vi.fn(function(){const context=new FakeAudioContext();created.push(context);return context;});vi.stubGlobal('AudioContext',contexts);audio=new ArcadeAudio(true);
});
afterEach(()=>{audio.destroy();vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('music and effects lifecycle',()=>{
  it('waits for a user unlock, then plays an original loop without starting multiple schedulers',()=>{
    audio.music('title');expect(contexts).not.toHaveBeenCalled();audio.unlock();expect(oscillators.length).toBeGreaterThan(0);
    const timers=vi.getTimerCount();for(let n=0;n<20;n++){audio.music('title');audio.unlock();}expect(vi.getTimerCount()).toBe(timers);
    vi.advanceTimersByTime(1000);expect(oscillators.length).toBeGreaterThan(2);
  });
  it('mutes music and effects together and resumes only when SOUND is enabled',()=>{
    audio.music('run');audio.unlock();audio.play('select');expect(audio.toggle()).toBe(false);
    expect(oscillators.every(node=>node.stop.mock.calls.length>1)).toBe(true);const count=oscillators.length;
    vi.advanceTimersByTime(10000);audio.play('arrival');expect(oscillators.length).toBe(count);expect(vi.getTimerCount()).toBe(0);
    expect(audio.toggle()).toBe(true);expect(oscillators.length).toBeGreaterThan(count);
  });
  it('stops in a hidden tab and on blur, and can leave reading or pause silent',()=>{
    audio.music('title');audio.unlock();Object.defineProperty(document,'hidden',{value:true});document.dispatchEvent(new Event('visibilitychange'));
    let count=oscillators.length;vi.advanceTimersByTime(5000);expect(oscillators.length).toBe(count);
    Object.defineProperty(document,'hidden',{value:false});document.dispatchEvent(new Event('visibilitychange'));vi.advanceTimersByTime(1000);expect(oscillators.length).toBeGreaterThan(count);
    window.dispatchEvent(new Event('blur'));count=oscillators.length;vi.advanceTimersByTime(5000);expect(oscillators.length).toBe(count);
    audio.music('none');window.dispatchEvent(new Event('focus'));vi.advanceTimersByTime(5000);expect(oscillators.length).toBe(count);
    expect(created[0].suspend).toHaveBeenCalledTimes(2);
  });
  it('changes intensity for PANIC without duplicate loops, and releases the context on teardown',()=>{
    audio.music('run');audio.unlock();const first=oscillators.length;audio.music('panic');expect(oscillators.length).toBeGreaterThan(first);
    expect(vi.getTimerCount()).toBe(1);audio.destroy();expect(vi.getTimerCount()).toBe(0);expect(close).toHaveBeenCalledOnce();
    const count=oscillators.length;audio.unlock();vi.advanceTimersByTime(1000);expect(oscillators.length).toBe(count);
  });
  it('keeps the game usable when audio is unavailable or resume is rejected',async()=>{
    vi.stubGlobal('AudioContext',class{constructor(){throw new Error('Unavailable');}});
    expect(()=>{audio.music('title');audio.unlock();audio.play('select');}).not.toThrow();
    vi.stubGlobal('AudioContext',class extends FakeAudioContext{state='suspended';resume=vi.fn().mockRejectedValue(new Error('Autoplay denied'));});
    audio.unlock();await Promise.resolve();await Promise.resolve();expect(oscillators).toHaveLength(0);
  });
  it.each(['interrupted','suspended'])('resumes a %s context on tab focus and restarts only one loop',async state=>{
    audio.music('title');audio.unlock();const context=created[0];
    window.dispatchEvent(new Event('blur'));context.changeState(state);
    const count=oscillators.length;vi.advanceTimersByTime(60000);
    expect(oscillators).toHaveLength(count);expect(vi.getTimerCount()).toBe(0);
    window.dispatchEvent(new Event('focus'));await Promise.resolve();vi.advanceTimersByTime(400); // The continued melody can begin with a rest.
    expect(context.resume).toHaveBeenCalledOnce();expect(oscillators.length).toBeGreaterThan(count);
    expect(vi.getTimerCount()).toBe(1);expect(contexts).toHaveBeenCalledOnce();
  });
  it('waits through an interruption and restarts when the browser reports running, without needing another click',async()=>{
    audio.music('run');audio.unlock();const context=created[0];
    context.changeState('interrupted');context.resume.mockImplementationOnce(async()=>{});
    audio.unlock();await Promise.resolve();const count=oscillators.length;
    vi.advanceTimersByTime(10000);expect(oscillators).toHaveLength(count);expect(vi.getTimerCount()).toBe(0);
    context.changeState('running');expect(oscillators.length).toBeGreaterThan(count);expect(vi.getTimerCount()).toBe(1);
    context.changeState('running');expect(vi.getTimerCount()).toBe(1);
  });
  it('recovers an existing context on visibility and restored-page events without creating autoplay audio on a fresh load',async()=>{
    window.dispatchEvent(new Event('pageshow'));expect(contexts).not.toHaveBeenCalled();
    audio.music('title');audio.unlock();const context=created[0];
    Object.defineProperty(document,'hidden',{value:true});context.changeState('suspended');document.dispatchEvent(new Event('visibilitychange'));
    expect(context.resume).not.toHaveBeenCalled();
    Object.defineProperty(document,'hidden',{value:false});document.dispatchEvent(new Event('visibilitychange'));await Promise.resolve();
    expect(context.resume).toHaveBeenCalledOnce();
    context.changeState('interrupted');window.dispatchEvent(new Event('pageshow'));await Promise.resolve();
    expect(context.resume).toHaveBeenCalledTimes(2);expect(vi.getTimerCount()).toBe(1);
  });
  it('rebuilds a stalled engine on OFF/ON and gives an audible ON confirmation even on a silent screen',()=>{
    audio.music('title');audio.unlock();const old=created[0];
    vi.spyOn(old,'currentTime','get').mockReturnValue(0);
    audio.toggle();expect(close).toHaveBeenCalledOnce();expect(old.onstatechange).toBeNull();
    audio.music('none');const count=oscillators.length;
    audio.toggle();expect(contexts).toHaveBeenCalledTimes(2);expect(created[1]).not.toBe(old);
    expect(oscillators.length-count).toBe(2);expect(vi.getTimerCount()).toBe(1);
    created[1].changeState('running');expect(oscillators.length-count).toBe(2);
  });
  it('recreates an unexpectedly closed context on the next gesture',()=>{
    audio.music('title');audio.unlock();created[0].changeState('closed');
    expect(vi.getTimerCount()).toBe(0);audio.unlock();
    expect(contexts).toHaveBeenCalledTimes(2);expect(vi.getTimerCount()).toBe(1);
  });
  it('does not restart stale audio after OFF, replacement or teardown when a resume promise finally settles',async()=>{
    audio.music('title');audio.unlock();const old=created[0];let resolve!:()=>void;
    old.changeState('suspended');old.resume.mockImplementationOnce(()=>new Promise<void>(done=>{resolve=done;}));
    audio.unlock();audio.toggle();audio.toggle();const count=oscillators.length;
    resolve();await Promise.resolve();expect(oscillators).toHaveLength(count);expect(vi.getTimerCount()).toBe(2);
    const current=created[1];let finish!:()=>void;
    current.changeState('suspended');current.resume.mockImplementationOnce(()=>new Promise<void>(done=>{finish=done;}));
    audio.unlock();audio.destroy();finish();await Promise.resolve();
    expect(vi.getTimerCount()).toBe(0);expect(oscillators).toHaveLength(count);
  });
  it('recovers when a background suspension finishes after focus has already returned',async()=>{
    audio.music('title');audio.unlock();const context=created[0];let finish!:()=>void;
    context.suspend.mockImplementationOnce(()=>new Promise<void>(done=>{finish=()=>{context.changeState('suspended');done();};}));
    window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'));
    finish();await Promise.resolve();await Promise.resolve();
    expect(context.resume).toHaveBeenCalledOnce();expect(context.state).toBe('running');expect(vi.getTimerCount()).toBe(1);
  });
  it('cuts off game-over audio and pauses Safari output even if the audio clock and ended events stall, then resumes on retry',async()=>{
    vi.spyOn(navigator,'vendor','get').mockReturnValue('Apple Computer, Inc.');
    vi.spyOn(navigator,'userAgent','get').mockReturnValue('Version/18.5 Safari/605.1.15');
    const paused=new WeakMap<HTMLMediaElement,boolean>();
    vi.spyOn(HTMLMediaElement.prototype,'paused','get').mockImplementation(function(this:HTMLMediaElement){return paused.get(this) ?? true;});
    vi.spyOn(HTMLMediaElement.prototype,'play').mockImplementation(function(this:HTMLMediaElement){paused.set(this,false);return Promise.resolve();});
    vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(function(this:HTMLMediaElement){paused.set(this,true);});
    contexts.mockImplementationOnce(function(){
      const context=new FakeAudioContext();created.push(context);
      return Object.assign(context,{createMediaStreamDestination:()=>({stream:{getTracks:()=>[{stop:vi.fn()}]},disconnect:vi.fn()})});
    });
    audio.music('run');audio.unlock();const media=document.querySelector('audio')!,context=created[0];
    const clock=vi.spyOn(context,'currentTime','get').mockReturnValue(0);
    audio.play('error');audio.music('none');expect(media.paused).toBe(false);
    vi.advanceTimersByTime(250);await Promise.resolve();await Promise.resolve();
    expect(media.paused).toBe(true);expect(media.muted).toBe(true);expect(vi.getTimerCount()).toBe(0);
    audio.unlock();await Promise.resolve();expect(media.paused).toBe(true);
    clock.mockRestore();audio.music('run');await Promise.resolve();
    expect(media.paused).toBe(false);expect(media.muted).toBe(false);expect(vi.getTimerCount()).toBe(1);
  });
});
