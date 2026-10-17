import { drawBadger } from './badger';
import { NightCity, readNightCityPalette } from './night-city';
import { cityForHero, readSceneryCity, rememberSceneryCity, HERO_CITY_MS, type CityId } from './cities';

/** Preserve the original three-block illustration, with Badger running on top. */
export function createTitleArt(parent: HTMLElement,onCity?:(city:CityId)=>void): { destroy(): void } {
  const canvas = document.createElement('canvas'); canvas.width = 240; canvas.height = 160; canvas.setAttribute('aria-hidden', 'true'); parent.append(canvas);
  const ctx = canvas.getContext('2d')!; ctx.imageSmoothingEnabled = false;
  const styles = getComputedStyle(document.documentElement);
  const city=new NightCity(readNightCityPalette(styles));
  const hero=parent.closest<HTMLElement>('.title-hero');
  const skyline=document.createElement('canvas');skyline.className='hero-skyline';skyline.setAttribute('aria-hidden','true');
  hero?.prepend(skyline);
  const background=skyline.getContext('2d')!;
  let cityScale=1,cityWidth=800;
  const resize=()=>{
    if(!hero)return;
    const bounds=hero.getBoundingClientRect();
    skyline.width=Math.max(1,Math.ceil(bounds.width/2));skyline.height=Math.max(1,Math.ceil(bounds.height/2));
    cityScale=Math.max(1,Math.min(bounds.height,360))/340/2;cityWidth=skyline.width/cityScale;
    background.setTransform(cityScale,0,0,cityScale,0,skyline.height-340*cityScale);background.imageSmoothingEnabled=false;
  };
  resize();
  const color = (name: string) => styles.getPropertyValue(name).trim();
  const p = { ink: color('--art-ink'), steel: color('--art-steel'), top: color('--art-steel-light'), side: color('--art-steel-dark'), orange: color('--color-orange'), light: color('--art-copper-edge'), shadow: color('--art-copper-shadow'), text: color('--color-text') };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const startingCity=readSceneryCity();
  const listeners=new AbortController();
  let frame = 0, lastPaint = -1000, elapsed=0, lastClock:number|undefined;
  let lastCity:CityId|undefined;
  const rect = (x: number, y: number, w: number, h: number, fill: string) => { ctx.fillStyle = fill; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const poly = (points: number[][], fill: string) => {
    for (let y = Math.min(...points.map(p => p[1])); y < Math.max(...points.map(p => p[1])); y++) {
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + (y + .5 - ay) * (bx - ax) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i += 2) rect(Math.ceil(xs[i] - .5), y, Math.ceil(xs[i + 1] - .5) - Math.ceil(xs[i] - .5), 1, fill);
    }
  };
  const bitcoin = ['001010000','001010000','011111100','001000110','001000110','001111100','001000110','001000011','011111110','001010000','001010000'];
  const paint = (now: number) => {
    if(document.hidden){lastClock=undefined;return;}
    if(lastClock!==undefined)elapsed+=Math.min(100,Math.max(0,now-lastClock));lastClock=now;
    if (now - lastPaint >= 50) {
      lastPaint = now; ctx.clearRect(0, 0, 240, 160);
      const location=cityForHero(motion.matches?0:elapsed,startingCity);
      if(location.id!==lastCity){lastCity=location.id;rememberSceneryCity(location.id);onCity?.(location.id);}
      if(hero)city.draw(background,cityWidth,elapsed*.012,false,motion.matches,cityWidth>700?.53:.76,location.id,(elapsed%HERO_CITY_MS)*.012);
      for (let i = 0; i < 3; i++) {
        const x = 7 + i * 79, y = 80, w = 55, h = 55, d = 14;
        const face = i === 2 ? p.orange : p.steel, top = i === 2 ? p.light : p.top, side = i === 2 ? p.shadow : p.side;
        poly([[x+3,y+h+3],[x+w+3,y+h+3],[x+w+d+5,y+h-d+1],[x+w+d+7,y+h-d+5],[x+w+5,y+h+7],[x+3,y+h+7]],p.ink);
        poly([[x-2,y-1],[x+d-1,y-d-2],[x+w+d+2,y-d-2],[x+w+d+2,y+h-d],[x+w+1,y+h+2],[x-2,y+h+2]],p.ink);
        poly([[x,y],[x+d,y-d],[x+w+d,y-d],[x+w,y]],top);
        poly([[x+w,y],[x+w+d,y-d],[x+w+d,y+h-d],[x+w,y+h]],side);
        rect(x,y,w,h,face); rect(x,y,w,1,top); rect(x,y+h-2,w,2,side);
        if (i === 2) bitcoin.forEach((row, iy) => [...row].forEach((bit, ix) => { if (bit === '1') rect(x+18+ix*2,y+16+iy*2,2,2,p.text); }));
      }
      const x = motion.matches ? 111 : 23 + elapsed % 5000 / 5000 * 193;
      let lift = 0;
      for (const start of [50,129]) if (x >= start && x <= start + 45) lift = 28 * Math.sin(Math.PI * (x-start)/45);
      const pose = motion.matches ? 0 : lift > 0 ? 3 : 1 + Math.floor(elapsed/120)%2;
      drawBadger(ctx,x,80-lift,pose,40);
    }
    if(!motion.matches)frame = requestAnimationFrame(paint);
  };
  const repaint=()=>{cancelAnimationFrame(frame);lastPaint=-1000;frame=requestAnimationFrame(paint);};
  const observer=new ResizeObserver(()=>{resize();repaint();});if(hero)observer.observe(hero);
  motion.addEventListener('change',()=>{lastClock=undefined;repaint();},{signal:listeners.signal});
  document.addEventListener('visibilitychange',()=>{lastClock=undefined;repaint();},{signal:listeners.signal});
  repaint();
  return { destroy() { cancelAnimationFrame(frame);observer.disconnect();listeners.abort();canvas.remove();skyline.remove(); } };
}
