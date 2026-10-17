// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArcadeAudioOutput } from '../src/game/audio-output';

let paused:WeakMap<HTMLMediaElement,boolean>;
let play:ReturnType<typeof vi.spyOn>;
const outputs:ArcadeAudioOutput[]=[];
const stop=vi.fn(),disconnect=vi.fn();
const stream={stream:{getTracks:()=>[{stop}]},disconnect};
const createMediaStreamDestination=vi.fn(()=>stream);
const destination={name:'direct'};
const context={destination,createMediaStreamDestination} as unknown as AudioContext;

beforeEach(()=>{
  paused=new WeakMap();outputs.length=0;stop.mockClear();disconnect.mockClear();createMediaStreamDestination.mockClear();
  vi.spyOn(navigator,'vendor','get').mockReturnValue('Apple Computer, Inc.');
  vi.spyOn(navigator,'userAgent','get').mockReturnValue('Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15');
  vi.spyOn(HTMLMediaElement.prototype,'paused','get').mockImplementation(function(this:HTMLMediaElement){return paused.get(this) ?? true;});
  play=vi.spyOn(HTMLMediaElement.prototype,'play').mockImplementation(function(this:HTMLMediaElement){paused.set(this,false);return Promise.resolve();});
  vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(function(this:HTMLMediaElement){paused.set(this,true);});
});
afterEach(()=>{outputs.forEach(output=>output.destroy());vi.restoreAllMocks();document.body.innerHTML='';});
const create=()=>{const output=new ArcadeAudioOutput(context);outputs.push(output);return output;};

describe('Safari audio output',()=>{
  it('routes synthesized sound through one media stream and reuses the player across resume and pause',async()=>{
    const output=create(),media=document.querySelector('audio')!;
    expect(output.node).toBe(stream);expect(createMediaStreamDestination).toHaveBeenCalledOnce();
    expect(media.srcObject).toBe(stream.stream);expect(media.hidden).toBe(true);expect(media.hasAttribute('playsinline')).toBe(true);
    await output.resume();await output.resume();expect(play).toHaveBeenCalledOnce();
    output.pause();expect(media.paused).toBe(true);await output.resume();expect(play).toHaveBeenCalledTimes(2);
    expect(document.querySelectorAll('audio')).toHaveLength(1);expect(createMediaStreamDestination).toHaveBeenCalledOnce();
  });
  it('keeps Chrome on its existing Web Audio destination without a media player',async()=>{
    vi.spyOn(navigator,'vendor','get').mockReturnValue('Google Inc.');
    const output=create();expect(output.node).toBe(destination);expect(createMediaStreamDestination).not.toHaveBeenCalled();
    await output.resume();output.pause();expect(play).not.toHaveBeenCalled();expect(document.querySelector('audio')).toBeNull();
  });
  it('retries rejected media playback on a later gesture',async()=>{
    play.mockRejectedValueOnce(new DOMException('Gesture needed','NotAllowedError'));
    const output=create();await expect(output.resume()).rejects.toThrow('Gesture needed');
    await output.resume();expect(play).toHaveBeenCalledTimes(2);expect(document.querySelector('audio')?.paused).toBe(false);
  });
  it('keeps the player muted and paused if a pending play completes after the sound has ended',async()=>{
    let resolve!:()=>void;
    play.mockImplementationOnce(()=>new Promise<void>(done=>{resolve=done;}));
    const output=create(),media=document.querySelector('audio')!,pending=output.resume();
    output.pause();paused.set(media,false);resolve();await pending;
    expect(media.paused).toBe(true);expect(media.muted).toBe(true);
    await output.resume();expect(media.paused).toBe(false);expect(media.muted).toBe(false);
  });
  it('releases the player and stream exactly once, even when an old play promise settles after teardown',async()=>{
    let resolve!:()=>void;
    play.mockImplementationOnce(()=>new Promise<void>(done=>{resolve=done;}));
    const output=create(),media=document.querySelector('audio')!,pending=output.resume();
    output.destroy();output.destroy();paused.set(media,false);resolve();await pending;
    expect(media.paused).toBe(true);expect(media.srcObject).toBeNull();expect(document.querySelector('audio')).toBeNull();
    expect(stop).toHaveBeenCalledOnce();expect(disconnect).toHaveBeenCalledOnce();
    await output.resume();expect(play).toHaveBeenCalledOnce();
  });
});
