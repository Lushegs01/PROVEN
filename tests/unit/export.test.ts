import {describe,it,expect,vi,beforeEach} from 'vitest';

const me='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
// A tiny in-memory stand-in for the Supabase query builder: select().eq() and select().in().
let tables:Record<string,Record<string,unknown>[]>={};
const queried:string[]=[];
function from(table:string){return {select(columns:string){queried.push(`${table}:${columns}`);const rows=tables[table]||[];const pick=(r:Record<string,unknown>)=>columns==='*'?r:Object.fromEntries(columns.split(',').map(c=>[c,r[c]]));return {
  eq:async(column:string,value:unknown)=>({data:rows.filter(r=>r[column]===value).map(pick),error:null}),
  in:async(column:string,values:unknown[])=>({data:rows.filter(r=>values.includes(r[column])).map(pick),error:null}),
}}}}
vi.mock('@/lib/supabase/server',()=>({authenticated:async()=>({db:{from},user:{id:me,email:'student@example.test',created_at:'2026-01-01T00:00:00Z'}})}));
const {GET}=await import('../../src/app/api/export/route');

beforeEach(()=>{queried.length=0;tables={
  profiles:[{id:me,full_name:'Ada'},{id:other,full_name:'Someone else'}],
  journey_records:[{id:'r1',user_id:me},{id:'r2',user_id:other}],
  record_revisions:[{id:'rev1',record_id:'r1'},{id:'rev2',record_id:'r2'}],
  evidence:[{id:'e1',user_id:me},{id:'e2',user_id:other}],
  verification_requests:[{id:'v1',requester_id:me},{id:'v2',requester_id:other}],
  verification_decisions:[{id:'d1',request_id:'v1'},{id:'d2',request_id:'v2'}],
  credentials:[{id:'c1',subject_id:me},{id:'c2',subject_id:other}],
  credential_status_history:[{id:'h1',credential_id:'c1'},{id:'h2',credential_id:'c2'}],
  applications:[{id:'a1',user_id:me},{id:'a2',user_id:other}],
  interviews:[{id:'i1',application_id:'a1'},{id:'i2',application_id:'a2'}],
  application_history:[{id:'ah1',application_id:'a1'}],
  share_links:[{id:'s1',user_id:me,token_hash:'secret-hash',record_ids:['r1'],expires_at:'x',revoked_at:null,created_at:'y'}],
  notifications:[{id:'n1',user_id:me},{id:'n2',user_id:other}],
}});

describe('professional passport export',()=>{
  it('includes linked history, decisions and interviews, and only the requester’s rows',async()=>{
    const body=await (await GET()).json();
    expect(body.journey_records.map((r:{id:string})=>r.id)).toEqual(['r1']);
    expect(body.record_revisions.map((r:{id:string})=>r.id)).toEqual(['rev1']);
    expect(body.evidence.map((r:{id:string})=>r.id)).toEqual(['e1']);
    expect(body.verification_decisions.map((r:{id:string})=>r.id)).toEqual(['d1']);
    expect(body.credential_status_history.map((r:{id:string})=>r.id)).toEqual(['h1']);
    expect(body.interviews.map((r:{id:string})=>r.id)).toEqual(['i1']);
    expect(body.notifications.map((r:{id:string})=>r.id)).toEqual(['n1']);
    expect(body.account.email).toBe('student@example.test');
  });
  it('never exports share link token hashes',async()=>{const text=await (await GET()).text();expect(text).not.toContain('secret-hash');expect(text).toContain('"s1"')});
  it('returns an empty list, not an error, when there is nothing linked',async()=>{tables.applications=[];const body=await (await GET()).json();expect(body.interviews).toEqual([]);expect(queried.some(q=>q.startsWith('interviews:'))).toBe(false)});
});
