import { describe, expect, it, vi } from 'vitest';
import { bech32 } from '@scure/base';
import { finalizeEvent, getPublicKey, verifyEvent, type Event as NostrEvent } from 'nostr-tools/pure';
import { digest } from '../server/score-api';
import { invoiceDetails, validZapReceipt, WosPayments, type ZapData } from '../server/wos';
import type { InvoiceRow } from '../server/db';

const signer=new Uint8Array(32).fill(1),other=new Uint8Array(32).fill(2),recipient=getPublicKey(other),now=Date.now();
const shaBytes=async(bytes:Uint8Array)=>Buffer.from(await crypto.subtle.digest('SHA-256',bytes as Uint8Array<ArrayBuffer>)).toString('hex');
const preimage='03'.repeat(32);
// Checksum-valid but deliberately unsigned BOLT11 fixture; never payable.
function fixtureInvoice(hash:string,commitment:string,prefix='lnbc210n') {
  const time=Math.floor(now/1000),words=Array.from({length:7},(_,i)=>Math.floor(time/32**(6-i))%32);
  const tag=(code:number,hex:string)=>{const value=bech32.toWords(Buffer.from(hex,'hex'));return [code,Math.floor(value.length/32),value.length%32,...value];};
  return bech32.encode(prefix,[...words,...tag(1,hash),...tag(23,commitment),6,0,2,9,12,...Array(104).fill(0)],2000);
}
async function fixture() {
  const request=JSON.stringify(finalizeEvent({kind:9734,created_at:Math.floor(now/1000),content:'',tags:[['p',recipient],['amount','21000'],['relays','wss://relay.damus.io']]},other));
  const paymentHash=await shaBytes(Buffer.from(preimage,'hex'));
  const bolt11=fixtureInvoice(paymentHash,await digest(request));
  const data:ZapData={request,signer:getPublicKey(signer),recipient,relays:['wss://relay.damus.io'],paymentHash,createdAt:Math.floor(now/1000)};
  const invoice:InvoiceRow={id:'i',run_id:'r',nickname:'A',amount:21,mode:'wos',status:'pending',provider_id:paymentHash,bolt11,data_json:JSON.stringify(data),created_at:now,expires_at:now+300000,paid_at:null,last_checked_at:0};
  const sign=(tags:string[][],key=signer)=>finalizeEvent({kind:9735,created_at:Math.floor(now/1000),content:'',tags},key);
  const tags=[['p',recipient],['bolt11',bolt11],['description',request],['preimage',preimage]];
  return {invoice,tags,sign,data};
}
describe('WoS Zap receipt payment adapter',()=>{
  it('accepts a WoS-signed exact 21-sat receipt, including recovery after expiry',async()=>{
    const {invoice,tags,sign}=await fixture();
    expect(invoiceDetails(invoice.bolt11!).expiresAt).toBe(Math.floor(now/1000)*1000+300000);
    expect(await validZapReceipt(sign(tags),invoice,now)).toBe(true);
    expect(await validZapReceipt(sign(tags),invoice,now+400000)).toBe(true);
    expect(await validZapReceipt(sign(tags.filter(t=>t[0]!=='preimage')),invoice,now)).toBe(true);
  });
  it('rejects another signer, edited verified objects, duplicated tags and false preimages',async()=>{
    const {invoice,tags,sign}=await fixture();
    expect(await validZapReceipt(sign(tags,other),invoice,now)).toBe(false);
    const cached=sign(tags);expect(verifyEvent(cached)).toBe(true);cached.content='tampered';
    expect(await validZapReceipt(cached,invoice,now)).toBe(false);
    for(const name of ['p','bolt11','description','preimage'])expect(await validZapReceipt(sign([...tags,tags.find(t=>t[0]===name)!]),invoice,now)).toBe(false);
    expect(await validZapReceipt(sign(tags.map(t=>t[0]==='preimage'?['preimage','00'.repeat(32)]:t)),invoice,now)).toBe(false);
  });
  it('rejects another invoice, amount, request commitment and future receipt',async()=>{
    const {invoice,tags,sign,data}=await fixture();
    expect(await validZapReceipt(sign(tags.map(t=>t[0]==='bolt11'?['bolt11','another']:t)),invoice,now)).toBe(false);
    for(const bolt11 of [fixtureInvoice(data.paymentHash,await digest(data.request),'lnbc220n'),fixtureInvoice(data.paymentHash,'00'.repeat(32))]){
      const changed={...invoice,bolt11};expect(await validZapReceipt(sign(tags.map(t=>t[0]==='bolt11'?['bolt11',bolt11]:t)),changed,now)).toBe(false);
    }
    expect(await validZapReceipt(sign(tags),invoice,now-300000)).toBe(false);
  });
  it('creates an anonymous request with a matching invoice, checks server receipts and restricts callback hosts',async()=>{
    const {data}=await fixture();let request='';
    const fetcher=vi.fn(async(input:Parameters<typeof fetch>[0])=>{
      const url=new URL(String(input));
      if(url.hostname==='walletofsatoshi.com')return Response.json({tag:'payRequest',allowsNostr:true,nostrPubkey:getPublicKey(signer),minSendable:1000,maxSendable:100000,callback:'https://livingroomofsatoshi.com/api/pay'});
      request=url.searchParams.get('nostr')!;expect(url.searchParams.get('amount')).toBe('21000');expect(verifyEvent(JSON.parse(request) as NostrEvent)).toBe(true);
      expect(request).not.toContain('nickname');expect(request).not.toContain('run-id');
      return Response.json({pr:fixtureInvoice(data.paymentHash,await digest(request))});
    });
    const payments=new WosPayments('yutaro@walletofsatoshi.com',['wss://relay.damus.io'],{query:async()=>[]},fetcher as typeof fetch);
    const created=await payments.create('run-id',now);expect(created.providerId).toBe(data.paymentHash);expect(created.data.request).toBe(request);expect(fetcher).toHaveBeenCalledTimes(2);
    const unsafe=new WosPayments('yutaro@walletofsatoshi.com',['wss://relay.damus.io'],{query:async()=>[]},vi.fn(async()=>Response.json({tag:'payRequest',allowsNostr:true,nostrPubkey:getPublicKey(signer),minSendable:1,maxSendable:100000,callback:'http://127.0.0.1/private'})) as typeof fetch);
    await expect(unsafe.create('id',now)).rejects.toThrow('Untrusted payment endpoint');
  });
});
