import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {ZapRelays} from '../server/relays';
import {nodeRelay} from '../server/node-relay';
import type {ZapData} from '../server/wos';

interface TestSocket {
  url:string;subscription?:string;closed:boolean;
  emit(name:string,...values:unknown[]):boolean;
}
const transport=vi.hoisted(()=>({sockets:[] as TestSocket[]}));
// Exercise the real Node adapter's later EventEmitter dispatch without a network.
vi.mock('ws',async()=>{
  const {EventEmitter}=await import('node:events');
  return {default:class extends EventEmitter {
    subscription?:string;closed=false;
    constructor(readonly url:string){super();transport.sockets.push(this);queueMicrotask(()=>this.emit('open'));}
    send(value:string){const frame=JSON.parse(value);if(frame[0]==='REQ')this.subscription=frame[1];}
    close(){this.closed=true;}
  }};
});
const data:ZapData={request:'synthetic',signer:'11'.repeat(32),recipient:'22'.repeat(32),paymentHash:'33'.repeat(32),createdAt:1,relays:['wss://relay.example']};
async function connect(relays=data.relays){
  const result=new ZapRelays(nodeRelay).query({...data,relays});
  for(let n=0;n<5;n++)await Promise.resolve();
  expect(transport.sockets).toHaveLength(relays.length);
  for(const socket of transport.sockets)expect(socket.subscription).toBeTruthy();
  return {result,sockets:transport.sockets};
}
// Catch an escaping listener exception outside the dispatch, as the test oracle.
const frame=(socket:TestSocket,text:string)=>new Promise<unknown>(resolve=>queueMicrotask(()=>{
  try{socket.emit('message',Buffer.from(text),false);resolve(undefined);}catch(error){resolve(error);}
}));
const event=(socket:TestSocket,value:unknown)=>frame(socket,JSON.stringify(['EVENT',socket.subscription,value]));
const end=(socket:TestSocket)=>frame(socket,JSON.stringify(['EOSE',socket.subscription]));
beforeEach(()=>{transport.sockets=[];vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});});
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();});

describe('untrusted receipt relay frames through the Node adapter',()=>{
  it('ignores malformed JSON roots and envelopes without escaping the later socket callback',async()=>{
    const {result,sockets:[socket]}=await connect(),sub=socket.subscription;
    const malformed=['null',' \n null \t','false','12','"text"','{}','not JSON','[]',
      JSON.stringify({0:'EVENT',1:sub,2:{injected:true}}),JSON.stringify({0:'EOSE',1:sub}),
      ...[['EVENT',sub],['EVENT',sub,null],['EVENT',sub,[]],['EVENT',sub,'text'],['EVENT',sub,{},'extra'],['EOSE',sub,'extra']].map(value=>JSON.stringify(value))];
    try{
      for(const text of malformed){expect(await frame(socket,text)).toBeUndefined();expect(socket.closed).toBe(false);}
      const receipt={kind:9735,id:'synthetic-receipt'};
      expect(await event(socket,receipt)).toBeUndefined();expect(await end(socket)).toBeUndefined();
      expect(await result).toEqual([receipt]);expect(socket.closed).toBe(true);
    }finally{await end(socket);await result.catch(()=>{});}
  });
  it('ignores another subscription and unknown commands before a valid completion',async()=>{
    const {result,sockets:[socket]}=await connect();
    for(const value of [['EVENT','another',{injected:true}],['EOSE','another'],['NOTICE','hello'],['OTHER',socket.subscription]])expect(await frame(socket,JSON.stringify(value))).toBeUndefined();
    expect(socket.closed).toBe(false);await end(socket);expect(await result).toEqual([]);
  });
  it('keeps a healthy relay usable when another relay sends malformed data and fails',async()=>{
    const {result,sockets:[broken,healthy]}=await connect(['wss://one.example','wss://two.example']);
    expect(await frame(broken,'null')).toBeUndefined();broken.emit('error',new Error('Synthetic failure'));
    await event(healthy,{kind:9735,id:'healthy'});await end(healthy);
    expect(await result).toEqual([{kind:9735,id:'healthy'}]);expect(broken.closed).toBe(true);
  });
  it('rejects unavailable relays rather than treating malformed data as successful empty completion',async()=>{
    const {result,sockets:[socket]}=await connect();
    const rejected=expect(result).rejects.toThrow('Receipt relays unavailable');
    expect(await frame(socket,'null')).toBeUndefined();socket.emit('close');await rejected;
  });
  it('retains the four-second timeout and useful partial receipts',async()=>{
    const {result,sockets:[socket]}=await connect();await event(socket,{kind:9735,id:'partial'});
    await vi.advanceTimersByTimeAsync(4000);expect(await result).toEqual([{kind:9735,id:'partial'}]);expect(socket.closed).toBe(true);
  });
  it('rejects a timeout without receipts',async()=>{
    const {result}=await connect(),rejected=expect(result).rejects.toThrow('Receipt relays unavailable');
    await vi.advanceTimersByTimeAsync(4000);await rejected;
  });
  it('keeps the aggregate text and event-count bounds',async()=>{
    const first=await connect();await event(first.sockets[0],{kind:9735,id:'partial'});
    await frame(first.sockets[0],' '.repeat(100001));expect(await first.result).toHaveLength(1);
    transport.sockets=[];const second=await connect();
    for(let n=0;n<31;n++)await event(second.sockets[0],{kind:9735,id:String(n)});
    expect(await second.result).toHaveLength(30);expect(second.sockets[0].closed).toBe(true);
  });
});
