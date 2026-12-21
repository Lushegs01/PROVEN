// A small in-memory stand-in for Supabase auth, REST and Storage, used only by tests/e2e/evidence.spec.ts to
// drive the evidence journey in a real browser without a Supabase project. It mirrors the outcomes of the
// database functions in migration 0010 closely enough to exercise the interface; the real rules (row-level
// security, quotas, snapshots, reassessment) are tested against PostgreSQL in tests/database/evidence.sql.
// It also serves the opportunities journey (tests/e2e/opportunities.spec.ts), mirroring migration 0018, whose rules are
// tested in tests/database/opportunities.sql.
// Not part of the product. Start: node tests/e2e/support/supabase-standin.mjs [port]
import http from 'node:http';
import {createHash,randomUUID} from 'node:crypto';

const port=Number(process.argv[2]||54330);
const STUDENT='e1000000-0000-4000-8000-000000000001';
const VERIFIER='e1000000-0000-4000-8000-000000000002';
const ORG='e2000000-0000-4000-8000-000000000001';
const RECRUITER='e1000000-0000-4000-8000-000000000003';
const EMPLOYER='e2000000-0000-4000-8000-000000000002';
const SUSPENDED='e2000000-0000-4000-8000-000000000003';
const inDays=d=>new Date(Date.now()+d*864e5).toISOString();
const posting=(id,org,title,days,extra={})=>({id,organisation_id:org,title,type:'Internship',description:`${title}: a test-only posting for the opportunities journey.`,responsibilities:'',eligibility:'Students in any discipline.',instructions:'',discipline:'',academic_level:'',location:'Lagos',work_mode:'Hybrid',compensation:'Not disclosed',deadline:inDays(days),documents:[],status:'published',created_at:now(),updated_at:now(),published_at:now(),...extra});
const now=()=>new Date().toISOString();

const db={
  profiles:[
    {id:STUDENT,full_name:'Test Student',headline:'Engineering student',bio:'',location:'Lagos',visibility:'private',discoverable:false,academic_status:'Student',slug:'test-student'},
    {id:VERIFIER,full_name:'Test Verifier',headline:'Internship coordinator',bio:'',location:'Lagos',visibility:'private',discoverable:false,academic_status:'Professional',slug:'test-verifier'},
    {id:RECRUITER,full_name:'Test Recruiter',headline:'Talent partner',bio:'',location:'Lagos',visibility:'private',discoverable:false,academic_status:'Professional',slug:'test-recruiter'}],
  memberships:[{id:randomUUID(),user_id:VERIFIER,organisation_id:ORG,role:'verifier',active:true},{id:randomUUID(),user_id:RECRUITER,organisation_id:EMPLOYER,role:'recruiter',active:true}],
  organisations:[{id:ORG,name:'Test Partner Organisation',kind:'institution',status:'verified',verified:true},{id:EMPLOYER,name:'Test Employer',status:'verified'},{id:SUSPENDED,name:'Suspended Employer',status:'suspended'}],
  opportunities:[
    posting('e5000000-0000-4000-8000-000000000001',EMPLOYER,'Data analyst internship',2,{documents:['CV'],discipline:'Statistics',academic_level:'Undergraduate'}),
    posting('e5000000-0000-4000-8000-000000000002',EMPLOYER,'Field engineering placement',20,{type:'SIWES',work_mode:'Onsite',location:'Ibadan'}),
    posting('e5000000-0000-4000-8000-000000000003',SUSPENDED,'Paused listing',10)],
  applications:[],application_history:[],saved_opportunities:[],opportunity_alerts:[],
  // Listings from other sites (migration 0020), as the worker would store them from Jooble.
  external_opportunities:[
    {id:'e6000000-0000-4000-8000-000000000001',source:'jooble',title:'Mechanical engineering intern',company:'Outside Works Ltd',location:'Lagos',snippet:'A six-month internship for engineering students, listed on another site.',salary:'120,000 NGN',type:'Internship',work_mode:'',url:'https://ng.jooble.org/jdp/1001',listed_at:new Date(Date.now()-864e5).toISOString()},
    {id:'e6000000-0000-4000-8000-000000000002',source:'jooble',title:'Graduate trainee, finance',company:'Example Bank',location:'Abuja',snippet:'Graduate trainee programme for finance and accounting graduates.',salary:'',type:'Graduate trainee',work_mode:'',url:'https://ng.jooble.org/jdp/1002',listed_at:new Date(Date.now()-3*864e5).toISOString()}],
  external_sources:[{source:'jooble',last_success_at:now(),item_count:2}],
  journey_records:[],evidence:[],verification_requests:[],verification_decisions:[],evidence_reviews:[],notifications:[],
  evidence_formats:[['image/jpeg','image',15728640],['image/png','image',15728640],['image/webp','image',15728640],['image/heic','image',15728640],['video/mp4','video',52428800],['video/webm','video',52428800],['video/quicktime','video',52428800],['audio/mpeg','audio',26214400],['audio/wav','audio',52428800],['audio/mp4','audio',26214400],['audio/webm','audio',26214400],['application/pdf','document',26214400]].map(([mime_type,media_kind,max_bytes])=>({mime_type,media_kind,max_bytes,enabled:true})),
  evidence_settings:[{id:true,max_items_per_record:20,user_quota_bytes:262144000,verification_min_items:1,stale_upload_hours:24}],
};
const objects=new Map();// storage path -> {bytes, mime}

