/**
 * Adapted from yutaro.me's patched nostr-zap 1.3.0 src/nostr.js (MIT).
 * Same npub/profile -> LNURL -> signed Zap -> invoice/receipt flow, using the
 * project's nostr-tools 2 API. Full upstream notice: licenses/nostr-zap-MIT.txt.
 */
import {decode as decodeNip19} from 'nostr-tools/nip19';
import {SimplePool} from 'nostr-tools/pool';
import {finalizeEvent,generateSecretKey,verifyEvent,type Event as NostrEvent,type EventTemplate} from 'nostr-tools/pure';
import {bech32} from '@scure/base';
import {decode as decodeBolt11} from 'light-bolt11-decoder';

// Read back from the live yutaro.me Zap buttons, 2026-10-17.
import {DONATION_NPUB} from './recipient';
export {DONATION_NPUB} from './recipient';
export const DONATION_RECIPIENT=decodeNip19(DONATION_NPUB).data as string;
export const DONATION_RELAYS=['wss://relay.damus.io','wss://nos.lol','wss://purplepag.es'];
export interface ZapProfile {callback:string;signer:string;minSats:number;maxSats:number;commentAllowed:number;lnurl:string;address?:string}
export interface DonationInvoice {bolt11:string;amountSats:number;expiresAt:number;request:NostrEvent;signer:string;paymentHash:string}
export interface ZapService {
  profile():Promise<ZapProfile>;
  create(profile:ZapProfile,sats:number,comment:string,anonymous:boolean):Promise<DonationInvoice>;
  listen(invoice:DonationInvoice,success:()=>void,unavailable:()=>void):()=>void;
  canSign():boolean;
}
const hex64=(v:unknown):v is string=>typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const hash=async(value:string|Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',(typeof value==='string'?new TextEncoder().encode(value):value) as Uint8Array<ArrayBuffer>)),n=>n.toString(16).padStart(2,'0')).join('');
const tag=(event:NostrEvent,key:string)=>{const tags=event.tags.filter(t=>t[0]===key);return tags.length===1 && tags[0].length===2?tags[0][1]:undefined;};
const https=(value:string)=>{const u=new URL(value);if(u.protocol!=='https:' || u.username || u.password || u.port || /^(localhost|127\.|10\.|192\.168\.|\[)/.test(u.hostname))throw new Error('Invalid payment endpoint');return u;};
async function json(url:URL) {
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error('Payment service unavailable');
  const raw=await response.text();if(raw.length>64000)throw new Error('Oversized payment response');
  const data=JSON.parse(raw);if(!data || typeof data!=='object' || data.status==='ERROR')throw new Error('Payment service unavailable');return data as Record<string,unknown>;
}
export function donationInvoiceDetails(invoice:string) {
  if(!/^lnbc[0-9]/i.test(invoice) || invoice.length>10000)throw new Error('Invalid invoice');
  const sections=decodeBolt11(invoice).sections as {name:string;value?:unknown}[];
  const get=(name:string)=>{const items=sections.filter(s=>s.name===name);if(items.length>1)throw new Error('Duplicate invoice field');return items[0]?.value;};
  const amount=get('amount'),paymentHash=get('payment_hash'),descriptionHash=get('description_hash'),time=get('timestamp'),expiry=get('expiry');
  if(typeof amount!=='string' || !/^\d+$/.test(amount) || !hex64(paymentHash) || !hex64(descriptionHash) || typeof time!=='number' || !Number.isSafeInteger(time) || (expiry!==undefined && (typeof expiry!=='number' || !Number.isSafeInteger(expiry) || expiry<0)))throw new Error('Invalid invoice');
  return {amount:BigInt(amount),paymentHash,descriptionHash,expiresAt:(time+(expiry as number|undefined ?? 3600))*1000};
}
export async function validDonationReceipt(value:unknown,invoice:DonationInvoice,now=Date.now()):Promise<boolean> {
  try {
    const event=JSON.parse(JSON.stringify(value)) as NostrEvent;
    if(event.kind!==9735 || event.pubkey!==invoice.signer || !verifyEvent(event) || event.created_at<invoice.request.created_at-60 || event.created_at>now/1000+120)return false;
    const request=JSON.stringify(invoice.request),details=donationInvoiceDetails(invoice.bolt11);
    if(tag(event,'p')!==DONATION_RECIPIENT || tag(event,'bolt11')?.toLowerCase()!==invoice.bolt11.toLowerCase() || tag(event,'description')!==request || details.descriptionHash!==await hash(request) || details.amount!==BigInt(invoice.amountSats)*1000n)return false;
    const preimages=event.tags.filter(t=>t[0]==='preimage');
    if(preimages.length) {const preimage=tag(event,'preimage');if(!hex64(preimage) || await hash(Uint8Array.from(preimage.match(/../g)!,v=>parseInt(v,16)))!==details.paymentHash)return false;}
    return details.paymentHash===invoice.paymentHash;
  }catch{return false;}
}
interface Nip07 {signEvent(event:EventTemplate):Promise<NostrEvent>}
const extension=()=>typeof window!=='undefined'?(window as Window & {nostr?:Nip07}).nostr:undefined;

let cachedProfile:{value:ZapProfile;expiresAt:number}|undefined;
let loadingProfile:Promise<ZapProfile>|undefined;
export class NostrZapService implements ZapService {
  canSign() {return !!extension();}
  async profile():Promise<ZapProfile> {
    if(cachedProfile && cachedProfile.expiresAt>Date.now())return {...cachedProfile.value};
    loadingProfile ??=this.fetchProfile().then(value=>{cachedProfile={value,expiresAt:Date.now()+300000};return value;}).finally(()=>{loadingProfile=undefined;});
    return {...await loadingProfile};
  }
  private async fetchProfile():Promise<ZapProfile> {
    const pool=new SimplePool();
    let metadata:NostrEvent|null;
    try {metadata=await pool.get(DONATION_RELAYS,{kinds:[0],authors:[DONATION_RECIPIENT]},{maxWait:6000});}
    finally {pool.close(DONATION_RELAYS);pool.destroy();}
    if(metadata)metadata=JSON.parse(JSON.stringify(metadata)) as NostrEvent;
    if(!metadata || metadata.pubkey!==DONATION_RECIPIENT || !verifyEvent(metadata))throw new Error('Profile unavailable');
    const profile=JSON.parse(metadata.content) as {lud06?:string;lud16?:string};
    let endpoint:URL;
    if(profile.lud06)endpoint=https(new TextDecoder().decode(bech32.fromWords(bech32.decode(profile.lud06,2000).words)));
    else if(profile.lud16 && /^[^@\s/]+@[^@\s/]+$/.test(profile.lud16)){const [name,domain]=profile.lud16.split('@');endpoint=https(`https://${domain}/.well-known/lnurlp/${encodeURIComponent(name)}`);}
    else throw new Error('Lightning address unavailable');
    const data=await json(endpoint),min=data.minSendable,max=data.maxSendable;
    if(data.tag!=='payRequest' || data.allowsNostr!==true || !hex64(data.nostrPubkey) || typeof data.callback!=='string' || typeof min!=='number' || typeof max!=='number' || !Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min<1 || max<min)throw new Error('Zap unavailable');
    const minSats=Math.max(1,Math.ceil(min/1000)),maxSats=Math.floor(max/1000);if(maxSats<minSats)throw new Error('No payable amount');
    return {callback:https(data.callback).href,signer:data.nostrPubkey,minSats,maxSats,commentAllowed:typeof data.commentAllowed==='number'?Math.max(0,Math.min(500,Math.floor(data.commentAllowed))):0,lnurl:bech32.encode('lnurl',bech32.toWords(new TextEncoder().encode(endpoint.href)),2000),address:profile.lud16};
  }
  async create(profile:ZapProfile,sats:number,comment:string,anonymous:boolean):Promise<DonationInvoice> {
    if(!Number.isSafeInteger(sats) || sats<profile.minSats || sats>profile.maxSats || !Number.isSafeInteger(sats*1000) || comment.length>profile.commentAllowed)throw new Error('Invalid amount or comment');
    const template:EventTemplate={kind:9734,created_at:Math.floor(Date.now()/1000),content:comment,tags:[['p',DONATION_RECIPIENT],['amount',String(sats*1000)],['relays',...DONATION_RELAYS],['lnurl',profile.lnurl]]};
    const signer=extension();let request:NostrEvent;
    if(!anonymous && signer)request=JSON.parse(JSON.stringify(await signer.signEvent(structuredClone(template)))) as NostrEvent;
    else {template.tags.push(['anon']);request=finalizeEvent(template,generateSecretKey());}
    // Do not accept an extension that changed the recipient, amount or content.
    if(!verifyEvent(request) || request.kind!==9734 || request.created_at!==template.created_at || request.content!==comment || JSON.stringify(request.tags)!==JSON.stringify(template.tags))throw new Error('Invalid signed request');
    const url=https(profile.callback),description=JSON.stringify(request);
    url.searchParams.set('amount',String(sats*1000));url.searchParams.set('nostr',description);url.searchParams.set('lnurl',profile.lnurl);if(comment)url.searchParams.set('comment',comment);
    const response=await json(url);if(typeof response.pr!=='string')throw new Error('Invoice missing');
    const details=donationInvoiceDetails(response.pr);
    if(details.amount!==BigInt(sats)*1000n || details.descriptionHash!==await hash(description) || details.expiresAt<=Date.now())throw new Error('Invoice mismatch');
    return {bolt11:response.pr.toLowerCase(),amountSats:sats,expiresAt:details.expiresAt,request,signer:profile.signer,paymentHash:details.paymentHash};
  }
  listen(invoice:DonationInvoice,success:()=>void,unavailable:()=>void):()=>void {
    const pool=new SimplePool();let closed=false;
    const sub=pool.subscribeMany(DONATION_RELAYS,[{kinds:[9735],authors:[invoice.signer],'#p':[DONATION_RECIPIENT],since:invoice.request.created_at-60}],{
      onevent:event=>{void validDonationReceipt(event,invoice).then(valid=>{if(valid && !closed){close();success();}});},
      onclose:()=>{if(!closed)unavailable();},
    });
    const close=()=>{if(closed)return;closed=true;sub.close();pool.close(DONATION_RELAYS);pool.destroy();};
    return close;
  }
}
