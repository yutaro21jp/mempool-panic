/** Original pixel drawings. Coordinates share Tokyo Tower's 256 × 340 grid. */
import type { CityId } from './cities';
import type { NightCityPalette } from './night-city';
export type PixelRect = (x:number,y:number,w:number,h:number,color:string)=>void;
type Point = readonly [number,number];
function polygon(r:PixelRect,points:readonly Point[],color:string) {
  const bottom=Math.max(...points.map(p=>p[1]));
  for(let y=Math.floor(Math.min(...points.map(p=>p[1])));y<bottom;y++) {
    const xs:number[]=[];
    points.forEach(([x,yy],i)=>{const [xx,yyy]=points[(i+1)%points.length];if((yy<=y+.5 && yyy>y+.5)||(yyy<=y+.5 && yy>y+.5))xs.push(x+(y+.5-yy)*(xx-x)/(yyy-yy));});
    xs.sort((a,b)=>a-b);
    for(let i=0;i+1<xs.length;i+=2) {const a=Math.ceil(xs[i]-.5),b=Math.ceil(xs[i+1]-.5);if(b>a)r(a,y,b-a,1,color);}
  }
}
function line(r:PixelRect,x:number,y:number,xx:number,yy:number,color:string,weight=1) {
  const steps=Math.ceil(Math.max(Math.abs(xx-x),Math.abs(yy-y)));
  for(let i=0;i<=steps;i++) {const t=steps?i/steps:0;r(Math.round(x+(xx-x)*t),Math.round(y+(yy-y)*t),weight,weight,color);}
}
function path(r:PixelRect,points:readonly Point[],color:string,weight=1) {for(let i=1;i<points.length;i++)line(r,...points[i-1],...points[i],color,weight);}
function oval(r:PixelRect,cx:number,cy:number,rx:number,ry:number,color:string) {
  for(let y=-ry;y<=ry;y++) {const w=Math.floor(rx*Math.sqrt(1-(y/ry)**2));r(cx-w,cy+y,w*2+1,1,color);}
}
function curve(a:Point,b:Point,c:Point,d:Point,steps=24):Point[] {
  return Array.from({length:steps+1},(_,i)=>{const t=i/steps,s=1-t;return [s*s*s*a[0]+3*s*s*t*b[0]+3*s*t*t*c[0]+t*t*t*d[0],s*s*s*a[1]+3*s*s*t*b[1]+3*s*t*t*c[1]+t*t*t*d[1]];});
}