const fail=(message,status=400,code='P0001')=>Object.assign(new Error(message),{status,code});
function caller(req){
  const token=(req.headers.authorization||'').replace(/^Bearer /,'');
  if(token==='service-role-standin')return {admin:true};
  try{const sub=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).sub;return db.profiles.some(p=>p.id===sub)?{uid:sub}:{}}catch{return {}}
}
const record=id=>db.journey_records.find(r=>r.id===id);
const assignedOn=(uid,recordId)=>db.verification_requests.some(v=>v.record_id===recordId&&v.assigned_to===uid&&v.status!=='cancelled');
const orgVerified=org=>db.organisations.some(o=>o.id===org&&o.status==='verified');
const recruiterOf=(uid,org)=>orgVerified(org)&&db.memberships.some(m=>m.user_id===uid&&m.organisation_id===org&&m.role==='recruiter'&&m.active);
const appliedTo=(uid,oid)=>db.applications.some(a=>a.opportunity_id===oid&&a.user_id===uid);
const opportunityOf=id=>db.opportunities.find(o=>o.id===id);
// Records a candidate shared with an application stay visible to that organisation's recruiters until withdrawn.
const sharedWith=(uid,ownerId,recordId)=>db.applications.some(a=>a.user_id===ownerId&&a.stage!=='Withdrawn'&&a.shared_record_ids.includes(recordId)&&recruiterOf(uid,opportunityOf(a.opportunity_id)?.organisation_id));
// What each caller may read, approximating the RLS policies.
function visible(table,row,who){
  if(who.admin)return true;const uid=who.uid;if(!uid)return ['evidence_formats','evidence_settings','organisations'].includes(table);
  switch(table){
    case 'profiles':return row.id===uid||db.applications.some(a=>a.user_id===row.id&&recruiterOf(uid,opportunityOf(a.opportunity_id)?.organisation_id));
    case 'memberships':return row.user_id===uid;
    case 'journey_records':return row.user_id===uid||assignedOn(uid,row.id)||sharedWith(uid,row.user_id,row.id);
    case 'evidence':return row.user_id===uid||(available(row)&&sharedWith(uid,row.user_id,row.record_id))||(assignedOn(uid,row.record_id)&&!row.withdrawn_at&&row.scan_status!=='pending'||assignedOn(uid,row.record_id)&&row.kind==='url');
    case 'verification_requests':return row.requester_id===uid||row.assigned_to===uid;
    case 'verification_decisions':{const v=db.verification_requests.find(x=>x.id===row.request_id);return Boolean(v&&(v.requester_id===uid||v.assigned_to===uid))}
    case 'evidence_reviews':{const e=db.evidence.find(x=>x.id===row.evidence_id);return Boolean(e&&(e.user_id===uid||assignedOn(uid,e.record_id)))}
    case 'notifications':return row.user_id===uid;
    case 'organisations':return row.status==='verified'||db.memberships.some(m=>m.user_id===uid&&m.organisation_id===row.id);
    case 'opportunities':return (row.status==='published'&&orgVerified(row.organisation_id))||appliedTo(uid,row.id)||recruiterOf(uid,row.organisation_id);
    case 'applications':return row.user_id===uid||recruiterOf(uid,opportunityOf(row.opportunity_id)?.organisation_id);
    case 'saved_opportunities':case 'opportunity_alerts':return row.user_id===uid;
    case 'affiliations':return row.user_id===uid||row.assigned_to===uid;
    default:return true;
  }
}
// A PostgREST condition list such as "a.eq.1,and(b.gt.\"x\",or(c.ilike.%y%,d.is.null))", parsed into a predicate.
function splitTop(text){const parts=[];let depth=0,quoted=false,start=0;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"')quoted=!quoted;else if(!quoted&&c==='(')depth++;else if(!quoted&&c===')')depth--;else if(!quoted&&depth===0&&c===','){parts.push(text.slice(start,i));start=i+1}}parts.push(text.slice(start));return parts.filter(Boolean)}
const fieldOf=(row,key)=>key.split('.').reduce((v,k)=>v==null?v:v[k],row);
function test1(row,key,op,arg){arg=arg.replace(/^"|"$/g,'');const v=fieldOf(row,key);
  if(op==='eq')return String(v)===arg;if(op==='neq')return String(v)!==arg;if(op==='is')return arg==='null'?v==null:String(v)===arg;
  if(op==='in')return arg.replace(/^\(|\)$/g,'').split(',').map(x=>x.replace(/^"|"$/g,'')).includes(String(v));
  if(op==='gt')return String(v)>arg;if(op==='lt')return String(v)<arg;if(op==='gte')return String(v)>=arg;
  if(op==='ilike'){const re=new RegExp('^'+arg.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/[%*]/g,'.*')+'$','is');return re.test(String(v??''))}
  return true}
