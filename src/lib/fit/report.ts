import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {currentPolicy,dimensionLabels,type ScoringPolicy} from './policy';
import type {Requirement,JobIdentity} from './requirements';
import {requirementSetSchema} from './requirements';
import {evaluateRequirement,type RequirementResult,type EvidenceRef} from './matcher';
import {scoreResults,type CategoryBreakdown} from './scoring';
import {passportSnapshot,type Passport} from './passport';
import {mentions,displayTerm} from './terms';
import type {Retrieval} from './retrieve';

/** CompatibilityReportService: turns matched requirements into a saved, explainable report. */
export type Action={label:string;href:string};
export type Recommendation={title:string;detail:string;actions:Action[];requirement_ids:string[]};
export type Strength={requirement_id:string;description:string;explanation:string;evidence:EvidenceRef[]};
export type EligibilityNotice={requirement_id:string|null;description:string;status:'met'|'concern'|'unknown';explanation:string};
export type RequirementRow={position:number;description:string;category:string;priority:string;kind:string;weight:number;match_status:string;fulfilment:number|null;evidence_status:string;evidence:EvidenceRef[];explanation:string;source_quote:string};
export type JobMetadata=JobIdentity&{final_url:string;retrieved_at:string|null;truncated:boolean;requirements_dropped:{ungrounded:number;duplicates:number;overflow:number}};
export type ReportDraft={
  analysis:{source_url:string;normalized_url:string;job_source:'retrieved'|'manual';retrieval:Record<string,unknown>;job_title:string;organisation:string;job_description:string;job_metadata:JobMetadata;requirement_set:Requirement[];passport_snapshot:ReturnType<typeof passportSnapshot>;passport_fingerprint:string;status:'completed'|'insufficient_job_data';score:number|null;verified_coverage:number|null;category_breakdown:(CategoryBreakdown&{label:string})[];eligibility:EligibilityNotice[];strengths:Strength[];recommendations:Recommendation[];scoring_policy_version:string;extraction_model:string;reanalysis_of:string|null};
  requirements:RequirementRow[];
};

const terms=(r:Requirement)=>r.terms.length?r.terms.map(t=>displayTerm(t,`${r.source_quote}\n${r.description}`)).join(r.mode==='any'?' or ':', '):r.description;
const ADD_RECORD={label:'Add a journey record',href:'/workspace/journey/new'};