function bangkok(r:PixelRect,p:NightCityPalette) {
  // Wat Phra Kaew: the chapel's red/green tiered roof and the golden bell chedi.
  // Chedi behind the chapel, with a continuous taper rather than floating bars.
  const cx=207;
  r(cx,82,1,24,p.goldLight);
  polygon(r,[[cx,97],[cx-7,147],[cx+7,147]],p.gold);
  for(let y=111;y<148;y+=5){const w=Math.floor((y-98)/9);r(cx-w,y,w*2+1,2,p.goldLight);}
  r(cx-8,147,17,5,p.goldLight);r(cx-10,152,21,4,p.gold);
  polygon(r,[[cx-10,156],[cx-11,168],[cx-14,178],[cx-22,190],[cx-26,209],[cx+26,209],[cx+22,190],[cx+14,178],[cx+11,168],[cx+10,156]],p.gold);
  polygon(r,[[cx-6,158],[cx-7,177],[cx-17,196],[cx-18,207],[cx-5,207],[cx+1,158]],p.goldLight);
  polygon(r,[[cx+12,173],[cx+23,194],[cx+26,209],[cx+12,209]],p.goldShadow);
  r(cx-27,208,55,4,p.goldLight);r(cx-28,212,57,5,p.gold);
  for(const [y,w] of [[217,62],[224,70],[232,76]] as const){r(cx-w/2,y,w,3,p.goldLight);r(cx-w/2,y+3,w,5,p.gold);}
  r(cx-41,240,83,9,p.goldShadow);r(cx-43,249,87,4,p.goldLight);
  for(let xx=cx-37;xx<cx+39;xx+=12){r(xx,242,7,5,p.gold);r(xx,249,1,3,p.goldShadow);}
  // Plinth and a receding colonnade. Light stone walls separate it from the roof.
  polygon(r,[[34,250],[153,250],[188,234],[188,261],[153,276],[34,276]],p.goldShadow);
  r(30,269,129,5,p.goldLight);r(26,276,136,4,p.gold);r(24,281,141,4,p.goldShadow);
  polygon(r,[[147,211],[190,195],[190,237],[147,255]],p.stone);
  for(let n=0;n<4;n++) {const xx=153+n*10,yy=211-n*4;polygon(r,[[xx,yy],[xx+4,yy-2],[xx+4,yy+30],[xx,yy+32]],p.goldLight);polygon(r,[[xx+5,yy+3],[xx+9,yy+1],[xx+9,yy+23],[xx+5,yy+25]],p.goldShadow);}
  r(36,211,111,52,p.stoneLight);r(36,214,111,4,p.gold);
  for(let xx=42;xx<=137;xx+=19) {
    r(xx,220,5,39,p.goldLight);r(xx+1,222,2,33,p.stoneLight);
    r(xx-2,219,9,3,p.gold);r(xx-1,257,7,4,p.gold);
    r(xx+8,226,7,25,p.goldShadow);r(xx+9,227,5,2,p.gold);
  }
  r(82,230,17,33,p.gold);r(86,232,9,31,p.towerShadow);r(90,232,1,31,p.goldLight);
  // Rear slope and three overlapping roof tiers, each with a raised gilded edge.
  polygon(r,[[91,115],[135,123],[198,205],[148,215]],p.roofTileShadow);
  for(let n=0;n<3;n++) {
    const peak=114+n*16,left=39-n*7,right=144+n*7,base=182+n*17;
    polygon(r,[[91,peak],[136,peak+11],[right+43,base-9],[right,base+6]],p.roofTileShadow);
    path(r,[[91,peak],[136,peak+11],[right+43,base-9]],p.gold,2);
    polygon(r,[[left,base],[91,peak],[right,base]],p.roofTile);
    polygon(r,[[left+7,base-3],[91,peak+9],[right-7,base-3]],p.roofTileShadow);
    // Shallow tile rows follow the pitch, without making a striped triangle.
    for(let row=0;row<4;row++) {const yy=peak+24+row*9,t=(yy-peak)/(base-peak),half=(right-left)*t*.5;for(let xx=91-half+3;xx<91+half-3;xx+=7)r(xx+(row%2)*2,yy,3,1,p.roofTile);}
    path(r,[[left-5,base-9],[left-2,base-1],[left,base],[91,peak],[right,base],[right+3,base-2],[right+6,base-11]],p.goldLight,2);
    r(left,base+2,right-left+1,3,p.gold);
  }
  // Gable panel: inset green field, gold border and a small central motif.
  polygon(r,[[50,212],[91,160],[135,212]],p.gold);
  polygon(r,[[58,207],[91,168],[125,207]],p.jadeDark);
  path(r,[[58,207],[91,168],[125,207]],p.goldLight);
  for(let yy=187;yy<209;yy+=7)for(let xx=76-(yy-187)*.6;xx<107+(yy-187)*.6;xx+=9)r(xx,yy,2,2,p.gold);
  polygon(r,[[91,181],[96,192],[93,199],[96,204],[86,204],[89,197],[86,192]],p.goldLight);
  // Chofa at the ridge, not an antenna.
  path(r,[[91,117],[88,108],[88,100],[91,93],[92,100],[91,105],[94,109]],p.goldLight,2);
  r(30,214,118,3,p.goldLight);r(33,217,112,3,p.goldShadow);
}

