import type {Requirement} from './requirements';
import type {Passport,PassportItem,EvidenceStatus} from './passport';
import {mentions,canonicalTerm,displayTerm} from './terms';
import {currentPolicy,type ScoringPolicy} from './policy';

/**
 * RequirementEvidenceMatcher: deterministic comparison of one requirement against the Passport.
 * It only ever credits support that an existing Passport record states explicitly (whole-word term
 * matches, linked skills, assessment results, credentials, affiliations). It never infers capability
 * from job titles, related technologies or personal characteristics.
 *
 * Fulfilment reflects documented alignment (1 full, 0.5 partial, 0 not evidenced). Verification is
 * tracked separately and feeds Verified Evidence Coverage, not the compatibility score.
 */
export type MatchStatus='full'|'partial'|'none'|'unassessable'|'eligibility_met'|'eligibility_concern'|'eligibility_unknown'|'informational';
export type EvidenceRef={type:PassportItem['ref']['type'];id:string;label:string;evidence:EvidenceStatus;href:string;detail?:string};
export type RequirementResult={requirement:Requirement;match_status:MatchStatus;fulfilment:0|0.5|1|null;evidence_status:EvidenceStatus;evidence:EvidenceRef[];explanation:string;verified:boolean;
  /** Facts the report service turns into recommendations. */
  notes:{onlyListed?:boolean;onlySelfReported?:boolean;expired?:EvidenceRef[];documentedYears?:number;inProgress?:boolean;levelUnknown?:boolean;disputed?:EvidenceRef[]}};

type Level=0|0.5|1;
type Support={level:Level;items:PassportItem[];expired:PassportItem[];disputed:PassportItem[]};
const evidenceRank:Record<EvidenceStatus,number>={verified:5,evidence_attached:4,partial:3,self_reported:2,expired_invalid:1,none:0};
const ref=(i:PassportItem,detail?:string):EvidenceRef=>({type:i.ref.type,id:i.ref.id,label:i.label,evidence:i.evidence,href:i.href,...(detail?{detail}:{})});
const usable=(i:PassportItem)=>i.evidence!=='expired_invalid'&&i.validity!=='disputed';
const matchesItem=(i:PassportItem,term:string)=>i.skills.includes(canonicalTerm(term))||mentions(i.text,term);

function best(items:PassportItem[]){return [...items].sort((a,b)=>evidenceRank[b.evidence]-evidenceRank[a.evidence])}

/** Support for a single term, by requirement kind. */
function termSupport(term:string,kind:Requirement['kind'],passport:Passport,policy:ScoringPolicy):Support{
  const hits=passport.items.filter(i=>matchesItem(i,term));
  const expired=hits.filter(i=>i.evidence==='expired_invalid');
  const disputed=hits.filter(i=>i.validity==='disputed');
  const live=hits.filter(usable);
  const of=(...groups:PassportItem['group'][])=>live.filter(i=>groups.includes(i.group));
  const assessed=(min:number)=>of('assessment').filter(i=>i.score!=null&&i.score>=min);
  const full=(items:PassportItem[]):Support=>({level:1,items,expired,disputed});
  const partial=(items:PassportItem[]):Support=>({level:.5,items,expired,disputed});
  switch(kind){
    case 'certification':{
      const strong=[...of('credential'),...of('learning')];if(strong.length)return full(strong);
      const weak=[...of('project','experience','education'),...assessed(policy.assessmentPass)];return weak.length?partial(weak):{level:0,items:[],expired,disputed};
    }
    case 'assessment':{
      const pass=assessed(policy.assessmentPass);if(pass.length)return full(pass);
      const some=[...assessed(policy.assessmentPartial),...of('experience','project','learning','credential')];return some.length?partial(some):{level:0,items:[],expired,disputed};
    }
    case 'domain':{
      const strong=of('experience','project','credential');if(strong.length)return full(strong);
      const weak=of('learning','education','skill','profile');return weak.length?partial(weak):{level:0,items:[],expired,disputed};
    }
    case 'project':{
      const strong=of('project');if(strong.length)return full(strong);
      const weak=of('experience','learning');return weak.length?partial(weak):{level:0,items:[],expired,disputed};
    }
    default:{ // skill, soft_skill, other
      const strong=[...of('experience','project','learning','credential'),...assessed(policy.assessmentPass)];if(strong.length)return full(strong);
      const weak=[...of('skill','profile','education'),...assessed(policy.assessmentPartial)];return weak.length?partial(weak):{level:0,items:[],expired,disputed};
    }
  }
}

