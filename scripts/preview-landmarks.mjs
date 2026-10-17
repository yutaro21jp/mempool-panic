// Diagnostic Canvas-art previews only: this does not simulate browser layout.
import {mkdir} from 'node:fs/promises';
import {createArtRuntime} from './lib/art-runtime.mjs';
const {RunRenderer,createCourier,cities,ArtCanvas,sharp}=await createArtRuntime();
await mkdir('output/art',{recursive:true});
const mobile=[];
for(const city of cities) {
  for(const [name,width,targetWidth,targetHeight] of [['desktop',1040,1040,340],['mobile',592,366,210]]) {
    const canvas=new ArtCanvas();canvas.clientWidth=width;canvas.clientHeight=340;
    const renderer=new RunRenderer(canvas);renderer.draw(createCourier(1),false,true,{city:city.id,landmarkDistance:0});
    const native=await sharp(Buffer.from(canvas.svg())).png().toBuffer();
    const png=await sharp(native).resize(targetWidth,targetHeight,{kernel:'nearest'}).png().toBuffer();
    await sharp(png).toFile(`output/art/${city.id}-${name}.png`);
    if(name==='mobile')mobile.push({input:png,left:(mobile.length%4)*366,top:Math.floor(mobile.length/4)*234});
  }
}
await sharp({create:{width:1464,height:468,channels:4,background:'#101b2e'}}).composite(mobile).png().toFile('output/art/all-cities-mobile.png');
console.log('Wrote eight desktop and eight portrait Canvas-art previews (not browser screenshots).');
