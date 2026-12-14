import type {Priority} from './policy';
import type {Requirement,RequirementCategory,RequirementKind,EducationLevel} from './requirements';
import {canonicalTerm,looseText} from './terms';

/**
 * RequirementNormalizer: turns model-extracted requirements into the bounded, de-duplicated set that is
 * scored. It enforces structure the model cannot be trusted to respect:
 *  - every requirement must quote the posting; quotes that are not in the posting are dropped (this is the
 *    main defence against hallucinated or injected requirements),
 *  - eligibility and informational items never enter the score,
 *  - duplicates and spelling variants collapse into one requirement at the highest stated priority.
 */
export type RawRequirement={text:string;quote:string;category:RequirementCategory;priority:Priority;kind:RequirementKind;match_mode:'all'|'any';terms:string[];min_years:number|null;education_level:EducationLevel|null|'none'};
export const MAX_REQUIREMENTS=60;
const eligibilityKinds=new Set<RequirementKind>(['work_authorisation','licence','location','clearance','availability']);
const rank:Record<Priority,number>={essential:3,preferred:2,nice_to_have:1,eligibility:4,informational:0};
const clip=(s:string,n:number)=>s.replace(/\s+/g,' ').trim().slice(0,n);

export function quoteIsGrounded(quote:string,posting:string){
  const q=looseText(quote);if(q.length<4)return false;
  const p=looseText(posting);
  if(p.includes(q))return true;
  // Tolerate the model trimming a long sentence: the first 8 words must appear verbatim.
  const head=q.split(' ').slice(0,8).join(' ');
  return head.length>=12&&p.includes(head);
}

export function normalizeRequirements(raw:RawRequirement[],posting:string):{requirements:Requirement[];dropped:{ungrounded:number;duplicates:number;overflow:number}}{
  const dropped={ungrounded:0,duplicates:0,overflow:0};
  const byKey=new Map<string,Requirement>();
  for(const r of raw){
    if(!quoteIsGrounded(r.quote,posting)){dropped.ungrounded++;continue}
    let category=r.category,priority=r.priority,kind=r.kind;
    if(eligibilityKinds.has(kind)||category==='eligibility'||priority==='eligibility'){category='eligibility';priority='eligibility';if(!eligibilityKinds.has(kind)&&kind!=='certification')kind='other'}
    else if(category==='informational'||priority==='informational'){category='informational';priority='informational'}
    // Keep categories consistent with the kind, so weights land in the right dimension.
    const byKind:Partial<Record<RequirementKind,RequirementCategory>>={skill:'skills',soft_skill:'skills',experience:'experience',project:'projects',education:'education',certification:'education',assessment:'assessments',domain:'domain'};
    if(category!=='eligibility'&&category!=='informational'&&byKind[kind])category=byKind[kind]!;
    const terms=[...new Set(r.terms.map(canonicalTerm).filter(t=>t.length>0&&t.length<=80))].slice(0,12);
    const min_years=typeof r.min_years==='number'&&Number.isFinite(r.min_years)&&r.min_years>0?Math.min(40,Math.round(r.min_years*10)/10):null;
    const education_level=r.education_level&&r.education_level!=='none'?r.education_level:null;
    const mode=terms.length>1?r.match_mode:'all';
    const req:Requirement={id:'',description:clip(r.text,600)||clip(r.quote,600),source_quote:clip(r.quote,600),category,priority,kind,mode,terms,min_years,education_level};
    const key=[category==='eligibility'?'elig':category,kind,mode,[...terms].sort().join('|')||looseText(req.description),min_years??'',education_level??''].join('::');
    const existing=byKey.get(key);
    if(existing){dropped.duplicates++;if(rank[priority]>rank[existing.priority])existing.priority=priority;continue}
    byKey.set(key,req);
  }
  // A single-term skill already required elsewhere at a higher priority is the same requirement.
  const list=[...byKey.values()];
  const result:Requirement[]=[];
  for(const r of list.sort((a,b)=>rank[b.priority]-rank[a.priority])){
    if(r.terms.length===1&&r.category!=='eligibility'&&r.min_years==null&&result.some(o=>o.category===r.category&&o.terms.length===1&&o.terms[0]===r.terms[0]&&o.min_years==null)){dropped.duplicates++;continue}
    result.push(r);
  }
  if(result.length>MAX_REQUIREMENTS){dropped.overflow=result.length-MAX_REQUIREMENTS;result.length=MAX_REQUIREMENTS}
  return {requirements:result.map((r,i)=>({...r,id:`r${i+1}`})),dropped};
}
