/** Original pixel scenery, shared by the title and runner. Decorative only. */
import { cities, type CityId } from './cities';
import { drawWorldLandmark } from './landmarks';
export interface NightCityPalette {
  sky:string; haze:string; cloud:string; star:string; moon:string;
  far:string; farEdge:string; near:string; roof:string;
  window:string; windowWarm:string; tower:string; towerLight:string; towerShadow:string; floor:string;
  gold:string; goldLight:string; goldShadow:string; jade:string; jadeLight:string; jadeDark:string;
  stone:string; stoneLight:string; stoneDark:string; roofTile:string; roofTileShadow:string; sandShadow:string;
}
export function readNightCityPalette(styles:CSSStyleDeclaration):NightCityPalette {
  const get=(name:string)=>styles.getPropertyValue(`--city-${name}`).trim();
  return {sky:get('sky'),haze:get('haze'),cloud:get('cloud'),star:get('star'),moon:get('moon'),far:get('far'),farEdge:get('far-edge'),near:get('near'),roof:get('roof'),window:get('window'),windowWarm:get('window-warm'),tower:get('tower'),towerLight:get('tower-light'),towerShadow:get('tower-shadow'),floor:get('floor'),gold:get('gold'),goldLight:get('gold-light'),goldShadow:get('gold-shadow'),jade:get('jade'),jadeLight:get('jade-light'),jadeDark:get('jade-dark'),stone:get('stone'),stoneLight:get('stone-light'),stoneDark:get('stone-dark'),roofTile:get('roof-tile'),roofTileShadow:get('roof-tile-shadow'),sandShadow:get('sand-shadow')};
}
const TILE=1280,HEIGHT=340;
const buildings=[
  [0,46,64],[50,34,89],[88,53,73],[147,36,128],[188,62,86],
  [258,44,110],[309,28,66],[343,58,95],[407,41,140],[456,69,82],
  [533,46,117],[586,36,74],[629,64,155],[699,35,97],[741,51,126],
  [799,66,80],[871,33,106],[911,62,132],[979,43,72],[1028,55,116],
  [1089,37,88],[1133,64,146],[1205,37,92],[1247,33,121],
] as const;
type Rect=(x:number,y:number,w:number,h:number,color:string)=>void;
function pixelRect(ctx:CanvasRenderingContext2D):Rect {
  return (x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
}
function line(rect:Rect,x0:number,y0:number,x1:number,y1:number,color:string,weight=1) {
  const steps=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));
  for(let n=0;n<=steps;n++)rect(x0+(x1-x0)*n/steps,y0+(y1-y0)*n/steps,weight,weight,color);
}
function layer(paint:(rect:Rect)=>void,width=TILE):HTMLCanvasElement {
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=HEIGHT;
  paint(pixelRect(canvas.getContext('2d')!));return canvas;
}
interface CityLayers {far:HTMLCanvasElement;roofs:HTMLCanvasElement;rushRoofs:HTMLCanvasElement;landmarks:Record<CityId,HTMLCanvasElement>;clouds:HTMLCanvasElement;sky:HTMLCanvasElement}
// Rebuilding the DOM for language, pause or retry reuses the same raster layers.
const cachedLayers=new Map<string,CityLayers>();
function tower(rect:Rect,p:NightCityPalette) {
  const x=128,bottom=296,main=182;
  // Original pixel interpretation of the official photos and 333/250/150 m
  // profile. Seven orange-red/white bands above the main deck are distinctive.
  const paint=(y:number)=>y>=main || Math.floor((y-42)/20)%2===0?p.tower:p.towerLight;
  const beam=(x0:number,y0:number,x1:number,y1:number,weight=1)=>{
    const steps=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));
    for(let n=0;n<=steps;n++){const y=y0+(y1-y0)*n/steps;rect(x0+(x1-x0)*n/steps,y,weight,weight,paint(y));}
  };
  rect(x,42,1,13,p.tower);
  for(let y=55;y<99;y++){
    const half=y<77?1:2;
    rect(x-half,y,1,1,paint(y));rect(x+half,y,1,1,paint(y));
    if(y%5===0)rect(x-half,y,half*2+1,1,paint(y));
  }
  const half=(y:number)=>y<200?4+(y-116)*.13:15+21*((y-200)/96)**1.6;
  for(let y=116;y<bottom;y++){
    const a=half(y);rect(x-a-1,y,4,1,p.towerShadow);rect(x+a-1,y,4,1,p.towerShadow);
    rect(x-a,y,2,1,paint(y));rect(x+a,y,2,1,paint(y));
  }
  for(let y=118;y<180;y+=12){
    const a=half(y),b=half(y+12);
    beam(x-a,y,x+b,y+12);beam(x+a,y,x-b,y+12);
    rect(x-a,y,a*2+2,1,paint(y));
  }
  for(let y=202;y<270;y+=23){
    const a=half(y),b=half(y+23);
    beam(x-a,y,x+b,y+23);beam(x+a,y,x-b,y+23);
    rect(x-a,y,a*2+2,2,p.tower);
  }
  // Small rounded top deck and antenna equipment below it.
  rect(x-6,99,13,2,p.tower);rect(x-8,101,17,2,p.tower);
  rect(x-10,103,21,8,p.towerLight);rect(x-8,105,17,3,p.far);
  rect(x-7,111,15,3,p.towerLight);rect(x-11,115,23,2,p.towerLight);
  rect(x-4,117,9,8,p.towerShadow);rect(x-6,120,13,2,p.towerLight);
  // The broad, two-storey window band is the main deck, not a thin platform.
  rect(x-21,main-2,43,2,p.tower);
  rect(x-23,main,47,16,p.towerLight);
  rect(x-21,main+3,43,4,p.far);rect(x-21,main+9,43,4,p.far);
  for(let wx=x-18;wx<x+22;wx+=5)rect(wx,main+3,1,10,p.towerLight);
  rect(x-21,main+16,43,3,p.tower);rect(x-17,main+19,35,2,p.towerShadow);
  rect(x-39,bottom,10,3,p.tower);rect(x+31,bottom,10,3,p.tower);
}

