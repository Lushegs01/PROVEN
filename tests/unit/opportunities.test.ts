import {describe,it,expect,vi,beforeEach} from 'vitest';
import {afterCursorFilter,decodeCursor,encodeCursor,filterQuery,formatDeadline,hasFilters,opportunityFields,parseDocuments,publishable,readFilters,timeLeft} from '../../src/lib/opportunities';

const oid='11111111-1111-4111-8111-111111111111',org='22222222-2222-4222-8222-222222222222',ev1='33333333-3333-4333-8333-333333333333',ev2='44444444-4444-4444-8444-444444444444';
const calls:{kind:string;name:string;args:unknown}[]=[];
function builder(table:string){const chain={
  insert:(values:unknown)=>{calls.push({kind:'insert',name:table,args:values});return {...chain,then:(r:(v:unknown)=>void)=>r({data:null,error:null})}},
  update:(values:unknown)=>{calls.push({kind:'update',name:table,args:values});return chain},
  delete:()=>{calls.push({kind:'delete',name:table,args:null});return chain},
  eq:(c:string,v:unknown)=>{calls.push({kind:'eq',name:`${table}.${c}`,args:v});return chain},
  select:()=>chain,
  single:async()=>({data:{id:oid},error:null}),
  then:(r:(v:unknown)=>void)=>r({data:null,error:null}),
};return chain}
const db={from:builder,rpc:async(name:string,args:unknown)=>{calls.push({kind:'rpc',name,args});return {data:'new-id',error:null}}};
vi.mock('@/lib/supabase/server',()=>({authenticated:async()=>({db,user:{id:'me'}})}));
const workflow=await import('../../src/app/api/workflow/route');
const organisation=await import('../../src/app/api/organisation/route');
const post=(handler:(r:Request)=>Promise<Response>,body:unknown)=>handler(new Request('http://localhost/api',{method:'POST',headers:{origin:'http://localhost',host:'localhost','content-type':'application/json'},body:JSON.stringify(body)}));
beforeEach(()=>{calls.length=0;delete process.env.NEXT_PUBLIC_APP_URL});

describe('required documents',()=>{
  it('reads one per line, trims, collapses spaces and drops blanks and case-insensitive duplicates',()=>expect(parseDocuments(' CV \n\n  SIWES   placement letter\ncv\r\nTranscript')).toEqual(['CV','SIWES placement letter','Transcript']));
  it('allows at most ten',()=>{const r=opportunityFields.shape.documents.safeParse(Array.from({length:11},(_,i)=>`Document ${i}`).join('\n'));expect(r.success).toBe(false)});
});

describe('posting fields',()=>{
  const base={title:'Data internship',type:'Internship',description:'Analyse delivery data for the operations team.',eligibility:'Final-year students.',location:'Lagos',work_mode:'Hybrid',compensation:'₦150,000 / month',deadline:new Date(Date.now()+864e5).toISOString()};
  it('defaults optional fields and publishes by default',()=>{const v=opportunityFields.parse(base);expect(v).toMatchObject({responsibilities:'',instructions:'',discipline:'',academic_level:'',documents:[],status:'published'})});
  it('refuses unknown academic levels',()=>expect(opportunityFields.safeParse({...base,academic_level:'PhD-ish'}).success).toBe(false));
  it('needs a future deadline to publish, but a draft may keep a past one',()=>{const past=new Date(Date.now()-864e5).toISOString();expect(publishable({status:'published',deadline:past})).toBe(false);expect(publishable({status:'draft',deadline:past})).toBe(true);expect(publishable({status:'published',deadline:base.deadline})).toBe(true)});
});

describe('listing filters',()=>{
  it('keeps known values and strips characters that would change the database filter',()=>{const f=readFilters({q:'data, (analyst)% "x"',type:'Internship',mode:'Remote',level:'HND',location:'Lagos*',discipline:'Eng_ineering',saved:'1'});expect(f).toEqual({q:'data analyst x',type:'Internship',mode:'Remote',location:'Lagos',discipline:'Eng ineering',level:'HND',saved:true})});
  it('ignores unknown or repeated values',()=>{const f=readFilters({type:'Bogus',mode:['Remote','Onsite'],level:'Doctorate'});expect(f.type).toBe('');expect(f.mode).toBe('Remote');expect(f.level).toBe('');expect(hasFilters(readFilters({}))).toBe(false)});
  it('round-trips through the query string with a cursor',()=>{const f=readFilters({q:'data',saved:'1'});expect(filterQuery(f,'c')).toBe('?q=data&saved=1&after=c');expect(filterQuery(readFilters({}))).toBe('')});
});

describe('keyset paging',()=>{
  it('encodes and decodes a cursor',()=>{const row={deadline:'2026-12-31T16:00:00+00:00',id:oid};const c=encodeCursor(row);expect(decodeCursor(c)).toEqual({deadline:'2026-12-31T16:00:00.000Z',id:oid})});
  it('rejects malformed cursors',()=>{for(const bad of ['', 'x', `2026-12-31T16:00:00.000Z_not-a-uuid`, `2026-13-45T99:00:00.000Z_${oid}`, 42])expect(decodeCursor(bad)).toBeNull()});
  it('quotes timestamps in the filter',()=>expect(afterCursorFilter({deadline:'2026-12-31T16:00:00.000Z',id:oid})).toBe(`deadline.gt."2026-12-31T16:00:00.000Z",and(deadline.eq."2026-12-31T16:00:00.000Z",id.gt.${oid})`));
});

