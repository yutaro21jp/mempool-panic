// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {DonationDialog} from '../src/donate/dialog';
import type {DonationInvoice,ZapProfile,ZapService} from '../src/donate/zap';
vi.mock('qrcode',()=>({default:{toDataURL:vi.fn().mockResolvedValue('data:image/png;base64,AA==')}}));
const profile:ZapProfile={callback:'https://example.com/pay',signer:'1'.repeat(64),minSats:1,maxSats:1000000,commentAllowed:100,lnurl:'test'};
// UI fixture only; it is deliberately not a payable invoice.
const invoice:DonationInvoice={bolt11:'lnbc690n1test',amountSats:69,expiresAt:Date.now()+300000,request:{} as DonationInvoice['request'],signer:'1'.repeat(64),paymentHash:'2'.repeat(64)};
let dialog:DonationDialog,service:ZapService,success:()=>void,stop:()=>void;
const flush=async()=>{for(let n=0;n<8;n++)await Promise.resolve();};
const click=(action:string)=>document.querySelector<HTMLElement>(`[data-zap=${action}]`)!.click();
const submit=()=>document.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
beforeEach(()=>{
  document.body.innerHTML='<button id="return">Zap</button>';stop=vi.fn();
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute('open','');}});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute('open');this.dispatchEvent(new Event('close'));}});
  service={profile:vi.fn().mockResolvedValue(profile),create:vi.fn().mockResolvedValue(invoice),listen:vi.fn((_invoice,onSuccess)=>{success=onSuccess;return stop;}),canSign:()=>false};
  dialog=new DonationDialog(service);dialog.open('en',()=>document.querySelector<HTMLButtonElement>('#return')!.focus());
});
afterEach(()=>{dialog.destroy();Reflect.deleteProperty(HTMLDialogElement.prototype,'showModal');Reflect.deleteProperty(HTMLDialogElement.prototype,'close');vi.restoreAllMocks();});
describe('arcade Zap dialog',()=>{
  it('uses the usual yutaro icon, does not issue an invoice on opening, and updates the selected preset',async()=>{
    await flush();expect(document.querySelector('.donation-avatar')?.getAttribute('src')).toMatch(/^\/(?:src\/)?assets\/yutaro(?:-[\w-]+)?\.webp$/);
    expect(service.create).not.toHaveBeenCalled();
    expect(document.querySelector('details')?.hasAttribute('open')).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-amount="69"]')!.click();
    expect(document.querySelector<HTMLInputElement>('[name=amount]')!.value).toBe('69');
    expect(document.querySelector('[data-amount="69"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-amount="21"]')?.getAttribute('aria-pressed')).toBe('false');
  });
  it('creates on explicit submission, keeps QR/copy/wallet in a popup, and succeeds only after receipt confirmation',async()=>{
    await flush();document.querySelector<HTMLButtonElement>('[data-amount="69"]')!.click();submit();await flush();
    expect(service.create).toHaveBeenCalledWith(profile,69,'',true);
    await vi.waitFor(()=>expect(document.querySelector('.payment-qr')).not.toBeNull());expect(document.querySelector('[href^="lightning:"]')?.getAttribute('href')).toBe('lightning:'+invoice.bolt11);
    expect(document.querySelector('[data-zap-status]')?.textContent).toBe('WAITING FOR PAYMENT');
    expect(document.querySelector('.donation-thanks')).toBeNull();success();
    expect(document.querySelector('.donation-thanks')?.textContent).toContain('ZAPPED!');expect(stop).toHaveBeenCalled();
    click('close');expect(document.querySelector('dialog')!.open).toBe(false);expect(document.activeElement?.id).toBe('return');
  });
  it('retains an in-flight invoice on close/reopen and never reopens itself after a delayed response',async()=>{
    await flush();let resolve!:(v:DonationInvoice)=>void;vi.mocked(service.create).mockImplementation(()=>new Promise(r=>{resolve=r;}));
    submit();click('close');resolve(invoice);await flush();expect(document.querySelector('dialog')!.open).toBe(false);
    dialog.open('ja');expect(document.querySelector('[data-zap-status]')?.textContent).toBe('支払いを待っています');expect(service.create).toHaveBeenCalledTimes(1);
    document.querySelector('dialog')!.dispatchEvent(new Event('cancel',{cancelable:true}));expect(document.querySelector('dialog')!.open).toBe(false);expect(stop).toHaveBeenCalled();
  });
  it('shows range errors only on submission and keeps service errors as fixed safe messages with retry',async()=>{
    await flush();const input=document.querySelector<HTMLInputElement>('[name=amount]')!;input.value='1.2';input.dispatchEvent(new Event('input',{bubbles:true}));submit();
    expect(service.create).not.toHaveBeenCalled();expect(document.querySelector('[role=status]')?.textContent).toContain('whole number');
    const updated=document.querySelector<HTMLInputElement>('[name=amount]')!;updated.value='69';updated.dispatchEvent(new Event('input',{bubbles:true}));vi.mocked(service.create).mockRejectedValue(new Error('<img src=x>'));submit();await flush();
    expect(document.querySelector('[role=status]')?.textContent).toContain('Could not create');expect(document.querySelector('img[src=x]')).toBeNull();
  });
  it('allows an explicit retry after profile loading fails',async()=>{
    dialog.destroy();vi.mocked(service.profile).mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(profile);
    dialog=new DonationDialog(service);dialog.open('ja');await flush();expect(document.querySelector('[data-zap=retry]')).not.toBeNull();
    click('retry');await flush();expect(document.querySelector('[name=amount]')).not.toBeNull();expect(service.create).not.toHaveBeenCalled();
  });
});