function liberty(r:PixelRect,p:NightCityPalette) {
  // The pedestal is almost as tall as the statue. A three-quarter view leaves
  // the raised right arm (viewer's left), crown rays and tablet clearly separate.
  polygon(r,[[91,276],[103,269],[164,269],[177,276],[177,283],[91,283]],p.stoneDark);
  r(98,265,72,12,p.stone);r(95,262,78,4,p.stoneLight);
  polygon(r,[[105,221],[164,221],[164,263],[105,263]],p.stone);
  polygon(r,[[151,222],[164,217],[164,263],[151,266]],p.stoneDark);
  r(103,218,51,5,p.stoneLight);polygon(r,[[154,218],[166,214],[166,219],[154,224]],p.stone);
  r(111,202,39,16,p.stone);r(108,201,46,4,p.stoneLight);
  r(115,207,31,2,p.stoneDark);
  for(let xx=112;xx<148;xx+=11){r(xx,227,4,9,p.stoneDark);r(xx+1,227,2,6,p.goldShadow);}
  for(let yy=243;yy<261;yy+=7){r(108,yy,41,1,p.stoneDark);for(let xx=112+(yy%2)*8;xx<149;xx+=16)r(xx,yy+1,1,5,p.stoneDark);}
  // Robe contour and its large folds, not a green rectangular body.
  polygon(r,[[122,130],[137,130],[146,144],[148,157],[144,175],[145,188],[153,199],[151,202],[111,202],[116,185],[115,169],[109,155],[111,145]],p.jadeDark);
  polygon(r,[[122,132],[135,132],[142,145],[141,165],[137,177],[144,199],[117,199],[123,174],[117,155],[115,147]],p.jade);
  polygon(r,[[125,144],[130,145],[128,166],[122,187],[121,197],[116,199],[120,176],[120,166]],p.jadeLight);
  polygon(r,[[131,157],[135,152],[133,174],[140,198],[136,198],[128,178]],p.jadeLight);
  polygon(r,[[139,146],[145,148],[141,169],[142,185],[147,197],[142,194],[136,175]],p.jadeDark);
  path(r,[[119,151],[125,157],[136,151],[141,143]],p.jadeLight);
  path(r,[[118,159],[125,166],[133,162]],p.jadeDark);
  // Raised arm, bent elbow and individual sleeve planes.
  polygon(r,[[116,144],[106,139],[96,128],[90,110],[86,86],[93,83],[100,108],[109,122],[124,132]],p.jade);
  polygon(r,[[89,88],[92,87],[98,109],[108,125],[115,128],[111,133],[101,124],[94,110]],p.jadeLight);
  polygon(r,[[104,122],[118,132],[114,143],[106,138],[99,130]],p.jadeDark);
  line(r,103,124,115,134,p.jadeLight,2);
  // Torch handle, fist, bowl, gold flame. No animated flickering.
  r(87,71,5,18,p.jadeDark);r(86,81,9,7,p.jadeLight);r(85,81,2,4,p.jade);
  r(82,66,15,4,p.jadeLight);r(85,70,10,4,p.jade);r(81,64,17,2,p.gold);
  polygon(r,[[85,63],[83,58],[85,52],[89,49],[90,43],[94,49],[94,53],[97,58],[94,63]],p.goldLight);
  polygon(r,[[88,62],[88,56],[92,51],[91,58],[93,62]],p.gold);
  // Head, neck, hair and facial planes remain readable at game scale.
  r(125,124,9,10,p.jadeDark);
  polygon(r,[[122,108],[134,106],[140,112],[139,126],[132,132],[123,126],[120,117]],p.jadeDark);
  polygon(r,[[124,110],[134,110],[136,116],[134,124],[129,128],[124,123]],p.jadeLight);
  r(126,115,3,1,p.jadeDark);r(132,115,2,1,p.jadeDark);r(130,116,1,5,p.jade);r(128,124,5,1,p.jadeDark);
  path(r,[[123,111],[120,117],[121,126],[118,131]],p.jade,2);
  path(r,[[135,109],[139,116],[137,128],[142,134]],p.jade,2);
  // Seven tapered crown rays, with a low band below them.
  const rays:readonly [Point,Point][]=[[[120,109],[108,105]],[[122,106],[112,96]],[[126,104],[122,90]],[[130,103],[130,87]],[[134,104],[140,90]],[[137,106],[149,96]],[[139,109],[154,105]]];
  for(const [base,tip] of rays)polygon(r,[[base[0]-1,base[1]+2],tip,[base[0]+2,base[1]+2]],p.jadeLight);
  r(121,107,19,3,p.jade);r(122,109,17,2,p.jadeLight);
  for(let xx=123;xx<138;xx+=3)r(xx,109,1,2,p.jadeDark);
  // Tablet cradled by the lowered left arm, with visible top and side planes.
  polygon(r,[[141,151],[157,143],[168,169],[151,178]],p.jadeDark);
  polygon(r,[[144,151],[155,147],[164,167],[152,172]],p.jadeLight);
  path(r,[[148,153],[157,150]],p.jade);path(r,[[150,157],[159,154]],p.jade);
  polygon(r,[[148,166],[157,165],[158,170],[151,175],[142,169]],p.jade);
  path(r,[[149,166],[153,169],[158,168]],p.jadeLight,2);
}

