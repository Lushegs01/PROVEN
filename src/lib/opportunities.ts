import {z} from 'zod';

/** Shared by the posting form, the API, the listing filters and alerts. Mirrors the checks in migration 0018. */
export const opportunityTypes=['SIWES','Industrial training','Internship','Apprenticeship','Graduate trainee','Entry-level employment','Fellowship','Research opportunity'] as const;
export const workModes=['Onsite','Hybrid','Remote'] as const;
export const academicLevels=['Secondary school','OND / NCE','Undergraduate','HND','Graduate','Postgraduate'] as const;
export const MAX_DOCUMENTS=10;
export const PAGE_SIZE=20;

export type OpportunityRow={id:string;organisation_id:string;title:string;type:string;description:string;responsibilities:string;eligibility:string;instructions:string;discipline:string;academic_level:string;location:string;work_mode:string;compensation:string;deadline:string;documents:string[];status:string;created_at:string;updated_at:string;published_at:string|null};
export type OrganisationLabel={name:string;verified:boolean};

/** Required documents arrive as one per line; blank lines and duplicates (ignoring case) are dropped. */
export function parseDocuments(text:string):string[]{
  const seen=new Set<string>();const out:string[]=[];
  for(const raw of text.split(/\r?\n/)){const name=raw.trim().replace(/\s+/g,' ');if(!name)continue;const key=name.toLowerCase();if(seen.has(key))continue;seen.add(key);out.push(name)}
  return out;
}
const documentList=z.string().max(2000).default('').transform(parseDocuments).pipe(z.array(z.string().min(2,'Each document name needs at least 2 characters.').max(120,'Keep each document name under 120 characters.')).max(MAX_DOCUMENTS,`List at most ${MAX_DOCUMENTS} documents.`));
const optionalLevel=z.union([z.enum(academicLevels),z.literal('')]).default('');

/** The editable fields of a posting. */
export const opportunityFields=z.object({
  title:z.string().trim().min(3).max(180),
  type:z.enum(opportunityTypes),
  description:z.string().trim().min(20).max(10000),
  responsibilities:z.string().trim().max(10000).default(''),
  eligibility:z.string().trim().min(10).max(5000),
  instructions:z.string().trim().max(5000).default(''),
  discipline:z.string().trim().max(120).default(''),
  academic_level:optionalLevel,
  location:z.string().trim().min(2).max(120),
  work_mode:z.enum(workModes),
  compensation:z.string().trim().min(2).max(200),
  deadline:z.iso.datetime(),
  documents:documentList,
  status:z.enum(['draft','published']).default('published'),
});
/** Publishing needs a future deadline; a draft may be saved with any date and fixed before publishing. */
export const publishable=<T extends {status:string;deadline:string}>(v:T)=>v.status!=='published'||new Date(v.deadline)>new Date();
export const deadlineIssue={message:'Choose a deadline in the future before publishing.',path:['deadline']};

