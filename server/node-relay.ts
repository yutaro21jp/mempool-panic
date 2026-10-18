import WebSocket from 'ws';
import type { OpenRelay, RelaySocket } from './relays.js';

/** Node relay connection for Vercel and local development, with bounded input and timeout. */
export const nodeRelay:OpenRelay=url=>new Promise((resolve,reject)=>{
  const endpoint=new URL(url);
  if(endpoint.protocol!=='wss:' || endpoint.username || endpoint.password){reject(new Error('Invalid relay'));return;}
  const socket=new WebSocket(endpoint,{handshakeTimeout:3500,maxPayload:100000,perMessageDeflate:false,followRedirects:false});
  socket.once('error',reject);
  socket.once('close',()=>reject(new Error('Relay closed before opening')));
  socket.once('open',()=>{
    const relay:RelaySocket={
      send:value=>socket.send(value),close:()=>socket.close(),
      addEventListener(type,listener) {
        if(type==='message')socket.on('message',(data,binary)=>{if(!binary)listener({data:data.toString()} as MessageEvent);});
        else if(type==='error')socket.on('error',()=>listener({} as MessageEvent));
        else if(type==='close')socket.on('close',()=>listener({} as MessageEvent));
      },
    };
    resolve(relay);
  });
});
