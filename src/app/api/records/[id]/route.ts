import {NextResponse} from 'next/server';
import {z} from 'zod';
import {recordSchema} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
const reviewedStatuses=['Verified','Rejected','Pending verification'];
const contentChanged=(old:Record<string,unknown>,next:{title:string;description:string;contribution:string;start_date:string;end_date?:string;category:string;organisation_name:string})=>old.title!==next.title||old.description!==next.description||old.contribution!==next.contribution||old.start_date!==next.start_date||(old.end_date??'')!==(next.end_date||'')||old.category!==next.category||(old.organisation_name??'')!==next.organisation_name;
const reviewLoss=(status:string)=>z.object({acknowledge_review_loss:z.literal('on',{message:status==='Pending verification'?'Tick to confirm: saving cancels the open review.':`Tick to confirm: saving removes the ${status} decision until a new review.`})});
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){try{sameOrigin(request);const {id}=await params;z.uuid().parse(id);const body=await request.json() as Record<string,unknown>;const {acknowledge_review_loss:acknowledged,...fields}=body??{};const input=recordSchema.parse(fields);const {db,user}=await authenticated();
// Editing reviewed content starts a new revision, which ends the review decision (revise_record). Ask the owner to acknowledge that first.
const {data:current}=await db.from('journey_records').select('title,description,contribution,start_date,end_date,category,organisation_name,status').eq('id',id).eq('user_id',user.id).maybeSingle();
if(current&&reviewedStatuses.includes(current.status)&&contentChanged(current,input))reviewLoss(current.status).parse({acknowledge_review_loss:acknowledged});const {data}=checked(await db.from('journey_records').update({...input,end_date:input.end_date||null}).eq('id',id).eq('user_id',user.id).select('id').single());return NextResponse.json({data})}catch(e){return failure(e)}}
