import {describe,it,expect,vi} from 'vitest';
import type {SupabaseClient} from '@supabase/supabase-js';
import {runAnalysis,analyseInput,claim,release,type PipelineDeps,type PipelineEvent} from '../../../src/lib/fit/pipeline';
import {AiUnavailableError} from '../../../src/lib/fit/ai';
import {emptyJob} from '../../../src/lib/fit/extract';
import {buildPassport,type PassportRows} from '../../../src/lib/fit/passport';
import type {ReportDraft,SavedReport} from '../../../src/lib/fit/report';

const db={} as SupabaseClient;const ctx={db,userId:'11111111-1111-4111-8111-111111111111'};
const description='We are hiring a Junior Data Analyst to join our analytics team in Lagos. Must have SQL and Excel. Experience with Python is preferred. Tableau is a plus. You will build dashboards, clean data and present findings to stakeholders across the business every week.';
const rows=(withSql:boolean):PassportRows=>({profile:{headline:'',bio:''},profileSkills:[],records:withSql?[{id:'22222222-2222-4222-8222-222222222222',category:'Personal project',title:'Sales dashboard',description:'Built with SQL and Excel.',contribution:'',organisation_name:'',start_date:'2025-01-01',end_date:null,status:'Self-reported',revision:1,archived_at:null}]:[],recordSkills:[],evidence:[],approvals:[],credentials:[],affiliations:[],assessments:[],disputedResultIds:[],publishedAssessments:[]});
const raw=[{text:'SQL and Excel',quote:'Must have SQL and Excel',category:'skills' as const,priority:'essential' as const,kind:'skill' as const,match_mode:'all' as const,terms:['SQL','Excel'],min_years:null,education_level:null},{text:'Python',quote:'Experience with Python is preferred',category:'skills' as const,priority:'preferred' as const,kind:'skill' as const,match_mode:'all' as const,terms:['Python'],min_years:null,education_level:null},{text:'Tableau',quote:'Tableau is a plus',category:'skills' as const,priority:'nice_to_have' as const,kind:'skill' as const,match_mode:'all' as const,terms:['Tableau'],min_years:null,education_level:null}];
const identity={title:'Junior Data Analyst',organisation:'Acme',location:'Lagos',employment_type:'',experience_level:'',work_arrangement:'',date_posted:'',application_deadline:'',salary:''};

function deps(over:Partial<PipelineDeps>={},passportRows=rows(true)){
  const saved:ReportDraft[]=[];
  const d:PipelineDeps={
    retrieve:vi.fn(async(url:string)=>({ok:true as const,method:'json_ld' as const,sourceUrl:url,normalizedUrl:url,finalUrl:url,job:{...emptyJob(),title:'Junior Data Analyst',organisation:'Acme',description},truncated:false,retrievedAt:'2026-12-14T00:00:00Z'})),
    parse:vi.fn(async()=>({identity,raw,model:'test-model'})),
    loadPassport:vi.fn(async()=>buildPassport(passportRows,new Date('2026-12-14'))),
    save:vi.fn(async(_u:string,draft:ReportDraft)=>{saved.push(draft);return '33333333-3333-4333-8333-333333333333'}),
    load:vi.fn(async()=>null),
    now:()=>new Date('2026-12-14T12:00:00Z'),
    ...over,
  };
  return {d,saved};
}
async function collect(input:Parameters<typeof runAnalysis>[0],d:PipelineDeps){const events:PipelineEvent[]=[];await runAnalysis(input,ctx,e=>events.push(e),d);return events}
const stages=(ev:PipelineEvent[])=>ev.flatMap(e=>e.type==='stage'?[e.stage]:[]);