describe('deadline text',()=>{
  const now=new Date('2026-12-21T09:00:00Z');
  it('counts down in hours, then days, and says nothing once closed',()=>{expect(timeLeft('2026-12-21T09:30:00Z',now)).toBe('Closes within the hour');expect(timeLeft('2026-12-21T14:00:00Z',now)).toBe('Closes in 5 hours');expect(timeLeft('2026-12-22T10:00:00Z',now)).toBe('1 day left');expect(timeLeft('2026-12-25T09:00:00Z',now)).toBe('4 days left');expect(timeLeft('2026-12-20T09:00:00Z',now)).toBeNull()});
  it('shows the date and time in West Africa Time',()=>{const s=formatDeadline('2026-12-31T16:00:00Z');expect(s).toMatch(/31 Dec 2026/);expect(s).toMatch(/17:00 WAT$/)});
});

describe('applying through the API',()=>{
  const apply={action:'apply',oid,note:'I would like to join the operations team.',records:[],document_names:['CV','Transcript']};
  it('needs the eligibility declaration, marked beside the field',async()=>{const r=await post(workflow.POST,{...apply,doc_0:ev1,doc_1:ev2});expect(r.status).toBe(400);expect((await r.json()).fields.eligibility_confirmed).toMatch(/eligibility/);expect(calls).toHaveLength(0)});
  it('needs a choice for every required document',async()=>{const r=await post(workflow.POST,{...apply,eligibility_confirmed:'on',doc_0:ev1});expect(r.status).toBe(400);expect((await r.json()).fields).toHaveProperty('doc_1')});
  it('sends the documents by name with the declaration',async()=>{const r=await post(workflow.POST,{...apply,eligibility_confirmed:'on',doc_0:ev1,doc_1:ev2});expect(r.status).toBe(200);expect(calls).toEqual([{kind:'rpc',name:'apply_to_opportunity',args:{oid,note:apply.note,records:[],eligibility_confirmed:true,documents:[{name:'CV',evidence_id:ev1},{name:'Transcript',evidence_id:ev2}]}}])});
  it('applies without documents when none are required',async()=>{const r=await post(workflow.POST,{action:'apply',oid,note:apply.note,eligibility_confirmed:'on'});expect(r.status).toBe(200);expect((calls[0].args as {documents:unknown[]}).documents).toEqual([])});
});

describe('saving and alerts through the API',()=>{
  it('saves and unsaves for the signed-in person only',async()=>{await post(workflow.POST,{action:'save_opportunity',oid});expect(calls[0]).toEqual({kind:'insert',name:'saved_opportunities',args:{user_id:'me',opportunity_id:oid}});calls.length=0;await post(workflow.POST,{action:'unsave_opportunity',oid});expect(calls.map(c=>c.name)).toEqual(['saved_opportunities','saved_opportunities.user_id','saved_opportunities.opportunity_id'])});
  it('creates an alert from the current filters, trimming text',async()=>{const r=await post(workflow.POST,{action:'alert_create',query:' data ',type:'Internship',work_mode:'',location:'Lagos'});expect(r.status).toBe(200);expect(calls[0].args).toEqual({user_id:'me',query:'data',type:'Internship',work_mode:'',location:'Lagos',discipline:'',academic_level:''})});
  it('refuses alert values outside the lists',async()=>{const r=await post(workflow.POST,{action:'alert_create',type:'Bogus'});expect(r.status).toBe(400)});
});

describe('posting through the API',()=>{
  const fields={title:'Data internship',type:'Internship',description:'Analyse delivery data for the operations team.',eligibility:'Final-year students.',location:'Lagos',work_mode:'Hybrid',compensation:'Not disclosed',deadline:new Date(Date.now()+864e5).toISOString(),documents:'CV\nTranscript',academic_level:'',status:'draft'};
  it('creates a draft with parsed documents',async()=>{const r=await post(organisation.POST,{action:'opportunity',organisation_id:org,...fields});expect(r.status).toBe(200);expect(calls[0]).toMatchObject({kind:'insert',name:'opportunities',args:{organisation_id:org,status:'draft',documents:['CV','Transcript']}})});
  it('edits by id without changing the organisation',async()=>{const r=await post(organisation.POST,{action:'opportunity_update',id:oid,...fields,status:'closed'});expect(r.status).toBe(200);const update=calls.find(c=>c.kind==='update')!;expect(update.args).not.toHaveProperty('organisation_id');expect(update.args).not.toHaveProperty('id');expect(calls).toContainEqual({kind:'eq',name:'opportunities.id',args:oid})});
  it('refuses to publish with a past deadline, marking the deadline field',async()=>{const r=await post(organisation.POST,{action:'opportunity',organisation_id:org,...fields,status:'published',deadline:new Date(Date.now()-864e5).toISOString()});expect(r.status).toBe(400);expect((await r.json()).fields.deadline).toMatch(/future/);expect(calls).toHaveLength(0)});
});