function combine(mode:'all'|'any',supports:Support[]):Support{
  const merged=(s:Support[])=>({items:s.flatMap(x=>x.items),expired:s.flatMap(x=>x.expired),disputed:s.flatMap(x=>x.disputed)});
  if(mode==='any'){const top=Math.max(...supports.map(s=>s.level)) as Level;return {level:top,...merged(supports.filter(s=>s.level===top))}}
  const levels=supports.map(s=>s.level);
  const level:Level=levels.every(l=>l===1)?1:levels.some(l=>l>0)?.5:0;
  return {level,...merged(supports)};
}

/** Total years covered by the given date ranges, counting overlapping periods once. */
export function coveredYears(ranges:{start:string|null;end:string|null}[],today:Date){
  const spans=ranges.filter(r=>r.start).map(r=>[new Date(r.start!).getTime(),Math.min(r.end?new Date(r.end).getTime():today.getTime(),today.getTime())] as const).filter(([s,e])=>e>s).sort((a,b)=>a[0]-b[0]);
  let total=0,curS=-1,curE=-1;
  for(const [s,e] of spans){if(s>curE){if(curE>curS)total+=curE-curS;curS=s;curE=e}else curE=Math.max(curE,e)}
  if(curE>curS)total+=curE-curS;
  return Math.round(total/(365.25*86400000)*10)/10;
}

const levelRank:Record<string,number>={secondary:1,diploma:2,bachelor:3,master:4,doctorate:5};
const looseField=/\b(related|equivalent|similar|relevant)\b/i;
const statusFor=(level:Level):MatchStatus=>level===1?'full':level===.5?'partial':'none';
const topEvidence=(items:PassportItem[]):EvidenceStatus=>items.length?best(items)[0].evidence:'none';
const list=(items:string[])=>items.length<=1?items.join(''):`${items.slice(0,-1).join(', ')} and ${items[items.length-1]}`;
const describe=(items:PassportItem[])=>list([...new Set(best(items).slice(0,3).map(i=>`“${i.label}”`))]);
const verificationPhrase=(e:EvidenceStatus)=>e==='verified'?'independently verified':e==='evidence_attached'?'supported by attached evidence, not yet independently verified':e==='partial'?'partially supported by an assessment result':'self-reported';

