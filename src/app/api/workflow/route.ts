import {NextResponse} from 'next/server';
import {z} from 'zod';
import {secureUrl,applicationStages} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
const id=z.uuid();const reason=z.string().trim().min(10).max(4000);
const commands=z.discriminatedUnion('action',[
z.object({action:z.literal('verify'),rid:id,org:id,verifier:id}),z.object({action:z.literal('decide'),request:id,verdict:z.enum(['approved','rejected','more_information']),reason,review_method:z.string().min(3).max(200)}),
z.object({action:z.literal('apply'),oid:id,note:z.string().min(20).max(5000),records:z.array(id).max(100)}),z.object({action:z.literal('stage'),aid:id,next_stage:z.enum(applicationStages),reason}),
z.object({action:z.literal('share'),selected:z.array(id).min(1).max(100),expires_in_days:z.coerce.number().int().min(1).max(30)}),z.object({action:z.literal('revoke_share'),sid:id}),
z.object({action:z.literal('credential_status'),cid:id,next_status:z.enum(['Suspended','Revoked','Verified']),reason}),
z.object({action:z.literal('evaluate'),sid:id,result_score:z.number().min(0).max(100),result_feedback:reason}),
z.object({action:z.literal('interview_reply'),iid:id,answer:z.enum(['accepted','declined']),note:z.string().trim().max(1000).default('')}),
z.object({action:z.literal('interview'),aid:id,at_time:z.iso.datetime(),place:z.string().min(3).max(500),invitation:reason}),
z.object({action:z.literal('evidence_url'),record_id:id,label:z.string().min(3).max(180),external_url:secureUrl}),
z.object({action:z.literal('data_request'),kind:z.enum(['access','correction','deletion','dispute']),details:reason}),
z.object({action:z.literal('submission'),version_id:id,submission_url:secureUrl,notes:z.string().max(5000)}),
z.object({action:z.literal('affiliation'),institution_name:z.string().min(2).max(200),programme:z.string().min(2).max(200),start_date:z.iso.date()}),
z.object({action:z.literal('skill'),skill_id:id}),z.object({action:z.literal('read_notification'),id}),
z.object({action:z.literal('archive'),id}),z.object({action:z.literal('email_preferences'),enabled:z.boolean()})]);
// create_share rejects expiries beyond its own now()+30 days; stay 5 minutes under in case the database clock runs behind ours.
const SHARE_MAX_MS=30*86400000-5*60000;
const rpcNames:Record<string,string>={verify:'request_verification',decide:'decide_verification',apply:'apply_to_opportunity',stage:'change_application',revoke_share:'revoke_share',credential_status:'set_credential_status',evaluate:'evaluate_submission',interview:'invite_interview',interview_reply:'respond_interview'};
export async function POST(request:Request){try{sameOrigin(request);const command=commands.parse(await request.json());const {db,user}=await authenticated();const {action,...args}=command;let data:unknown=null;if(rpcNames[action]){data=checked(await db.rpc(rpcNames[action],args)).data}else{switch(command.action){case 'share':data=checked(await db.rpc('create_share',{selected:command.selected,expires:new Date(Date.now()+Math.min(command.expires_in_days*86400000,SHARE_MAX_MS)).toISOString()})).data;break;case 'evidence_url':data=checked(await db.rpc('add_evidence_link',{rid:command.record_id,link_label:command.label,link_url:command.external_url})).data;break;case 'data_request':checked(await db.from('data_requests').insert({user_id:user.id,kind:command.kind,details:command.details}));break;case 'submission':checked(await db.from('assessment_submissions').insert({user_id:user.id,version_id:command.version_id,submission_url:command.submission_url,notes:command.notes}));break;case 'affiliation':checked(await db.from('affiliations').insert({user_id:user.id,institution_name:command.institution_name,programme:command.programme,start_date:command.start_date}));break;case 'skill':checked(await db.from('profile_skills').insert({user_id:user.id,skill_id:command.skill_id}));break;case 'read_notification':checked(await db.from('notifications').update({read_at:new Date().toISOString()}).eq('id',command.id).eq('user_id',user.id));break;case 'archive':checked(await db.from('journey_records').update({archived_at:new Date().toISOString()}).eq('id',command.id).eq('user_id',user.id));break;case 'email_preferences':checked(await db.from('privacy_preferences').update({email_notifications:command.enabled}).eq('user_id',user.id));}}
return NextResponse.json({ok:true,data})}catch(e){return failure(e)}}
