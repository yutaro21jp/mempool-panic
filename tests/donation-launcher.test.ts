// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {DonationLauncher} from '../src/donate/launcher';
const state=vi.hoisted(()=>({opens:[] as string[],destroyed:0,fail:false}));
vi.mock('../src/donate/dialog',()=>({DonationDialog:class {
  constructor(){if(state.fail)throw new Error('Load failed');}
  open(language:string){state.opens.push(language);}
  destroy(){state.destroyed++;}
}}));
let launcher:DonationLauncher,button:HTMLButtonElement;
const flush=async()=>{await new Promise(resolve=>setTimeout(resolve,0));};
beforeEach(()=>{state.opens=[];state.fail=false;state.destroyed=0;document.body.innerHTML='<main><button data-donate>Zap</button></main>';button=document.querySelector('button')!;});
afterEach(()=>launcher?.destroy());
describe('immediate Zap dialog',()=>{
  it('opens synchronously, coalesces rapid clicks and reads the current language',async()=>{
    let language:'en'|'ja'='en';const pause=vi.fn();launcher=new DonationLauncher(document.querySelector('main')!,()=>language,pause);
    button.click();expect(state.opens).toEqual(['en']);button.click();await flush();expect(state.opens).toEqual(['en']);expect(pause).toHaveBeenCalled();
    language='ja';button.click();await flush();expect(state.opens).toEqual(['en','ja']);
  });
  it('shows a retryable initialization error and stops reacting after destruction',async()=>{
    state.fail=true;launcher=new DonationLauncher(document.querySelector('main')!,()=> 'en');button.click();await flush();
    expect(document.querySelector('[role=status]')?.textContent).toContain('Please try again');
    state.fail=false;button.click();await flush();expect(state.opens).toEqual(['en']);launcher.destroy();button.click();await flush();expect(state.opens).toEqual(['en']);
  });
});
