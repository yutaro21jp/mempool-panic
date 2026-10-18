import QRCode from 'qrcode';
import type { RunLanguage } from '../flow/copy';
import { arcadeIcon } from '../flow/buttons';
import { ScoreClient, type SavedPost } from './client';
import type { ScoreResult } from './contracts';
import { scoreCopy } from './copy';
import {leaderboardView} from './leaderboard-view';

const escape=(value:unknown)=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export class ScorePanel {
  readonly client=new ScoreClient();
  private host?:HTMLElement;
  private notesHost?:HTMLElement;
  private dialog?:HTMLDialogElement;
  private dialogOpen=false;
  private view:'post'|'board'='post';
  private language:RunLanguage='en';
  private selected?:SavedPost;
  private busy='';
  private error:''|'error'|'verifyFailed'|'unavailable'|'nicknameHint'='';
  private timer?:ReturnType<typeof setTimeout>;
  private readonly listeners=new AbortController();
  private checking?:SavedPost;
  private destroyed=false;
  private offered=false;
  private qr=new Map<string,string>();
  private qrPending=new Set<string>();
  private list='';
  private boardRead=0;
  constructor() {
    this.selected=this.client.outbox.find(p=>p.invoice && p.invoice.status!=='posted');
    document.addEventListener('visibilitychange',()=>{
      clearTimeout(this.timer);
      if(!document.hidden && this.dialogOpen && this.view==='post' && this.awaitingPayment())void this.check();
    },{signal:this.listeners.signal});
  }
  destroy() { this.destroyed=true;this.listeners.abort();clearTimeout(this.timer);this.close(false);this.dialog?.remove(); }
  beginRun() { this.close(false);this.selected=undefined;this.offered=false;this.error='';this.busy='';this.list='';clearTimeout(this.timer); }
  mount(host:HTMLElement|null,language:RunLanguage,notesHost?:HTMLElement|null) {
    this.host=host ?? undefined;this.notesHost=host?notesHost ?? undefined:undefined;this.language=language;clearTimeout(this.timer);
    if(!host){this.close(false);return;}
    host.onclick=event=>{ void this.click(event); };
    if(this.notesHost)this.notesHost.onclick=event=>{void this.click(event);};
    this.render();
  }
  offer(result:ScoreResult) {
    if(this.destroyed)return;
    this.selected=this.client.remember(result);this.offered=true;this.busy='';this.error='';this.render();
  }
  private async verify(post:SavedPost) {
    if(post.verified || this.destroyed || this.busy)return;
    this.busy='checking';this.error='';this.render();
    try { const verified=await this.client.verify(post.result.finish); if(verified.score!==post.result.score) throw new Error('SCORE_MISMATCH');post.verified=verified;this.client.save(); }
    catch { if(this.selected===post)this.error='verifyFailed'; }
    finally { if(this.selected===post){this.busy='';this.render();} }
  }
  unavailable() { if(!this.offered && !this.selected) { this.error='unavailable';this.render(); } }
  private awaitingPayment() {return this.selected?.invoice?.status==='pending' || this.selected?.invoice?.status==='creating';}
  private schedule() { clearTimeout(this.timer);if(!this.destroyed && !document.hidden && this.dialogOpen && this.view==='post' && this.awaitingPayment())this.timer=setTimeout(()=>void this.check(),5000); }
  private async check() {
    const post=this.selected;if(!post?.invoice || this.checking===post || this.destroyed)return;
    clearTimeout(this.timer);
    this.checking=post;
    try { post.invoice=await this.client.status(post.invoice.id);this.client.save();if(this.selected===post)this.error=''; }
    catch { if(this.selected===post)this.error='error'; }
    finally {if(this.checking===post)this.checking=undefined;}
    if(this.selected!==post || this.destroyed)return;
    this.render();
    if(post.invoice.status==='pending' || post.invoice.status==='creating') this.schedule();
    if(post.invoice.status==='posted' && this.dialogOpen && this.view==='board') void this.loadBoard();
  }
  private async create(nickname:string) {
    const post=this.selected;if(!post?.verified || this.busy || this.destroyed)return;
    if(!/^[\p{L}\p{N}_. -]{1,16}$/u.test(nickname.normalize('NFC').trim())) {this.error='nicknameHint';this.render();this.dialog?.querySelector('input')?.focus({preventScroll:true});return;}
    post.nickname=nickname;this.client.save();this.busy='creating';this.error='';this.render();
    try { post.invoice=await this.client.invoice(post.verified.runId,nickname);this.client.save();if(this.selected===post)this.schedule(); }
    catch(error) { if(this.selected===post)this.error=error instanceof Error && error.message==='INVALID_NICKNAME'?'nicknameHint':'error'; }
    finally { if(this.selected===post){this.busy='';this.render();} }
  }
  private close(focus=true) {
    this.dialogOpen=false;clearTimeout(this.timer);
    if(this.dialog?.open)this.dialog.close();
    document.documentElement.classList.remove('score-dialog-open');
    if(focus)this.host?.querySelector<HTMLElement>('[data-score=open]')?.focus({preventScroll:true});
  }
  private open(view:'post'|'board') {
    clearTimeout(this.timer);this.view=view;this.dialogOpen=true;
    if(view==='post' && this.selected && !this.selected.verified && !this.selected.invoice)void this.verify(this.selected);
    this.renderDialog();
    if(view==='board')void this.loadBoard();
    else if(this.awaitingPayment())void this.check();
  }
  private async click(event:MouseEvent) {
    const target=event.target instanceof Element?event.target.closest<HTMLElement>('[data-score]'):null;
    if(!target)return;
    const action=target.dataset.score,post=this.selected;
    if(action==='close'){this.close();return;}
    if(action==='open'){this.open('post');return;}
    if(action==='board'){this.open('board');return;}
    if(action==='restore') { this.selected=this.client.outbox.find(p=>p.result.ticket.id===target.dataset.id);this.error='';this.open('post');return; }
    if(action==='retry') { if(post?.invoice && post.invoice.status!=='failed') void this.check(); else if(post?.verified) void this.create(post.nickname ?? ''); else if(post) void this.verify(post);return; }
    if(action==='check') { void this.check();return; }
    if(action==='simulate' && post?.invoice?.mock && !this.busy) {
      this.busy='checking';this.render();
      try { post.invoice=await this.client.simulate(post.invoice.id);this.client.save();if(this.selected===post)this.error=''; }
      catch { if(this.selected===post)this.error='error'; }
      finally { if(this.selected===post){this.busy='';this.render();} }return;
    }
    if(action==='copy' && post?.invoice?.bolt11) {
      try { await navigator.clipboard.writeText(post.invoice.bolt11);(target.querySelector('.payment-tool-label') ?? target).textContent=scoreCopy(this.language).copied; }
      catch { this.dialog?.querySelector<HTMLTextAreaElement>('textarea')?.select(); }return;
    }
  }
  private async loadBoard() {
    const runId=this.selected?.result.ticket.id;if(!runId)return;
    const read=++this.boardRead;let content;
    try { const {entries}=await this.client.board(this.selected?.invoice?.status==='posted');content=leaderboardView(entries,this.language,runId); }
    catch { content=`<p>${scoreCopy(this.language).boardError}</p>`; }
    if(read!==this.boardRead || this.selected?.result.ticket.id!==runId || this.destroyed)return;
    this.list=content;
    const board=this.dialog?.querySelector('.score-board-content');if(board)board.innerHTML=this.list;
  }
  private render() {
    const host=this.host;if(!host || !host.isConnected || this.destroyed)return;
    const t=scoreCopy(this.language),post=this.selected,invoice=post?.invoice;
    host.hidden=!post && !this.error;
    const label=invoice?(invoice.status==='posted'?t.viewPost:t.continuePost):t.post;
    const notes=`<p class="post-note">${t.optional}</p>${post?`<button class="text-button score-board-link" data-score="board" aria-haspopup="dialog">${t.board} ↗</button>`:''}`;
    host.innerHTML=`<button class="arcade-button score-post-button" data-score="open" aria-haspopup="dialog">${arcadeIcon('lightning')}<span class="arcade-button-label">${label}</span>${invoice?'':`<span class="arcade-price">21 SATS</span>`}</button>${this.notesHost?'':notes}`;
    if(this.notesHost){this.notesHost.hidden=host.hidden;this.notesHost.innerHTML=notes;}
    this.renderDialog();
  }
  private renderDialog() {
    if(!this.dialogOpen || this.destroyed || !this.host?.isConnected)return;
    if(!this.dialog){
      const dialog=document.createElement('dialog');this.dialog=dialog;
      dialog.className='score-dialog score-post';dialog.setAttribute('aria-labelledby','score-dialog-title');
      dialog.onclick=event=>{
        if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)this.close();}
        void this.click(event);
      };
      dialog.oncancel=event=>{event.preventDefault();this.close();};
      dialog.oninput=event=>{if(event.target instanceof HTMLInputElement && this.selected){this.selected.nickname=event.target.value;this.client.save();}};
      dialog.onsubmit=event=>{event.preventDefault();void this.create(String(new FormData(event.target as HTMLFormElement).get('nickname') ?? ''));};
      document.body.append(dialog);
    }
    const dialog=this.dialog,t=scoreCopy(this.language),post=this.selected,invoice=post?.invoice;
    let content='';
    if(post){
      content=`<div class="post-score-line"><strong>${escape(post.result.score)} SCORE</strong><span>${t.playedOn} ${escape(post.result.ticket.date)} UTC</span></div>`;
      if(this.view==='board')content+=`<div class="score-board"><div class="score-board-content">${this.list}</div></div><button class="secondary-button" data-score="open">${t.backToScore}</button>`;
      else {
        if(post.result.ticket.paymentMode==='mock' || invoice?.mock)content+=`<p class="payment-demo">${t.demo}</p>`;
        else if(post.result.ticket.local)content+=`<p class="payment-demo">${t.localReal}</p>`;
        if(this.busy)content+=`<p role="status">${this.busy==='checking'?t.checking:t.creating}</p>`;
        else if(invoice){
          if(invoice.status==='posted')content+=`<div class="post-confirmation" role="status"><div><p class="post-success">${t.posted}</p><p class="post-entry-name">${escape(invoice.nickname)}</p></div>${invoice.rank?`<div class="post-entry-rank"><span>${t.rank}</span><strong>#${escape(invoice.rank)}</strong></div>`:''}</div><div class="post-complete-actions"><button class="arcade-button score-post-button" data-score="board">${arcadeIcon('star')}<span class="arcade-button-label">${t.viewBoard}</span></button><button class="secondary-button" data-score="close">${t.backToResult}</button></div>`;
          else if(invoice.status==='failed')content+=`<button class="secondary-button" data-score="retry">${t.retry}</button>`;
          else if(invoice.status==='creating')content+=`<p role="status">${t.creating}</p>`;
          else {
            content+=`<p role="status">${invoice.status==='expired'?t.expired:t.waiting}</p><strong class="payment-price">${t.price}</strong>`;
            const checkAction=`<button class="text-button payment-tool" data-score="check">${arcadeIcon('retry')}<span class="payment-tool-label">${t.check}</span></button>`;
            if(!invoice.mock && invoice.bolt11 && invoice.status==='pending'){
              if(this.qr.has(invoice.id))content+=`<img class="payment-qr" src="${this.qr.get(invoice.id)}" width="240" height="240" alt="Lightning invoice QR">`;
              else if(!this.qrPending.has(invoice.id)){
                this.qrPending.add(invoice.id);
                void QRCode.toDataURL(invoice.bolt11.toUpperCase(),{margin:4,width:280,errorCorrectionLevel:'M'}).then(data=>{this.qr.set(invoice.id,data);if(this.qr.size>10)this.qr.delete(this.qr.keys().next().value!);this.renderDialog();}).catch(()=>{this.error='error';this.renderDialog();});
              }
              content+=`<textarea readonly aria-label="BOLT11">${escape(invoice.bolt11)}</textarea><div class="payment-actions"><a class="arcade-button payment-wallet" href="lightning:${escape(invoice.bolt11)}">${arcadeIcon('lightning')}<span class="arcade-button-label">${t.wallet}</span></a><div class="payment-tools"><button class="text-button payment-tool" data-score="copy">${arcadeIcon('copy')}<span class="payment-tool-label">${t.copy}</span></button>${checkAction}</div></div>`;
            }else content+=`<div class="payment-tools payment-tools-single">${checkAction}</div>`;
            if(invoice.mock && invoice.status==='pending')content+=`<button class="secondary-button" data-score="simulate">${t.simulate}</button>`;
          }
        }else if(post.verified && post.result.ticket.paymentMode==='disabled')content+=`<p>${t.unavailable}</p>`;
        else if(post.verified)content+=`<form class="post-form"><label for="score-nickname">${t.nickname}</label><input id="score-nickname" name="nickname" minlength="1" maxlength="16" required autocomplete="nickname" aria-invalid="${this.error==='nicknameHint'}" aria-describedby="score-name-use${this.error==='nicknameHint'?' score-form-error':''}" value="${escape(post.nickname ?? '')}"><p id="score-name-use" class="post-note">${t.nameUse}</p><button class="arcade-button score-post-button" type="submit">${arcadeIcon('lightning')}<span class="arcade-button-label">${t.invoice}</span></button></form>`;
        content+=`<details class="post-details"><summary>${t.details}</summary><p>${t.how}</p>${post.result.ticket.local && post.result.ticket.paymentMode==='wos'?`<p>${t.localNote}</p>`:''}${post.result.ticket.paymentMode==='wos'?`<p>${t.privacy}</p>`:''}</details>`;
        if(!this.client.storageAvailable)content+=`<p class="post-note">${this.language==='ja'?'このブラウザには保存できません。掲載が完了するまで画面を開いておいてください。':'This browser cannot save recovery details. Keep this page open until your score is added.'}</p>`;
      }
    }
    if(this.error && this.view==='post')content+=`<p id="score-form-error" class="post-error" role="status">${t[this.error]}</p>${this.error==='unavailable' || this.error==='nicknameHint'?'':`<button class="secondary-button" data-score="retry">${t.retry}</button>`}`;
    const pending=this.client.outbox.filter(p=>p!==post && p.invoice && p.invoice.status!=='posted');
    if(pending.length)content+=`<details class="post-recovery"><summary>${t.recovery} (${pending.length})</summary>${pending.map(p=>`<button class="text-button" data-score="restore" data-id="${escape(p.result.ticket.id)}">${escape(p.result.score)} SCORE · ${t.restore} →</button>`).join('')}</details>`;
    const html=`<div class="score-dialog-header"><div><span class="score-dialog-kicker">MEMPOOL PANIC</span><h2 id="score-dialog-title" tabindex="-1">${this.view==='board'?t.board:invoice?.status==='posted'?t.entryTitle:t.title}</h2></div><button class="score-dialog-close" data-score="close" aria-label="${t.close}">×</button></div><div class="score-dialog-body">${content}</div>`;
    // Preserve the native dialog, scroll and keyboard focus when status changes.
    if(dialog.innerHTML!==html){
      const expanded=Array.from(dialog.querySelectorAll('details[open]')).map(element=>element.className);
      const active=dialog.contains(document.activeElement)?document.activeElement as HTMLElement:null;
      const action=active?.dataset.score,id=active?.id,input=active instanceof HTMLInputElement?active:null,selection=input?[input.selectionStart,input.selectionEnd]:null,scroll=dialog.scrollTop;
      dialog.innerHTML=html;dialog.scrollTop=scroll;
      for(const details of dialog.querySelectorAll('details'))details.open=expanded.includes(details.className);
      const next=input?dialog.querySelector<HTMLInputElement>('input'):action?dialog.querySelector<HTMLElement>(`[data-score="${action}"]`):id?Array.from(dialog.querySelectorAll<HTMLElement>('[id]')).find(element=>element.id===id):null;
      next?.focus({preventScroll:true});if(next instanceof HTMLInputElement && selection)next.setSelectionRange(selection[0],selection[1]);
    }
    if(!dialog.open){dialog.showModal();document.documentElement.classList.add('score-dialog-open');dialog.querySelector<HTMLElement>('#score-dialog-title')?.focus({preventScroll:true});}
  }
}
