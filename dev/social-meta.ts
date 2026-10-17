import type { Plugin } from 'vite';
const title='MEMPOOL PANIC — 21 SATS ARCADE';
const description='Beat the rush. One-button Bitcoin arcade starring Badger. Jump the gaps, collect TXs and run through eight cities. Play free.';
const alt='MEMPOOL PANIC: Badger jumps across blue mempool blocks toward an orange Bitcoin block, with Tokyo Tower behind.';
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function siteOrigin(value?:string):string|undefined {
  if(!value)return;
  try {const url=new URL(value.includes('://')?value:`https://${value}`);if(!['https:','http:'].includes(url.protocol) || url.username || url.password)return;return url.origin; }catch{return;}
}
export function socialTags(origin?:string):string {
  const image=origin?`${origin}/og/mempool-panic.png`:'/og/mempool-panic.png';
  const tags:Record<string,string>={ 'og:type':'website','og:site_name':'21 SATS ARCADE','og:title':title,'og:description':description,'og:image':image,'og:image:width':'1200','og:image:height':'630','og:image:alt':alt,'og:locale':'en_US','og:locale:alternate':'ja_JP','twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,'twitter:image':image,'twitter:image:alt':alt,...(origin?{'og:url':`${origin}/`}:{}) };
  return Object.entries(tags).map(([key,value])=>`<meta ${key.startsWith('twitter:')?'name':'property'}="${key}" content="${escape(value)}" />`).join('\n')+(origin?`\n<link rel="canonical" href="${escape(origin)}/" />`:'');
}
export function socialMeta(env:Record<string,string>):Plugin {
  const origin=siteOrigin(env.SITE_URL || env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL);
  return {name:'arcade-social-meta',transformIndexHtml(html,context){
    const local=origin ?? (context.server?siteOrigin(context.server.resolvedUrls?.local[0]):undefined);
    return html.replace('</head>',`${socialTags(local)}\n</head>`);
  }};
}
