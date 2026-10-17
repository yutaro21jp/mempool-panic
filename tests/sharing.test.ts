// @vitest-environment jsdom
import {describe,expect,it} from 'vitest';
import {publicShareUrl,scoreShareLink} from '../src/flow/sharing';
describe('X score sharing',()=>{
  it('composes the actual localized score and never includes private/local run data',()=>{
    const url=new URL(scoreShareLink('en',94,49,true,'https://arcade.example/?token=secret#bitcoin/fees'));
    expect(url.origin).toBe('https://twitter.com');expect(url.pathname).toBe('/intent/tweet');
    expect(url.searchParams.get('text')).toContain('New best!');expect(url.searchParams.get('text')).toContain('94');expect(url.searchParams.get('text')).toContain('49 TXs');
    expect(url.searchParams.get('url')).toBe('https://arcade.example/');expect(url.href).not.toContain('secret');
    const ja=new URL(scoreShareLink('ja',4,3,false,'http://127.0.0.1:5191/?play=1'));
    expect(ja.searchParams.has('url')).toBe(false);expect(ja.searchParams.get('text')).toContain('4点');expect(ja.searchParams.get('text')).not.toContain('自己ベスト更新');
  });
  it('omits loopback and LAN addresses until a public URL exists',()=>{
    for(const url of ['http://localhost:5173','http://192.168.1.2:5173','http://10.0.0.2','http://172.20.0.1','javascript:alert(1)'])expect(publicShareUrl(url)).toBeUndefined();
    expect(publicShareUrl('https://arcade.example/?play=1#leaderboard')).toBe('https://arcade.example/');
  });
});