describe('analysis pipeline',()=>{
  it('runs URL → retrieval → extraction → Passport → scoring → save, emitting only real stages',async()=>{
    const {d,saved}=deps();const ev=await collect({url:'https://jobs.example.com/analyst'},d);
    expect(stages(ev)).toEqual(['validating','retrieving','extracting','passport','evaluating','saving']);
    expect(ev.at(-1)).toEqual({type:'complete',id:'33333333-3333-4333-8333-333333333333',status:'completed'});
    expect(saved[0].analysis.score).toBe(50); // SQL+Excel (1.5) of 1.5+1+0.5
    expect(saved[0].requirements[0].evidence[0].label).toBe('Sales dashboard');
  });
  it('on retrieval failure it saves nothing, calls no AI and offers the manual fallback',async()=>{
    const {d}=deps({retrieve:vi.fn(async()=>({ok:false as const,reason:'login_required' as const,message:'This site requires sign-in.',sourceUrl:'https://jobs.example.com/a',normalizedUrl:'https://jobs.example.com/a'}))});
    const ev=await collect({url:'https://jobs.example.com/a'},d);
    expect(ev.at(-1)).toMatchObject({type:'retrieval_failed',reason:'login_required',url:'https://jobs.example.com/a'});
    expect(d.parse).not.toHaveBeenCalled();expect(d.save).not.toHaveBeenCalled();
  });
  it('manual description path never fetches the link and keeps it as a label',async()=>{
    const {d,saved}=deps();const ev=await collect({url:'https://www.linkedin.com/jobs/view/1',description,title:'Junior Data Analyst'},d);
    expect(d.retrieve).not.toHaveBeenCalled();expect(stages(ev)).not.toContain('retrieving');
    expect(saved[0].analysis.job_source).toBe('manual');expect(saved[0].analysis.source_url).toBe('https://www.linkedin.com/jobs/view/1');
  });
  it('an AI outage produces a clear error and no report',async()=>{
    const {d}=deps({parse:vi.fn(async()=>{throw new AiUnavailableError('provider','The analysis service is unavailable right now.')})});
    const ev=await collect({url:'https://jobs.example.com/a'},d);
    expect(ev.at(-1)).toMatchObject({type:'error',code:'ai_unavailable'});expect(d.save).not.toHaveBeenCalled();
  });
  it('reanalysis reuses the stored requirements, calls no AI or retrieval, and reflects the updated Passport',async()=>{
    const first=deps({},rows(false));await collect({url:'https://jobs.example.com/a'},first.d);
    const original=first.saved[0];expect(original.analysis.score).toBe(0);
    const stored={id:'44444444-4444-4444-8444-444444444444',created_at:'2026-12-01T00:00:00Z',...original.analysis} as unknown as SavedReport['analysis'];
    const {d,saved}=deps({load:vi.fn(async()=>({analysis:stored,requirements:[]}) as unknown as SavedReport)});
    const ev=await collect({reanalyse_of:'44444444-4444-4444-8444-444444444444'},d);
    expect(d.parse).not.toHaveBeenCalled();expect(d.retrieve).not.toHaveBeenCalled();
    expect(ev.at(-1)).toMatchObject({type:'complete'});
    expect(saved[0].analysis.score).toBe(50);expect(saved[0].analysis.reanalysis_of).toBe('44444444-4444-4444-8444-444444444444');
    expect(saved[0].analysis.requirement_set).toEqual(original.analysis.requirement_set);
  });
  it('reanalysis of a report the user does not own is "not found"',async()=>{
    const {d}=deps();const ev=await collect({reanalyse_of:'55555555-5555-4555-8555-555555555555'},d);
    expect(ev.at(-1)).toMatchObject({type:'error',code:'not_found'});expect(d.save).not.toHaveBeenCalled();
  });
  it('the request schema rejects client-supplied scores, verification or ownership',()=>{
    for(const extra of [{score:100},{verified_coverage:100},{evidence_status:'verified'},{user_id:'x'},{requirements:[]}])
      expect(analyseInput.safeParse({url:'https://jobs.example.com/a',...extra}).success).toBe(false);
    expect(analyseInput.safeParse({}).success).toBe(false);
    expect(analyseInput.safeParse({url:'https://jobs.example.com/a',description:'too short'}).success).toBe(false);
  });
  it('blocks a duplicate submission while one is in flight',()=>{
    expect(claim('u:https://a')).toBe(true);expect(claim('u:https://a')).toBe(false);release('u:https://a');expect(claim('u:https://a')).toBe(true);release('u:https://a');
  });
});
