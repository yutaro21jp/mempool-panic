import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const require=createRequire(process.cwd()+'/package.json'),sharp=require('sharp');
export async function createArtRuntime() {
const sprite=await readFile('public/art/badger-courier-v1.png');
const raw=await sharp(sprite).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const tokens=await readFile('src/tokens.css','utf8');
const values=new Map([...tokens.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
function token(name){const value=values.get(name.replace(/^--/,'')) ?? '';return value.startsWith('var(')?token(value.slice(4,-1)):value;}
class ArtCanvas {
  width=240;height=160;className='';ops=[];transform='';clientWidth=800;clientHeight=340;
  constructor(){this.ctx=new ArtContext(this);}
  getContext(){return this.ctx;}setAttribute(){}remove(){}
  getBoundingClientRect(){return {width:this.clientWidth,height:this.clientHeight};}
  contents(){return `<g transform="${this.transform}">${this.ops.join('')}</g>`;}
  svg(w=this.width,h=this.height){return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${this.width} ${this.height}">${this.contents()}</svg>`;}
}
class ArtContext {
  fillStyle='';path='';
  constructor(canvas){this.canvas=canvas;}
  setTransform(a,b,c,d,e,f){this.canvas.transform=`matrix(${a} ${b} ${c} ${d} ${e} ${f})`;}
  clearRect(){this.canvas.ops=[];}
  fillRect(x,y,w,h){this.canvas.ops.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${this.fillStyle || '#000'}"/>`);}
  beginPath(){this.path='';}moveTo(x,y){this.path+=`M${x} ${y}`;}lineTo(x,y){this.path+=`L${x} ${y}`;}closePath(){this.path+='Z';}fill(){this.canvas.ops.push(`<path d="${this.path}" fill="${this.fillStyle}"/>`);}
  getImageData(){return {data:raw.data};}
  drawImage(source,...args){
    if(source instanceof ArtCanvas){const [x,y,w=source.width,h=source.height]=args;this.canvas.ops.push(`<g transform="translate(${x} ${y}) scale(${w/source.width} ${h/source.height})">${source.contents()}</g>`);return;}
    if(args.length===2)return;
    const [sx,sy,sw,sh,x,y,w,h]=args;
    this.canvas.ops.push(`<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${sx} ${sy} ${sw} ${sh}" overflow="hidden"><image href="data:image/png;base64,${sprite.toString('base64')}" width="${raw.info.width}" height="${raw.info.height}"/></svg>`);
  }
}
const frames=new Map();let nextFrame=1;
globalThis.Image=class{naturalWidth=raw.info.width;naturalHeight=raw.info.height;addEventListener(type,fn){if(type==='load')queueMicrotask(fn);}};
globalThis.document={hidden:false,createElement:()=>new ArtCanvas(),documentElement:{},addEventListener(){}};
globalThis.getComputedStyle=()=>({getPropertyValue:token});
globalThis.window={devicePixelRatio:1};globalThis.matchMedia=()=>({matches:false,addEventListener(){}});
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=fn=>{const id=nextFrame++;frames.set(id,fn);return id;};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
const bundled=await build({stdin:{contents:"export {NightCity,readNightCityPalette} from './src/flow/night-city';export {createTitleArt} from './src/flow/title-art';export {RunRenderer} from './src/flow/render';export {createCourier} from './src/core/courier';export {cities} from './src/flow/cities';",resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'node',format:'esm'});
const module=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
await Promise.resolve();
return {...module,ArtCanvas,token,frames,sharp};
}
