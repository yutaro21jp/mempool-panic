import { bech32 } from '@scure/base';
import { decode } from 'light-bolt11-decoder';
import { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent, type Event as NostrEvent } from 'nostr-tools/pure';
import { SCORE_PRICE_SATS } from '../src/score/contracts.js';
import type { InvoiceRow } from './db.js';
import type { PaymentProvider } from './payments.js';
import { digest } from './score-api.js';

export interface ZapData { request:string; signer:string; recipient:string; relays:string[]; paymentHash:string; createdAt:number }
export interface ReceiptSource { query(data:ZapData):Promise<unknown[]> }
const hex64=(value:unknown):value is string=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const oneTag=(event:NostrEvent,name:string) => { const tags=event.tags.filter(t=>t[0]===name);return tags.length===1 && tags[0].length===2?tags[0][1]:undefined; };
export function invoiceDetails(invoice:string) {
  if(!/^lnbc[0-9]/i.test(invoice) || invoice.length>10000)throw new Error('Invalid mainnet invoice');
  const decoded=decode(invoice),sections=decoded.sections as {name:string;value?:unknown}[];
  const unique=(name:string)=>{const matches=sections.filter(s=>s.name===name);return matches.length===1?matches[0].value:undefined;};
  const paymentHash=unique('payment_hash'),descriptionHash=unique('description_hash'),amount=unique('amount'),timestamp=unique('timestamp');
  if(amount!=='21000' || !hex64(paymentHash) || !hex64(descriptionHash) || typeof timestamp!=='number')throw new Error('Invoice amount or commitment mismatch');
  const expiry=unique('expiry');
  return {paymentHash,descriptionHash,expiresAt:(timestamp+(typeof expiry==='number'?expiry:3600))*1000};
}
export async function validZapReceipt(value:unknown,invoice:InvoiceRow,now=Date.now()):Promise<boolean> {
  try {
    // Parsing again deliberately discards nostr-tools' cached verification symbol.
    const event=JSON.parse(JSON.stringify(value)) as NostrEvent,data=JSON.parse(invoice.data_json!) as ZapData;
    if(event.kind!==9735 || event.pubkey!==data.signer || !verifyEvent(event) || event.created_at<data.createdAt-60 || event.created_at>now/1000+120)return false;
    if(oneTag(event,'p')!==data.recipient || oneTag(event,'bolt11')?.toLowerCase()!==invoice.bolt11?.toLowerCase() || oneTag(event,'description')!==data.request)return false;
    const details=invoiceDetails(invoice.bolt11!);
    if(details.paymentHash!==data.paymentHash || details.descriptionHash!==await digest(data.request))return false;
    const preimages=event.tags.filter(t=>t[0]==='preimage');
    if(preimages.length) {
      const preimage=oneTag(event,'preimage');if(!hex64(preimage))return false;
      const bytes=Uint8Array.from(preimage.match(/../g)!,v=>parseInt(v,16));
      const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
      if(hash!==data.paymentHash)return false;
    }
    return true;
  } catch {return false;}
}
export class WosPayments implements PaymentProvider {
  readonly mode='wos' as const;
  constructor(private readonly address:string,private readonly relays:string[],private readonly receipts:ReceiptSource,private readonly fetcher:typeof fetch=fetch) {
    if(!/^[a-z0-9._-]+@walletofsatoshi\.com$/.test(address) || !relays.length || relays.length>3)throw new Error('Invalid WoS configuration');
    for(const relay of relays) { const u=new URL(relay);if(u.protocol!=='wss:' || u.username || u.password || u.port || u.search || u.hash)throw new Error('Invalid relay'); }
  }
  private async json(url:URL) {
    if(url.protocol!=='https:' || url.port || url.username || url.password || !['walletofsatoshi.com','livingroomofsatoshi.com'].includes(url.hostname))throw new Error('Untrusted payment endpoint');
    const response=await this.fetcher(url,{redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw new Error('Payment endpoint unavailable');
    const text=await response.text();if(text.length>64000)throw new Error('Oversized payment response');return JSON.parse(text) as Record<string,unknown>;
  }
  async create(_id:string,now:number) {
    const [username]=this.address.split('@'),endpoint=new URL(`https://walletofsatoshi.com/.well-known/lnurlp/${username}`),metadata=await this.json(endpoint);
    if(metadata.tag!=='payRequest' || metadata.allowsNostr!==true || !hex64(metadata.nostrPubkey) || typeof metadata.minSendable!=='number' || typeof metadata.maxSendable!=='number' || metadata.minSendable>SCORE_PRICE_SATS*1000 || metadata.maxSendable<SCORE_PRICE_SATS*1000 || typeof metadata.callback!=='string')throw new Error('WoS Zap payments unavailable');
    // Ephemeral signing keys only describe this payment; they never control funds.
    // The public receipt contains no nickname, score, run ID or login token.
    const recipient=getPublicKey(generateSecretKey());
    const request=JSON.stringify(finalizeEvent({kind:9734,created_at:Math.floor(now/1000),content:'',tags:[['p',recipient],['amount','21000'],['relays',...this.relays],['lnurl',bech32.encode('lnurl',bech32.toWords(new TextEncoder().encode(endpoint.href)),2000)]]},generateSecretKey()));
    const callback=new URL(metadata.callback);callback.searchParams.set('amount','21000');callback.searchParams.set('nostr',request);
    callback.searchParams.set('lnurl',JSON.parse(request).tags.find((tag:string[])=>tag[0]==='lnurl')[1]);
    const answer=await this.json(callback);if(typeof answer.pr!=='string')throw new Error('Invoice missing');
    const details=invoiceDetails(answer.pr);
    if(details.descriptionHash!==await digest(request) || details.expiresAt<=now)throw new Error('Invoice does not match request');
    const data:ZapData={request,signer:metadata.nostrPubkey,recipient,relays:this.relays,paymentHash:details.paymentHash,createdAt:Math.floor(now/1000)};
    return {providerId:details.paymentHash,bolt11:answer.pr.toLowerCase(),expiresAt:details.expiresAt,data};
  }
  async settled(invoice:InvoiceRow) {
    const data=JSON.parse(invoice.data_json!) as ZapData;
    for(const event of await this.receipts.query(data))if(await validZapReceipt(event,invoice))return true;
    return false;
  }
}
