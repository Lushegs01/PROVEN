import http from 'node:http';
import https from 'node:https';
import {lookup as dnsLookup} from 'node:dns/promises';
import type {LookupAddress} from 'node:dns';
import zlib from 'node:zlib';
import {validateJobUrl,isPublicAddress,UnsafeUrlError} from './url';

/**
 * JobPostingFetcher: a deliberately narrow HTTP client for untrusted, user-supplied URLs.
 *
 * - Every hostname is resolved here and every resolved address must be public unicast. The socket then
 *   connects to the address that was checked (custom `lookup`), so DNS rebinding between the check and
 *   the connection cannot reach an internal service.
 * - Redirects are followed manually; each hop is re-validated, and https→http downgrades are refused.
 * - Compressed and decompressed size, total time and content type are all bounded.
 * - No cookies, no credentials, no client certificates; the environment's HTTP proxy is not used, because
 *   a proxy would re-resolve the host and defeat the address check.
 */
export type FetchFailure='unsafe_destination'|'timeout'|'too_large'|'unsupported_content'|'too_many_redirects'|'network'|'http_error';
export class FetchError extends Error{constructor(public reason:FetchFailure,message:string,public status?:number){super(message);this.name='FetchError'}}

export type FetchedDocument={url:string;status:number;contentType:string;body:string;redirects:string[]};
export type Resolver=(hostname:string)=>Promise<LookupAddress[]>;
export type FetcherOptions={
  resolve?:Resolver;
  /** Address policy; tests may permit a loopback fixture. Production always uses isPublicAddress. */
  addressAllowed?:(address:string)=>boolean;
  allowedPorts?:number[];
  timeoutMs?:number;
  maxBytes?:number;
  maxDecodedBytes?:number;
  maxRedirects?:number;
  accept?:string;
  contentTypes?:RegExp;
  userAgent?:string;
};

export const FETCH_USER_AGENT='PROVENFitBot/1.0 (job compatibility check requested by a signed-in user)';
const defaults={timeoutMs:10000,maxBytes:2*1024*1024,maxDecodedBytes:4*1024*1024,maxRedirects:5,accept:'text/html,application/xhtml+xml,application/json;q=0.9,application/ld+json;q=0.9,text/plain;q=0.5',contentTypes:/^(text\/html|application\/xhtml\+xml|application\/(ld\+)?json|text\/plain)$/i};

const systemResolver:Resolver=async hostname=>dnsLookup(hostname,{all:true,verbatim:true});

async function resolveSafely(hostname:string,options:FetcherOptions){
  const allowed=options.addressAllowed??isPublicAddress;
  const bare=hostname.replace(/^\[|\]$/g,'');
  let addresses:LookupAddress[];
  try{addresses=/^[0-9.]+$|:/.test(bare)?[{address:bare,family:bare.includes(':')?6:4}]:await (options.resolve??systemResolver)(hostname)}catch{throw new FetchError('network','The job posting’s host name could not be resolved.')}
  if(!addresses.length)throw new FetchError('network','The job posting’s host name could not be resolved.');
  // Refuse the whole host if any answer is internal: an attacker-controlled zone could mix answers.
  if(addresses.some(a=>!allowed(a.address)))throw new FetchError('unsafe_destination','This link resolves to a private or internal network address.');
  return addresses;
}

function decoder(encoding:string|undefined){
  switch((encoding||'').trim().toLowerCase()){
    case '':case 'identity':return null;
    case 'gzip':case 'x-gzip':return zlib.createGunzip();
    case 'deflate':return zlib.createInflate();
    case 'br':return zlib.createBrotliDecompress();
    default:throw new FetchError('unsupported_content','The site returned an unsupported content encoding.');
  }
}

function charsetOf(contentType:string){const m=contentType.match(/charset="?([\w.:-]+)"?/i);return m?m[1].toLowerCase():'utf-8'}
function decodeText(bytes:Buffer,contentType:string){
  try{return new TextDecoder(charsetOf(contentType),{fatal:false}).decode(bytes)}catch{return new TextDecoder('utf-8').decode(bytes)}
}

type Hop={status:number;location?:string;contentType:string;body?:Buffer};