function eiffel(r:PixelRect,p:NightCityPalette) {
  const x=128;
  const half=(y:number)=>y<112?4+(y-84)*.10:y<179?7+(y-112)*.15:y<220?17+(y-179)*.40:33+30*((y-220)/70)**1.7;
  r(x,46,1,23,p.goldLight);r(x-1,69,3,11,p.gold);r(x-2,80,5,7,p.goldLight);
  // Main structure is a pair of tapering iron legs, with a curved open arch.
  for(let y=87;y<291;y++) {const w=half(y);r(x-w-1,y,4,1,p.goldShadow);r(x+w-1,y,4,1,p.goldShadow);r(x-w,y,2,1,p.goldLight);r(x+w,y,2,1,p.gold);}
  for(let y=92;y<218;y+=12) {
    const a=half(y),b=half(y+12);
    line(r,x-a+2,y,x+b-1,y+12,p.gold);line(r,x+a-1,y,x-b+2,y+12,p.gold);
    r(x-a,y,a*2+2,1,p.goldShadow);
    if(y>180){line(r,x-a+5,y,x-b+5,y+12,p.goldLight);line(r,x+a-5,y,x+b-5,y+12,p.gold);}
  }
  // Two broad decks and the little enclosed summit platform.
  r(x-9,107,19,6,p.gold);r(x-10,106,21,2,p.goldLight);r(x-6,101,13,5,p.goldShadow);
  r(x-22,177,45,5,p.gold);r(x-24,175,49,3,p.goldLight);r(x-21,182,43,3,p.goldShadow);
  for(let xx=x-20;xx<x+21;xx+=4)r(xx,178,1,3,p.goldLight);
  r(x-38,220,77,8,p.gold);r(x-40,218,81,3,p.goldLight);r(x-35,228,71,3,p.goldShadow);
  for(let xx=x-35;xx<x+36;xx+=5)r(xx,222,2,3,p.goldShadow);
  // Arch springing follows a half-ellipse; each leg has its own open lattice.
  const inner=(y:number)=>6+40*Math.sqrt(Math.max(0,1-((291-y)/60)**2));
  for(let y=232;y<291;y++) {const w=inner(y);r(x-w,y,2,1,p.gold);r(x+w-1,y,2,1,p.goldLight);}
  for(let y=236;y<285;y+=12) {
    const a=half(y),b=half(y+11),c=inner(y),d=inner(y+11);
    line(r,x-a+2,y,x-d,y+11,p.gold);line(r,x-c,y,x-b+1,y+11,p.gold);
    line(r,x+a,y,x+d,y+11,p.gold);line(r,x+c,y,x+b,y+11,p.gold);
  }
  r(x-67,291,23,4,p.stone);r(x+45,291,23,4,p.stone);
}

