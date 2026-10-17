export type MusicScene = 'title' | 'run' | 'panic' | 'none';
export const musicTempo = { title:96, run:132, panic:156 } as const;
// Original eight-bar A-minor theme. Zero is a rest; no sampled music assets.
const melody = [
  [76,0,79,0,81,79,76,74], [72,0,74,76,79,76,74,0],
  [77,0,81,0,84,81,79,77], [79,0,83,81,79,76,74,0],
  [76,79,81,0,84,83,81,79], [76,0,74,72,74,76,79,0],
  [77,81,79,77,76,74,72,0], [74,0,79,0,83,81,79,0],
];
const roots = [45,48,41,43,45,48,41,43];
const chords = [[57,60,64],[60,64,67],[53,57,60],[55,59,62]];
export interface MusicNote { midi:number; voice:'lead'|'bass'|'arp'; length:number; volume:number }
export function musicNotes(scene:Exclude<MusicScene,'none'>,step:number):MusicNote[] {
  const bar=Math.floor(step/8)%8,beat=step%8,result:MusicNote[]=[];
  const note=melody[bar][beat];
  if(note)result.push({midi:note,voice:'lead',length:scene==='panic'?.55:.82,volume:scene==='title'?.004:.006});
  if(beat%2===0)result.push({midi:roots[bar]+(beat===4?12:0),voice:'bass',length:1.5,volume:.012});
  if(scene!=='title' && (scene==='panic' || beat%2===1))result.push({midi:chords[bar%4][beat%3]+12,voice:'arp',length:.35,volume:scene==='panic'?.0025:.002});
  return result;
}
