import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';

const review=z.object({outcome:z.enum(['reviewed','insufficient','inconsistent','clarification_requested']),note:z.string().trim().min(10).max(2000)}).strict();
/** Records the assigned verifier's assessment of one piece of evidence. Never changes the claim's verification status. */
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
  sameOrigin(request);const id=z.uuid().parse((await params).id);const input=review.parse(await request.json());const {db}=await authenticated();
  checked(await db.rpc('review_evidence',{eid:id,review_outcome:input.outcome,review_note:input.note}));
  return NextResponse.json({ok:true,message:'Evidence review recorded.'});
}catch(e){return failure(e)}}
