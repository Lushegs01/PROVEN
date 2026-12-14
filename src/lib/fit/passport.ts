import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {canonicalTerm} from './terms';

/**
 * PassportCompatibilityService: reads the signed-in person's existing Passport records, with their own
 * JWT, and classifies how each record is supported. It creates no competing Passport representation: the
 * items below are a read-only projection rebuilt for every analysis.
 *
 * Evidence classes:
 *   verified          independently verified record at its current revision, a valid issued credential,
 *                     an assessor-evaluated result at or above the pass mark, or a verified affiliation
 *   evidence_attached supporting evidence exists or review is pending; not independently verified
 *   self_reported     the person's own account only
 *   partial           an assessment result in the partial band
 *   expired_invalid   rejected, revoked, suspended or expired; never counted as support
 */
export type EvidenceStatus='verified'|'evidence_attached'|'self_reported'|'partial'|'expired_invalid'|'none';
export type ItemGroup='experience'|'project'|'learning'|'credential'|'assessment'|'education'|'skill'|'profile';
export type PassportItem={
  ref:{type:'record'|'credential'|'assessment'|'affiliation'|'profile_skill'|'profile';id:string;revision?:number};
  label:string;group:ItemGroup;category:string;text:string;skills:string[];
  evidence:EvidenceStatus;
  validity:'valid'|'expired'|'revoked'|'rejected'|'suspended'|'disputed'|'in_progress'|'provisional';
  start:string|null;end:string|null;score:number|null;level:string|null;href:string;
};
export type Passport={items:PassportItem[];fingerprint:string;counts:Record<ItemGroup,number>;loadedAt:string;publishedAssessments:{id:string;title:string;skill:string}[]};

export const experienceCategories=['Internship','SIWES','Employment','Volunteering','Leadership','Community work'];
export const projectCategories=['Personal project','Academic project','Hackathon','Competition','Research','Open-source contribution','Entrepreneurship','Publication','Award'];
export const learningCategories=['Course','Training','Certification'];
const groupOf=(category:string):ItemGroup=>experienceCategories.includes(category)?'experience':learningCategories.includes(category)?'learning':'project';

export type PassportRows={
  profile:{headline?:string|null;bio?:string|null;academic_status?:string|null}|null;
  profileSkills:{skill_id:string;name:string}[];
  records:{id:string;title:string;category:string;description:string;contribution:string;organisation_name:string;start_date:string;end_date:string|null;status:string;revision:number;archived_at:string|null}[];
  recordSkills:{record_id:string;name:string}[];
  evidence:{record_id:string;kind:string;upload_status:string;scan_status:string}[];
  approvals:{record_id:string;record_revision:number;status:string}[];
  credentials:{id:string;record_id:string;status:string;valid_until:string|null;credential_type:string}[];
  affiliations:{id:string;institution_name:string;programme:string;start_date:string;end_date:string|null;status:string}[];
  assessments:{submission_id:string;result_id:string|null;score:number|null;evaluated_at:string|null;title:string;kind:string;skill:string}[];
  disputedResultIds:string[];
  publishedAssessments:{id:string;title:string;skill:string}[];
};