function london(r:PixelRect,p:NightCityPalette) {
  const x=128;
  // Elizabeth Tower, with a receding side, Gothic belfry and four corner spires.
  polygon(r,[[x+25,135],[x+39,128],[x+39,289],[x+25,297]],p.goldShadow);
  r(x-27,143,53,151,p.gold);r(x-30,289,60,7,p.goldLight);
  for(let yy=213;yy<286;yy+=18) {
    r(x-26,yy,51,2,p.goldShadow);r(x-26,yy+2,51,1,p.goldLight);
    for(const xx of [-16,-3,10]){r(x+xx,yy+5,6,10,p.goldShadow);polygon(r,[[x+xx,yy+5],[x+xx+3,yy+2],[x+xx+6,yy+5]],p.goldShadow);r(x+xx+1,yy+5,1,8,p.stone);}
    polygon(r,[[x+28,yy],[x+38,yy-5],[x+38,yy-3],[x+28,yy+2]],p.gold);
  }
  for(const xx of [-26,-21,21,25]){r(x+xx,140,2,149,p.goldLight);r(x+xx+2,144,1,144,p.goldShadow);}
  // Clock surround and deep black face with gilt rim and ivory hour marks.
  r(x-27,151,53,54,p.goldShadow);r(x-25,153,49,50,p.gold);
  for(const xx of [-24,19])for(const yy of [154,196]){r(x+xx,yy,5,5,p.goldLight);r(x+xx+2,yy+1,1,3,p.goldShadow);}
  oval(r,x,178,21,22,p.goldLight);oval(r,x,178,19,20,p.goldShadow);oval(r,x,178,17,18,p.stoneLight);
  oval(r,x,178,15,16,p.stone);oval(r,x,178,14,15,p.stoneLight);
  for(let i=0;i<12;i++) {const a=i*Math.PI/6,xx=x+Math.sin(a)*13,yy=178-Math.cos(a)*14;line(r,xx,yy,xx-Math.sin(a)*3,yy+Math.cos(a)*3,p.goldShadow);}
  line(r,x,178,x-1,167,p.towerShadow,2);line(r,x,178,x+9,181,p.towerShadow,2);r(x-1,177,3,3,p.goldShadow);
  r(x-29,204,59,3,p.goldLight);r(x-27,207,55,4,p.goldShadow);
  // Belfry louvres sit below the steep, ribbed slate spire.
  r(x-23,119,47,27,p.gold);r(x-27,145,55,5,p.goldLight);
  for(const xx of [-16,-3,10]) {
    polygon(r,[[x+xx,140],[x+xx,123],[x+xx+3,119],[x+xx+7,123],[x+xx+7,140]],p.goldShadow);
    for(let yy=125;yy<139;yy+=3)r(x+xx+1,yy,5,1,p.stoneDark);
  }
  polygon(r,[[x-25,119],[x-18,102],[x-13,97],[x-7,77],[x,58],[x+7,77],[x+13,97],[x+18,102],[x+25,119]],p.stoneDark);
  polygon(r,[[x-25,119],[x-18,102],[x-13,97],[x-7,77],[x,58],[x,119]],p.stone);
  path(r,[[x-25,119],[x-18,102],[x-13,97],[x-7,77],[x,58],[x+7,77],[x+13,97],[x+18,102],[x+25,119]],p.goldLight);
  for(const xx of [-12,-5,5,12])line(r,x,61,x+xx*1.8,118,p.gold);
  for(const [yy,w] of [[97,28],[104,36],[114,46]] as const)r(x-w/2,yy,w,2,p.gold);
  r(x,43,1,16,p.goldLight);r(x-3,48,7,1,p.gold);
  for(const xx of [-29,27]) {
    r(x+xx,121,3,29,p.goldLight);polygon(r,[[x+xx-2,122],[x+xx+1,108],[x+xx+4,122]],p.goldLight);r(x+xx+1,104,1,6,p.gold);
  }
  // A quiet piece of Westminster ties the tower into its setting.
  r(33,255,61,39,p.goldShadow);r(33,254,61,3,p.gold);
  for(let xx=38;xx<92;xx+=12){r(xx,248,3,45,p.gold);polygon(r,[[xx-1,250],[xx+1,239],[xx+4,250]],p.gold);r(xx+5,265,5,13,p.far);}
}