export function evaluateRequirement(req:Requirement,passport:Passport,today=new Date(),policy:ScoringPolicy=currentPolicy):RequirementResult{
  const base={requirement:req,evidence:[] as EvidenceRef[],verified:false,notes:{}};
  if(req.category==='informational')return {...base,match_status:'informational',fulfilment:null,evidence_status:'none',explanation:'Describes the role. Not scored.'};
  if(req.category==='eligibility')return evaluateEligibility(req,passport,policy);

  if(req.kind==='experience'){
    const relevant=passport.items.filter(i=>usable(i)&&i.group==='experience'&&(req.terms.length===0||req.terms.some(t=>matchesItem(i,t))));
    const projectOnly=req.terms.length?passport.items.filter(i=>usable(i)&&i.group==='project'&&req.terms.some(t=>matchesItem(i,t))):[];
    const years=coveredYears(relevant,today);
    let level:Level;let explanation:string;
    if(req.min_years){
      level=years>=req.min_years?1:years>=req.min_years*policy.partialExperienceFraction?.5:0;
      explanation=relevant.length?`Your Passport documents about ${years} year${years===1?'':'s'} of relevant experience (${describe(relevant)}); the role asks for ${req.min_years}.`:'Your current PROVEN Passport does not contain experience records that document this requirement.';
      if(level===0&&projectOnly.length){level=.5;explanation+=` Related project work is documented in ${describe(projectOnly)}.`}
    }else if(relevant.length){level=1;explanation=`Documented in ${describe(relevant)}.`}
    else if(projectOnly.length){level=.5;explanation=`No experience record documents this yet, but related project work appears in ${describe(projectOnly)}.`}
    else{level=0;explanation='Your current PROVEN Passport does not contain sufficient evidence for this requirement.'}
    const items=level===1||relevant.length?relevant:projectOnly;
    const ev=level>0?topEvidence(items):'none';
    return {...base,match_status:statusFor(level),fulfilment:level,evidence_status:ev,evidence:best(items).slice(0,4).map(i=>ref(i)),verified:level>0&&ev==='verified',explanation:level>0?`${explanation} Best supporting record is ${verificationPhrase(ev)}.`:explanation,notes:{documentedYears:years,onlySelfReported:level>0&&ev==='self_reported'}};
  }

  if(req.kind==='education'){
    const affiliations=passport.items.filter(i=>i.group==='education');
    const fieldTerms=req.terms.filter(t=>!looseField.test(t)&&!levelRank[canonicalTerm(t)]);
    const allowsRelated=req.terms.some(t=>looseField.test(t))||looseField.test(req.source_quote);
    const inField=fieldTerms.length?affiliations.filter(a=>fieldTerms.some(t=>mentions(a.text,t))):affiliations;
    const candidates=inField.length?inField:allowsRelated?affiliations:[];
    if(!candidates.length){
      const learning=fieldTerms.length?passport.items.filter(i=>usable(i)&&i.group==='learning'&&fieldTerms.some(t=>matchesItem(i,t))):[];
      if(learning.length)return {...base,match_status:'partial',fulfilment:.5,evidence_status:topEvidence(learning),evidence:best(learning).slice(0,3).map(i=>ref(i)),explanation:`No matching qualification is recorded, but related learning appears in ${describe(learning)}.`,notes:{}};
      return {...base,match_status:'none',fulfilment:0,evidence_status:'none',explanation:affiliations.length?'The education recorded in your Passport is in a different field. PROVEN does not judge whether another field counts as related.':'Your current PROVEN Passport does not record education for this requirement.',notes:{}};
    }
    const chosen=best(candidates)[0];
    const levelKnown=!req.education_level||chosen.level!=null;
    const levelOk=!req.education_level||(chosen.level!=null&&levelRank[chosen.level]>=levelRank[req.education_level]);
    const complete=chosen.validity==='valid'||(chosen.validity==='provisional'&&Boolean(chosen.end&&new Date(chosen.end)<=today));
    const fieldExact=inField.length>0;
    let level:Level=levelOk&&complete&&fieldExact?1:(levelOk||!levelKnown)?.5:0;
    if(!levelKnown&&complete&&fieldExact)level=.5;
    const parts=[`Recorded: ${chosen.label}.`];
    if(!levelKnown)parts.push('The qualification level is not stated in your Passport.');else if(!levelOk)parts.push(`The role asks for at least a ${req.education_level} qualification.`);
    if(!complete)parts.push('It is recorded as in progress.');
    if(!fieldExact)parts.push('The field is not an exact match; the posting accepts related fields.');
    if(chosen.validity==='provisional')parts.push('The affiliation is provisional, not verified by the institution.');
    return {...base,match_status:statusFor(level),fulfilment:level,evidence_status:level>0?chosen.evidence:'none',evidence:[ref(chosen)],verified:level>0&&chosen.evidence==='verified',explanation:parts.join(' '),notes:{inProgress:!complete,levelUnknown:!levelKnown}};
  }

  if(req.terms.length===0){
    if(req.kind==='project'){const projects=passport.items.filter(i=>usable(i)&&i.group==='project');if(projects.length){const ev=topEvidence(projects);return {...base,match_status:'full',fulfilment:1,evidence_status:ev,evidence:best(projects).slice(0,4).map(i=>ref(i)),verified:ev==='verified',explanation:`Project work is documented in ${describe(projects)}.`,notes:{onlySelfReported:ev==='self_reported'}}}return {...base,match_status:'none',fulfilment:0,evidence_status:'none',explanation:'Your current PROVEN Passport does not contain project records.',notes:{}}}
    return {...base,match_status:'unassessable',fulfilment:null,evidence_status:'none',explanation:'This requirement is too general to check against specific Passport records, so it is not scored.',notes:{}};
  }

  const supports=req.terms.map(t=>termSupport(t,req.kind,passport,policy));
  const combined=combine(req.mode,supports);
  const expired=[...new Set(combined.expired)];const disputed=[...new Set(combined.disputed)];
  if(req.kind==='soft_skill'&&combined.level===0)return {...base,match_status:'unassessable',fulfilment:null,evidence_status:'none',explanation:'Qualities like this are rarely recorded as specific evidence, so this requirement is not scored.',notes:{}};
  const items=[...new Set(combined.items)];
  const ev=combined.level>0?topEvidence(items):'none';
  const onlyListed=combined.level===.5&&items.length>0&&items.every(i=>i.group==='skill'||i.group==='profile');
  let explanation:string;
  const shown=(t:string)=>displayTerm(t,`${req.source_quote}\n${req.description}`);
  const termList=list(req.terms.map(shown));
  if(combined.level===1)explanation=`Documented in ${describe(items)}. Best supporting record is ${verificationPhrase(ev)}.`;
  else if(combined.level===.5){
    if(onlyListed)explanation=`Your Passport lists ${termList} as a skill or in your introduction, but currently contains no project, experience or completed assessment demonstrating its practical application.`;
    else if(req.mode==='all'&&supports.some(s=>s.level===0)){const missing=req.terms.filter((_,i)=>supports[i].level===0);explanation=`Partly documented (${describe(items)}), but your Passport does not currently evidence ${list(missing.map(shown))}, which this requirement also asks for.`}
    else explanation=`Partly supported by ${describe(items)}.`;
  }else explanation=`Your current PROVEN Passport does not contain sufficient evidence for ${termList}.`;
  if(expired.length)explanation+=` ${describe(expired)} ${expired.length===1?'is':'are'} expired, revoked or rejected and ${expired.length===1?'was':'were'} not counted.`;
  if(disputed.length)explanation+=' A disputed assessment result was not counted.';
  return {...base,match_status:statusFor(combined.level),fulfilment:combined.level,evidence_status:ev,evidence:best(items).slice(0,4).map(i=>ref(i)),verified:combined.level>0&&ev==='verified',explanation,notes:{onlyListed,onlySelfReported:combined.level>0&&ev==='self_reported',expired:expired.map(i=>ref(i)),disputed:disputed.map(i=>ref(i))}};
}