function recommendationsFor(results:RequirementResult[],weights:Map<RequirementResult,number>,passport:Passport):Recommendation[]{
  const recs:Recommendation[]=[];const seen=new Set<string>();
  const push=(key:string,rec:Recommendation)=>{if(seen.has(key))return;seen.add(key);recs.push(rec)};
  const ordered=[...results].sort((a,b)=>(weights.get(b)??0)-(weights.get(a)??0));
  for(const r of ordered){
    const q=r.requirement;const id=[q.id];
    if(r.match_status==='eligibility_concern'){push(`elig:${q.id}`,{title:'Check a mandatory condition',detail:`${r.explanation} If you hold it, add it to your Passport and request verification from the issuing organisation.`,actions:[ADD_RECORD,{label:'Request verification',href:'/workspace/verification'}],requirement_ids:id});continue}
    if(r.fulfilment===null||!['essential','preferred'].includes(q.priority))continue;
    const assessment=passport.publishedAssessments.find(a=>q.terms.some(t=>mentions(`${a.title}\n${a.skill}`,t)));
    const assessAction=assessment?[{label:`Complete the “${assessment.title}” assessment`,href:'/workspace/assessments'}]:[];
    if(r.fulfilment===0){
      if(q.kind==='experience')push(`exp:${q.id}`,{title:'Document relevant experience',detail:`${r.explanation} If you have relevant internships, jobs or volunteering, record them with accurate dates and describe your contribution.`,actions:[ADD_RECORD],requirement_ids:id});
      else if(q.kind==='education')push(`edu:${q.id}`,{title:'Record your education',detail:`${r.explanation} Add your programme and institution to your profile; it starts provisional until your institution verifies it.`,actions:[{label:'Update your profile',href:'/workspace/profile'}],requirement_ids:id});
      else push(`none:${terms(q)}`,{title:`Show evidence of ${terms(q)}`,detail:`Your current PROVEN Passport does not contain evidence for “${q.description}”. If you have genuinely done this work, add the project or experience that shows it and link the skill to it.`,actions:[ADD_RECORD,{label:'Add a skill',href:'/workspace/skills'},...assessAction],requirement_ids:id});
      continue;
    }
    if(r.notes.onlyListed)push(`listed:${terms(q)}`,{title:`Demonstrate ${terms(q)} in practice`,detail:r.explanation,actions:[ADD_RECORD,...assessAction],requirement_ids:id});
    else if(q.kind==='experience'&&r.fulfilment===.5&&q.min_years)push(`years:${q.id}`,{title:'Experience is shorter than requested',detail:`The role asks for ${q.min_years} years; your Passport currently documents about ${r.notes.documentedYears??0}. Make sure every relevant role is recorded with accurate dates. Never overstate durations.`,actions:[{label:'Review your journey',href:'/workspace/journey'}],requirement_ids:id});
    else if(r.notes.inProgress||r.notes.levelUnknown)push(`edu:${q.id}`,{title:r.notes.inProgress?'Incomplete or provisional qualification':'Qualification level not recorded',detail:r.explanation,actions:[{label:'Update your profile',href:'/workspace/profile'}],requirement_ids:id});
    if(q.priority==='essential'&&r.notes.onlySelfReported&&r.evidence[0])push(`verify:${r.evidence[0].id}`,{title:`Strengthen the evidence behind “${r.evidence[0].label}”`,detail:`This record supports an essential requirement (${q.description}) but is self-reported. Attach supporting evidence and request verification from an appropriate organisation.`,actions:[{label:'Open the record',href:r.evidence[0].href},{label:'Request verification',href:'/workspace/verification'}],requirement_ids:id});
  }
  for(const r of results)for(const e of r.notes.expired??[])push(`expired:${e.label.replace(/ \(credential\)$/,'')}`,{title:`Update “${e.label}”`,detail:'This record is expired, revoked or rejected, so it was not counted. If it has been renewed, update the record and request verification again.',actions:[{label:'Open the record',href:e.href}],requirement_ids:[r.requirement.id]});
  for(const r of results)for(const e of r.notes.disputed??[])push(`disputed:${e.id}`,{title:'A disputed assessment result was excluded',detail:`“${e.label}” is under dispute, so it is not counted until the dispute is resolved.`,actions:[{label:'View assessments',href:'/workspace/assessments'}],requirement_ids:[r.requirement.id]});
  return recs.slice(0,8);
}

export function buildReport(input:{
  sourceUrl:string;normalizedUrl:string;jobSource:'retrieved'|'manual';retrieval:Record<string,unknown>;description:string;
  identity:JobIdentity;requirements:Requirement[];passport:Passport;model:string;reanalysisOf?:string|null;
  dropped?:{ungrounded:number;duplicates:number;overflow:number};truncated?:boolean;finalUrl?:string;retrievedAt?:string|null;today?:Date;policy?:ScoringPolicy;
}):ReportDraft{
  const policy=input.policy??currentPolicy;const today=input.today??new Date();
  const results=input.requirements.map(r=>evaluateRequirement(r,input.passport,today,policy));
  const scored=scoreResults(results,policy);
  const eligibility:EligibilityNotice[]=results.filter(r=>r.match_status.startsWith('eligibility_')).map(r=>({requirement_id:r.requirement.id,description:r.requirement.description,status:r.match_status==='eligibility_met'?'met':r.match_status==='eligibility_concern'?'concern':'unknown',explanation:r.explanation}));
  if(input.identity.application_deadline){const d=new Date(`${input.identity.application_deadline}T23:59:59Z`);if(!Number.isNaN(d.valueOf())&&d<today)eligibility.unshift({requirement_id:null,description:'Application deadline',status:'concern',explanation:`The posting states an application deadline of ${input.identity.application_deadline}, which has passed.`})}
  const strengths:Strength[]=results.filter(r=>r.match_status==='full').sort((a,b)=>(scored.weights.get(b)??0)-(scored.weights.get(a)??0)||(b.verified?1:0)-(a.verified?1:0)).slice(0,5).map(r=>({requirement_id:r.requirement.id,description:r.requirement.description,explanation:r.explanation,evidence:r.evidence}));
  const rows:RequirementRow[]=results.map((r,i)=>({position:i,description:r.requirement.description,category:r.requirement.category,priority:r.requirement.priority,kind:r.requirement.kind,weight:Math.round((scored.weights.get(r)??0)*1e6)/1e6,match_status:r.match_status,fulfilment:r.fulfilment,evidence_status:r.evidence_status,evidence:r.evidence,explanation:r.explanation.slice(0,1200),source_quote:r.requirement.source_quote}));
  const completed=scored.status==='completed';
  return {
    analysis:{
      source_url:input.sourceUrl,normalized_url:input.normalizedUrl,job_source:input.jobSource,retrieval:input.retrieval,
      job_title:input.identity.title.slice(0,300),organisation:input.identity.organisation.slice(0,300),job_description:input.description,
      job_metadata:{...input.identity,final_url:input.finalUrl??input.sourceUrl,retrieved_at:input.retrievedAt??null,truncated:Boolean(input.truncated),requirements_dropped:input.dropped??{ungrounded:0,duplicates:0,overflow:0}},
      requirement_set:input.requirements,passport_snapshot:passportSnapshot(input.passport),passport_fingerprint:input.passport.fingerprint,
      status:scored.status,score:completed?scored.score:null,verified_coverage:completed?scored.coverage:null,
      category_breakdown:completed?scored.breakdown.map(b=>({...b,label:dimensionLabels[b.dimension]})):[],
      eligibility,strengths,recommendations:recommendationsFor(results,scored.weights,input.passport),
      scoring_policy_version:policy.version,extraction_model:input.model,reanalysis_of:input.reanalysisOf??null,
    },
    requirements:rows,
  };
}

