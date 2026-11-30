import {describe,it,expect,vi,beforeEach} from 'vitest';

const rpc=vi.fn(async(..._args:unknown[])=>({data:'token',error:null}));
vi.mock('@/lib/supabase/server',()=>({authenticated:async()=>({db:{rpc,from:()=>{throw new Error('not used')}},user:{id:'11111111-1111-4111-8111-111111111111'}})}));
const workflow=await import('../../src/app/api/workflow/route');
const issue=await import('../../src/app/api/credentials/issue/route');

const post=(body:unknown)=>new Request('http://localhost/api',{method:'POST',headers:{origin:'http://localhost',host:'localhost','content-type':'application/json'},body:JSON.stringify(body)});
const record='33333333-3333-4333-8333-333333333333';
beforeEach(()=>rpc.mockClear());

describe('share link lifetime',()=>{
  it('turns a chosen number of days into an expiry for create_share',async()=>{
    const before=Date.now();
    const response=await workflow.POST(post({action:'share',selected:[record],expires_in_days:'7'}));
    expect(response.status).toBe(200);
    const [name,args]=rpc.mock.calls[0] as [string,{selected:string[];expires:string}];
    expect(name).toBe('create_share');expect(args.selected).toEqual([record]);
    const days=(new Date(args.expires).getTime()-before)/86400000;expect(days).toBeGreaterThan(6.99);expect(days).toBeLessThan(7.01);
  });
  it('keeps the 30-day option a few minutes under the database limit',async()=>{const before=Date.now();await workflow.POST(post({action:'share',selected:[record],expires_in_days:'30'}));const [,args]=rpc.mock.calls[0] as [string,{expires:string}];const ms=new Date(args.expires).getTime()-before;expect(ms).toBeLessThan(30*86400000-4*60000);expect(ms).toBeGreaterThan(30*86400000-6*60000)});
  it('rejects lifetimes over 30 days',async()=>{expect((await workflow.POST(post({action:'share',selected:[record],expires_in_days:'45'}))).status).toBe(400);expect(rpc).not.toHaveBeenCalled()});
});

describe('credential validity date',()=>{
  const body=(valid_until:string)=>({record_id:record,organisation_id:record,valid_until});
  it('accepts a plain date from the date picker',async()=>{
    const response=await issue.POST(post(body(new Date(Date.now()+30*86400000).toISOString().slice(0,10))));
    // Passing validation reaches the signing-configuration check, which is unconfigured in tests.
    expect(response.status).toBe(503);
  });
  it('rejects a date in the past',async()=>expect((await issue.POST(post(body('2020-01-01')))).status).toBe(400));
});