function sydney(r:PixelRect,p:NightCityPalette) {
  // Rounded shell segments, not triangular sails. Ribs fan out from each heel.
  // The view looks along the harbour toward the two offset groups of shells.
  r(10,292,238,10,p.farEdge);r(20,294,30,1,p.window);r(181,298,45,1,p.window);
  polygon(r,[[22,267],[223,263],[239,276],[229,288],[27,288],[12,280]],p.stoneDark);
  polygon(r,[[22,265],[214,262],[235,274],[28,278],[13,275]],p.goldShadow);
  r(34,277,183,3,p.stone);r(41,282,171,2,p.gold);
  const shell=(left:number,peakX:number,peakY:number,right:number,baseY:number,light:boolean)=>{
    const top:Point=[peakX,peakY],heel:Point=[right,baseY],start:Point=[left,baseY];
    const outer=curve(start,[left-7,baseY-62],[peakX-43,peakY+21],top);
    const back=curve(top,[peakX+10,peakY+48],[right-10,baseY-27],heel);
    polygon(r,[...outer,...back],light?p.stoneLight:p.stone);
    const ridge=curve(top,[peakX+5,peakY+48],[right-28,baseY-20],[right-17,baseY]);
    polygon(r,[...ridge,...back.slice().reverse()],light?p.stone:p.stoneDark);
    path(r,outer,light?p.stoneLight:p.stone);path(r,back,p.stoneDark);
    for(let i=1;i<6;i++) {
      const end=left+(right-left)*i/6;
      path(r,curve(top,[peakX-30+(i-3)*4,peakY+27],[end-17,baseY-44],[end,baseY]),light?p.stone:p.stoneDark);
    }
    // Sparse tile courses clipped into the shell interior.
    for(let i=8;i<outer.length-4;i+=4) {const [xx,yy]=outer[i];r(xx+3,yy+2,3,1,light?p.stoneLight:p.stone);}
  };
  // Back hall first; front hall overlaps it, as it does in the harbour view.
  shell(76,142,146,223,263,false);shell(114,176,180,234,266,false);
  shell(20,81,116,142,265,true);shell(62,124,153,176,265,true);shell(109,165,190,214,267,true);shell(160,206,222,239,270,true);
  // Dark glass beneath the shell ends with a radial mullion fan.
  polygon(r,[[27,263],[58,238],[72,266]],p.far);
  for(let i=0;i<4;i++)line(r,56,243,32+i*10,265,p.goldShadow);
  polygon(r,[[117,263],[145,247],[163,267]],p.far);
  for(let i=0;i<4;i++)line(r,144,249,122+i*11,265,p.goldShadow);
  path(r,[[21,267],[218,269],[238,274]],p.stoneLight,2);
}

