// Compose the game's actual pixel artwork and local font into exportable PNGs.
import { readFile, mkdir } from 'node:fs/promises';
import opentype from 'opentype.js';
import { createArtRuntime } from './lib/art-runtime.mjs';
const {NightCity,readNightCityPalette,ArtCanvas,token,sharp,createTitleArt,frames}=await createArtRuntime();
const fontBytes=await readFile('node_modules/@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff');
const font=opentype.parse(fontBytes.buffer.slice(fontBytes.byteOffset,fontBytes.byteOffset+fontBytes.byteLength));
const text=(s,x,y,size,color)=>`<path d="${font.getPath(s,x,y,size).toPathData(2)}" fill="${color}"/>`;
const city=new NightCity(readNightCityPalette(getComputedStyle()));
const foreground=[];
const art=createTitleArt({append:c=>foreground.push(c),closest:()=>null});
for(let ms=0;ms<=1450;ms+=50){const queued=[...frames.values()];frames.clear();for(const fn of queued)fn(ms);}
const sprite=await sharp(Buffer.from(foreground[0].svg())).png().toBuffer();art.destroy();
async function create(w,h,path) {
  const square=w===h;
  const bg=new ArtCanvas();bg.width=Math.ceil(w*340/h);bg.height=340;
  city.draw(bg.ctx,bg.width,0,false,true,square?.72:.70,'tokyo');
  const background=await sharp(await sharp(Buffer.from(bg.svg())).png().toBuffer()).resize(w,h,{kernel:'nearest'}).toBuffer();
  const artWidth=square?816:576,artX=square?132:600,artY=square?405:172;
  const foregroundPng=await sharp(sprite).resize(artWidth,Math.round(artWidth*160/240),{kernel:'nearest'}).toBuffer();
  const brandY=square?89:73,titleY=square?217:208,titleSize=square?90:80,left=square?86:64;
  const captionY=square?433:400;
  const title=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="veil" x2="${square?'0':'1'}" y2="${square?'1':'0'}"><stop stop-color="${token('--color-cabinet')}" stop-opacity=".94"/><stop offset="${square?'.4':'.5'}" stop-color="${token('--color-cabinet')}" stop-opacity=".77"/><stop offset="1" stop-color="${token('--color-cabinet')}" stop-opacity=".05"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#veil)"/>
    ${text('21 SATS ARCADE',left+29,brandY,18,token('--color-text'))}
    <rect x="${left}" y="${brandY-17}" width="18" height="18" fill="none" stroke="${token('--color-orange')}" stroke-width="2"/>
    ${[3,7,11].map(x=>`<rect x="${left+x}" y="${brandY-14}" width="2" height="12" fill="${token('--color-orange')}"/>`).join('')}
    ${text('MEMPOOL',left+4,titleY+5,titleSize,token('--art-steel-dark'))}
    ${text('MEMPOOL',left,titleY,titleSize,token('--color-text'))}
    ${text('PANIC',left+4,titleY+titleSize+27,titleSize,token('--art-copper-shadow'))}
    ${text('PANIC',left,titleY+titleSize+22,titleSize,token('--color-orange'))}
    ${text('BEAT THE RUSH.',left,captionY,19,token('--color-muted'))}
    <path d="M${left} ${h-82}H${w-left}" stroke="${token('--color-line-strong')}" stroke-width="2"/>
    ${text('ONE BUTTON. EIGHT CITIES.',left,h-48,square?16:14,token('--color-muted'))}
    ${text('PLAY FREE',w-left-(square?144:126),h-48,square?16:14,token('--color-orange'))}
  </svg>`;
  await sharp(background).composite([{input:Buffer.from(title)},{input:foregroundPng,left:artX,top:artY}]).png().toFile(path);
}
await mkdir('public/og',{recursive:true});await mkdir('public/social',{recursive:true});
await create(1200,630,'public/og/mempool-panic.png');
await create(1080,1080,'public/social/mempool-panic-square.png');
console.log('Created 1200×630 OGP and 1080×1080 social PNGs from the shared game artwork.');