function condition(text){const g=/^(and|or)\((.*)\)$/s.exec(text);if(g){const parts=splitTop(g[2]).map(condition);return g[1]==='and'?r=>parts.every(p=>p(r)):r=>parts.some(p=>p(r))}
  const [key,op,...rest]=text.split('.');return r=>test1(r,key,op,rest.join('.'))}
function filterRows(rows,params){
  for(const [key,value] of params){
    if(['select','order','limit','offset','columns'].includes(key))continue;
    if(key==='or'||key==='and'){const p=condition(`${key}${value}`);rows=rows.filter(p);continue}
    const [op,...rest]=value.split('.');const arg=rest.join('.');rows=rows.filter(r=>test1(r,key,op,arg));
  }
  const order=params.get('order');if(order){const [col,dir]=order.split(',')[0].split('.');rows=[...rows].sort((a,b)=>(String(a[col])<String(b[col])?-1:1)*(dir==='desc'?-1:1))}
  const limit=params.get('limit');if(limit)rows=rows.slice(0,Number(limit));
  return rows;
}
function embed(table,rows,select){
  if(!select)return rows;
  return rows.map(r=>{const out={...r};
    if(table==='verification_requests'&&select.includes('journey_records('))out.journey_records=record(r.record_id)??null;
    if(table==='verification_requests'&&select.includes('verification_decisions('))out.verification_decisions=db.verification_decisions.filter(d=>d.request_id===r.id);
    if(table==='verification_requests'&&select.includes('evidence_reviews('))out.evidence_reviews=db.evidence_reviews.filter(x=>x.request_id===r.id).map(x=>({...x,evidence:{label:db.evidence.find(e=>e.id===x.evidence_id)?.label??''}}));
    if(table==='record_skills')out.skills=null;
    if(table==='opportunities'&&/organisations!inner\(/.test(select)){const o=db.organisations.find(x=>x.id===r.organisation_id&&visible('organisations',x,embed.who));out.organisations=o?{name:o.name,status:o.status}:null}
    if(table==='opportunities'&&select.includes('applications(count)'))out.applications=[{count:db.applications.filter(a=>a.opportunity_id===r.id).length}];
    if(table==='applications'&&select.includes('profiles(')){const p=db.profiles.find(x=>x.id===r.user_id);out.profiles=p?{full_name:p.full_name,headline:p.headline,avatar_path:null}:null}
    if(table==='applications'&&select.includes('opportunities(')){const o=opportunityOf(r.opportunity_id);out.opportunities=o?{title:o.title,documents:o.documents}:null}
    if(table==='evidence'&&select.includes('journey_records!inner(')){const j=record(r.record_id);out.journey_records=j?{title:j.title,archived_at:j.archived_at??null}:null}
    if(table==='memberships'&&select.includes('organisations(')){const o=db.organisations.find(x=>x.id===r.organisation_id);out.organisations=o?{name:o.name,status:o.status}:null}
    return out});
}
// ---------------------------------------------------------------- database functions (migration 0010 outcomes)
const available=e=>!e.withdrawn_at&&(e.kind==='url'||(e.upload_status==='uploaded'&&e.scan_status==='clean'));
function ownRecord(uid,rid){const r=record(rid);if(!r||r.user_id!==uid||r.archived_at)throw fail('Record unavailable');return r}
function evidenceRow(uid,eid){const e=db.evidence.find(x=>x.id===eid);if(!e||e.user_id!==uid)throw fail('Evidence unavailable');return e}
function evidenceChanged(r){
  const decided=db.verification_requests.some(v=>v.record_id===r.id&&['approved','rejected'].includes(v.status)&&v.record_revision===r.revision);
  if(decided){r.reassessment_required=true;db.notifications.push({id:randomUUID(),user_id:r.user_id,title:'Claim needs reassessment',created_at:now()})}
}
const affiliation=(id,uid)=>{const a=db.affiliations.find(x=>x.id===id);if(!a||a.user_id!==uid)throw fail('Education entry unavailable');return a};
const notify=(user_id,title)=>db.notifications.push({id:randomUUID(),user_id,title,created_at:now()});
const rpc={
  check_rate_limit:()=>null,
  // Education confirmation (migration 0021).
  institution_verifier_directory(who){return db.memberships.filter(m=>['verifier','institution_admin'].includes(m.role)&&m.active&&m.user_id!==who.uid&&orgVerified(m.organisation_id)&&db.organisations.find(o=>o.id===m.organisation_id)?.kind==='institution').map(m=>({organisation_id:m.organisation_id,organisation_name:db.organisations.find(o=>o.id===m.organisation_id).name,verifier_id:m.user_id,verifier_name:db.profiles.find(p=>p.id===m.user_id)?.full_name??null}))},
  request_affiliation_verification(who,a){const e=affiliation(a.aid,who.uid);if(!['Provisional','Not confirmed'].includes(e.status))throw fail('Education entry already under review or confirmed');
    if(!rpc.institution_verifier_directory(who).some(v=>v.organisation_id===a.org&&v.verifier_id===a.verifier))throw fail('Choose a verifier of a verified institution');
    Object.assign(e,{status:'Pending',organisation_id:a.org,assigned_to:a.verifier,requested_at:now(),decision_note:''});notify(a.verifier,'Education to confirm')},
  cancel_affiliation_verification(who,a){const e=affiliation(a.aid,who.uid);if(e.status!=='Pending')throw fail('No request to withdraw');notify(e.assigned_to,'Education request withdrawn');Object.assign(e,{status:'Provisional',organisation_id:null,assigned_to:null,requested_at:null})},
  decide_affiliation(who,a){const e=db.affiliations.find(x=>x.id===a.aid);if(!e||e.status!=='Pending'||e.assigned_to!==who.uid)throw fail('Verifier authority required');
    if(a.verdict!=='Verified'&&String(a.note||'').trim().length<10)throw fail('Explain why the entry is not confirmed');
    Object.assign(e,{status:a.verdict,verified_by:a.verdict==='Verified'?who.uid:null,decided_at:now(),decision_note:String(a.note||'').trim()});notify(e.user_id,a.verdict==='Verified'?'Education confirmed':'Education not confirmed')},
  assigned_affiliations(who){return db.affiliations.filter(e=>e.assigned_to===who.uid&&e.status==='Pending').map(e=>({id:e.id,holder_name:db.profiles.find(p=>p.id===e.user_id)?.full_name??null,institution_name:e.institution_name,programme:e.programme,start_date:e.start_date,end_date:e.end_date,organisation_name:db.organisations.find(o=>o.id===e.organisation_id)?.name,requested_at:e.requested_at}))},
  // Active verifiers of verified organisations, never the caller (migration 0012).
  verifier_directory(who){return db.memberships.filter(m=>m.role==='verifier'&&m.active&&m.user_id!==who.uid&&orgVerified(m.organisation_id)).map(m=>({organisation_id:m.organisation_id,organisation_name:db.organisations.find(o=>o.id===m.organisation_id).name,verifier_id:m.user_id,verifier_name:db.profiles.find(p=>p.id===m.user_id)?.full_name??''}))},
  opportunity_organisation(who,a){const o=opportunityOf(a.oid);const g=o&&db.organisations.find(x=>x.id===o.organisation_id);
    if(!o||!g||!((o.status==='published'&&g.status==='verified')||appliedTo(who.uid,o.id)||recruiterOf(who.uid,o.organisation_id)))return [];return [{name:g.name,verified:g.status==='verified'}]},
  apply_to_opportunity(who,a){
    const o=opportunityOf(a.oid);if(!o||o.status!=='published'||o.deadline<=now()||!orgVerified(o.organisation_id))throw fail('Opportunity not accepting applications');
    if(String(a.note||'').trim().length<20)throw fail('A meaningful cover note is required');if(a.eligibility_confirmed!==true)throw fail('Eligibility confirmation required');
    const shared=[...(a.records||[])];if(shared.some(id=>record(id)?.user_id!==who.uid))throw fail("Cannot share another person's records");
    const provided=[];for(const d of a.documents||[]){const e=db.evidence.find(x=>x.id===d.evidence_id);if(!o.documents.includes(d.name))throw fail('Required documents missing');if(!e||e.user_id!==who.uid||!available(e))throw fail('Document evidence unavailable');shared.push(e.record_id);provided.push({name:d.name,evidence_id:e.id,record_id:e.record_id,label:e.label})}
    if(o.documents.some(n=>provided.filter(p=>p.name===n).length!==1))throw fail('Required documents missing');
    if(appliedTo(who.uid,o.id))throw fail('duplicate key value violates unique constraint "applications_opportunity_id_user_id_key"',409,'23505');
    const id=randomUUID();db.applications.push({id,opportunity_id:o.id,user_id:who.uid,cover_note:a.note,stage:'Applied',shared_record_ids:[...new Set(shared)],documents:provided,eligibility_confirmed_at:now(),created_at:now()});
    db.notifications.push({id:randomUUID(),user_id:who.uid,title:'Application submitted',created_at:now()});return id;
  },
  evidence_summaries:()=>[],
  begin_evidence_upload(who,a){
    const r=ownRecord(who.uid,a.rid);const fmt=db.evidence_formats.find(f=>f.mime_type===a.declared_mime&&f.enabled);
    if(!fmt)throw fail('Evidence file type not accepted');if(a.byte_size>fmt.max_bytes)throw fail('Evidence file too large');
    const same=db.evidence.find(e=>e.record_id===r.id&&e.sha256===a.content_hash&&!e.withdrawn_at);
    if(same){if(same.upload_status==='pending')return {id:same.id,storage_path:same.storage_path,resumed:true};throw fail('Duplicate evidence')}
    if(db.evidence.filter(e=>e.record_id===r.id&&!e.withdrawn_at).length>=db.evidence_settings[0].max_items_per_record)throw fail('Evidence limit reached for this record');
    const id=randomUUID();const name=String(a.file_name).replace(/[^\w.\- ]+/g,'_').slice(0,180);
    db.evidence.push({id,user_id:who.uid,record_id:r.id,kind:'file',label:name,original_filename:name,description:a.about||'',category:a.evidence_category,external_url:null,mime_type:a.declared_mime,size_bytes:a.byte_size,sha256:a.content_hash,
      storage_path:`${who.uid}/${r.id}/${id}`,upload_status:'pending',scan_status:'pending',scan_detail:null,review_status:'unreviewed',withdrawn_at:null,withdrawn_reason:null,created_at:now(),finalized_at:null,scanned_at:null,record_revision:r.revision});
    return {id,storage_path:`${who.uid}/${r.id}/${id}`,resumed:false};
  },
  finish_evidence_upload(who,a){
    const e=evidenceRow(who.uid,a.eid);if(e.upload_status!=='pending')return null;
    const obj=objects.get(e.storage_path);if(!obj)throw fail('Upload not confirmed');
    if(obj.bytes.length!==e.size_bytes||createHash('sha256').update(obj.bytes).digest('hex')!==e.sha256||a.content_matches===false){e.upload_status='uploaded';e.scan_status='rejected';e.scan_detail='content_mismatch';e.finalized_at=now();return null}
    e.upload_status='uploaded';e.finalized_at=now();
    const r=record(e.record_id);if(r.status==='Self-reported')r.status='Evidence submitted';evidenceChanged(r);return null;
  },
  add_evidence_link(who,a){
    const r=ownRecord(who.uid,a.rid);if(db.evidence.some(e=>e.record_id===r.id&&e.external_url===a.link_url&&!e.withdrawn_at))throw fail('Duplicate evidence');
    const id=randomUUID();db.evidence.push({id,user_id:who.uid,record_id:r.id,kind:'url',label:a.link_label,original_filename:null,description:a.about||'',category:a.evidence_category??'published_work',external_url:a.link_url,mime_type:null,size_bytes:null,sha256:null,storage_path:null,
      upload_status:'uploaded',scan_status:'not_required',scan_detail:null,review_status:'unreviewed',withdrawn_at:null,withdrawn_reason:null,created_at:now(),finalized_at:now(),scanned_at:null,record_revision:r.revision});
    if(r.status==='Self-reported')r.status='Evidence submitted';evidenceChanged(r);return id;
  },
  update_evidence_details(who,a){const e=evidenceRow(who.uid,a.eid);e.description=a.about||'';e.category=a.evidence_category;return null},
  withdraw_evidence(who,a){const e=evidenceRow(who.uid,a.eid);if(!e.withdrawn_at){e.withdrawn_at=now();e.withdrawn_reason=a.reason||'';evidenceChanged(record(e.record_id))}return null},
  retry_evidence_scan(who,a){const e=evidenceRow(who.uid,a.eid);if(e.scan_status==='scan_failed')e.scan_status='pending';return null},
  authorize_evidence_access(who,a){
    const e=db.evidence.find(x=>x.id===a.eid);
    if(!e||e.kind!=='file'||e.withdrawn_at||e.scan_status!=='clean'||!(e.user_id===who.uid||assignedOn(who.uid,e.record_id)))throw fail('Evidence unavailable');
    return {storage_path:e.storage_path,mime_type:e.mime_type,filename:e.original_filename};
  },
  request_verification(who,a){
    const r=ownRecord(who.uid,a.rid);
    if(a.verifier===who.uid||!db.memberships.some(m=>m.user_id===a.verifier&&m.organisation_id===a.org&&m.role==='verifier'&&m.active))throw fail('Eligible independent verifier required');
    const active=db.evidence.filter(e=>e.record_id===r.id&&!e.withdrawn_at);
    if(active.some(e=>!available(e)))throw fail('Attachments not ready');
    if(active.length<db.evidence_settings[0].verification_min_items)throw fail('Supporting evidence required');
    for(const v of db.verification_requests)if(v.record_id===r.id&&['pending','more_information'].includes(v.status))v.status='cancelled';
    const id=randomUUID();db.verification_requests.push({id,record_id:r.id,requester_id:who.uid,organisation_id:a.org,assigned_to:a.verifier,status:'pending',created_at:now(),record_revision:r.revision,evidence_ids:active.map(e=>e.id)});
    r.status='Pending verification';db.notifications.push({id:randomUUID(),user_id:a.verifier,title:'Verification requested',link:`/workspace/console/review/${id}`,created_at:now()});return id;
  },
  review_evidence(who,a){
    const e=db.evidence.find(x=>x.id===a.eid);const v=e&&db.verification_requests.find(x=>x.record_id===e.record_id&&x.assigned_to===who.uid&&['pending','more_information'].includes(x.status));
    if(!v)throw fail('Review not authorised');
    db.evidence_reviews.push({id:randomUUID(),evidence_id:e.id,request_id:v.id,reviewer_id:who.uid,outcome:a.review_outcome,note:a.review_note||'',created_at:now(),record_revision:record(e.record_id).revision});
    e.review_status=a.review_outcome;return null;
  },
  decide_verification(who,a){
    const v=db.verification_requests.find(x=>x.id===a.request);if(!v||v.assigned_to!==who.uid||!['pending','more_information'].includes(v.status))throw fail('Review not authorised');
    const r=record(v.record_id);if(r.revision!==v.record_revision)throw fail('Record changed; new review required');
    if(!a.reason||a.reason.length<10)throw fail('Decision, method and rationale required');
    v.status=a.verdict;db.verification_decisions.push({id:randomUUID(),request_id:v.id,actor_id:who.uid,decision:a.verdict,method:a.review_method,rationale:a.reason,created_at:now(),record_revision:v.record_revision,evidence_ids:v.evidence_ids});
    r.status=a.verdict==='approved'?'Verified':a.verdict==='rejected'?'Rejected':'More information requested';if(a.verdict!=='more_information')r.reassessment_required=false;
    return null;
  },
};
// ---------------------------------------------------------------- HTTP
const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS','access-control-allow-headers':'*','access-control-expose-headers':'content-range,content-length'};
function send(res,body,status=200,headers={}){res.writeHead(status,{'content-type':'application/json',...cors,...headers});res.end(body===undefined?'':JSON.stringify(body))}
const readBody=req=>new Promise(resolve=>{const chunks=[];req.on('data',c=>chunks.push(c));req.on('end',()=>resolve(Buffer.concat(chunks)))});

http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://standin');const path=decodeURIComponent(url.pathname);
  if(req.method==='OPTIONS')return send(res,undefined,204);
  const body=await readBody(req);const who=caller(req);
  // Test control: the stand-in's version of the worker's malware scan, and a state dump.
  if(path==='/__control/scan'){const {verdict='clean',record_id}=body.length?JSON.parse(body):{};for(const e of db.evidence)if((!record_id||e.record_id===record_id)&&e.kind==='file'&&e.upload_status==='uploaded'&&e.scan_status==='pending'){e.scan_status=verdict;e.scanned_at=now()}return send(res,{ok:true})}
  // Test control: a fresh candidate (with a record and a checked CV) and a fresh posting that asks for a CV, so
  // parallel browser projects never share application state.
  if(path==='/__control/seed-opportunity'){const {label}=JSON.parse(body.toString()||'{}');const uid=randomUUID(),rid=randomUUID(),eid=randomUUID(),oid=randomUUID();
    db.profiles.push({id:uid,full_name:`Candidate ${label}`,headline:'Final-year statistics student',bio:'',location:'Lagos',visibility:'private',discoverable:false,academic_status:'Student',slug:`candidate-${uid.slice(0,8)}`});
    db.journey_records.push({id:rid,user_id:uid,title:'Delivery data dashboard',category:'Academic project',description:'Built a dashboard from delivery data for a logistics society.',contribution:'Cleaned the data and built the charts.',start_date:'2026-02-01',end_date:null,status:'Evidence submitted',visibility:'private',organisation_name:'',revision:1,reassessment_required:false,archived_at:null,created_at:now()});
    db.evidence.push({id:eid,user_id:uid,record_id:rid,kind:'file',label:'Final-year CV.pdf',original_filename:'Final-year CV.pdf',description:'',category:'document',external_url:null,mime_type:'application/pdf',size_bytes:4096,sha256:'0'.repeat(64),storage_path:`${uid}/${rid}/${eid}`,upload_status:'uploaded',scan_status:'clean',scan_detail:null,review_status:'unreviewed',withdrawn_at:null,withdrawn_reason:null,created_at:now(),finalized_at:now(),scanned_at:now(),record_revision:1});
    db.opportunities.push(posting(oid,EMPLOYER,`Operations analyst ${label}`,2,{documents:['CV'],discipline:'Statistics',academic_level:'Undergraduate',responsibilities:'Clean delivery data and build weekly dashboards.'}));
    return send(res,{candidate:uid,opportunity:oid,record:rid,evidence:eid})}
  // Test control: a fresh person who has not finished first-time setup.
  if(path==='/__control/seed-person'){const {label}=JSON.parse(body.toString()||'{}');const uid=randomUUID();
    db.profiles.push({id:uid,full_name:'',headline:'',bio:'',location:'',visibility:'private',discoverable:false,academic_status:'Student',slug:`person-${uid.slice(0,8)}`,onboarded_at:null,label});return send(res,{person:uid})}
  if(path==='/__control/state')return send(res,{...db,objects:[...objects.keys()]});
  if(path==='/auth/v1/user'){if(!who.uid)return send(res,{code:401,msg:'invalid JWT'},401);return send(res,{id:who.uid,aud:'authenticated',role:'authenticated',email:who.uid===STUDENT?'student@example.test':who.uid===RECRUITER?'recruiter@example.test':'verifier@example.test',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'})}
  // Storage.
  let m=path.match(/^\/storage\/v1\/object\/upload\/sign\/evidence\/(.+)$/);
  if(m&&req.method==='POST'){const e=db.evidence.find(x=>x.storage_path===m[1]&&x.user_id===who.uid&&x.upload_status==='pending');if(!e)return send(res,{statusCode:'403',error:'Unauthorized',message:'new row violates row-level security policy'},400);
    if(objects.has(m[1]))return send(res,{statusCode:'409',error:'Duplicate',message:'The resource already exists'},400);return send(res,{url:`/object/upload/sign/evidence/${m[1]}?token=upload-${m[1]}`})}
  if(m&&req.method==='PUT'){if(url.searchParams.get('token')!==`upload-${m[1]}`)return send(res,{message:'invalid signature'},400);if(objects.has(m[1]))return send(res,{statusCode:'409',message:'The resource already exists'},409);
    const e=db.evidence.find(x=>x.storage_path===m[1]);if(!e||req.headers['content-type']!==e.mime_type)return send(res,{message:'mime type not supported'},415);
    objects.set(m[1],{bytes:body,mime:req.headers['content-type']});return send(res,{Key:`evidence/${m[1]}`})}
  m=path.match(/^\/storage\/v1\/object\/sign\/evidence\/(.+)$/);
  if(m&&req.method==='POST'){if(!who.admin&&!who.uid)return send(res,{message:'unauthorised'},400);
    const e=db.evidence.find(x=>x.storage_path===m[1]);if(!who.admin&&!(e&&e.scan_status==='clean'&&!e.withdrawn_at&&(e.user_id===who.uid||assignedOn(who.uid,e.record_id))))return send(res,{statusCode:'404',message:'Object not found'},400);
    return send(res,{signedURL:`/object/sign/evidence/${m[1]}?token=read-${m[1]}-${Date.now()+60000}`})}
  if(m&&req.method==='GET'){const [,expiry]=(url.searchParams.get('token')||'').match(/^read-.+-(\d+)$/)||[];if(!expiry||Number(expiry)<Date.now())return send(res,{message:'invalid or expired signature'},400);
    const obj=objects.get(m[1]);if(!obj)return send(res,{message:'not found'},404);
    const range=String(req.headers.range||'').match(/bytes=(\d+)-(\d+)/);const bytes=range?obj.bytes.subarray(Number(range[1]),Number(range[2])+1):obj.bytes;
    const download=url.searchParams.get('download');res.writeHead(range?206:200,{'content-type':obj.mime,...cors,...(download!==null?{'content-disposition':`attachment; filename="${download}"`}:{})});return res.end(bytes)}
  if(path.startsWith('/storage/'))return send(res,{message:'not found'},404);
  // REST.
  m=path.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if(m){const fn=rpc[m[1]];if(!fn)return send(res,null);if(!who.uid&&!who.admin)return send(res,{code:'42501',message:'permission denied'},401);
    try{let out=fn(who,body.length?JSON.parse(body):{})??null;if((req.headers.accept||'').includes('vnd.pgrst.object')&&Array.isArray(out)){if(out.length!==1)return send(res,{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned'},406);out=out[0]}return send(res,out)}catch(e){return send(res,{code:e.code||'P0001',message:e.message,details:null,hint:null},e.status||400)}}
  m=path.match(/^\/rest\/v1\/(\w+)$/);
  if(m){const table=m[1];const single=(req.headers.accept||'').includes('vnd.pgrst.object');db[table]??=[];
    const writable={profiles:r=>r.id===who.uid,affiliations:r=>r.user_id===who.uid,saved_opportunities:r=>r.user_id===who.uid&&visible('opportunities',opportunityOf(r.opportunity_id)??{},who),opportunity_alerts:r=>r.user_id===who.uid,opportunities:r=>recruiterOf(who.uid,r.organisation_id)};
    if(writable[table]&&who.uid&&['POST','PATCH','DELETE'].includes(req.method)){
      if(req.method==='POST'){const input=JSON.parse(body);const row={...(table==='saved_opportunities'?{}:{id:randomUUID()}),created_at:now(),...(table==='affiliations'?{status:'Provisional',organisation_id:null,assigned_to:null,requested_at:null,decided_at:null,decision_note:''}:{}),...(table==='opportunity_alerts'?{query:'',type:'',work_mode:'',location:'',discipline:'',academic_level:''}:{}),...input};
        if(table==='opportunities'){if(row.status==='published'&&row.deadline<=now())return send(res,{code:'P0001',message:'Deadline must be in the future'},400);Object.assign(row,{updated_at:now(),published_at:row.status==='published'?now():null})}
        if(!writable[table](row))return send(res,{code:'42501',message:'new row violates row-level security policy for table "'+table+'"'},403);
        if(table==='saved_opportunities'&&db.saved_opportunities.some(x=>x.user_id===row.user_id&&x.opportunity_id===row.opportunity_id))return send(res,{code:'23505',message:'duplicate key value violates unique constraint "saved_opportunities_pkey"'},409);
        db[table].push(row);return send(res,single?row:[row],201)}
      const rows=filterRows(db[table].filter(r=>writable[table](r)),url.searchParams);
      if(req.method==='DELETE'){db[table]=db[table].filter(r=>!rows.includes(r));return send(res,single?rows[0]??null:rows)}
      const input=JSON.parse(body);for(const r of rows){if(table==='opportunities'&&JSON.stringify(input.documents)!==JSON.stringify(r.documents)&&db.applications.some(a=>a.opportunity_id===r.id))return send(res,{code:'P0001',message:'Required documents are fixed once people have applied'},400);if(table==='opportunities'&&input.status==='published'&&(input.deadline??r.deadline)<=now())return send(res,{code:'P0001',message:'Deadline must be in the future'},400);Object.assign(r,input,{updated_at:now(),published_at:r.published_at??(input.status==='published'?now():null)})}
      if(single&&rows.length!==1)return send(res,{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned'},406);return send(res,single?rows[0]:rows)}
    if(req.method==='POST'){if(table!=='journey_records'||!who.uid)return send(res,{code:'42501',message:'permission denied for table '+table},403);
      const input=JSON.parse(body);const row={id:randomUUID(),status:'Self-reported',revision:1,reassessment_required:false,archived_at:null,created_at:now(),...input,user_id:who.uid};db.journey_records.push(row);return send(res,single?row:[row],201)}
    if(req.method==='PATCH'){if(table!=='journey_records'||!who.uid)return send(res,{code:'42501',message:'permission denied'},403);const rows=filterRows(db.journey_records.filter(r=>r.user_id===who.uid),url.searchParams);for(const r of rows)Object.assign(r,JSON.parse(body));return send(res,single?rows[0]:rows)}
    embed.who=who;const select=url.searchParams.get('select')||'';
    let rows=filterRows(embed(table,db[table].filter(r=>visible(table,r,who)),select),url.searchParams);
    // An inner join drops rows whose embedded row is missing or hidden.
    for(const [,name] of select.matchAll(/(\w+)!inner\(/g))rows=rows.filter(r=>r[name]!=null);
    const count=/count=exact/.test(req.headers.prefer||'')?{'content-range':`0-${Math.max(rows.length-1,0)}/${rows.length}`}:{};
    if(req.method==='HEAD')return send(res,undefined,200,count);
    if(single){if(rows.length!==1)return send(res,{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned'},406);return send(res,rows[0],200,count)}
    return send(res,rows,200,count);
  }
  send(res,{message:'not found'},404);
}catch(e){console.error(e);send(res,{message:'stand-in error'},500)}}).listen(port,'127.0.0.1',()=>console.log(`supabase stand-in on ${port}`));
