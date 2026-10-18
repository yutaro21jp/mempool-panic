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
  it('coalesces overlapping reads while keeping public/fresh requests and subsequent payment checks separate',async()=>{
    let resolve!:(response:Response)=>void;
    vi.mocked(fetch).mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
    const client=new ScoreClient(),first=client.board(),second=client.board();
    expect(fetch).toHaveBeenCalledOnce();
    await client.board(true);expect(fetch).toHaveBeenCalledTimes(2);
    resolve(Response.json({entries:[]}));await Promise.all([first,second]);
    await client.board();expect(fetch).toHaveBeenCalledTimes(3);
    await Promise.all([client.status('invoice-1'),client.status('invoice-1')]);
    expect(fetch).toHaveBeenCalledTimes(4);
    await client.status('invoice-1');expect(fetch).toHaveBeenCalledTimes(5);
    await Promise.all([client.start('a'.repeat(32),42),client.start('a'.repeat(32),42)]);
    expect(fetch).toHaveBeenCalledTimes(7);
  });
  it('allows a failed shared read to be retried and keeps clients isolated',async()=>{
    vi.mocked(fetch).mockRejectedValueOnce(new Error('Offline'));
    const client=new ScoreClient();
    await expect(Promise.all([client.board(),client.board()])).rejects.toThrow('Offline');
    expect(fetch).toHaveBeenCalledOnce();
    await client.board();expect(fetch).toHaveBeenCalledTimes(2);
    await Promise.all([client.board(true),new ScoreClient().board(true)]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
