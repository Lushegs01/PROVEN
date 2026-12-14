import {z} from 'zod';
import {safeFetch,type FetcherOptions} from './fetcher';
import {emptyJob,htmlToText,extractFromHtml,type ExtractedJob,type Extraction} from './extract';

/**
 * Provider adapters for applicant-tracking systems whose posting pages are rendered client-side.
 * Each uses that provider's documented, public, unauthenticated job-board API, so no browser is needed.
 * Adapters only recognise exact URL shapes; anything else falls through to generic extraction.
 */
export type ProviderAdapter={name:string;match:(url:URL)=>{api:string;jobId?:string}|null;parse:(body:string,jobId?:string)=>ExtractedJob|null};

const decodeEntities=(s:string)=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
const iso=(v:unknown)=>{if(typeof v!=='string'&&typeof v!=='number')return '';const d=new Date(v);return Number.isNaN(d.valueOf())?'':d.toISOString()};
const segment=/^[A-Za-z0-9_.-]{1,100}$/;

const greenhouseJob=z.object({title:z.string(),content:z.string().optional(),location:z.object({name:z.string().optional()}).partial().optional(),updated_at:z.string().optional(),first_published:z.string().optional(),absolute_url:z.string().optional(),company_name:z.string().optional()}).loose();
export const greenhouse:ProviderAdapter={
  name:'greenhouse',
  match(url){
    if(!/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(url.hostname))return null;
    const [board,jobs,id]=url.pathname.split('/').filter(Boolean);
    if(jobs!=='jobs'||!board||!segment.test(board)||!/^\d{1,20}$/.test(id||''))return null;
    const api=url.hostname.includes('.eu.')?'boards-api.eu.greenhouse.io':'boards-api.greenhouse.io';
    return {api:`https://${api}/v1/boards/${encodeURIComponent(board)}/jobs/${id}`};
  },
  parse(body){
    const r=greenhouseJob.safeParse(JSON.parse(body));if(!r.success)return null;
    const job=emptyJob();job.title=r.data.title;job.organisation=r.data.company_name||'';job.location=r.data.location?.name||'';
    job.description=htmlToText(decodeEntities(r.data.content||''));job.date_posted=iso(r.data.first_published||r.data.updated_at);job.application_url=r.data.absolute_url||'';
    return job;
  },
};

const leverJob=z.object({text:z.string(),descriptionPlain:z.string().optional(),description:z.string().optional(),additionalPlain:z.string().optional(),lists:z.array(z.object({text:z.string(),content:z.string()})).optional(),categories:z.object({location:z.string().optional(),commitment:z.string().optional(),team:z.string().optional()}).partial().optional(),workplaceType:z.string().optional(),hostedUrl:z.string().optional(),createdAt:z.number().optional()}).loose();
export const lever:ProviderAdapter={
  name:'lever',
  match(url){
    if(!/^jobs(\.eu)?\.lever\.co$/.test(url.hostname))return null;
    const [company,id]=url.pathname.split('/').filter(Boolean);
    if(!company||!segment.test(company)||!/^[0-9a-f-]{36}$/i.test(id||''))return null;
    return {api:`https://${url.hostname.includes('.eu.')?'api.eu.lever.co':'api.lever.co'}/v0/postings/${encodeURIComponent(company)}/${id}`};
  },
  parse(body){
    const r=leverJob.safeParse(JSON.parse(body));if(!r.success)return null;
    const job=emptyJob();const d=r.data;
    job.title=d.text;job.location=d.categories?.location||'';job.employment_type=(d.categories?.commitment||'').toLowerCase();
    job.work_arrangement=d.workplaceType&&d.workplaceType!=='unspecified'?d.workplaceType.replace(/^\w/,c=>c.toUpperCase()).replace('Onsite','On-site'):'';
    const lists=(d.lists||[]).map(l=>`${l.text}\n${htmlToText(`<ul>${l.content}</ul>`)}`).join('\n\n');
    job.description=[d.descriptionPlain||htmlToText(d.description||''),lists,d.additionalPlain||''].filter(Boolean).join('\n\n');
    job.date_posted=iso(d.createdAt);job.application_url=d.hostedUrl||'';
    return job;
  },
};