/** Listing filters, read from the page's search parameters. Anything unexpected is ignored rather than rejected. */
export type Filters={q:string;type:string;mode:string;location:string;discipline:string;level:string;saved:boolean};
const clean=(v:unknown,max:number)=>typeof v==='string'?v.replace(/[%_,()"'\\*]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
export function readFilters(params:Record<string,string|string[]|undefined>):Filters{
  const one=(k:string)=>{const v=params[k];return Array.isArray(v)?v[0]:v};
  const type=one('type')??'';const mode=one('mode')??'';const level=one('level')??'';
  return {q:clean(one('q'),80),type:(opportunityTypes as readonly string[]).includes(type)?type:'',mode:(workModes as readonly string[]).includes(mode)?mode:'',location:clean(one('location'),120),discipline:clean(one('discipline'),120),level:(academicLevels as readonly string[]).includes(level)?level:'',saved:one('saved')==='1'};
}
export function hasFilters(f:Filters){return Boolean(f.q||f.type||f.mode||f.location||f.discipline||f.level||f.saved)}
/** The query string for a set of filters (and an optional page cursor). */
export function filterQuery(f:Filters,after?:string){
  const p=new URLSearchParams();
  for(const [k,v] of [['q',f.q],['type',f.type],['mode',f.mode],['location',f.location],['discipline',f.discipline],['level',f.level]] as const)if(v)p.set(k,v);
  if(f.saved)p.set('saved','1');if(after)p.set('after',after);
  const s=p.toString();return s?`?${s}`:'';
}

/** Keyset paging over (deadline, id): stable while postings are added or closed, unlike offsets. */
export function encodeCursor(row:{deadline:string;id:string}){return `${new Date(row.deadline).toISOString()}_${row.id}`}
export function decodeCursor(value:unknown):{deadline:string;id:string}|null{
  if(typeof value!=='string')return null;const m=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(value);
  if(!m||Number.isNaN(new Date(m[1]).getTime()))return null;return {deadline:m[1],id:m[2]};
}
/** The PostgREST "or" filter for rows after a cursor. Values are quoted: timestamps contain reserved characters. */
export function afterCursorFilter(c:{deadline:string;id:string}){return `deadline.gt."${c.deadline}",and(deadline.eq."${c.deadline}",id.gt.${c.id})`}

/** Opportunities from other sites, stored by the background worker (migration 0020). Apply links open the source. */
export type ExternalRow={id:string;source:string;title:string;company:string;location:string;snippet:string;salary:string;type:string;work_mode:string;url:string;listed_at:string};
export const externalSourceNames:Record<string,string>={jooble:'Jooble'};
export const sourceName=(source:string)=>externalSourceNames[source]??source;
/** The query string for the "From other sites" view. Discipline, level and saved do not apply to outside listings. */
export function externalQuery(f:Filters,after?:string){
  const p=new URLSearchParams({source:'external'});
  for(const [k,v] of [['q',f.q],['type',f.type],['mode',f.mode],['location',f.location]] as const)if(v)p.set(k,v);
  if(after)p.set('after',after);return `?${p.toString()}`;
}
export const hasExternalFilters=(f:Filters)=>Boolean(f.q||f.type||f.mode||f.location);
/** Keyset paging over (listed_at, id), newest first. */
export const encodeExternalCursor=(row:{listed_at:string;id:string})=>encodeCursor({deadline:row.listed_at,id:row.id});
export function decodeExternalCursor(value:unknown){const c=decodeCursor(value);return c?{listed_at:c.deadline,id:c.id}:null}
export function beforeExternalCursorFilter(c:{listed_at:string;id:string}){return `listed_at.lt."${c.listed_at}",and(listed_at.eq."${c.listed_at}",id.lt.${c.id})`}
/** "Listed today", "Listed 3 days ago". */
export function listedAgo(date:string,now=new Date()){
  const days=Math.floor((now.getTime()-new Date(date).getTime())/864e5);
  return days<1?'Listed today':days===1?'Listed yesterday':`Listed ${days} days ago`;
}

/** When a posting closes, in West Africa Time, to the minute. */
export function formatDeadline(date:string){return new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Africa/Lagos'}).format(new Date(date))+' WAT'}
/** "Closes today", "3 days left" and so on; null once closed. */
export function timeLeft(date:string,now=new Date()){
  const ms=new Date(date).getTime()-now.getTime();if(ms<=0)return null;
  const hours=Math.floor(ms/3600000);if(hours<24)return hours<1?'Closes within the hour':`Closes in ${hours} hour${hours===1?'':'s'}`;
  const days=Math.floor(hours/24);return `${days} day${days===1?'':'s'} left`;
}

/** Illustrative postings for the unconfigured preview. Never saved, never applied to. */
export const demoOpportunities:OpportunityRow[]=[
  {id:'illustration-siwes',organisation_id:'illustration',title:'SIWES placement: field engineering',type:'SIWES',description:'Six months with a field engineering team installing and maintaining solar mini-grids, with a supervisor who signs off your logbook every week.',responsibilities:'Assist with site surveys and installations. Record maintenance readings. Prepare a short weekly report for your supervisor.',eligibility:'Undergraduate in electrical, electronic or mechanical engineering, due for SIWES this session.',instructions:'Write a short note about any hands-on project you have done, and share the record that shows it.',discipline:'Engineering',academic_level:'Undergraduate',location:'Ibadan',work_mode:'Onsite',compensation:'₦60,000 / month stipend',deadline:new Date(Date.now()+12*864e5).toISOString(),documents:['SIWES placement letter','CV'],status:'published',created_at:new Date().toISOString(),updated_at:new Date().toISOString(),published_at:new Date().toISOString()},
  {id:'illustration-data',organisation_id:'illustration',title:'Data analyst internship',type:'Internship',description:'Help an operations team turn delivery data into weekly dashboards, and learn how analysis informs real decisions.',responsibilities:'Clean and join datasets. Build and maintain dashboards. Present one finding each fortnight.',eligibility:'Final-year student or recent graduate with some spreadsheet or SQL experience.',instructions:'',discipline:'Statistics or computer science',academic_level:'Graduate',location:'Lagos',work_mode:'Hybrid',compensation:'₦150,000 / month',deadline:new Date(Date.now()+3*864e5).toISOString(),documents:['CV'],status:'published',created_at:new Date().toISOString(),updated_at:new Date().toISOString(),published_at:new Date().toISOString()},
  {id:'illustration-research',organisation_id:'illustration',title:'Research assistant, public health',type:'Research opportunity',description:'Support a community health study with data collection, literature reviews and careful record keeping.',responsibilities:'Conduct structured interviews. Summarise papers. Keep the study log accurate.',eligibility:'Postgraduate student in public health, nursing or a related field.',instructions:'',discipline:'Public health',academic_level:'Postgraduate',location:'Remote',work_mode:'Remote',compensation:'Not disclosed',deadline:new Date(Date.now()+25*864e5).toISOString(),documents:[],status:'published',created_at:new Date().toISOString(),updated_at:new Date().toISOString(),published_at:new Date().toISOString()},
];
