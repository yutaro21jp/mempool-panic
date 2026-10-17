import type {RunLanguage} from './copy';
import {arcadeIcon} from './buttons';
export const supportLabel=(language:RunLanguage)=>language==='ja'?'Zapで応援':'ZAP TO SUPPORT';
export function supportButton(language:RunLanguage):string {
  return `<button class="support-button" data-donate aria-haspopup="dialog">${arcadeIcon('lightning')}<span>${supportLabel(language)}</span></button>`;
}
export function publicShareUrl(origin:string|undefined):string|undefined {
  try {
    const url=new URL(origin!);
    const local=/^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(url.hostname) || url.hostname.endsWith('.local');
    if(local || !['http:','https:'].includes(url.protocol) || url.username || url.password)return;
    return `${url.origin}/`;
  }catch{return;}
}
export function scoreShareLink(language:RunLanguage,score:number,delivered:number,newBest:boolean,origin?:string):string {
  const amount=Math.max(0,Math.floor(score)),txs=Math.max(0,Math.floor(delivered));
  const text=language==='ja'
    ?`${newBest?'自己ベスト更新！\n':''}MEMPOOL PANICで${amount}点！\n${txs} TXをブロックに届けた！⚡`
    :`${newBest?'New best!\n':''}${amount} points in MEMPOOL PANIC!\n${txs} TXs delivered! ⚡`;
  const link=new URL('https://twitter.com/intent/tweet');link.searchParams.set('text',text);link.searchParams.set('hashtags','MEMPOOLPANIC');
  const url=publicShareUrl(import.meta.env.VITE_SITE_URL || origin);if(url)link.searchParams.set('url',url);
  return link.href;
}
export function resultActions(language:RunLanguage,score:number,delivered:number,newBest:boolean):string {
  return `<div class="run-result-actions"><a class="share-button" href="${scoreShareLink(language,score,delivered,newBest,location.origin).replaceAll('&','&amp;')}" target="_blank" rel="noopener noreferrer">${arcadeIcon('x')}<span>${language==='ja'?'Xでシェア':'SHARE ON X'}</span></a>${supportButton(language)}</div>`;
}
