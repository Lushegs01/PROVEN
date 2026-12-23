import {NextResponse} from 'next/server';
import {z} from 'zod';
import {secureUrl,applicationStages} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {academicLevels,MAX_DOCUMENTS,opportunityTypes,workModes} from '@/lib/opportunities';
const id=z.uuid();const reason=z.string().trim().min(10).max(4000);
// One select per required document, named doc_0…doc_9 so a missing choice is marked beside its own field.
const documentChoices=Object.fromEntries(Array.from({length:MAX_DOCUMENTS},(_,i)=>[`doc_${i}`,z.uuid('Choose one of your evidence items for this document.').optional()]));
const apply=z.object({action:z.literal('apply'),oid:id,note:z.string().trim().min(20).max(5000),records:z.array(id).max(100).default([]),
  eligibility_confirmed:z.preprocess(v=>v===true||v==='on'||v==='true',z.literal(true,{error:'Confirm that you meet the published eligibility.'})),
  document_names:z.array(z.string().min(1).max(120)).max(MAX_DOCUMENTS).default([]),...documentChoices})
  .superRefine((v,ctx)=>{const choices=v as Record<string,unknown>;v.document_names.forEach((_,i)=>{if(!choices[`doc_${i}`])ctx.addIssue({code:'custom',path:[`doc_${i}`],message:'Choose one of your evidence items for this document.'})})})
  .transform(v=>{const choices=v as Record<string,unknown>;return {action:v.action,oid:v.oid,note:v.note,records:v.records,eligibility_confirmed:true,documents:v.document_names.map((name,i)=>({name,evidence_id:String(choices[`doc_${i}`])}))}});
const optional=(max:number)=>z.string().trim().max(max).default('');
/** An education entry as typed by its owner. The end date is optional and must not precede the start. */
const educationFields={institution_name:z.string().trim().min(2,'Enter the institution’s name.').max(200),programme:z.string().trim().min(2,'Enter the programme or course.').max(200),
  start_date:z.iso.date('Enter a start date.'),end_date:z.union([z.iso.date(),z.literal('')]).default('')};
