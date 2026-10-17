import { musicNotes, musicTempo, type MusicScene } from './music';
import { ArcadeAudioOutput } from './audio-output';
type Sound = 'select' | 'remove' | 'arrival' | 'error' | 'warning' | 'seal' | 'finish';
const notes: Record<Sound, readonly number[]> = {
  select: [440, 660], remove: [330, 220], arrival: [880], error: [100, 75],
  warning: [550], seal: [330, 440, 660], finish: [330, 440, 550, 880],
};
interface Voice { oscillator:OscillatorNode; gain:GainNode }
export class ArcadeAudio {
  private context?:AudioContext;
  private output?:ArcadeAudioOutput;
  private active=new Set<Voice>();
  private musicVoices=new Set<Voice>();
  private scene:MusicScene='none';
  private musicTimer?:ReturnType<typeof setTimeout>;
  private effectTimer?:ReturnType<typeof setTimeout>;
  private effectUntil=0;
  private nextStep=0;
  private step=0;
  private blurred=false;
  private destroyed=false;
  private confirmEnabled=false;
  private readonly listeners=new AbortController();
  enabled:boolean;
  constructor(enabled:boolean) {
    this.enabled=enabled;
    const signal=this.listeners.signal;
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden && document.hasFocus())this.blurred=false;
      if(document.hidden)this.suspend();else this.recover();
    },{signal});
    window.addEventListener('blur',()=>{this.blurred=true;this.suspend();},{signal});
    window.addEventListener('focus',()=>{this.blurred=false;this.recover();},{signal});
    window.addEventListener('pageshow',()=>{
      if(document.hasFocus())this.blurred=false;
      this.recover();
    },{signal});
  }
  unlock():void {
    if(!this.enabled || this.destroyed)return;
    try {
      if(!this.context || this.context.state==='closed') {
        this.releaseContext();
        const context=new AudioContext();this.context=context;
        this.output=new ArcadeAudioOutput(context);
        context.onstatechange=()=>{if(this.context===context)this.syncMusic();};
      }
      this.blurred=false;
      this.recover();
    }catch{/* Audio must never prevent free play. */}
  }
  private suspend():void {
    this.syncMusic();this.output?.pause();
    const context=this.context;
    if(!context || context.state==='closed')return;
    // Suspending explicitly avoids Safari's stale "running" output on return.
    try{void context.suspend().then(()=>{if(this.context===context)this.recover();}).catch(()=>{});}catch{/* Already interrupted. */}
  }
  private recover():void {
    this.syncMusic();
    const context=this.context;
    if(!context || !this.enabled || this.destroyed || document.hidden || this.blurred || context.state==='closed')return;
    this.resumeOutput();
    if(context.state==='running')return;
    // Browser interruptions need resume too. A pending attempt must not block
    // another resume issued from a later user gesture.
    try{void context.resume().then(()=>{if(this.context===context)this.syncMusic();}).catch(()=>{});}catch{/* Retry from the next user gesture. */}
  }
  private needsOutput():boolean {return !this.destroyed && this.enabled && !document.hidden && !this.blurred && (this.scene!=='none' || this.active.size>0 || this.confirmEnabled);}
  private resumeOutput():void {
    const output=this.output;if(!output)return;
    if(!this.needsOutput()){output.pause();return;}
    void output.resume().then(()=>{if(!this.needsOutput() || this.output!==output)output.pause();}).catch(()=>{/* Retry from the next user gesture. */});
  }
  toggle():boolean {
    this.enabled=!this.enabled;
    if(this.enabled){this.confirmEnabled=true;this.unlock();}
    else {this.confirmEnabled=false;this.releaseContext();}
    return this.enabled;
  }
  music(scene:MusicScene):void {
    if(this.scene===scene)return;
    const continueTheme=(this.scene==='run' || this.scene==='panic') && (scene==='run' || scene==='panic');
    this.stopMusic();this.scene=scene;if(!continueTheme)this.step=0;this.syncMusic();
  }
  destroy():void {
    if(this.destroyed)return;
    this.destroyed=true;this.confirmEnabled=false;this.listeners.abort();this.releaseContext();
  }
  private releaseContext():void {
    clearTimeout(this.effectTimer);this.effectTimer=undefined;this.effectUntil=0;
    this.stopMusic();this.stopVoices(this.active);
    this.output?.destroy();this.output=undefined;
    const context=this.context;this.context=undefined;
    if(context){
      context.onstatechange=null;
      if(context.state!=='closed')try{void context.close().catch(()=>{});}catch{/* Already unavailable. */}
    }
  }
  private stopVoices(voices:Set<Voice>):void {
    const now=this.context?.currentTime ?? 0;
    for(const {oscillator,gain} of voices){
      try{gain.gain.cancelScheduledValues(now);gain.gain.setValueAtTime(0,now);oscillator.stop(now);}catch{/* Already ended. */}
    }
    voices.clear();
  }
  private stopMusic():void {clearTimeout(this.musicTimer);this.musicTimer=undefined;this.stopVoices(this.musicVoices);}
  private syncMusic():void {
    if(this.destroyed || !this.enabled || !this.context || this.context.state!=='running' || document.hidden || this.blurred){this.stopMusic();this.stopVoices(this.active);clearTimeout(this.effectTimer);this.effectTimer=undefined;this.effectUntil=0;this.output?.pause();return;}
    if(this.confirmEnabled){this.confirmEnabled=false;this.play('select');}
    if(this.scene==='none'){this.stopMusic();if(!this.active.size)this.output?.pause();return;}
    if(this.musicTimer!==undefined)return;
    this.nextStep=this.context.currentTime+.035;this.pump();
    this.resumeOutput();
  }
  private pump():void {
    const ctx=this.context;
    if(!ctx || ctx.state!=='running' || this.destroyed || !this.enabled || document.hidden || this.blurred || this.scene==='none'){this.stopMusic();return;}
    if(this.nextStep<ctx.currentTime-.15)this.nextStep=ctx.currentTime+.035;
    const duration=60/musicTempo[this.scene]/2;
    while(this.nextStep<ctx.currentTime+.12){
      for(const note of musicNotes(this.scene,this.step))this.tone(440*2**((note.midi-69)/12),this.nextStep,duration*note.length,note.volume,note.voice==='bass'?'triangle':'square',this.musicVoices);
      this.step=(this.step+1)%64;this.nextStep+=duration;
    }
    this.musicTimer=setTimeout(()=>this.pump(),25);
  }
  private tone(frequency:number,start:number,duration:number,volume:number,type:OscillatorType,voices:Set<Voice>):void {
    const ctx=this.context!;
    const oscillator=ctx.createOscillator(),gain=ctx.createGain(),voice={oscillator,gain};
    oscillator.type=type;oscillator.frequency.value=frequency;
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(volume,start+.006);
    gain.gain.setValueAtTime(volume,start+duration*.55);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    oscillator.connect(gain);gain.connect(this.output?.node ?? ctx.destination);voices.add(voice);
    oscillator.onended=()=>{
      voices.delete(voice);oscillator.disconnect();gain.disconnect();
      if(voices===this.active && !this.active.size){clearTimeout(this.effectTimer);this.effectTimer=undefined;this.effectUntil=0;if(this.scene==='none')this.output?.pause();}
    };
    oscillator.start(start);oscillator.stop(start+duration+.01);
  }
  play(sound:Sound):void {
    if(!this.enabled || !this.context || this.context.state!=='running' || document.hidden || this.blurred || this.destroyed)return;
    notes[sound].forEach((frequency,index)=>this.tone(frequency,this.context!.currentTime+index*.075,.09,.025,'square',this.active));
    this.resumeOutput();
    // A wall-clock cutoff also works if Safari stalls its audio clock or an
    // ended callback. Stop the media player when the final effect is over so
    // a live MediaStream cannot keep replaying its last audio buffer.
    const now=performance.now();this.effectUntil=Math.max(this.effectUntil,now+(notes[sound].length-1)*75+130);
    clearTimeout(this.effectTimer);
    this.effectTimer=setTimeout(()=>{this.effectTimer=undefined;this.effectUntil=0;this.stopVoices(this.active);if(this.scene==='none')this.output?.pause();},this.effectUntil-now);
  }
}
