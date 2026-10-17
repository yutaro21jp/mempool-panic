/** Safari can report a running Web Audio destination while it is silent after
 * tab inactivity (WebKit #291892/#276687). Keep synthesis in Web Audio, but
 * route Safari's output through a single ordinary media element. No capture,
 * external audio, microphone permission or network request is involved. */
export class ArcadeAudioOutput {
  readonly node:AudioNode;
  private stream?:MediaStreamAudioDestinationNode;
  private media?:HTMLAudioElement;
  private closed=false;
  private shouldPlay=false;
  constructor(context:AudioContext) {
    this.node=context.destination;
    const safari=/Apple/.test(navigator.vendor) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
    if(!safari || typeof context.createMediaStreamDestination!=='function')return;
    const stream=context.createMediaStreamDestination();
    const media=document.createElement('audio');
    media.hidden=true;media.setAttribute('playsinline','');media.preload='none';
    media.srcObject=stream.stream;document.body.append(media);
    this.stream=stream;this.media=media;this.node=stream;
  }
  resume():Promise<void> {
    if(this.closed || !this.media)return Promise.resolve();
    this.shouldPlay=true;this.media.muted=false;
    if(!this.media.paused)return Promise.resolve();
    try{return Promise.resolve(this.media.play()).then(()=>{if(this.closed || !this.shouldPlay)this.pause();});}
    catch(error){return Promise.reject(error);}
  }
  pause():void { this.shouldPlay=false;if(this.media){this.media.muted=true;this.media.pause();} }
  destroy():void {
    if(this.closed)return;
    this.closed=true;
    this.pause();
    if(this.media){this.media.srcObject=null;this.media.remove();}
    this.stream?.stream.getTracks().forEach(track=>track.stop());
    this.stream?.disconnect();
  }
}
