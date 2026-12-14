import {parse,parseFragment,type DefaultTreeAdapterMap} from 'parse5';

/**
 * JobContentExtractor. Layer 1: schema.org JobPosting JSON-LD and page metadata. Layer 2: the visible
 * job description, with navigation, cookie notices, footers, scripts and recommendation blocks removed.
 * Parsing is done with a spec-compliant parser; nothing from the page is ever executed or rendered.
 */
type Node=DefaultTreeAdapterMap['node'];
type Element=DefaultTreeAdapterMap['element'];

export type ExtractedJob={
  title:string;organisation:string;location:string;employment_type:string;work_arrangement:string;
  date_posted:string;valid_through:string;salary:string;application_url:string;
  description:string;
  /** Explicit schema.org fields when the posting provides them. */
  structured:{skills:string;qualifications:string;education:string;experience:string;responsibilities:string};
};
export type Extraction={job:ExtractedJob;method:'json_ld'|'html';signals:{jsRequired:boolean;blocked:boolean;loginWall:boolean;pageTitle:string;textLength:number}};

export const emptyJob=():ExtractedJob=>({title:'',organisation:'',location:'',employment_type:'',work_arrangement:'',date_posted:'',valid_through:'',salary:'',application_url:'',description:'',structured:{skills:'',qualifications:'',education:'',experience:'',responsibilities:''}});

const isElement=(n:Node):n is Element=>'tagName' in n;
const attr=(el:Element,name:string)=>el.attrs.find(a=>a.name===name)?.value??'';
function children(n:Node):Node[]{if(isElement(n)&&n.tagName==='template')return [];return 'childNodes' in n?(n.childNodes as Node[]):[]}
function* walk(n:Node):Generator<Node>{yield n;for(const c of children(n))yield* walk(c)}

const dropTags=new Set(['script','style','noscript','template','svg','canvas','iframe','object','embed','video','audio','picture','img','nav','footer','aside','form','button','select','input','textarea','dialog','head','link','meta']);
const dropRoles=new Set(['navigation','banner','contentinfo','complementary','dialog','alertdialog','search','menu','menubar']);
const dropHints=/(^|[\s_-])(cookie|consent|gdpr|onetrust|advert|ads|adsbox|newsletter|subscribe|related|similar|recommend|recommended|share|social|breadcrumbs?|sidebar|modal|popup|banner|skip-link|site-header|site-footer|global-nav|footer|navbar|menu)([\s_-]|$)/i;
const blockTags=new Set(['p','div','section','article','main','header','ul','ol','li','h1','h2','h3','h4','h5','h6','br','tr','table','dl','dt','dd','blockquote','pre','hr']);

function dropped(el:Element){
  if(dropTags.has(el.tagName))return true;
  if(dropRoles.has(attr(el,'role').toLowerCase()))return true;
  if(attr(el,'aria-hidden')==='true'||el.attrs.some(a=>a.name==='hidden'))return true;
  const hint=`${attr(el,'id')} ${attr(el,'class')}`;
  if(hint.trim()&&dropHints.test(hint)&&!/job|posting|description|vacanc|position|role/i.test(hint))return true;
  return false;
}