const nameOf=(v:unknown):string=>{const o=Array.isArray(v)?v[0]:v;return o&&typeof o==='object'&&'name' in o?String((o as {name:unknown}).name):''};
const one=<T,>(v:T|T[]|null|undefined):T|null=>Array.isArray(v)?(v[0]??null):(v??null);
function rows<T>(r:{data:T[]|null;error:unknown}):T[]{if(r.error)throw r.error;return r.data??[]}
const uuid=/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Loads the Passport with the person's own session. Every query is filtered to their id explicitly. */
export async function loadPassportRows(db:SupabaseClient,userId:string):Promise<PassportRows>{
  const [profile,profileSkills,records,evidence,approvals,credentials,affiliations,submissions,disputes,catalogue]=await Promise.all([
    db.from('profiles').select('headline,bio,academic_status').eq('id',userId).maybeSingle(),
    db.from('profile_skills').select('skill_id,skills(name)').eq('user_id',userId),
    db.from('journey_records').select('id,title,category,description,contribution,organisation_name,start_date,end_date,status,revision,archived_at').eq('user_id',userId).is('archived_at',null).order('start_date',{ascending:false}).limit(300),
    db.from('evidence').select('record_id,kind,upload_status,scan_status').eq('user_id',userId).is('withdrawn_at',null).limit(2000),
    db.from('verification_requests').select('record_id,record_revision,status').eq('requester_id',userId).eq('status','approved').limit(1000),
    db.from('credentials').select('id,record_id,status,valid_until,credential_type').eq('subject_id',userId).limit(500),
    db.from('affiliations').select('id,institution_name,programme,start_date,end_date,status').eq('user_id',userId).limit(50),
    db.from('assessment_submissions').select('id,assessment_results(id,score,evaluated_at),assessment_versions(assessments(title,kind,skills(name)))').eq('user_id',userId).limit(300),
    db.from('data_requests').select('details,status').eq('user_id',userId).eq('kind','dispute').in('status',['submitted','reviewing']).limit(200),
    db.from('assessments').select('id,title,skills(name)').eq('published',true).limit(200),
  ]);
  if(profile.error)throw profile.error;
  const recordRows=rows(records) as PassportRows['records'];
  const ids=recordRows.map(r=>r.id);
  const recordSkills:PassportRows['recordSkills']=[];
  for(let i=0;i<ids.length;i+=100){const r=await db.from('record_skills').select('record_id,skills(name)').in('record_id',ids.slice(i,i+100));for(const row of rows(r) as {record_id:string;skills:unknown}[])recordSkills.push({record_id:row.record_id,name:nameOf(row.skills)})}
  return {
    profile:profile.data,
    profileSkills:(rows(profileSkills) as {skill_id:string;skills:unknown}[]).map(s=>({skill_id:s.skill_id,name:nameOf(s.skills)})).filter(s=>s.name),
    records:recordRows,recordSkills,
    evidence:rows(evidence) as PassportRows['evidence'],
    approvals:rows(approvals) as PassportRows['approvals'],
    credentials:rows(credentials) as PassportRows['credentials'],
    affiliations:rows(affiliations) as PassportRows['affiliations'],
    assessments:(rows(submissions) as {id:string;assessment_results:unknown;assessment_versions:unknown}[]).map(s=>{
      const result=one(s.assessment_results as {id:string;score:number;evaluated_at:string}[]|null);
      const version=one(s.assessment_versions as {assessments:unknown}|null);const a=one(version?.assessments as {title:string;kind:string;skills:unknown}|null);
      return {submission_id:s.id,result_id:result?.id??null,score:result?Number(result.score):null,evaluated_at:result?.evaluated_at??null,title:a?.title??'Assessment',kind:a?.kind??'',skill:nameOf(a?.skills)};
    }),
    disputedResultIds:(rows(disputes) as {details:string}[]).flatMap(d=>(d.details.match(uuid)||[]).map(x=>x.toLowerCase())),
    publishedAssessments:(rows(catalogue) as {id:string;title:string;skills:unknown}[]).map(a=>({id:a.id,title:a.title,skill:nameOf(a.skills)})),
  };
}

