import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {retrieveJobPosting,manualJob,MAX_DESCRIPTION_CHARS,type Retrieval} from './retrieve';
import {parseJobDescription,AiUnavailableError} from './ai';
import {normalizeRequirements} from './normalize';
import {loadPassportRows,buildPassport,type Passport} from './passport';
import {buildReport,saveReport,loadReport,storedRequirements,type ReportDraft} from './report';
import {validateJobUrl,normalizeJobUrl,UnsafeUrlError} from './url';
import type {JobIdentity} from './requirements';
import type {ExtractedJob} from './extract';

export const MIN_MANUAL_CHARS=200;
export const analyseInput=z.object({
  url:z.string().trim().min(1,'Paste a job posting link').max(2048,'The link is too long').optional(),
  description:z.string().trim().min(MIN_MANUAL_CHARS,`Paste at least ${MIN_MANUAL_CHARS} characters of the job description`).max(MAX_DESCRIPTION_CHARS,'The description is too long').optional(),
  title:z.string().trim().max(300).optional(),
  organisation:z.string().trim().max(300).optional(),
  reanalyse_of:z.uuid().optional(),
}).strict().refine(d=>Boolean(d.url||d.reanalyse_of),{message:'Paste a job posting link',path:['url']});
export type AnalyseInput=z.infer<typeof analyseInput>;

/** Progress stages. Each is emitted only when that work actually begins. */
export type Stage='validating'|'retrieving'|'rendering'|'extracting'|'passport'|'evaluating'|'saving';
export type PipelineEvent=
  {type:'stage';stage:Stage}|
  {type:'retrieval_failed';reason:string;message:string;url:string}|
  {type:'error';code:'ai_unavailable'|'not_a_job'|'invalid_url'|'not_found'|'storage'|'internal';message:string}|
  {type:'complete';id:string;status:'completed'|'insufficient_job_data'};

export type PipelineDeps={
  retrieve:typeof retrieveJobPosting;
  parse:typeof parseJobDescription;
  loadPassport:(db:SupabaseClient,userId:string)=>Promise<Passport>;
  save:(userId:string,draft:ReportDraft)=>Promise<string>;
  load:typeof loadReport;
  now:()=>Date;
};
export const defaultDeps:PipelineDeps={retrieve:retrieveJobPosting,parse:parseJobDescription,loadPassport:async(db,userId)=>buildPassport(await loadPassportRows(db,userId)),save:saveReport,load:loadReport,now:()=>new Date()};

export async function runAnalysis(input:AnalyseInput,ctx:{db:SupabaseClient;userId:string},emit:(e:PipelineEvent)=>void,deps:PipelineDeps=defaultDeps){
  emit({type:'stage',stage:'validating'});
  let sourceUrl:string,normalizedUrl:string;

  // Reanalysis: the same stored requirements, scored against the current Passport.
  if(input.reanalyse_of){
    const original=await deps.load(ctx.db,ctx.userId,input.reanalyse_of);
    if(!original)return emit({type:'error',code:'not_found',message:'That analysis was not found.'});
    const a=original.analysis;
    const requirements=storedRequirements(a.requirement_set);
    emit({type:'stage',stage:'passport'});
    const passport=await deps.loadPassport(ctx.db,ctx.userId);
    emit({type:'stage',stage:'evaluating'});
    const meta=a.job_metadata;
    const identity:JobIdentity={title:a.job_title,organisation:a.organisation,location:meta.location??'',employment_type:meta.employment_type??'',experience_level:meta.experience_level??'',work_arrangement:meta.work_arrangement??'',date_posted:meta.date_posted??'',application_deadline:meta.application_deadline??'',salary:meta.salary??''};
    const draft=buildReport({sourceUrl:a.source_url,normalizedUrl:a.normalized_url,jobSource:a.job_source,retrieval:{...a.retrieval,reused_from:a.id},description:a.job_description,identity,requirements,passport,model:a.extraction_model,reanalysisOf:a.id,dropped:meta.requirements_dropped,truncated:meta.truncated,finalUrl:meta.final_url,retrievedAt:meta.retrieved_at,today:deps.now()});
    emit({type:'stage',stage:'saving'});
    const id=await deps.save(ctx.userId,draft);
    return emit({type:'complete',id,status:draft.analysis.status});
  }

  const url=input.url!;
  let job:ExtractedJob;let retrieval:Record<string,unknown>;let jobSource:'retrieved'|'manual';let truncated=false;let finalUrl:string;let retrievedAt:string|null=null;
  if(input.description){
    // Manual entry: the link is kept as the posting's label and is never fetched.
    try{const u=validateJobUrl(url);sourceUrl=u.toString();normalizedUrl=normalizeJobUrl(u)}
    catch(e){
      if(e instanceof UnsafeUrlError&&(e.reason==='invalid'||e.reason==='length'||e.reason==='protocol'||e.reason==='credentials'))return emit({type:'error',code:'invalid_url',message:e.message});
      const u=new URL(url);sourceUrl=u.toString();normalizedUrl=normalizeJobUrl(u);
    }
    job=manualJob(input.description,{title:input.title,organisation:input.organisation});
    retrieval={method:'manual'};jobSource='manual';finalUrl=sourceUrl;
  }else{
    emit({type:'stage',stage:'retrieving'});
    const r:Retrieval=await deps.retrieve(url,{onStage:s=>{if(s==='rendering')emit({type:'stage',stage:'rendering'})}});
    if(!r.ok){
      if(r.reason==='invalid_url')return emit({type:'error',code:'invalid_url',message:r.message});
      return emit({type:'retrieval_failed',reason:r.reason,message:r.message,url});
    }
    job=r.job;sourceUrl=r.sourceUrl;normalizedUrl=r.normalizedUrl;jobSource='retrieved';truncated=r.truncated;finalUrl=r.finalUrl;retrievedAt=r.retrievedAt;
    retrieval={method:r.method,final_url:r.finalUrl,retrieved_at:r.retrievedAt};
  }

  emit({type:'stage',stage:'extracting'});
  let parsed;
  try{parsed=await deps.parse(job)}catch(e){
    if(e instanceof AiUnavailableError)return emit({type:'error',code:e.reason==='not_a_job'?'not_a_job':'ai_unavailable',message:e.reason==='not_a_job'?'This doesn’t appear to be a job posting. Check the link, or paste the job description instead.':e.reason==='unconfigured'?`${e.message} This is a setup problem on PROVEN’s side, not with your link; retrying won’t help until an administrator fixes it.`:e.reason==='refused'?`${e.message} Paste the job description instead.`:`${e.message} Your link is kept; please try again shortly.`});
    throw e;
  }
  const {requirements,dropped}=normalizeRequirements(parsed.raw,job.description);

  emit({type:'stage',stage:'passport'});
  const passport=await deps.loadPassport(ctx.db,ctx.userId);

  emit({type:'stage',stage:'evaluating'});
  const draft=buildReport({sourceUrl,normalizedUrl,jobSource,retrieval,description:job.description,identity:parsed.identity,requirements,passport,model:parsed.model,dropped,truncated,finalUrl,retrievedAt,today:deps.now()});

  emit({type:'stage',stage:'saving'});
  const id=await deps.save(ctx.userId,draft);
  emit({type:'complete',id,status:draft.analysis.status});
}

/** Simple per-instance guard against double submission of the same analysis. */
const inflight=new Set<string>();
export function claim(key:string){if(inflight.has(key))return false;inflight.add(key);return true}
export function release(key:string){inflight.delete(key)}
