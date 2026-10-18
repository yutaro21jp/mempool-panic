import type {RunLanguage} from '../flow/copy';
import {arcadeIcon} from '../flow/buttons';
import {donationCopy} from './copy';
import {DONATION_NPUB} from './recipient';
import avatarUrl from '../assets/yutaro.webp';
import type {DonationInvoice,ZapProfile,ZapService} from './zap';
const escape=(v:unknown)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
type Phase='loading'|'amount'|'creating'|'invoice'|'success'|'error';
const presets=[21,69,420,1337,5000,10000,21000,1000000];

export class DonationDialog {
  private readonly dialog:HTMLDialogElement;
  private language:RunLanguage='en';
  private phase:Phase='loading';
  private profile?:ZapProfile;
  private profileLoading?:Promise<ZapProfile>;
  private invoice?:DonationInvoice;
  private amount='21';
  private comment='';
  private anonymous=true;
  private notice='';
  private qr='';
  private stopReceipt?:()=>void;
  private timers:ReturnType<typeof setTimeout>[]=[];
  private returnFocus?:()=>void;
  private destroyed=false;
  private get t(){return donationCopy(this.language);}
  constructor(private service?:ZapService) {
    this.dialog=document.createElement('dialog');this.dialog.className='score-dialog donation-dialog';
    this.dialog.setAttribute('aria-labelledby','donation-title');document.body.append(this.dialog);
    this.dialog.addEventListener('cancel',event=>{event.preventDefault();this.close();});
    this.dialog.addEventListener('close',()=>{this.stop();this.returnFocus?.();});
    this.dialog.addEventListener('click',event=>{
      if(event.target===this.dialog){const r=this.dialog.getBoundingClientRect();if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)this.close();}
      const button=event.target instanceof Element?event.target.closest<HTMLElement>('[data-zap]'):null;
      if(!button)return;
      switch(button.dataset.zap){
        case 'close':this.close();break;
        case 'retry':if(this.profile){this.phase='amount';this.notice='';this.render();}else void this.load();break;
        case 'preset':this.amount=button.dataset.amount!;this.updatePreset();break;
        case 'copy':void this.copy(button);break;
      }
    });
    this.dialog.addEventListener('input',event=>{
      const input=event.target;if(!(input instanceof HTMLInputElement))return;
      if(input.name==='amount'){this.amount=input.value;this.updatePreset(false);}
      if(input.name==='comment')this.comment=input.value;
      if(input.name==='anonymous')this.anonymous=input.checked;
    });
    this.dialog.addEventListener('submit',event=>{event.preventDefault();void this.create();});
  }
  open(language:RunLanguage,returnFocus?:()=>void) {
    if(this.destroyed)return;this.language=language;this.returnFocus=returnFocus;this.notice='';this.render();
    if(!this.dialog.open)this.dialog.showModal();this.dialog.querySelector<HTMLElement>('#donation-title')?.focus({preventScroll:true});
    if(!this.profile && !this.invoice)void this.load();
    else if(this.phase==='invoice')this.watch();
  }
  close(){if(this.dialog.open)this.dialog.close();this.stop();}
  destroy(){this.destroyed=true;this.close();this.dialog.remove();}
  private stop(){this.stopReceipt?.();this.stopReceipt=undefined;this.timers.forEach(clearTimeout);this.timers=[];}
  private async load(){
    this.phase='loading';this.render();
    try{
      this.profileLoading ??=(async()=>{
        this.service ??=new (await import('./zap')).NostrZapService();
        return this.service.profile();
      })();
      const profile=await this.profileLoading;if(this.destroyed)return;
      this.profile=profile;this.amount=String(Math.max(profile.minSats,Math.min(profile.maxSats,Number(this.amount)||21)));this.phase='amount';this.notice='';
    }catch{if(this.destroyed)return;this.profileLoading=undefined;this.phase='error';this.notice=this.t.error;}
    this.render();
  }
  private updatePreset(focus=true){
    const input=this.dialog.querySelector<HTMLInputElement>('[name=amount]');if(input){input.value=this.amount;if(focus)input.focus();}
    for(const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-zap=preset]'))button.setAttribute('aria-pressed',String(button.dataset.amount===this.amount));
  }
  private async create(){
    const profile=this.profile,service=this.service;if(!profile || !service || this.phase!=='amount')return;
    const amount=Number(this.amount);
    if(!Number.isSafeInteger(amount) || amount<profile.minSats || amount>profile.maxSats){this.notice=this.t.invalid;this.render();this.dialog.querySelector<HTMLInputElement>('[name=amount]')?.focus();return;}
    this.phase='creating';this.notice='';this.render();
    try{
      const invoice=await service.create(profile,amount,this.comment,this.anonymous);if(this.destroyed)return;
      this.invoice=invoice;this.phase='invoice';this.qr='';this.render();
      void import('qrcode').then(({default:QR})=>QR.toDataURL(invoice.bolt11.toUpperCase(),{margin:4,width:280,errorCorrectionLevel:'M'})).then(qr=>{if(this.invoice===invoice && !this.destroyed){this.qr=qr;this.render();}}).catch(()=>{/* Copy/wallet actions remain available without a QR. */});
      if(this.dialog.open)this.watch();
    }catch{if(this.destroyed)return;this.phase='amount';this.notice=this.t.invoiceError;this.render();}
  }
  private watch(){
    this.stop();const invoice=this.invoice;if(!invoice || !this.service || !this.dialog.open || this.phase!=='invoice')return;
    this.stopReceipt=this.service.listen(invoice,()=>{if(this.destroyed || this.invoice!==invoice)return;this.stop();this.phase='success';this.notice='';this.render();},()=>{if(this.phase==='invoice'){this.notice=this.t.noConnection;this.render();}});
    this.timers.push(setTimeout(()=>{if(this.phase==='invoice'){this.notice=Date.now()>=invoice.expiresAt?this.t.expired:this.t.checking;this.render();}},60000));
    this.timers.push(setTimeout(()=>{if(this.phase==='invoice'){this.notice=this.t.expired;this.render();}},Math.min(2147483647,Math.max(0,invoice.expiresAt-Date.now()))));
  }
  private async copy(button:HTMLElement){
    if(!this.invoice)return;
    try{await navigator.clipboard.writeText(this.invoice.bolt11);button.textContent=this.t.copied;}
    catch{const details=this.dialog.querySelector<HTMLDetailsElement>('.donation-invoice-text');if(details)details.open=true;this.dialog.querySelector('textarea')?.select();this.notice=this.t.copyError;const status=this.dialog.querySelector('[data-zap-status]');if(status)status.textContent=this.notice;}
  }
  private render(){
    if(this.destroyed)return;const t=this.t,invoice=this.invoice,profile=this.profile;
    let body=`<div class="donation-recipient"><img class="donation-avatar" src="${avatarUrl}" alt="yutaro" width="48" height="48"><div><span>${t.recipient}</span><a href="https://yutaro.me" target="_blank" rel="noopener noreferrer">yutaro ↗</a></div><small title="${DONATION_NPUB}">${DONATION_NPUB.slice(0,10)}…${DONATION_NPUB.slice(-6)}</small></div>`;
    if(this.phase==='loading')body+=`<p role="status">${t.loading}</p>`;
    else if(this.phase==='error')body+=`<p role="status">${t.error}</p><button class="secondary-button" data-zap="retry">${t.retry}</button>`;
    else if(this.phase==='success')body+=`<div class="donation-thanks"><span aria-hidden="true">${arcadeIcon('star')}</span><h3>${t.success}</h3><p>${t.thanks}</p><strong>${invoice?.amountSats.toLocaleString('en-US')} SATS</strong></div><button class="primary-button arcade-button" data-zap="close">${t.done}</button>`;
    else if(this.phase==='invoice' && invoice){
      const expired=invoice.expiresAt<=Date.now();
      body+=`<strong class="donation-price">${invoice.amountSats.toLocaleString('en-US')} <span>SATS</span></strong>${this.qr?`<img class="payment-qr" src="${this.qr}" width="280" height="280" alt="Lightning invoice QR">`:''}<p class="donation-status" role="status" data-zap-status>${escape(this.notice || (expired?t.expired:t.waiting))}</p><div class="payment-actions"><button class="secondary-button" data-zap="copy">${t.copy}</button>${expired?'':`<a class="primary-button arcade-button" href="lightning:${escape(invoice.bolt11)}">${arcadeIcon('lightning')}<span>${t.wallet}</span></a>`}</div><details class="donation-invoice-text"><summary>BOLT11</summary><textarea readonly aria-label="Lightning invoice">${escape(invoice.bolt11)}</textarea></details>`;
    }else if(profile){
      const busy=this.phase==='creating';
      body+=`<p>${t.intro}</p><div class="zap-presets" role="group" aria-label="${t.amount}">${presets.filter(n=>n>=profile.minSats && n<=profile.maxSats).map(n=>`<button type="button" data-zap="preset" data-amount="${n}" aria-pressed="${this.amount===String(n)}" ${busy?'disabled':''}>${n>=1000?n/1000+'k':n}</button>`).join('')}</div><form class="donation-form"><label for="zap-amount">${t.amount} <span>SATS</span></label><input id="zap-amount" name="amount" type="number" inputmode="numeric" min="${profile.minSats}" max="${profile.maxSats}" step="1" required value="${escape(this.amount)}" ${busy?'disabled':''}>${profile.commentAllowed?`<label for="zap-comment">${t.comment}</label><input id="zap-comment" name="comment" maxlength="${profile.commentAllowed}" value="${escape(this.comment)}" ${busy?'disabled':''}>`:''}${this.service?.canSign()?`<label class="zap-anonymous"><input type="checkbox" name="anonymous" ${this.anonymous?'checked':''} ${busy?'disabled':''}>${t.anonymous}</label>`:''}${this.notice?`<p class="post-error" role="status">${escape(this.notice)}</p>`:''}<button class="primary-button arcade-button" type="submit" ${busy?'disabled':''}>${arcadeIcon('lightning')}<span>${busy?t.creating:t.create}</span></button></form>`;
    }
    body+=`<details class="post-details"><summary>${t.details}</summary><p>${t.privacy}</p></details>`;
    const focus=this.dialog.contains(document.activeElement)?document.activeElement as HTMLInputElement:null;
    const expanded=Array.from(this.dialog.querySelectorAll('details[open]')).map(el=>el.className),scroll=this.dialog.scrollTop;
    this.dialog.innerHTML=`<div class="score-dialog-header"><h2 id="donation-title" tabindex="-1">${t.title}</h2><button class="score-dialog-close" data-zap="close" aria-label="${t.close}">×</button></div><div class="score-dialog-body">${body}</div>`;
    for(const details of this.dialog.querySelectorAll('details'))details.open=expanded.includes(details.className);
    this.dialog.scrollTop=scroll;
    if(focus?.id)this.dialog.querySelector<HTMLElement>('#'+focus.id)?.focus({preventScroll:true});
  }
}