function cairo(r:PixelRect,p:NightCityPalette) {
  // Khufu and Khafre are close in size; Menkaure is smaller. Broad shaded
  // faces, Khafre's surviving cap and staggered joints distinguish real masonry.
  polygon(r,[[0,251],[72,245],[151,254],[230,242],[318,249],[384,245],[384,318],[0,318]],p.sandShadow);
  const pyramid=(left:number,peak:number,top:number,right:number,base:number,cap=false)=>{
    const seam=peak+(right-peak)*.25;
    polygon(r,[[left,base],[peak,top],[right,base]],p.goldShadow);
    polygon(r,[[left,base],[peak,top],[seam,base]],p.gold);
    line(r,left,base,peak,top,p.goldLight);
    for(let y=top+8,row=0;y<base;y+=5,row++) {
      const t=(y-top)/(base-top),a=peak-(peak-left)*t,b=peak+(seam-peak)*t,c=peak+(right-peak)*t;
      r(Math.ceil(a)+1,y,Math.max(0,Math.floor(b-a)-1),1,p.goldShadow);
      r(Math.ceil(b),y,Math.max(0,Math.floor(c-b)),1,p.sandShadow);
      // Broken offsets, with fewer blocks at the distant apex.
      for(let xx=Math.ceil(a)+4+(row%2)*6;xx<b-3;xx+=12)r(xx,y+1,1,3,p.goldLight);
    }
    if(cap){const yy=top+35,t=(yy-top)/(base-top);polygon(r,[[peak,top],[peak-(peak-left)*t,yy],[peak+(seam-peak)*t,yy]],p.stoneLight);polygon(r,[[peak,top],[peak+(seam-peak)*t,yy],[peak+(right-peak)*t,yy]],p.stone);}
  };
  // Wide bases keep the approximately 52-degree slopes recognizable. A wider
  // scenery tile leaves the small third pyramid fully clear of its neighbours.
  pyramid(11,103,132,197,249);pyramid(142,219,146,304,247,true);pyramid(273,315,184,358,239);
  // Low mastabas and a sand ridge, rather than three identical gold triangles.
  polygon(r,[[0,252],[29,245],[80,251],[140,247],[211,252],[290,242],[384,249],[384,318],[0,318]],p.sandShadow);
  r(28,254,25,6,p.goldShadow);polygon(r,[[28,254],[35,250],[59,250],[53,254]],p.gold);r(67,262,32,4,p.goldShadow);
  for(const [xx,yy,w] of [[9,276,22],[52,280,29],[120,271,21],[214,278,26],[315,269,25]])r(xx,yy,w,1,p.goldShadow);
}