function requestOnce(url:URL,addresses:LookupAddress[],options:Required<Pick<FetcherOptions,'timeoutMs'|'maxBytes'|'maxDecodedBytes'|'accept'|'contentTypes'|'userAgent'>>,deadline:number):Promise<Hop>{
  return new Promise((resolve,reject)=>{
    const remaining=deadline-Date.now();if(remaining<=0)return reject(new FetchError('timeout','The job posting took too long to respond.'));
    const client=url.protocol==='https:'?https:http;
    let settled=false;const finish=(fn:()=>void)=>{if(!settled){settled=true;clearTimeout(timer);fn()}};
    const req=client.request(url,{
      method:'GET',agent:false,
      headers:{'User-Agent':options.userAgent,Accept:options.accept,'Accept-Language':'en;q=1, *;q=0.5','Accept-Encoding':'gzip, deflate, br'},
      // Pin the connection to the addresses that were checked. Node may ask for one or all.
      lookup:((_host:string,opts:{all?:boolean},cb:(err:Error|null,address:string|LookupAddress[],family?:number)=>void)=>{if(opts&&opts.all)cb(null,addresses);else cb(null,addresses[0].address,addresses[0].family)}) as never,
    },res=>{
      const status=res.statusCode??0;const contentType=String(res.headers['content-type']||'').split(';')[0].trim().toLowerCase();const fullType=String(res.headers['content-type']||'');
      if(status>=300&&status<400&&res.headers.location){res.resume();return finish(()=>resolve({status,location:String(res.headers.location),contentType}))}
      if(status<200||status>=300){res.resume();return finish(()=>resolve({status,contentType}))}
      if(contentType&&!options.contentTypes.test(contentType)){res.destroy();return finish(()=>reject(new FetchError('unsupported_content','The link does not point to a web page.')))}
      const declared=Number(res.headers['content-length']||0);if(declared>options.maxBytes){res.destroy();return finish(()=>reject(new FetchError('too_large','The job posting page is too large to analyse.')))}
      let decode:zlib.Gunzip|zlib.Inflate|zlib.BrotliDecompress|null;try{decode=decoder(res.headers['content-encoding'] as string|undefined)}catch(e){res.destroy();return finish(()=>reject(e))}
      let raw=0,decoded=0;const chunks:Buffer[]=[];
      const fail=(e:FetchError)=>{res.destroy();decode?.destroy();finish(()=>reject(e))};
      res.on('data',(c:Buffer)=>{raw+=c.length;if(raw>options.maxBytes)fail(new FetchError('too_large','The job posting page is too large to analyse.'))});
      const sink=decode??res;
      if(decode){res.pipe(decode);decode.on('error',()=>fail(new FetchError('network','The job posting could not be decoded.')))}
      sink.on('data',(c:Buffer)=>{decoded+=c.length;if(decoded>options.maxDecodedBytes)return fail(new FetchError('too_large','The job posting page is too large to analyse.'));chunks.push(c)});
      sink.on('end',()=>finish(()=>resolve({status,contentType:fullType||contentType,body:Buffer.concat(chunks)})));
      res.on('error',()=>fail(new FetchError('network','The connection to the job posting was interrupted.')));
    });
    const timer=setTimeout(()=>{req.destroy();finish(()=>reject(new FetchError('timeout','The job posting took too long to respond.')))},remaining);
    req.on('error',e=>finish(()=>reject(e instanceof FetchError?e:new FetchError('network','The job posting could not be reached.'))));
    req.end();
  });
}

/** GET a URL under the policy above. Non-2xx final responses throw FetchError('http_error') with the status. */
export async function safeFetch(input:string,options:FetcherOptions={}):Promise<FetchedDocument>{
  const o={timeoutMs:options.timeoutMs??defaults.timeoutMs,maxBytes:options.maxBytes??defaults.maxBytes,maxDecodedBytes:options.maxDecodedBytes??defaults.maxDecodedBytes,accept:options.accept??defaults.accept,contentTypes:options.contentTypes??defaults.contentTypes,userAgent:options.userAgent??FETCH_USER_AGENT};
  const deadline=Date.now()+o.timeoutMs;const redirects:string[]=[];
  let url:URL;
  try{url=validateJobUrl(input,{allowedPorts:options.allowedPorts})}catch(e){throw e instanceof UnsafeUrlError?new FetchError('unsafe_destination',e.message):e}
  for(let hop=0;;hop++){
    const addresses=await resolveSafely(url.hostname,options);
    const result=await requestOnce(url,addresses,o,deadline);
    if(result.location){
      if(hop>=(options.maxRedirects??defaults.maxRedirects))throw new FetchError('too_many_redirects','The job posting redirected too many times.');
      let next:URL;
      try{next=validateJobUrl(new URL(result.location,url).toString(),{allowedPorts:options.allowedPorts})}catch(e){throw new FetchError('unsafe_destination',e instanceof Error?`The job posting redirected to a link that cannot be retrieved: ${e.message}`:'The job posting redirected to an unsafe link.')}
      if(url.protocol==='https:'&&next.protocol==='http:')throw new FetchError('unsafe_destination','The job posting redirected from a secure link to an insecure one.');
      redirects.push(next.toString());url=next;continue;
    }
    if(result.status<200||result.status>=300)throw new FetchError('http_error',`The site responded with status ${result.status}.`,result.status);
    return {url:url.toString(),status:result.status,contentType:result.contentType,body:decodeText(result.body??Buffer.alloc(0),result.contentType),redirects};
  }
}