/** Visible text with block structure preserved as line breaks and list items as bullets. */
export function textOf(node:Node):string{
  const out:string[]=[];
  const visit=(n:Node)=>{
    if(n.nodeName==='#text'){out.push((n as DefaultTreeAdapterMap['textNode']).value);return}
    if(!isElement(n)){for(const c of children(n))visit(c);return}
    if(dropped(n))return;
    const block=blockTags.has(n.tagName);
    if(block)out.push('\n');
    if(n.tagName==='li')out.push('• ');
    for(const c of children(n))visit(c);
    if(block)out.push('\n');
  };
  visit(node);
  return out.join('').replace(/[ \t\f\v ]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').replace(/^• *\n/gm,'').trim();
}

export function htmlToText(html:string){return textOf(parseFragment(html) as unknown as Node)}

// ---------- Layer 1: JSON-LD ----------
type Json=Record<string,unknown>;
const str=(v:unknown):string=>{if(v==null)return '';if(typeof v==='string')return v.trim();if(typeof v==='number'||typeof v==='boolean')return String(v);if(Array.isArray(v))return v.map(str).filter(Boolean).join(', ');if(typeof v==='object'){const o=v as Json;return str(o.name??o['@value']??o.value??'')}return ''};
const typeIs=(o:Json,type:string)=>{const t=o['@type'];return Array.isArray(t)?t.map(String).includes(type):String(t)===type};

export function findJobPostings(data:unknown,depth=0):Json[]{
  if(depth>6||data==null||typeof data!=='object')return [];
  if(Array.isArray(data))return data.flatMap(d=>findJobPostings(d,depth+1));
  const o=data as Json;
  if(typeIs(o,'JobPosting'))return [o];
  return [...findJobPostings(o['@graph'],depth+1),...findJobPostings(o.mainEntity,depth+1),...findJobPostings(o.itemListElement,depth+1)];
}

function location(o:Json){
  const locs=Array.isArray(o.jobLocation)?o.jobLocation:o.jobLocation?[o.jobLocation]:[];
  const parts=locs.map(l=>{const a=(l as Json)?.address as Json|string|undefined;if(typeof a==='string')return a;if(!a)return str((l as Json)?.name);return [a.addressLocality,a.addressRegion,a.addressCountry].map(str).filter(Boolean).join(', ')}).filter(Boolean);
  const remote=str(o.jobLocationType).toUpperCase().includes('TELECOMMUTE');
  const applicant=str((o.applicantLocationRequirements as Json)?.name??o.applicantLocationRequirements);
  return {location:[...new Set(parts)].join(' · ')||(remote&&applicant?`Remote (${applicant})`:''),remote};
}
function salary(o:Json){
  const s=o.baseSalary as Json|undefined;if(!s||typeof s!=='object')return str(o.baseSalary);
  const v=s.value as Json|number|undefined;const cur=str(s.currency);
  if(typeof v==='number')return `${cur} ${v}`.trim();
  if(v&&typeof v==='object'){const min=str(v.minValue),max=str(v.maxValue),val=str(v.value),unit=str(v.unitText);return `${cur} ${min&&max?`${min}–${max}`:val||min||max}${unit?` per ${unit.toLowerCase()}`:''}`.trim()}
  return '';
}
const dateOnly=(v:unknown)=>{const s=str(v);const d=s?new Date(s):null;return d&&!Number.isNaN(d.valueOf())?d.toISOString():''};

export function jobFromJsonLd(o:Json):ExtractedJob{
  const job=emptyJob();const loc=location(o);
  job.title=str(o.title)||str(o.name);
  job.organisation=str(o.hiringOrganization);
  job.location=loc.location;
  job.employment_type=str(o.employmentType).replace(/_/g,' ').toLowerCase();
  job.work_arrangement=loc.remote?'Remote':'';
  job.date_posted=dateOnly(o.datePosted);
  job.valid_through=dateOnly(o.validThrough);
  job.salary=salary(o);
  job.application_url=str(o.url)||str((o.directApply as Json)?.url);
  const desc=str(o.description);
  job.description=/<[a-z][\s\S]*>/i.test(desc)?htmlToText(desc):htmlToText(desc.replace(/\n/g,'<br>'));
  const clean=(v:unknown)=>{const s=str(v);return /<[a-z][\s\S]*>/i.test(s)?htmlToText(s):s};
  job.structured={skills:clean(o.skills),qualifications:clean(o.qualifications),education:clean(o.educationRequirements),experience:clean(o.experienceRequirements),responsibilities:clean(o.responsibilities)};
  return job;
}

// ---------- Layer 2: visible content ----------
const jobWords=/\b(requirements?|qualifications?|responsibilit(y|ies)|experience|skills?|about the role|what you('|’)ll do|what we('|’)re looking for|you will|you have|must have|nice to have|preferred|bachelor|degree|apply)\b/gi;
type Candidate={el:Element;length:number;hits:number;linkRatio:number;depth:number;ancestors:Set<Element>};

/** One bottom-up pass: visible text length, keyword hits and link text per block element. */
function candidates(root:Node){
  const found:Candidate[]=[];
  type Stats={length:number;hits:number;link:number};
  const visit=(n:Node,depth:number,inLink:boolean,ancestors:Element[]):Stats=>{
    if(n.nodeName==='#text'){const v=(n as DefaultTreeAdapterMap['textNode']).value;const length=v.replace(/\s+/g,' ').trim().length;return {length,hits:(v.match(jobWords)||[]).length,link:inLink?length:0}}
    if(isElement(n)&&dropped(n))return {length:0,hits:0,link:0};
    const el=isElement(n)?n:null;const link=inLink||el?.tagName==='a';
    const total={length:0,hits:0,link:0};
    for(const c of children(n)){const s=visit(c,depth+1,link,el?[...ancestors,el]:ancestors);total.length+=s.length;total.hits+=s.hits;total.link+=s.link}
    if(el&&['main','article','section','div','td','body'].includes(el.tagName)&&total.length>=200)found.push({el,length:total.length,hits:total.hits,linkRatio:total.link/Math.max(1,total.length),depth,ancestors:new Set(ancestors)});
    return total;
  };
  visit(root,0,false,[]);
  return found;
}

/** Picks the smallest block that still holds most of the job content, rather than the whole page. */
export function mainContent(root:Node){
  const all=candidates(root).filter(c=>c.linkRatio<.5);
  if(!all.length)return '';
  const score=(c:Candidate)=>Math.min(c.length,12000)*(1-c.linkRatio)+c.hits*350+(['main','article'].includes(c.el.tagName)?600:0)+(/job|posting|description|vacanc|position|content/i.test(`${attr(c.el,'id')} ${attr(c.el,'class')}`)?500:0);
  const best=all.reduce((a,b)=>score(b)>score(a)?b:a);
  // Prefer a descendant block that keeps most of the best block's content and job keywords.
  const tighter=all.filter(c=>c.ancestors.has(best.el)&&c.length>=best.length*.6&&c.hits>=best.hits*.8);
  const chosen=tighter.length?tighter.reduce((a,b)=>b.depth>a.depth?b:a):best;
  return textOf(chosen.el);
}

function meta(doc:Node){
  const m:Record<string,string>={};let title='';let canonical='';const ld:string[]=[];
  for(const n of walk(doc)){
    if(!isElement(n))continue;
    if(n.tagName==='meta'){const key=(attr(n,'property')||attr(n,'name')).toLowerCase();if(key&&!m[key])m[key]=attr(n,'content').trim()}
    else if(n.tagName==='title'&&!title)title=textOf(n);
    else if(n.tagName==='link'&&attr(n,'rel').toLowerCase()==='canonical')canonical=attr(n,'href');
    else if(n.tagName==='script'&&attr(n,'type').toLowerCase().includes('ld+json'))ld.push(n.childNodes.map(c=>(c as DefaultTreeAdapterMap['textNode']).value??'').join(''));
  }
  return {m,title:title.trim(),canonical,ld};
}

const blockedTitle=/just a moment|attention required|access denied|are you a robot|captcha|verify you are human|security check|request blocked|pardon our interruption|bot detection/i;
const loginWall=/(sign in|log in|join now) to (view|see|apply|continue)|authwall|you must be logged in/i;
const jsNotice=/(enable|requires?) javascript|javascript (is )?(disabled|required)|you need to enable javascript/i;

/**
 * Next.js App Router pages stream their server-rendered data, including any JSON-LD a component renders,
 * inside `self.__next_f.push([n,"..."])` calls; the browser only turns it into a <script> tag after running
 * JavaScript. Decode those string literals (as JSON, never as code) and pull out JSON objects that are
 * schema.org data, so such postings can be read without a browser.
 */
const FLIGHT_CHUNK=/self\.__next_f\.push\(\[\d+,("(?:[^"\\]|\\.)*")\]\)/g;
const MAX_FLIGHT_CHARS=3_000_000;
function balancedObject(s:string,start:number,limit=400_000){
  let depth=0,inString=false,escaped=false;
  for(let i=start;i<s.length&&i<start+limit;i++){
    const c=s[i];
    if(inString){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')inString=false;continue}
    if(c==='"')inString=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0)return s.slice(start,i+1);
  }
  return null;
}
export function flightJsonLd(html:string):string[]{
  if(!html.includes('self.__next_f'))return [];
  let text='';
  for(const m of html.matchAll(FLIGHT_CHUNK)){try{text+=JSON.parse(m[1]) as string}catch{/* not a string chunk */}if(text.length>MAX_FLIGHT_CHARS)break}
  const found:string[]=[];const seen=new Set<number>();
  for(const marker of ['{"@context"','{"@type"','{"@graph"']){
    let from=0;
    while(found.length<20){
      const i=text.indexOf(marker,from);if(i<0)break;from=i+marker.length;
      if(seen.has(i))continue;seen.add(i);
      const obj=balancedObject(text,i);if(obj)found.push(obj);
    }
  }
  return found;
}

export function extractFromHtml(html:string,pageUrl:string):Extraction{
  const doc=parse(html) as unknown as Node;
  const {m,title,canonical,ld}=meta(doc);
  const parseLd=(raw:string)=>{try{return findJobPostings(JSON.parse(raw.trim().replace(/^<!--|-->$/g,'')))}catch{return []}};
  let postings=ld.flatMap(parseLd);
  if(!postings.length)postings=flightJsonLd(html).flatMap(parseLd);
  const body=[...walk(doc)].find(n=>isElement(n)&&n.tagName==='body')??doc;
  const visible=mainContent(body);
  const allText=textOf(body);
  const signals={jsRequired:allText.length<400&&(jsNotice.test(allText)||/id="(root|app|__next|__nuxt)"/.test(html)||html.includes('self.__next_f')),blocked:blockedTitle.test(title),loginWall:loginWall.test(allText.slice(0,4000)),pageTitle:title.slice(0,200),textLength:visible.length};
  if(postings.length){
    // Several postings on one page: prefer the one whose URL matches the page.
    const chosen=postings.find(p=>str(p.url)&&(str(p.url)===pageUrl||str(p.url)===canonical))??postings[0];
    const job=jobFromJsonLd(chosen);
    if(job.description.length<200&&visible.length>job.description.length)job.description=visible;
    job.organisation=job.organisation||m['og:site_name']||'';
    if(!job.application_url)job.application_url=canonical||pageUrl;
    return {job,method:'json_ld',signals};
  }
  const job=emptyJob();
  job.title=(m['og:title']||title).replace(/\s*[|\-–—]\s*[^|\-–—]{2,60}$/,'').trim()||title;
  job.organisation=m['og:site_name']||'';
  job.description=visible;
  job.application_url=canonical||pageUrl;
  return {job,method:'html',signals};
}
