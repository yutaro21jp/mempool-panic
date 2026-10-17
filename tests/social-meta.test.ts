import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { siteOrigin, socialTags } from '../dev/social-meta';
describe('share image metadata',()=>{
  it('uses the configured public origin, escapes tags and omits an invented domain',()=>{
    expect(siteOrigin('mempool.example/path')).toBe('https://mempool.example');
    expect(siteOrigin('https://user:secret@example.com')).toBeUndefined();
    expect(siteOrigin('javascript:alert(1)')).toBeUndefined();
    const tags=socialTags('https://mempool.example');
    expect(tags).toContain('https://mempool.example/og/mempool-panic.png');
    expect(tags).toContain('summary_large_image');expect(tags).toContain('og:image:alt');
    expect(socialTags()).not.toContain('og:url');expect(socialTags()).not.toContain('canonical');
  });
  it('ships actual landscape and square PNGs with the expected dimensions',async()=>{
    for(const [path,w,h] of [['public/og/mempool-panic.png',1200,630],['public/social/mempool-panic-square.png',1080,1080]] as const){
      const png=await readFile(path);expect(png.subarray(1,4).toString()).toBe('PNG');
      expect(png.readUInt32BE(16)).toBe(w);expect(png.readUInt32BE(20)).toBe(h);
    }
  });
});
