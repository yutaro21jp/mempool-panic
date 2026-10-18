import type { ReceiptSource, ZapData } from './wos.js';
export interface RelaySocket {
  send(value:string):void;close():void;
  addEventListener(type:string,listener:(event:MessageEvent)=>void):void;
}
export type OpenRelay=(url:string)=>Promise<RelaySocket>;
export class ZapRelays implements ReceiptSource {
  constructor(private readonly open:OpenRelay) {}
  async query(data:ZapData):Promise<unknown[]> {
    const results=await Promise.allSettled(data.relays.map(relay=>this.from(relay,data)));
    const successful=results.filter((r):r is PromiseFulfilledResult<unknown[]>=>r.status==='fulfilled');
    if(!successful.length)throw new Error('Receipt relays unavailable');
    return successful.flatMap(r=>r.value);
  }
  private from(url:string,data:ZapData):Promise<unknown[]> {
    return new Promise((resolve,reject)=>{
      let socket:RelaySocket|undefined,done=false,bytes=0;const events:unknown[]=[],subscription=crypto.randomUUID();
      const finish=(ok:boolean)=>{if(done)return;done=true;clearTimeout(timer);try{socket?.send(JSON.stringify(['CLOSE',subscription]));socket?.close();}catch{/* Closed relay. */}if(ok)resolve(events);else reject(new Error('Relay timeout'));};
      const timer=setTimeout(()=>finish(events.length>0),4000);
      void this.open(url).then(opened=>{
        socket=opened;if(done){socket.close();return;}
        socket.addEventListener('message',event=>{
          // This runs after the opening promise resolves, in a Node socket callback.
          try {
            if(done || typeof event.data!=='string')return;bytes+=event.data.length;
            if(bytes>100000 || events.length>=30){finish(events.length>0);return;}
            let message:unknown;try{message=JSON.parse(event.data);}catch{return;}
            if(!Array.isArray(message) || message[1]!==subscription)return;
            if(message[0]==='EVENT' && message.length===3 && message[2] && typeof message[2]==='object' && !Array.isArray(message[2]))events.push(message[2]);
            if(message[0]==='EOSE' && message.length===2)finish(true);
          } catch { finish(false); }
        });
        socket.addEventListener('error',()=>finish(events.length>0));
        socket.addEventListener('close',()=>finish(events.length>0));
        socket.send(JSON.stringify(['REQ',subscription,{kinds:[9735],authors:[data.signer],'#p':[data.recipient],since:data.createdAt-60,limit:30}]));
      }).catch(()=>finish(false));
    });
  }
}
