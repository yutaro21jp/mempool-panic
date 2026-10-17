import type {RunLanguage} from '../flow/copy';
import {DonationDialog} from './dialog';

/** Open the lightweight dialog immediately; payment SDK loads inside it. */
export class DonationLauncher {
  private readonly events=new AbortController();
  private dialog?:DonationDialog;
  private opening=false;
  private destroyed=false;
  constructor(private readonly root:HTMLElement,private readonly language:()=>RunLanguage,private readonly beforeOpen=()=>{}) {
    root.addEventListener('click',event=>{
      const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-donate]'):null;
      if(!button)return;event.preventDefault();this.beforeOpen();void this.open(button);
    },{signal:this.events.signal});
  }
  destroy() {this.destroyed=true;this.events.abort();this.dialog?.destroy();}
  private open(button:HTMLButtonElement) {
    if(this.opening || this.destroyed)return;this.opening=true;
    try {
      this.dialog ??=new DonationDialog();this.root.querySelector('.donation-load-error')?.remove();
      const selector=button.closest('.app-footer')?'.app-footer [data-donate]':'.run-result-actions [data-donate]';
      this.dialog.open(this.language(),()=>{const target=button.isConnected?button:this.root.querySelector<HTMLElement>(selector) ?? this.root.querySelector<HTMLElement>('[data-donate]');target?.focus({preventScroll:true});});
    }catch {
      let notice=this.root.querySelector<HTMLElement>('.donation-load-error');
      if(!notice){notice=document.createElement('p');notice.className='donation-load-error';notice.setAttribute('role','status');button.after(notice);}
      notice.textContent=this.language()==='ja'?'Zapを開けませんでした。もう一度押してください。':'Could not open Zap. Please try again.';
    }finally {queueMicrotask(()=>{this.opening=false;});}
  }
}
