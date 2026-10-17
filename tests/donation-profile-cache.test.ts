// Transport/cache test only. Signature verification is mocked here;
// donation-payments.test.ts exercises real signed requests and receipts.
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({get:vi.fn(),close:vi.fn(),destroy:vi.fn()}));
vi.mock('nostr-tools/pool',()=>({SimplePool:class {get=state.get;close=state.close;destroy=state.destroy;}}));
vi.mock('nostr-tools/pure',async original=>({...await original<typeof import('nostr-tools/pure')>(),verifyEvent:vi.fn(()=>true)}));
let module:typeof import('../src/donate/zap'),now:number;
beforeEach(async()=>{
  vi.resetModules();state.get.mockReset();state.close.mockClear();state.destroy.mockClear();now=Date.UTC(2026,9,17,12);vi.spyOn(Date,'now').mockImplementation(()=>now);
  module=await import('../src/donate/zap');
  state.get.mockResolvedValue({pubkey:module.DONATION_RECIPIENT,content:JSON.stringify({lud16:'yutaro@example.com'})});
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({tag:'payRequest',allowsNostr:true,nostrPubkey:'1'.repeat(64),callback:'https://example.com/pay',minSendable:1000,maxSendable:1000000,commentAllowed:100})));
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('verified recipient profile cache',()=>{
  it('coalesces concurrent lookups and reuses metadata across dialog instances without sharing mutable objects',async()=>{
    const first=new module.NostrZapService(),second=new module.NostrZapService();
    const [one,two]=await Promise.all([first.profile(),second.profile()]);
    expect(state.get).toHaveBeenCalledTimes(1);expect(fetch).toHaveBeenCalledTimes(1);expect(one).not.toBe(two);
    one.callback='https://changed.example';expect((await second.profile()).callback).toBe('https://example.com/pay');
    expect(state.close).toHaveBeenCalledTimes(1);expect(state.destroy).toHaveBeenCalledTimes(1);
  });
  it('looks up fresh payment metadata after five minutes',async()=>{
    const service=new module.NostrZapService();await service.profile();now+=300001;await service.profile();
    expect(state.get).toHaveBeenCalledTimes(2);expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('does not cache failed lookups and permits a retry',async()=>{
    state.get.mockRejectedValueOnce(new Error('offline'));
    const service=new module.NostrZapService();await expect(service.profile()).rejects.toThrow();
    expect((await service.profile()).minSats).toBe(1);expect(state.get).toHaveBeenCalledTimes(2);
  });
});
