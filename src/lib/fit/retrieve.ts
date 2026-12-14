import {validateJobUrl,normalizeJobUrl,UnsafeUrlError} from './url';
import {safeFetch,FetchError,type FetcherOptions} from './fetcher';
import {checkRobots} from './robots';
import {extractFromHtml,emptyJob,type ExtractedJob} from './extract';
import {runProviderAdapter,renderPage,renderingConfigured} from './adapters';

/**
 * Job posting ingestion. Layers, in order:
 *   0. URL validation (no network) and robots.txt.
 *   1. Provider adapters for known client-rendered applicant-tracking systems (public JSON APIs).
 *   2. schema.org JobPosting JSON-LD in the fetched page.
 *   3. Visible HTML job description.
 *   4. Optional rendering service when the page needs JavaScript and the service is configured.
 * Anything that does not yield a substantive description is reported as a failure with a reason, and the
 * person is offered manual entry. Nothing is ever fabricated or silently analysed from an empty page.
 */
export const MIN_DESCRIPTION_CHARS=250;
export const MAX_DESCRIPTION_CHARS=40000;

export type RetrievalFailure='invalid_url'|'unsafe_destination'|'robots_disallowed'|'blocked'|'login_required'|'not_found'|'timeout'|'too_large'|'unsupported_content'|'js_required'|'no_job_content'|'network';
export type RetrievalMethod='json_ld'|'html'|'rendered'|`provider:${string}`;
export type Retrieval=
  {ok:true;method:RetrievalMethod;sourceUrl:string;normalizedUrl:string;finalUrl:string;job:ExtractedJob;truncated:boolean;retrievedAt:string}|
  {ok:false;reason:RetrievalFailure;message:string;sourceUrl:string;normalizedUrl:string};

export const failureMessages:Record<RetrievalFailure,string>={
  invalid_url:'This doesn’t look like a complete job posting link.',
  unsafe_destination:'This link points somewhere PROVEN will not connect to, such as a private or internal network address.',
  robots_disallowed:'This site asks automated tools not to read this page, so PROVEN did not retrieve it.',
  blocked:'The site blocked automated access to this page (for example with a bot check or CAPTCHA). PROVEN does not bypass these.',
  login_required:'This posting is only visible after signing in to the job site. PROVEN does not sign in on your behalf.',
  not_found:'The site says this posting doesn’t exist. It may have been removed or the link may be incomplete.',
  timeout:'The job site took too long to respond.',
  too_large:'The page is too large to analyse safely.',
  unsupported_content:'The link doesn’t point to a web page PROVEN can read (for example, it is a file download).',
  js_required:'This job site only shows the description after running scripts in a browser, which PROVEN does not do for this site.',
  no_job_content:'PROVEN reached the page but could not find a job description on it.',
  network:'The job site could not be reached.',
};

const cache=new Map<string,{expires:number;value:Retrieval&{ok:true}}>();
const CACHE_TTL=15*60*1000,CACHE_MAX=200;

function finish(job:ExtractedJob){
  const description=job.description.trim();
  const truncated=description.length>MAX_DESCRIPTION_CHARS;
  return {job:{...job,description:truncated?description.slice(0,MAX_DESCRIPTION_CHARS):description},truncated};
}
const substantive=(job:ExtractedJob|null)=>Boolean(job&&job.description.trim().length>=MIN_DESCRIPTION_CHARS);

function failure(reason:RetrievalFailure,sourceUrl:string,normalizedUrl:string,message=failureMessages[reason]):Retrieval{return {ok:false,reason,message,sourceUrl,normalizedUrl}}

function classify(e:unknown):RetrievalFailure{
  if(e instanceof UnsafeUrlError)return e.reason==='invalid'||e.reason==='length'?'invalid_url':'unsafe_destination';
  if(e instanceof FetchError){
    if(e.reason==='http_error'){if(e.status===404||e.status===410)return 'not_found';if(e.status===401)return 'login_required';if(e.status===403||e.status===429||e.status===451||e.status===999)return 'blocked';return 'network'}
    if(e.reason==='too_many_redirects')return 'network';
    return e.reason as RetrievalFailure;
  }
  return 'network';
}

export async function retrieveJobPosting(input:string,options:FetcherOptions&{useCache?:boolean;onStage?:(stage:string)=>void}={}):Promise<Retrieval>{
  let url:URL;
  try{url=validateJobUrl(input,{allowedPorts:options.allowedPorts})}catch(e){const reason=classify(e);return failure(reason,input.slice(0,2048),'',e instanceof Error?e.message:undefined)}
  const sourceUrl=url.toString(),normalizedUrl=normalizeJobUrl(url);
  if(options.useCache!==false){const hit=cache.get(normalizedUrl);if(hit&&hit.expires>Date.now())return {...hit.value,sourceUrl}}
  const done=(method:RetrievalMethod,finalUrl:string,job:ExtractedJob):Retrieval=>{const f=finish(job);const value={ok:true as const,method,sourceUrl,normalizedUrl,finalUrl,job:f.job,truncated:f.truncated,retrievedAt:new Date().toISOString()};cache.set(normalizedUrl,{expires:Date.now()+CACHE_TTL,value});if(cache.size>CACHE_MAX)cache.delete(cache.keys().next().value!);return value};
  try{
    if(!(await checkRobots(url,options)))return failure('robots_disallowed',sourceUrl,normalizedUrl);
    const provider=await runProviderAdapter(url,options).catch(()=>null);
    if(provider&&substantive(provider.job))return done(`provider:${provider.adapter}`,sourceUrl,provider.job);
    const doc=await safeFetch(sourceUrl,options);
    const final=new URL(doc.url);
    if(final.origin!==url.origin&&!(await checkRobots(final,options)))return failure('robots_disallowed',sourceUrl,normalizedUrl);
    if(/json/i.test(doc.contentType))return failure('unsupported_content',sourceUrl,normalizedUrl);
    if(/^text\/plain/i.test(doc.contentType)){const job={...emptyJob(),description:doc.body,application_url:doc.url};return substantive(job)?done('html',doc.url,job):failure('no_job_content',sourceUrl,normalizedUrl)}
    const extraction=extractFromHtml(doc.body,doc.url);
    if(substantive(extraction.job)&&!extraction.signals.blocked)return done(extraction.method,doc.url,extraction.job);
    if(extraction.signals.blocked)return failure('blocked',sourceUrl,normalizedUrl);
    if(extraction.signals.loginWall)return failure('login_required',sourceUrl,normalizedUrl);
    if(renderingConfigured()){
      options.onStage?.('rendering');
      const rendered=await renderPage(doc.url);
      if(rendered&&!rendered.signals.blocked&&substantive(rendered.job))return done('rendered',doc.url,rendered.job);
    }
    return failure(extraction.signals.jsRequired?'js_required':'no_job_content',sourceUrl,normalizedUrl);
  }catch(e){return failure(classify(e),sourceUrl,normalizedUrl)}
}

/** A person-supplied description, used when retrieval fails or needs correcting. */
export function manualJob(description:string,hints:{title?:string;organisation?:string}={}):ExtractedJob{
  return {...emptyJob(),title:(hints.title||'').trim().slice(0,300),organisation:(hints.organisation||'').trim().slice(0,300),description:description.trim().slice(0,MAX_DESCRIPTION_CHARS)};
}
export function clearRetrievalCache(){cache.clear()}