function rio(r:PixelRect,p:NightCityPalette) {
  // Christ the Redeemer: a small bowed head, open palms, broad draped sleeves
  // and an angular, tapering Art Deco robe above Corcovado's granite summit.
  polygon(r,[[20,315],[36,299],[48,287],[64,282],[78,264],[89,257],[98,253],[106,251],[114,248],[139,248],[151,254],[166,264],[177,282],[193,292],[209,307],[226,316]],p.farEdge);
  polygon(r,[[20,315],[48,287],[64,282],[81,263],[100,254],[90,276],[81,285],[84,295],[68,316]],p.near);
  polygon(r,[[139,250],[150,254],[165,266],[176,283],[192,294],[207,307],[215,316],[180,316],[165,296],[161,281]],p.near);
  path(r,[[149,259],[154,272],[165,284],[167,296]],p.roof);
  path(r,[[76,283],[71,297],[58,308]],p.roof);
  // Low plinth, with a visible front and receding right edge.
  polygon(r,[[108,239],[146,239],[151,243],[151,250],[108,250]],p.stoneDark);
  r(107,238,37,4,p.stone);r(104,248,45,3,p.stone);r(102,252,50,4,p.stoneDark);
  // Body silhouette: the robe falls from the shoulders in heavy planar folds.
  polygon(r,[[115,130],[139,130],[146,147],[141,171],[142,190],[150,235],[145,240],[110,240],[105,236],[114,189],[113,169],[108,148]],p.stoneDark);
  polygon(r,[[119,134],[134,134],[139,147],[134,168],[135,190],[143,236],[115,236],[121,190],[118,168],[113,148]],p.stone);
  polygon(r,[[123,138],[128,141],[125,169],[128,184],[121,217],[118,235],[112,236],[117,202],[118,185],[117,165]],p.stoneLight);
  polygon(r,[[130,139],[134,139],[134,158],[130,177],[135,196],[141,235],[135,235],[129,203],[125,185],[128,168]],p.stoneLight);
  polygon(r,[[137,152],[141,148],[137,172],[139,193],[145,225],[142,232],[134,192],[133,178]],p.stoneDark);
  // Drape crosses the chest and continues into the long vertical robe seams.
  path(r,[[116,148],[123,157],[129,158],[136,150]],p.stoneLight);
  path(r,[[117,156],[123,164],[130,164],[134,160]],p.stoneDark);
  path(r,[[124,174],[128,181],[133,176]],p.stoneDark);
  path(r,[[119,201],[115,231]],p.stoneDark);
  path(r,[[130,199],[133,228]],p.stoneDark);
  // Arms are long sculpted sleeves with an irregular lower contour. The palms
  // face forward and fingers hang gently downward rather than forming fists.
  polygon(r,[[64,139],[76,137],[99,135],[114,131],[121,133],[122,142],[111,150],[95,149],[77,147],[65,146]],p.stoneDark);
  polygon(r,[[66,138],[97,136],[114,132],[119,135],[114,142],[100,144],[77,143],[66,142]],p.stoneLight);
  polygon(r,[[69,143],[97,144],[112,142],[116,140],[111,146],[96,147],[78,145]],p.stone);
  polygon(r,[[133,132],[140,132],[154,135],[178,137],[191,139],[191,146],[177,148],[153,149],[139,146],[132,141]],p.stoneDark);
  polygon(r,[[136,133],[141,134],[157,137],[179,138],[190,140],[188,143],[155,144],[140,141]],p.stoneLight);
  path(r,[[142,143],[157,146],[177,145],[186,144]],p.stone);
  // Small hands, thumbs and separated fingers at the ends of the sleeves.
  polygon(r,[[64,137],[61,138],[57,141],[56,145],[58,148],[60,149],[63,149],[66,145],[65,141]],p.stoneLight);
  r(57,146,1,4,p.stone);r(59,147,1,4,p.stoneLight);r(61,147,1,4,p.stone);r(63,146,1,3,p.stoneLight);
  polygon(r,[[190,138],[194,139],[197,142],[198,146],[196,149],[192,149],[188,145]],p.stoneLight);
  r(191,147,1,3,p.stone);r(193,148,1,3,p.stoneLight);r(195,147,1,4,p.stone);r(197,146,1,3,p.stoneLight);
  // Profile planes, hair and chin: a small bowed head, without cartoon eyes.
  r(123,123,10,11,p.stone);polygon(r,[[120,109],[123,105],[132,105],[135,108],[135,119],[132,127],[127,130],[122,126],[120,120]],p.stoneDark);
  polygon(r,[[123,109],[131,109],[133,112],[131,119],[132,122],[128,127],[124,125],[122,121],[120,120],[123,117]],p.stoneLight);
  polygon(r,[[122,108],[129,106],[133,109],[132,112],[127,111],[124,113],[124,117],[122,119],[120,119]],p.stone);
  r(123,117,3,1,p.stoneDark);r(122,119,2,3,p.stone);r(124,124,5,1,p.stone);r(125,126,4,2,p.stoneDark);
  path(r,[[133,111],[134,119],[132,126]],p.stone,2);
  polygon(r,[[122,132],[126,135],[130,133],[133,131],[135,135],[131,141],[126,140],[121,136]],p.stoneLight);
  // The toes peek from beneath the hem, onto a narrow stone pedestal.
  r(115,236,10,3,p.stoneLight);r(134,236,8,3,p.stoneLight);
}

export function drawWorldLandmark(city:Exclude<CityId,'tokyo'>,r:PixelRect,p:NightCityPalette):void {
  const painters={bangkok,'new-york':liberty,paris:eiffel,london,sydney,cairo,rio};
  painters[city](r,p);
}
