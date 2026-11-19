import {NextResponse} from 'next/server';
import {recordSchema} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
export async function POST(request:Request){try{sameOrigin(request);const input=recordSchema.parse(await request.json());const {db,user}=await authenticated();const {data}=checked(await db.from('journey_records').insert({...input,end_date:input.end_date||null,user_id:user.id}).select().single());return NextResponse.json({data},{status:201})}catch(e){return failure(e)}}