function evaluateEligibility(req:Requirement,passport:Passport,policy:ScoringPolicy):RequirementResult{
  const base={requirement:req,fulfilment:null,verified:false,notes:{}} as const;
  if(req.kind==='licence'||req.kind==='certification'){
    if(!req.terms.length)return {...base,match_status:'eligibility_unknown',evidence_status:'none',evidence:[],explanation:'Check that you hold this mandatory licence or certification. PROVEN could not identify which one is required.'};
    const supports=req.terms.map(t=>termSupport(t,'certification',passport,policy));
    const combined=combine(req.mode,supports);
    const strong=combined.items.filter(i=>i.group==='credential'||i.group==='learning');
    if(combined.level===1&&strong.length){const ev=topEvidence(strong);return {...base,match_status:'eligibility_met',evidence_status:ev,evidence:best(strong).slice(0,3).map(i=>ref(i)),verified:ev==='verified',explanation:`Recorded in ${describe(strong)} (${verificationPhrase(ev)}).`}}
    if(combined.expired.length)return {...base,match_status:'eligibility_concern',evidence_status:'expired_invalid',evidence:combined.expired.slice(0,3).map(i=>ref(i)),explanation:`The matching record ${describe(combined.expired)} is expired, revoked or rejected. This mandatory condition is not currently met in your Passport.`,notes:{expired:combined.expired.map(i=>ref(i))}};
    return {...base,match_status:'eligibility_concern',evidence_status:'none',evidence:[],explanation:'Mandatory licence or certification not found in your Passport.'};
  }
  const messages:Partial<Record<Requirement['kind'],string>>={
    work_authorisation:'PROVEN does not record work authorisation. Confirm you meet this condition before applying.',
    location:'PROVEN does not assess location or relocation requirements. Check this condition yourself.',
    clearance:'PROVEN does not record security clearances. Confirm you meet this condition before applying.',
    availability:'PROVEN does not assess availability or start dates. Check this condition yourself.',
  };
  return {...base,match_status:'eligibility_unknown',evidence_status:'none',evidence:[],explanation:messages[req.kind]??'PROVEN cannot assess this condition from your Passport. Check it before applying.'};
}