function programmeLevel(programme:string){
  const p=programme.toLowerCase();
  if(/\b(ph\.?d|doctor(ate)?|d\.?phil)\b/.test(p))return 'doctorate';
  if(/\b(m\.?sc|m\.?eng|m\.?a|mba|m\.?phil|master'?s?|ma)\b/.test(p))return 'master';
  if(/\b(b\.?sc|b\.?eng|b\.?tech|b\.?a|b\.?ed|llb|mbbs|bachelor'?s?|undergraduate)\b/.test(p))return 'bachelor';
  if(/\b(hnd|ond|nd|diploma|associate)\b/.test(p))return 'diploma';
  return null;
}

/** Builds the classified Passport projection. Pure: `today` is passed in so tests are deterministic. */
export function buildPassport(rows:PassportRows,today=new Date(),policy={assessmentPass:60,assessmentPartial:40}):Passport{
  const items:PassportItem[]=[];const now=today.getTime();
  const evidenceBy=new Map<string,number>();
  for(const e of rows.evidence)if(e.kind==='url'||e.upload_status==='uploaded')evidenceBy.set(e.record_id,(evidenceBy.get(e.record_id)??0)+1);
  const skillsBy=new Map<string,string[]>();for(const s of rows.recordSkills){if(!s.name)continue;const l=skillsBy.get(s.record_id)??[];l.push(canonicalTerm(s.name));skillsBy.set(s.record_id,l)}
  const approved=new Set(rows.approvals.filter(a=>a.status==='approved').map(a=>`${a.record_id}:${a.record_revision}`));
  const titleBy=new Map(rows.records.map(r=>[r.id,r]));

  for(const r of rows.records){
    if(r.archived_at)continue;
    const invalid=['Rejected','Revoked','Suspended','Expired'].includes(r.status);
    // A record is verified only when an approval exists for its current revision; editing resets this.
    const verified=r.status==='Verified'&&approved.has(`${r.id}:${r.revision}`);
    const evidence:EvidenceStatus=invalid?'expired_invalid':verified?'verified':(evidenceBy.get(r.id)||['Evidence submitted','Pending verification'].includes(r.status))?'evidence_attached':'self_reported';
    items.push({ref:{type:'record',id:r.id,revision:r.revision},label:r.title,group:groupOf(r.category),category:r.category,text:[r.title,r.description,r.contribution,r.organisation_name].join('\n'),skills:skillsBy.get(r.id)??[],evidence,validity:invalid?(r.status.toLowerCase() as PassportItem['validity']):'valid',start:r.start_date,end:r.end_date,score:null,level:null,href:`/workspace/journey/${r.id}`});
  }
  for(const c of rows.credentials){
    const record=titleBy.get(c.record_id);
    const expired=Boolean(c.valid_until&&new Date(c.valid_until).getTime()<now);
    const valid=c.status==='Verified'&&!expired;
    items.push({ref:{type:'credential',id:c.id},label:record?`${record.title} (credential)`:'Issued credential',group:'credential',category:c.credential_type,text:record?[record.title,record.description,record.contribution].join('\n'):'',skills:skillsBy.get(c.record_id)??[],evidence:valid?'verified':'expired_invalid',validity:valid?'valid':expired?'expired':(c.status.toLowerCase() as PassportItem['validity']),start:null,end:c.valid_until,score:null,level:null,href:`/verify?id=${c.id}`});
  }
  for(const a of rows.affiliations){
    const done=Boolean(a.end_date&&new Date(a.end_date).getTime()<=now);
    items.push({ref:{type:'affiliation',id:a.id},label:`${a.programme}, ${a.institution_name}`,group:'education',category:'Education',text:`${a.programme}\n${a.institution_name}`,skills:[],evidence:a.status==='Verified'?'verified':'self_reported',validity:a.status==='Verified'?(done?'valid':'in_progress'):'provisional',start:a.start_date,end:a.end_date,score:null,level:programmeLevel(a.programme),href:'/workspace/profile'});
  }
  const disputed=new Set(rows.disputedResultIds);
  for(const s of rows.assessments){
    const isDisputed=Boolean(s.result_id&&disputed.has(s.result_id.toLowerCase()));
    const evidence:EvidenceStatus=s.score==null||isDisputed?'none':s.score>=policy.assessmentPass?'verified':s.score>=policy.assessmentPartial?'partial':'none';
    items.push({ref:{type:'assessment',id:s.result_id??s.submission_id},label:s.title,group:'assessment',category:s.kind,text:s.title,skills:s.skill?[canonicalTerm(s.skill)]:[],evidence,validity:isDisputed?'disputed':s.score==null?'in_progress':'valid',start:null,end:s.evaluated_at,score:s.score,level:null,href:'/workspace/assessments'});
  }
  for(const s of rows.profileSkills)items.push({ref:{type:'profile_skill',id:s.skill_id},label:s.name,group:'skill',category:'Skill',text:s.name,skills:[canonicalTerm(s.name)],evidence:'self_reported',validity:'valid',start:null,end:null,score:null,level:null,href:'/workspace/skills'});
  const intro=[rows.profile?.headline,rows.profile?.bio].filter(Boolean).join('\n');
  if(intro)items.push({ref:{type:'profile',id:'profile'},label:'Professional introduction',group:'profile',category:'Profile',text:intro,skills:[],evidence:'self_reported',validity:'valid',start:null,end:null,score:null,level:null,href:'/workspace/profile'});

  items.sort((a,b)=>`${a.ref.type}:${a.ref.id}`.localeCompare(`${b.ref.type}:${b.ref.id}`));
  const fingerprint=createHash('sha256').update(JSON.stringify(items)).digest('hex');
  const counts=Object.fromEntries((['experience','project','learning','credential','assessment','education','skill','profile'] as ItemGroup[]).map(g=>[g,items.filter(i=>i.group===g).length])) as Record<ItemGroup,number>;
  return {items,fingerprint,counts,loadedAt:today.toISOString(),publishedAssessments:rows.publishedAssessments};
}

/** Compact snapshot stored with a report: references and states only, no free text or evidence files. */
export function passportSnapshot(p:Passport){
  return {loaded_at:p.loadedAt,counts:p.counts,items:p.items.map(i=>({type:i.ref.type,id:i.ref.id,revision:i.ref.revision??null,label:i.label.slice(0,200),group:i.group,evidence:i.evidence,validity:i.validity}))};
}
