import {describe,it,expect,vi,beforeEach} from 'vitest';
import {setupSteps} from '../../src/lib/onboarding';

type Call={table:string;op:string;values?:unknown;filters:[string,string,unknown][]};
const calls:Call[]=[];let rows:unknown[]=[{id:'x'}];
const rpc=vi.fn(async(..._args:unknown[])=>({data:null,error:null}));
function from(table:string){const call:Call={table,op:'',filters:[]};calls.push(call);
  const chain={insert:(v:unknown)=>{call.op='insert';call.values=v;return chain},update:(v:unknown)=>{call.op='update';call.values=v;return chain},delete:()=>{call.op='delete';return chain},
    eq:(c:string,v:unknown)=>{call.filters.push(['eq',c,v]);return chain},neq:(c:string,v:unknown)=>{call.filters.push(['neq',c,v]);return chain},select:()=>chain,
    then:(resolve:(r:unknown)=>void)=>resolve({data:rows,error:null})};return chain}
const user='11111111-1111-4111-8111-111111111111';
vi.mock('@/lib/supabase/server',()=>({authenticated:async()=>({db:{rpc,from},user:{id:user}})}));
const workflow=await import('../../src/app/api/workflow/route');
const post=(body:unknown)=>workflow.POST(new Request('http://localhost/api',{method:'POST',headers:{origin:'http://localhost',host:'localhost','content-type':'application/json'},body:JSON.stringify(body)}));
const aid='33333333-3333-4333-8333-333333333333',org='44444444-4444-4444-8444-444444444444';
beforeEach(()=>{rpc.mockClear();calls.length=0;rows=[{id:'x'}]});
const entry={institution_name:'University of Lagos',programme:'BSc Computer Science',start_date:'2022-09-01'};

describe('education entries',()=>{
  it('adds an entry with an optional end date',async()=>{
    expect((await post({action:'affiliation',...entry,end_date:''})).status).toBe(200);
    expect(calls[0]).toMatchObject({table:'affiliations',op:'insert',values:{user_id:user,...entry,end_date:null}});
  });
  it('rejects an end date before the start date',async()=>{
    const r=await post({action:'affiliation',...entry,end_date:'2021-01-01'});
    expect(r.status).toBe(400);expect(calls).toHaveLength(0);
  });
  it('edits only the signed-in person’s entry and reports a missing one',async()=>{
    expect((await post({action:'affiliation_update',aid,...entry,end_date:'2026-07-01'})).status).toBe(200);
    expect(calls[0].filters).toEqual([['eq','id',aid],['eq','user_id',user]]);
    rows=[];expect((await post({action:'affiliation_update',aid,...entry})).status).not.toBe(200);
  });
  it('will not delete an entry that is waiting for confirmation',async()=>{
    expect((await post({action:'affiliation_delete',aid})).status).toBe(200);
    expect(calls[0].filters).toContainEqual(['neq','status','Pending']);
    rows=[];const r=await post({action:'affiliation_delete',aid});expect(r.status).not.toBe(200);
    expect((await r.json()).error).toMatch(/Withdraw/);
  });
  it('sends confirmation requests and decisions to the database functions',async()=>{
    await post({action:'affiliation_verify',aid,org,verifier:org});
    expect(rpc).toHaveBeenLastCalledWith('request_affiliation_verification',{aid,org,verifier:org});
    await post({action:'affiliation_cancel',aid});expect(rpc).toHaveBeenLastCalledWith('cancel_affiliation_verification',{aid});
    await post({action:'affiliation_decide',aid,verdict:'Verified'});
    expect(rpc).toHaveBeenLastCalledWith('decide_affiliation',{aid,verdict:'Verified',note:''});
  });
  it('requires a reason when an entry is not confirmed',async()=>{
    const r=await post({action:'affiliation_decide',aid,verdict:'Not confirmed',note:'no'});
    expect(r.status).toBe(400);expect(rpc).not.toHaveBeenCalled();
  });
});

describe('first-time setup',()=>{
  it('saves the about-you step',async()=>{
    expect((await post({action:'onboarding_profile',full_name:'Ada Obi',headline:'',location:'Lagos',academic_status:'Student'})).status).toBe(200);
    expect(calls[0]).toMatchObject({table:'profiles',op:'update',values:{full_name:'Ada Obi',location:'Lagos'}});
  });
  it('finishes setup with the chosen visibility; an unticked box means not discoverable',async()=>{
    await post({action:'onboarding_finish',visibility:'private'});
    const v=calls[0].values as Record<string,unknown>;
    expect(v).toMatchObject({visibility:'private',discoverable:false});expect(typeof v.onboarded_at).toBe('string');
    calls.length=0;await post({action:'onboarding_finish',visibility:'public',discoverable:'on'});
    expect(calls[0].values).toMatchObject({visibility:'public',discoverable:true});
  });
  it('can be skipped',async()=>{
    expect((await post({action:'onboarding_dismiss'})).status).toBe(200);
    expect(Object.keys(calls[0].values as object)).toEqual(['onboarded_at']);
  });
  it('marks each step done from the profile and counts',()=>{
    expect(setupSteps({profile:{},education:0,records:0}).map(s=>s.done)).toEqual([false,false,false,false]);
    expect(setupSteps({profile:{full_name:'Ada Obi',location:'Lagos',onboarded_at:'2026-12-21'},education:1,records:2}).every(s=>s.done)).toBe(true);
    expect(setupSteps({profile:{full_name:'Ada Obi'},education:0,records:0})[0].done).toBe(false);
  });
});