/** Writes a report with the server adapter. The browser never supplies any of these values. */
export async function saveReport(userId:string,draft:ReportDraft):Promise<string>{
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  if(!service||!url)throw new Error('REPORT_STORE_UNCONFIGURED');
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await admin.rpc('record_compatibility_analysis',{owner:userId,analysis:draft.analysis,requirements:draft.requirements});
  if(error)throw error;
  return String(data);
}
export const reportStoreConfigured=()=>Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY&&process.env.NEXT_PUBLIC_SUPABASE_URL);

export type SavedAnalysis=ReportDraft['analysis']&{id:string;user_id:string;created_at:string};
export type SavedReport={analysis:SavedAnalysis;requirements:RequirementRow[]};

/** Loads a report with the person's own session; RLS and the explicit owner filter both apply. */
export async function loadReport(db:SupabaseClient,userId:string,id:string):Promise<SavedReport|null>{
  const {data,error}=await db.from('compatibility_analyses').select('*,compatibility_requirements(position,description,category,priority,kind,weight,match_status,fulfilment,evidence_status,evidence,explanation,source_quote)').eq('id',id).eq('user_id',userId).maybeSingle();
  if(error)throw error;if(!data)return null;
  const {compatibility_requirements:reqs,...analysis}=data as SavedAnalysis&{compatibility_requirements:RequirementRow[]};
  return {analysis,requirements:[...(reqs??[])].map(r=>({...r,weight:Number(r.weight),fulfilment:r.fulfilment==null?null:Number(r.fulfilment)})).sort((a,b)=>a.position-b.position)};
}

export type HistoryRow={id:string;job_title:string;organisation:string;source_url:string;normalized_url:string;score:number|null;verified_coverage:number|null;status:string;scoring_policy_version:string;passport_fingerprint:string;job_source:string;reanalysis_of:string|null;created_at:string};
export async function loadHistory(db:SupabaseClient,userId:string,limit=50):Promise<HistoryRow[]>{
  const {data,error}=await db.from('compatibility_analyses').select('id,job_title,organisation,source_url,normalized_url,score,verified_coverage,status,scoring_policy_version,passport_fingerprint,job_source,reanalysis_of,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(limit);
  if(error)throw error;return (data??[]) as HistoryRow[];
}

/** Why a saved report no longer reflects the present, if it doesn't. Reports are never rescored silently. */
export function staleness(row:{passport_fingerprint:string;scoring_policy_version:string},currentFingerprint:string|null){
  const reasons:string[]=[];
  if(currentFingerprint&&row.passport_fingerprint!==currentFingerprint)reasons.push('Your Passport has changed since this analysis.');
  if(row.scoring_policy_version!==currentPolicy.version)reasons.push('The scoring methodology has been updated since this analysis.');
  return reasons;
}

/** Re-validates a stored requirement set before it is rescored, so a tampered row cannot inject structure. */
export function storedRequirements(value:unknown):Requirement[]{return requirementSetSchema.parse(value) as Requirement[]}