const datesInOrder:[(v:{start_date:string;end_date:string})=>boolean,{message:string;path:string[]}]=[v=>!v.end_date||v.end_date>=v.start_date,{message:'The end date must be on or after the start date.',path:['end_date']}];
const commands=z.discriminatedUnion('action',[
z.object({action:z.literal('verify'),rid:id,org:id,verifier:id}),z.object({action:z.literal('decide'),request:id,verdict:z.enum(['approved','rejected','more_information']),reason,review_method:z.string().min(3).max(200)}),
z.object({action:z.literal('stage'),aid:id,next_stage:z.enum(applicationStages),reason}),
z.object({action:z.literal('share'),selected:z.array(id).min(1).max(100),expires_in_days:z.coerce.number().int().min(1).max(30)}),z.object({action:z.literal('revoke_share'),sid:id}),
z.object({action:z.literal('credential_status'),cid:id,next_status:z.enum(['Suspended','Revoked','Verified']),reason}),
z.object({action:z.literal('evaluate'),sid:id,result_score:z.number().min(0).max(100),result_feedback:reason}),
z.object({action:z.literal('interview_reply'),iid:id,answer:z.enum(['accepted','declined']),note:z.string().trim().max(1000).default('')}),
z.object({action:z.literal('interview'),aid:id,at_time:z.iso.datetime(),place:z.string().min(3).max(500),invitation:reason}),
z.object({action:z.literal('evidence_url'),record_id:id,label:z.string().min(3).max(180),external_url:secureUrl}),
z.object({action:z.literal('data_request'),kind:z.enum(['access','correction','deletion','dispute']),details:reason}),
z.object({action:z.literal('submission'),version_id:id,submission_url:secureUrl,notes:z.string().max(5000)}),
z.object({action:z.literal('affiliation'),...educationFields}).refine(...datesInOrder),z.object({action:z.literal('affiliation_update'),aid:id,...educationFields}).refine(...datesInOrder),
z.object({action:z.literal('affiliation_delete'),aid:id}),z.object({action:z.literal('affiliation_verify'),aid:id,org:id,verifier:id}),z.object({action:z.literal('affiliation_cancel'),aid:id}),
z.object({action:z.literal('affiliation_decide'),aid:id,verdict:z.enum(['Verified','Not confirmed']),note:z.string().trim().max(1000).default('')}).refine(v=>v.verdict==='Verified'||v.note.length>=10,{message:'Explain why the entry is not confirmed (at least 10 characters).',path:['note']}),
z.object({action:z.literal('onboarding_profile'),full_name:z.string().trim().min(2,'Enter your full name.').max(120),headline:z.string().trim().max(160).default(''),location:z.string().trim().max(120).default(''),academic_status:z.enum(['Student','Graduate','Professional','Transferring'])}),
z.object({action:z.literal('onboarding_finish'),visibility:z.enum(['private','shared','public']),discoverable:z.preprocess(v=>v===true||v==='on'||v==='true',z.boolean())}),
z.object({action:z.literal('onboarding_dismiss')}),
z.object({action:z.literal('skill'),skill_id:id}),z.object({action:z.literal('read_notification'),id}),
z.object({action:z.literal('archive'),id}),
z.object({action:z.literal('save_opportunity'),oid:id}),z.object({action:z.literal('unsave_opportunity'),oid:id}),
z.object({action:z.literal('alert_create'),query:optional(80),type:z.union([z.enum(opportunityTypes),z.literal('')]).default(''),work_mode:z.union([z.enum(workModes),z.literal('')]).default(''),location:optional(120),discipline:optional(120),academic_level:z.union([z.enum(academicLevels),z.literal('')]).default('')}),
z.object({action:z.literal('alert_delete'),id}),z.object({action:z.literal('email_preferences'),enabled:z.boolean()})]);
// create_share rejects expiries beyond its own now()+30 days; stay 5 minutes under in case the database clock runs behind ours.
const SHARE_MAX_MS=30*86400000-5*60000;
const rpcNames:Record<string,string>={affiliation_verify:'request_affiliation_verification',affiliation_cancel:'cancel_affiliation_verification',affiliation_decide:'decide_affiliation',verify:'request_verification',decide:'decide_verification',stage:'change_application',revoke_share:'revoke_share',credential_status:'set_credential_status',evaluate:'evaluate_submission',interview:'invite_interview',interview_reply:'respond_interview'};
export async function POST(request:Request){try{sameOrigin(request);const body=await request.json() as {action?:unknown};const command=body?.action==='apply'?apply.parse(body):commands.parse(body);const {db,user}=await authenticated();const {action,...args}=command;let data:unknown=null;if(command.action==='apply'){data=checked(await db.rpc('apply_to_opportunity',args)).data}else if(rpcNames[action]){data=checked(await db.rpc(rpcNames[action],args)).data}else{switch(command.action){case 'share':data=checked(await db.rpc('create_share',{selected:command.selected,expires:new Date(Date.now()+Math.min(command.expires_in_days*86400000,SHARE_MAX_MS)).toISOString()})).data;break;case 'evidence_url':data=checked(await db.rpc('add_evidence_link',{rid:command.record_id,link_label:command.label,link_url:command.external_url})).data;break;case 'data_request':checked(await db.from('data_requests').insert({user_id:user.id,kind:command.kind,details:command.details}));break;case 'submission':checked(await db.from('assessment_submissions').insert({user_id:user.id,version_id:command.version_id,submission_url:command.submission_url,notes:command.notes}));break;case 'affiliation':checked(await db.from('affiliations').insert({user_id:user.id,institution_name:command.institution_name,programme:command.programme,start_date:command.start_date,end_date:command.end_date||null}));break;
case 'affiliation_update':{const r=checked(await db.from('affiliations').update({institution_name:command.institution_name,programme:command.programme,start_date:command.start_date,end_date:command.end_date||null}).eq('id',command.aid).eq('user_id',user.id).select('id'));if(!(r.data as unknown[]|null)?.length)throw new Error('Education entry unavailable');break}
case 'affiliation_delete':{const r=checked(await db.from('affiliations').delete().eq('id',command.aid).eq('user_id',user.id).neq('status','Pending').select('id'));if(!(r.data as unknown[]|null)?.length)throw new Error('Withdraw the request before deleting');break}
case 'onboarding_profile':checked(await db.from('profiles').update({full_name:command.full_name,headline:command.headline,location:command.location,academic_status:command.academic_status}).eq('id',user.id));break;
case 'onboarding_finish':checked(await db.from('profiles').update({visibility:command.visibility,discoverable:command.discoverable,onboarded_at:new Date().toISOString()}).eq('id',user.id));break;
case 'onboarding_dismiss':checked(await db.from('profiles').update({onboarded_at:new Date().toISOString()}).eq('id',user.id));break;case 'skill':checked(await db.from('profile_skills').insert({user_id:user.id,skill_id:command.skill_id}));break;case 'read_notification':checked(await db.from('notifications').update({read_at:new Date().toISOString()}).eq('id',command.id).eq('user_id',user.id));break;case 'save_opportunity':checked(await db.from('saved_opportunities').insert({user_id:user.id,opportunity_id:command.oid}));break;case 'unsave_opportunity':checked(await db.from('saved_opportunities').delete().eq('user_id',user.id).eq('opportunity_id',command.oid));break;case 'alert_create':{const {action:_a,...filters}=command;void _a;checked(await db.from('opportunity_alerts').insert({user_id:user.id,...filters}));break}case 'alert_delete':checked(await db.from('opportunity_alerts').delete().eq('id',command.id).eq('user_id',user.id));break;case 'archive':checked(await db.from('journey_records').update({archived_at:new Date().toISOString()}).eq('id',command.id).eq('user_id',user.id));break;case 'email_preferences':checked(await db.from('privacy_preferences').update({email_notifications:command.enabled}).eq('user_id',user.id));}}
return NextResponse.json({ok:true,data})}catch(e){return failure(e)}}
