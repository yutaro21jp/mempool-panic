import { describe, expect, it } from 'vitest';
import { advanceCourier, courierSpeed, createCourier, isRushSection, jumpCourier, nextCourierPlatform, visiblePackets } from '../src/core/courier';
import { bodyScale, EFFECT_KINDS, effectFor, envelopeSize, stackEffect, tempoScale, type TxEffect } from '../src/core/tx-effects';
import { GROUND_Y, RUNNER_SIZE, STEP_MS } from '../src/core/runner';

// After the speed ramp, terrain repeats at lcm(24,11,7,36) = 5544 platforms.
// Sample the actual fixed-step engine once per motion profile, then intersect
// legal takeoff intervals with its airborne pickup and landing intervals.
// Body sizes share a floor hitbox but have different pickup reach.
const PERIOD=5544;
const effects:(TxEffect|undefined)[]=[undefined,...EFFECT_KINDS.flatMap(kind=>[effectFor(kind),{...effectFor(kind),level:2 as const}])];
const cache=new Map<string,{distance:number;samples:{x:number;feet:number}[]}>();
function flight(index:number,blend:number,effect?:TxEffect) {
  const base=courierSpeed({landedIndex:index,rushBlend:blend}),key=`${base}:${tempoScale(effect)}`;
  const saved=cache.get(key);if(saved)return saved;
  let state=createCourier();
  state.landedIndex=index;state.rushBlend=blend;state.x=80;
  state.platforms=[{index,x:0,width:10000,top:GROUND_Y,confirmed:false}];
  if(effect)state.effect={...effect,expiresAt:100000};
  state=jumpCourier(state,0);const samples:{x:number;feet:number}[]=[];
  do{state=advanceCourier(state,state.elapsedMs+STEP_MS);samples.push({x:state.x-80,feet:state.y+RUNNER_SIZE});}while(!state.grounded && state.elapsedMs<2000);
  expect(state.grounded).toBe(true);
  const result={distance:state.x-80,samples};cache.set(key,result);return result;
}

describe('generated course fairness',()=>{
  it('keeps all envelope shapes vertically reachable with all nine active effect states, including SMALL ×2',()=>{
    for(const effect of effects)for(const kind of EFFECT_KINDS){
      const arc=flight(40,0,effect),size=envelopeSize(effectFor(kind));
      for(const height of [92,112]){
        const reachable=arc.samples.filter(({feet})=>GROUND_Y-height+size.height/2>=feet-38*bodyScale(effect) && GROUND_Y-height-size.height/2<=feet);
        expect(reachable.length,`${JSON.stringify(effect)} → ${kind} at ${height}`).toBeGreaterThan(1);
      }
    }
  });
  it('has a reachable takeoff interval for every gap and gap pickup over the full terrain period, at every effect strength',()=>{
    let current=createCourier().platforms[0];
    const geometry=new Map<number,string>();
    for(let n=0;n<PERIOD+76;n++){
      current={...current,x:0};const next=nextCourierPlatform(current),gap=next.x-current.width;
      const shape=`${current.width}:${gap}:${next.width}`;
      if(n>=40)geometry.set(n,shape);
      if(n>=PERIOD+40)expect(shape).toBe(geometry.get(n-PERIOD));
      // Include the residual rush speed while leaving PANIC as well as entering.
      const blends=[0,.5,1];
      for(const blend of blends)for(const effect of effects){
        const arc=flight(current.index,blend,effect);
        // The runner remains grounded while its fixed 20-unit floor hitbox
        // overlaps the edge. Do not discard those legal edge takeoffs.
        const low=Math.max(-RUNNER_SIZE/2+1,arc.distance-gap-next.width-RUNNER_SIZE/2+1);
        const high=Math.min(current.width-1,arc.distance-gap+RUNNER_SIZE/2-1);
        expect(high-low,`no safe landing at ${n}, ${JSON.stringify(effect)}, rush ${blend}`).toBeGreaterThan(4);
        if(next.index%3!==0){
          const reach=courierSpeed({landedIndex:current.index,rushBlend:isRushSection(current.index)?1:0})*.512;
          const offset=next.index%3===2 && next.index>=6 && gap<reach*.72?36:0;
          const target=gap/2+offset,height=next.index%3===2?112:92;
          for(const kind of EFFECT_KINDS){
            const size=envelopeSize(effectFor(kind)),radius=RUNNER_SIZE/2*bodyScale(effect)+size.width/2;
            let window=0;
            for(const sample of arc.samples){
              if(GROUND_Y-height+size.height/2<sample.feet-38*bodyScale(effect) || GROUND_Y-height-size.height/2>sample.feet)continue;
              window=Math.max(window,Math.min(high,sample.x-target+radius)-Math.max(low,sample.x-target-radius));
            }
            expect(window,`unreachable ${kind} at gap ${n}, ${JSON.stringify(effect)}, rush ${blend}`).toBeGreaterThan(4);
          }
        }
      }
      current=next;
    }
  },30000);
  it('can collect each long-platform envelope and still take off safely toward the next platform for every effect combination',()=>{
    let current=createCourier().platforms[0];const state=createCourier(),seen=new Set<string>();
    for(let n=0;n<PERIOD+40;n++){
      current={...current,x:0};const next=nextCourierPlatform(current);
      state.platforms=[current,next];
      const inside=visiblePackets(state).filter(p=>p.interior && p.platformIndex===current.index);
      if(inside.length){
        for(const blend of [0,.5,1]){
          const geometry=`${courierSpeed({landedIndex:current.index,rushBlend:blend})}:${current.width}:${next.x-current.width}:${next.width}:${inside.map(p=>p.x).join(',')}`;
          if(seen.has(geometry))continue;seen.add(geometry);
          for(const initial of effects)for(const first of EFFECT_KINDS)for(const second of inside.length===2?EFFECT_KINDS:[first]){
            let entry=4,effect=initial;
            const kinds=[first,second];
            for(const [i,packet] of inside.entries()){
              const arc=flight(current.index,blend,effect),shape=envelopeSize(effectFor(kinds[i]));
              const radius=RUNNER_SIZE/2*bodyScale(effect)+shape.width/2;
              let takeoff=Infinity;
              for(const sample of arc.samples){
                if(packet.y+shape.height/2<sample.feet-38*bodyScale(effect) || packet.y-shape.height/2>sample.feet)continue;
                const low=Math.max(entry,packet.x-sample.x-radius);
                const high=Math.min(current.width+RUNNER_SIZE/2-1-arc.distance,packet.x-sample.x+radius);
                if(high-low>4)takeoff=Math.min(takeoff,low);
              }
              expect(Number.isFinite(takeoff),`no interior path at ${n}, ${JSON.stringify(initial)}, ${first}/${second}`).toBe(true);
              // Reserve a complete input step rather than assuming a perfect
              // continuous-coordinate takeoff at the boundary of an interval.
              entry=takeoff+arc.distance+4;effect=stackEffect(effectFor(kinds[i]),effect);
            }
            const arc=flight(current.index,blend,effect);
            const low=Math.max(entry,next.x-RUNNER_SIZE/2+1-arc.distance);
            const high=Math.min(current.width+RUNNER_SIZE/2-1,next.x+next.width+RUNNER_SIZE/2-1-arc.distance);
            expect(high-low,`trapped after interiors at ${n}, ${JSON.stringify(initial)}, ${first}/${second}`).toBeGreaterThan(4);
          }
        }
      }
      current=next;
    }
  },30000);
});
