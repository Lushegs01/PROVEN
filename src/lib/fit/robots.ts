import {safeFetch,FetchError,type FetcherOptions} from './fetcher';

/**
 * robots.txt handling per RFC 9309. PROVEN Fit fetches one page on a person's explicit request, but it
 * still honours sites that ask automated clients to stay out. Rules for our product token win over `*`.
 * 4xx (no robots file) allows access; 5xx or an unreachable file is treated as "disallow" as the RFC
 * requires, and the person is offered manual entry instead.
 */
export const ROBOTS_TOKEN='provenfitbot';
type Rule={allow:boolean;pattern:string};
type Group={agents:string[];rules:Rule[]};

export function parseRobots(text:string):Group[]{
  const groups:Group[]=[];let current:Group|null=null;let lastWasAgent=false;
  for(const rawLine of text.split(/\r?\n/).slice(0,5000)){
    const line=rawLine.replace(/#.*$/,'').trim();if(!line)continue;
    const idx=line.indexOf(':');if(idx<0)continue;
    const key=line.slice(0,idx).trim().toLowerCase(),value=line.slice(idx+1).trim();
    if(key==='user-agent'){if(!current||!lastWasAgent){current={agents:[],rules:[]};groups.push(current)}current.agents.push(value.toLowerCase());lastWasAgent=true;continue}
    lastWasAgent=false;
    if(!current)continue;
    if(key==='allow'||key==='disallow'){if(key==='disallow'&&value==='')continue;current.rules.push({allow:key==='allow',pattern:value})}
  }
  return groups;
}

function patternMatches(pattern:string,path:string){
  const anchored=pattern.endsWith('$');const body=anchored?pattern.slice(0,-1):pattern;
  const regex=new RegExp('^'+body.split('*').map(s=>s.replace(/[.+?^${}()|[\]\\]/g,'\\$&')).join('.*')+(anchored?'$':''));
  return regex.test(path);
}

export function robotsAllows(groups:Group[],pathWithQuery:string,token=ROBOTS_TOKEN){
  const specific=groups.filter(g=>g.agents.some(a=>a!=='*'&&token.startsWith(a)));
  const chosen=specific.length?specific:groups.filter(g=>g.agents.includes('*'));
  const rules=chosen.flatMap(g=>g.rules);
  let best:Rule|null=null;
  for(const rule of rules){if(!patternMatches(rule.pattern,pathWithQuery))continue;if(!best||rule.pattern.length>best.pattern.length||(rule.pattern.length===best.pattern.length&&rule.allow&&!best.allow))best=rule}
  return best?best.allow:true;
}

const cache=new Map<string,{expires:number;groups:Group[]|'disallow_all'}>();
const TTL=60*60*1000;

export async function checkRobots(url:URL,options:FetcherOptions={}):Promise<boolean>{
  const origin=url.origin;const now=Date.now();
  let entry=cache.get(origin);
  if(!entry||entry.expires<now){
    let groups:Group[]|'disallow_all';
    try{const doc=await safeFetch(`${origin}/robots.txt`,{...options,maxBytes:512*1024,maxDecodedBytes:512*1024,timeoutMs:Math.min(options.timeoutMs??5000,5000),accept:'text/plain',contentTypes:/^(text\/plain|text\/html|application\/octet-stream)?$/i});groups=doc.contentType.startsWith('text/html')?[]:parseRobots(doc.body)}
    catch(e){
      if(e instanceof FetchError&&e.reason==='http_error'&&e.status&&e.status>=400&&e.status<500)groups=[];
      else if(e instanceof FetchError&&e.reason==='unsafe_destination')throw e;
      else groups='disallow_all';
    }
    entry={expires:now+TTL,groups};cache.set(origin,entry);
    if(cache.size>500)cache.delete(cache.keys().next().value!);
  }
  if(entry.groups==='disallow_all')return false;
  return robotsAllows(entry.groups,url.pathname+url.search);
}
export function clearRobotsCache(){cache.clear()}
