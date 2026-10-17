import {afterEach,describe,expect,it,vi} from 'vitest';
import {bech32} from '@scure/base';
import {finalizeEvent,getPublicKey,verifyEvent} from 'nostr-tools/pure';
import {DONATION_RECIPIENT,DONATION_NPUB,NostrZapService,validDonationReceipt,type DonationInvoice,type ZapProfile} from '../src/donate/zap';
import {decode} from 'nostr-tools/nip19';
const signer=new Uint8Array(32).fill(1),donor=new Uint8Array(32).fill(2),now=Date.now(),preimage='03'.repeat(32);
const sha=async(value:string|Uint8Array)=>Buffer.from(await crypto.subtle.digest('SHA-256',(typeof value==='string'?new TextEncoder().encode(value):value) as Uint8Array<ArrayBuffer>)).toString('hex');
const paymentHash=await sha(Buffer.from(preimage,'hex'));
const profile:ZapProfile={callback:'https://livingroomofsatoshi.com/api/pay',signer:getPublicKey(signer),minSats:1,maxSats:1000000,commentAllowed:100,lnurl:'lnurl1test'};
// Checksummed, unsigned and never payable. These tests do not send funds.
function bolt(sats:number,commitment:string){
  const time=Math.floor(now/1000),words=Array.from({length:7},(_,i)=>Math.floor(time/32**(6-i))%32);
  const tag=(code:number,hex:string)=>{const data=bech32.toWords(Buffer.from(hex,'hex'));return [code,Math.floor(data.length/32),data.length%32,...data];};
  return bech32.encode(`lnbc${sats*10}n`,[...words,...tag(1,paymentHash),...tag(23,commitment),6,0,2,9,12,...Array(104).fill(0)],3000);
}
async function fixture():Promise<DonationInvoice>{
  const request=finalizeEvent({kind:9734,created_at:Math.floor(now/1000),content:'Good run!',tags:[['p',DONATION_RECIPIENT],['amount','69000'],['anon']]},donor);
  return {request,amountSats:69,signer:profile.signer,expiresAt:now+300000,paymentHash,bolt11:bolt(69,await sha(JSON.stringify(request)))};
}
afterEach(()=>vi.unstubAllGlobals());
describe('yutaro.me-compatible donation Zap',()=>{
  it('uses the same live-site npub, creates only the requested amount and signs anonymously without a wallet',async()=>{
    expect(decode(DONATION_NPUB).data).toBe(DONATION_RECIPIENT);
    const fetcher=vi.fn(async(input:Parameters<typeof fetch>[0])=>{
      const url=new URL(String(input)),request=JSON.parse(url.searchParams.get('nostr')!);
      expect(url.searchParams.get('amount')).toBe('69000');expect(verifyEvent(request)).toBe(true);
      expect(request.tags).toContainEqual(['p',DONATION_RECIPIENT]);expect(request.tags).toContainEqual(['anon']);
      expect(request.content).toBe('Good run!');expect(request.tags.some((t:string[])=>['e','a'].includes(t[0]))).toBe(false);
      return Response.json({pr:bolt(69,await sha(JSON.stringify(request)))});
    });vi.stubGlobal('fetch',fetcher);
    const service=new NostrZapService(),invoice=await service.create(profile,69,'Good run!',true);
    expect(invoice.amountSats).toBe(69);expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects invalid amounts, service errors and invoices with another amount or request commitment',async()=>{
    const service=new NostrZapService();
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    for(const amount of [0,1.2,1000001,NaN])await expect(service.create(profile,amount,'',true)).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    for(const mode of ['amount','commitment','service']){
      fetcher.mockImplementation(async(input:Parameters<typeof fetch>[0])=>{
        const request=new URL(String(input)).searchParams.get('nostr')!;
        return Response.json(mode==='service'?{status:'ERROR',reason:'<img src=x>'}:{pr:bolt(mode==='amount'?70:69,mode==='commitment'?'00'.repeat(32):await sha(request))});
      });await expect(service.create(profile,69,'',true)).rejects.toThrow();
    }
  });
  it('does not accept an extension changing the amount/recipient or silently continue a declined signature',async()=>{
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    vi.stubGlobal('window',{nostr:{signEvent:vi.fn(async(template)=>{template.tags[0]=['p','11'.repeat(32)];return finalizeEvent(template,donor);})}});
    await expect(new NostrZapService().create(profile,69,'',false)).rejects.toThrow('Invalid signed request');
    vi.stubGlobal('window',{nostr:{signEvent:vi.fn().mockRejectedValue(new Error('User declined'))}});
    await expect(new NostrZapService().create(profile,69,'',false)).rejects.toThrow('User declined');expect(fetcher).not.toHaveBeenCalled();
  });
  it('confirms only an exact provider-signed receipt, including after invoice expiry',async()=>{
    const invoice=await fixture(),tags=[['p',DONATION_RECIPIENT],['bolt11',invoice.bolt11],['description',JSON.stringify(invoice.request)],['preimage',preimage]];
    const sign=(t=tags,key=signer)=>finalizeEvent({kind:9735,created_at:Math.floor(now/1000),content:'',tags:t},key);
    expect(await validDonationReceipt(sign(),invoice,now)).toBe(true);expect(await validDonationReceipt(sign(),invoice,now+400000)).toBe(true);
    expect(await validDonationReceipt(sign(tags,donor),invoice,now)).toBe(false);
    const cached=sign();expect(verifyEvent(cached)).toBe(true);cached.content='changed';expect(await validDonationReceipt(cached,invoice,now)).toBe(false);
    for(const key of ['p','bolt11','description','preimage'])expect(await validDonationReceipt(sign([...tags,tags.find(t=>t[0]===key)!]),invoice,now)).toBe(false);
    expect(await validDonationReceipt(sign(tags.map(t=>t[0]==='p'?['p','11'.repeat(32)]:t)),invoice,now)).toBe(false);
    expect(await validDonationReceipt(sign(tags.map(t=>t[0]==='preimage'?['preimage','00'.repeat(32)]:t)),invoice,now)).toBe(false);
  });
});