export class NightCity {
  private readonly far:HTMLCanvasElement;
  private readonly roofs:HTMLCanvasElement;
  private readonly rushRoofs:HTMLCanvasElement;
  private readonly landmarks:Record<CityId,HTMLCanvasElement>;
  private readonly clouds:HTMLCanvasElement;
  private readonly sky:HTMLCanvasElement;
  constructor(private readonly p:NightCityPalette) {
    const key=JSON.stringify(p),cached=cachedLayers.get(key);
    if(cached){this.far=cached.far;this.roofs=cached.roofs;this.rushRoofs=cached.rushRoofs;this.landmarks=cached.landmarks;this.clouds=cached.clouds;this.sky=cached.sky;return;}
    this.sky=layer(rect=>{
      const rgb=(color:string)=>[1,3,5].map(index=>parseInt(color.slice(index,index+2),16));
      const top=rgb(p.sky),bottom=rgb(p.haze);
      for(let y=0;y<HEIGHT;y+=2){
        const t=Math.min(1,Math.floor(y/18)/15),color=top.map((n,i)=>Math.round(n+(bottom[i]-n)*t).toString(16).padStart(2,'0')).join('');
        rect(0,y,1,2,`#${color}`);
      }
    },1);
    this.far=layer(rect=>{
      buildings.forEach(([x,w,h],i)=>{
        const y=292-h;rect(x,y,w,h+20,p.far);rect(x+2,y,w-4,2,p.farEdge);
        if(i%4===0){rect(x+8,y-6,w-16,6,p.far);rect(x+w/2,y-16,1,10,p.farEdge);}
        if(i%5===2)rect(x+w-8,y-10,6,10,p.far);
        for(let wy=y+9;wy<287;wy+=11)for(let wx=x+6;wx<x+w-5;wx+=9){
          const id=Math.floor(wx*3+wy*7+i*11);if(id%7<2)rect(wx,wy,2,3,p.window);
        }
      });
    });
    const roofs=(rush:boolean)=>layer(rect=>{
      for(let i=0;i<16;i++){
        const x=i*80+7,w=55+(i*17)%22,h=28+(i*23)%44,y=318-h;
        rect(x,y,w,h+22,p.near);rect(x-2,y,w+4,3,p.roof);
        rect(x+9,y-7,15,7,p.near);rect(x+9,y-7,15,2,p.roof);
        if(i%3===0){rect(x+w-13,y-14,2,14,p.roof);rect(x+w-19,y-10,14,1,p.roof);}
        for(let wx=x+7;wx<x+w-5;wx+=11)for(let wy=y+12;wy<314;wy+=10){
          const lit=(Math.floor(wx)+wy+i*3)%9;
          if(lit<(rush?4:2))rect(wx,wy,3,3,lit===0?p.windowWarm:p.window);
        }
        if(i%4===1){ // Small rooftop communications links, below the running plane.
          line(rect,x+7,y-4,x+58,y-14,p.roof);rect(x+5,y-6,3,3,p.window);
        }
      }
    });
    this.roofs=roofs(false);this.rushRoofs=roofs(true);
    this.landmarks=Object.fromEntries(cities.map(city=>[city.id,layer(rect=>city.id==='tokyo'?tower(rect,p):drawWorldLandmark(city.id,rect,p),city.id==='cairo'?384:256)])) as Record<CityId,HTMLCanvasElement>;
    this.clouds=layer(rect=>{
      for(const [x,y,w] of [[60,51,110],[327,82,80],[710,37,136],[1038,69,93]]){
        rect(x,y,w,7,p.cloud);rect(x+13,y-5,w-38,5,p.cloud);rect(x+23,y+7,w-29,3,p.cloud);
      }
    });
    cachedLayers.set(key,{far:this.far,roofs:this.roofs,rushRoofs:this.rushRoofs,landmarks:this.landmarks,clouds:this.clouds,sky:this.sky});
    if(cachedLayers.size>2)cachedLayers.delete(cachedLayers.keys().next().value!);
  }
  draw(ctx:CanvasRenderingContext2D,width:number,distance:number,rush=false,reducedMotion=false,landmarkFraction=.76,city:CityId='tokyo',landmarkDistance=distance):void {
    const p=this.p,rect=pixelRect(ctx),travel=reducedMotion?0:Math.max(0,distance);
    ctx.drawImage(this.sky,0,0,width,HEIGHT);
    const repeat=(image:HTMLCanvasElement,offset:number,origin=0)=>{
      const shift=((Math.round(offset)%TILE)+TILE)%TILE;
      for(let x=-shift;x<width;x+=TILE)ctx.drawImage(image,x+origin,0);
    };
    // Stars remain still; none blink or use the bright pickup colours.
    for(let i=0;i<Math.ceil(width/140);i++){
      rect(37+i*139,27+(i*31)%62,1,1,p.star);rect(90+i*139,16+(i*17)%45,1,1,p.star);
    }
    const moonX=Math.round(width*.88);
    rect(moonX,30,12,16,p.moon);rect(moonX-2,34,16,8,p.moon);rect(moonX+5,27,12,15,p.sky);
    repeat(this.clouds,travel*.025);
    repeat(this.far,travel*.065);
    // Responsive initial composition: the landmark starts to Badger's right.
    const landmark=this.landmarks[city],anchor=city==='cairo'?Math.min(.68,landmarkFraction):landmarkFraction;
    repeat(landmark,(reducedMotion?0:Math.max(0,landmarkDistance))*.10-(width*anchor-500),500-landmark.width/2);
    repeat(rush?this.rushRoofs:this.roofs,travel*.16);
    // A dark lower band keeps scenery separate from the fall area and shadows.
    rect(0,318,width,22,p.floor);
  }
}