const ashbyBoard=z.object({jobs:z.array(z.object({id:z.string(),title:z.string(),location:z.string().optional(),employmentType:z.string().optional(),descriptionPlain:z.string().optional(),descriptionHtml:z.string().optional(),isRemote:z.boolean().optional(),workplaceType:z.string().nullable().optional(),publishedAt:z.string().optional(),jobUrl:z.string().optional(),compensation:z.object({compensationTierSummary:z.string().nullable().optional()}).partial().nullable().optional()}).loose())}).loose();
export const ashby:ProviderAdapter={
  name:'ashby',
  match(url){
    if(url.hostname!=='jobs.ashbyhq.com')return null;
    const [org,id]=url.pathname.split('/').filter(Boolean);
    if(!org||!segment.test(org)||!/^[0-9a-f-]{36}$/i.test(id||''))return null;
    return {api:`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(org)}?includeCompensation=true`,jobId:id};
  },
  parse(body,jobId){
    const r=ashbyBoard.safeParse(JSON.parse(body));if(!r.success)return null;
    const d=r.data.jobs.find(j=>j.id===jobId);if(!d)return null;
    const job=emptyJob();
    job.title=d.title;job.location=d.location||'';job.employment_type=(d.employmentType||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
    job.work_arrangement=d.workplaceType?d.workplaceType.replace('OnSite','On-site'):d.isRemote?'Remote':'';
    job.description=d.descriptionPlain||htmlToText(d.descriptionHtml||'');job.date_posted=iso(d.publishedAt);job.application_url=d.jobUrl||'';
    job.salary=d.compensation?.compensationTierSummary||'';
    return job;
  },
};

export const providerAdapters=[greenhouse,lever,ashby];

export async function runProviderAdapter(url:URL,options:FetcherOptions):Promise<{adapter:string;job:ExtractedJob}|null>{
  for(const adapter of providerAdapters){
    const m=adapter.match(url);if(!m)continue;
    const doc=await safeFetch(m.api,{...options,accept:'application/json',contentTypes:/^application\/json$/i});
    let job:ExtractedJob|null=null;try{job=adapter.parse(doc.body,m.jobId)}catch{job=null}
    return job?{adapter:adapter.name,job}:null;
  }
  return null;
}

/**
 * Optional rendering service for other JavaScript-only pages (for example a self-hosted headless browser
 * behind an HTTPS endpoint). Disabled unless PROVEN_RENDER_URL is set. Contract: POST {"url": "..."} with
 * `Authorization: Bearer PROVEN_RENDER_API_KEY`; respond {"html": "..."}. The service fetches the target
 * itself, so it MUST run with egress restricted to the public internet. Calls are bounded in time and
 * concurrency so one slow page cannot exhaust it.
 */
const MAX_RENDERS=2;let activeRenders=0;
export const renderingConfigured=()=>Boolean(process.env.PROVEN_RENDER_URL);
export async function renderPage(url:string):Promise<Extraction|null>{
  const endpoint=process.env.PROVEN_RENDER_URL;if(!endpoint)return null;
  if(!endpoint.startsWith('https://'))throw new Error('PROVEN_RENDER_URL must use https');
  if(activeRenders>=MAX_RENDERS)return null;
  activeRenders++;
  try{
    const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(process.env.PROVEN_RENDER_API_KEY?{Authorization:`Bearer ${process.env.PROVEN_RENDER_API_KEY}`}:{})},body:JSON.stringify({url}),signal:AbortSignal.timeout(20000),redirect:'error'});
    if(!res.ok)return null;
    const text=await res.text();if(text.length>4*1024*1024)return null;
    const parsed=z.object({html:z.string()}).safeParse(JSON.parse(text));
    return parsed.success?extractFromHtml(parsed.data.html,url):null;
  }catch{return null}finally{activeRenders--}
}
