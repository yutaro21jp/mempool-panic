// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScorePanel } from '../src/score/panel';
import { runContext, type InvoiceView, type LeaderboardResponse, type ScoreResult, type VerifiedScore } from '../src/score/contracts';

vi.mock('qrcode',()=>({default:{toDataURL:vi.fn().mockResolvedValue('data:image/png;base64,AA==')}}));
let panel:ScorePanel,host:HTMLElement;
const result:ScoreResult={ticket:{id:'run-1',...runContext('2026-10-17'),effectSeed:42,startedAt:1,paymentMode:'mock'},finish:{runId:'run-1',endAtMs:3000,events:[]},score:4};
const verified:VerifiedScore={runId:'run-1',date:'2026-10-17',score:4,delivered:3,bonus:1,endAtMs:3000,rulesVersion:result.ticket.rulesVersion};
const invoice:InvoiceView={id:'invoice-1',runId:'run-1',nickname:'あ',amountSats:21,status:'pending',mock:true,expiresAt:Date.now()+300000};
const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
const click=(action:string)=>document.querySelector<HTMLButtonElement>(`[data-score="${action}"]`)!.click();
const submit=(name:string)=>{const input=document.querySelector<HTMLInputElement>('[name=nickname]')!;input.value=name;input.dispatchEvent(new Event('input',{bubbles:true}));input.form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));};
beforeEach(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:false});
  localStorage.clear();document.body.innerHTML='<section class="run-cabinet"><div id="score-panel"></div></section>';
  host=document.querySelector('#score-panel')!;
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:vi.fn(function(this:HTMLDialogElement){this.setAttribute('open','');})});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:vi.fn(function(this:HTMLDialogElement){this.removeAttribute('open');})});
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('No real network in tests')));
  panel=new ScorePanel();vi.spyOn(panel.client,'verify').mockResolvedValue(verified);vi.spyOn(panel.client,'board').mockResolvedValue({entries:[]});
  panel.mount(host,'en');
});
afterEach(()=>{panel?.destroy();vi.useRealTimers();Reflect.deleteProperty(HTMLDialogElement.prototype,'showModal');Reflect.deleteProperty(HTMLDialogElement.prototype,'close');vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('score submission popup',()=>{
  it('does no replay or leaderboard requests for an unposted result, and verifies once when its entry popup opens',async()=>{
    panel.offer(result);panel.mount(host,'ja');await flush();
    expect(panel.client.verify).not.toHaveBeenCalled();expect(panel.client.board).not.toHaveBeenCalled();
    let finish!:(value:VerifiedScore)=>void;
    vi.mocked(panel.client.verify).mockImplementationOnce(()=>new Promise(done=>{finish=done;}));
    click('open');click('open');expect(panel.client.verify).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog')?.open).toBe(true);expect(document.querySelector('form')).toBeNull();
    finish(verified);await flush();expect(document.querySelector('form')).not.toBeNull();
    click('close');click('open');await flush();expect(panel.client.verify).toHaveBeenCalledOnce();expect(panel.client.board).not.toHaveBeenCalled();
  });
  it('retries failed verification from the popup without issuing an invoice or silently skipping verification',async()=>{
    vi.mocked(panel.client.verify).mockRejectedValueOnce(new Error('Offline'));
    const create=vi.spyOn(panel.client,'invoice');panel.offer(result);click('open');await flush();
    expect(document.querySelector('form')).toBeNull();expect(create).not.toHaveBeenCalled();
    click('retry');await flush();expect(panel.client.verify).toHaveBeenCalledTimes(2);expect(document.querySelector('form')).not.toBeNull();
  });
  it('uses the shared public leaderboard before a score is posted',async()=>{
    panel.offer(result);click('board');await flush();
    expect(panel.client.board).toHaveBeenCalledWith(false);
    expect(panel.client.verify).not.toHaveBeenCalled();
    click('close');click('open');await flush();
    vi.spyOn(panel.client,'invoice').mockResolvedValue({...invoice});submit('A');await flush();
    click('board');await flush();
    expect(panel.client.board).toHaveBeenLastCalledWith(false);
  });
  it('keeps a paid fresh board visible when an older public read finishes later',async()=>{
    panel.offer(result);click('open');await flush();
    vi.spyOn(panel.client,'invoice').mockResolvedValue({...invoice});submit('A');await flush();
    let resolve!:(value:LeaderboardResponse)=>void;
    vi.mocked(panel.client.board).mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
    click('board');expect(panel.client.board).toHaveBeenLastCalledWith(false);
    vi.spyOn(panel.client,'status').mockResolvedValue({...invoice,status:'posted',rank:1});
    click('open');await flush();
    vi.mocked(panel.client.board).mockResolvedValue({entries:[{rank:1,nickname:'あ',score:4,postedAt:1,runId:'run-1'}]});
    click('board');await flush();expect(panel.client.board).toHaveBeenLastCalledWith(true);
    expect(document.querySelector('tr[aria-current=true]')?.textContent).toContain('あ');
    resolve({entries:[]});await flush();
    expect(document.querySelector('tr[aria-current=true]')?.textContent).toContain('あ');
  });
  it('polls only an open visible payment popup, resumes immediately and reads the fresh board after payment',async()=>{
    vi.useFakeTimers();panel.offer(result);click('open');await flush();
    vi.spyOn(panel.client,'invoice').mockResolvedValue({...invoice});
    const status=vi.spyOn(panel.client,'status').mockResolvedValue({...invoice});
    submit('A');await flush();await vi.advanceTimersByTimeAsync(5000);expect(status).toHaveBeenCalledOnce();
    click('close');await vi.advanceTimersByTimeAsync(60000);expect(status).toHaveBeenCalledOnce();
    click('open');await flush();expect(status).toHaveBeenCalledTimes(2);
    Object.defineProperty(document,'hidden',{value:true});document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(60000);expect(status).toHaveBeenCalledTimes(2);
    status.mockResolvedValue({...invoice,status:'posted',rank:1});
    Object.defineProperty(document,'hidden',{value:false});document.dispatchEvent(new Event('visibilitychange'));await flush();
    expect(status).toHaveBeenCalledTimes(3);expect(host.textContent).toContain('VIEW YOUR ENTRY');
    expect(panel.client.board).not.toHaveBeenCalled();
    click('board');await flush();expect(panel.client.board).toHaveBeenCalledWith(true);
    await vi.advanceTimersByTimeAsync(60000);expect(status).toHaveBeenCalledTimes(3);
  });
  it('opens in the native top layer without inserting a form into the cabinet and closes back to its button',async()=>{
    await panel.offer(result);const cabinet=document.querySelector('.run-cabinet');
    expect(host.textContent).toContain('ADD TO LEADERBOARD');expect(host.querySelector('form')).toBeNull();
    click('open');await flush();const dialog=document.querySelector('dialog')!;
    expect(dialog.open).toBe(true);expect(dialog.parentElement).toBe(document.body);expect(cabinet!.contains(dialog)).toBe(false);
    expect(dialog.textContent).toContain('No account is created');expect(document.querySelector('.run-cabinet')).toBe(cabinet);
    click('close');expect(dialog.open).toBe(false);expect(document.activeElement).toBe(host.querySelector('[data-score=open]'));
    click('open');await flush();dialog.dispatchEvent(new Event('cancel',{cancelable:true}));expect(dialog.open).toBe(false);
  });
  it('uses Japanese destination labels and accepts a one-character leaderboard name',async()=>{
    await panel.offer(result);panel.mount(host,'ja');click('open');await flush();
    expect(host.textContent).toContain('ランキングに載せる');expect(document.querySelector('dialog')!.textContent).toContain('表示名');
    const input=document.querySelector<HTMLInputElement>('[name=nickname]')!;input.value='あ';expect(input.minLength).toBe(1);expect(input.checkValidity()).toBe(true);
    const create=vi.spyOn(panel.client,'invoice').mockResolvedValue({...invoice});submit('あ');await flush();
    expect(create).toHaveBeenCalledWith('run-1','あ');expect(document.querySelector('dialog')!.textContent).toContain('支払いを待っています');
    expect(host.querySelector('form')).toBeNull();
  });
  it('creates nothing on opening, prevents concurrent invoice submissions, and posts only after simulated server confirmation',async()=>{
    await panel.offer(result);let resolve!:(v:InvoiceView)=>void;
    const create=vi.spyOn(panel.client,'invoice').mockImplementation(()=>new Promise(r=>{resolve=r;}));
    click('open');await flush();expect(create).not.toHaveBeenCalled();submit('A');await flush();expect(create).toHaveBeenCalledTimes(1);
    resolve({...invoice});await flush();expect(host.textContent).toContain('CONTINUE ENTRY');
    vi.spyOn(panel.client,'simulate').mockResolvedValue({...invoice,status:'posted',rank:1});click('simulate');await flush();
    expect(document.querySelector('dialog')!.textContent).toContain('ADDED TO LEADERBOARD');expect(host.textContent).toContain('VIEW YOUR ENTRY');
    const dialog=document.querySelector('dialog')!;
    expect(dialog.querySelector('#score-dialog-title')?.textContent).toBe('YOUR LEADERBOARD ENTRY');
    vi.mocked(panel.client.board).mockResolvedValue({entries:[{rank:1,nickname:'あ',score:4,postedAt:1,runId:'run-1'}]});
    dialog.querySelector<HTMLButtonElement>('.post-complete-actions [data-score=board]')!.click();await flush();
    expect(dialog.querySelector('#score-dialog-title')?.textContent).toBe('LEADERBOARD');
    expect(dialog.querySelector('tr[aria-current=true]')?.textContent).toContain('あ');
    dialog.querySelector<HTMLButtonElement>('[data-score=open]')!.click();
    expect(dialog.querySelector('.post-complete-actions [data-score=close]')?.textContent).toBe('BACK TO RESULTS');
  });
  it('keeps the leaderboard button before retry with working notes and focus return after closing',async()=>{
    const retry=document.createElement('button');retry.textContent='RUN AGAIN';
    const notes=document.createElement('div');host.after(retry,notes);
    panel.mount(host,'ja',notes);await panel.offer(result);
    expect(host.textContent).not.toContain('プレイと再挑戦');expect(notes.textContent).toContain('ランキングへの掲載は任意');
    expect(host.compareDocumentPosition(retry)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    notes.querySelector<HTMLButtonElement>('[data-score=board]')!.click();await flush();
    expect(document.querySelector('dialog')?.open).toBe(true);click('close');
    expect(document.activeElement).toBe(host.querySelector('[data-score=open]'));
  });
  it('recovers a pending submission after reload and keeps it across a free retry',async()=>{
    await panel.offer(result);vi.spyOn(panel.client,'invoice').mockResolvedValue({...invoice});click('open');await flush();submit('あ');await flush();click('close');
    panel.beginRun();expect(document.querySelector('dialog')!.open).toBe(false);expect(panel.client.outbox[0].invoice?.id).toBe(invoice.id);
    panel.destroy();panel=new ScorePanel();vi.spyOn(panel.client,'board').mockResolvedValue({entries:[]});panel.mount(host,'en');click('open');await flush();
    expect(document.querySelector('dialog')!.textContent).toContain('WAITING FOR PAYMENT');expect(document.querySelector('dialog')!.textContent).toContain('TEST MODE');
  });
  it('renders untrusted restored names as text in the leaderboard',async()=>{
    await panel.offer(result);vi.mocked(panel.client.board).mockResolvedValue({entries:[{rank:1,nickname:'<img src=x onerror=alert(1)>',score:4,postedAt:1,runId:'run-1'}]});
    click('board');await flush();expect(document.querySelector('dialog img')).toBeNull();expect(document.querySelector('dialog')!.textContent).toContain('<img src=x');
  });
  it('keeps QR and invoice actions in the popup and preserves pending state on close',async()=>{
    await panel.offer({...result,ticket:{...result.ticket,paymentMode:'wos'}});
    vi.spyOn(panel.client,'invoice').mockResolvedValue({...invoice,mock:false,bolt11:'lnbc210n1test'});click('open');await flush();submit('A');await flush();await flush();
    expect(document.querySelector('dialog .payment-qr')).not.toBeNull();expect(document.querySelector('dialog a')?.getAttribute('href')).toBe('lightning:lnbc210n1test');
    expect(host.querySelector('textarea')).toBeNull();click('close');expect(panel.client.outbox[0].invoice?.status).toBe('pending');
  });
  it('keeps format help hidden until an invalid name is submitted and folds away recovery/details',async()=>{
    await panel.offer(result);panel.mount(host,'ja');click('open');await flush();
    const create=vi.spyOn(panel.client,'invoice');
    expect(document.querySelector('dialog')!.textContent).not.toContain('1〜16文字');
    expect(document.querySelector('dialog details')?.hasAttribute('open')).toBe(false);
    submit('<bad>');await flush();
    expect(create).not.toHaveBeenCalled();expect(document.querySelector('[role=status]')?.textContent).toContain('1〜16文字');
    expect(document.querySelector('input')?.getAttribute('aria-invalid')).toBe('true');
  });
  it('marks a local real-payment run separately from a mock payment',async()=>{
    await panel.offer({...result,ticket:{...result.ticket,paymentMode:'wos',local:true}});click('open');await flush();
    expect(document.querySelector('dialog')!.textContent).toContain('LOCAL LEADERBOARD · REAL 21 SATS');
    expect(document.querySelector('[data-score=simulate]')).toBeNull();
  });

});
