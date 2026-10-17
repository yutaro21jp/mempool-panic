// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {ScoreClient} from '../src/score/client';
beforeEach(()=>{localStorage.clear();vi.stubGlobal('fetch',vi.fn().mockImplementation(async()=>Response.json({entries:[]})));});
afterEach(()=>{vi.unstubAllGlobals();});
describe('public and owned score reads',()=>{
  it('keeps owner credentials off shared leaderboard reads and includes them on fresh owned reads and writes',async()=>{
    const client=new ScoreClient();await client.board();await client.challenge();await client.board(true);await client.start('a'.repeat(32),42);
    const calls=vi.mocked(fetch).mock.calls;
    expect(calls.map(([url])=>url)).toEqual(['/api/leaderboard','/api/challenge','/api/leaderboard?fresh=1','/api/runs/start']);
    for(const index of [0,1])expect(new Headers(calls[index][1]?.headers).has('Authorization')).toBe(false);
    for(const index of [2,3])expect(new Headers(calls[index][1]?.headers).get('Authorization')).toBe(`Bearer ${client.token}`);
  });
});
