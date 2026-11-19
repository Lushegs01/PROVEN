import {NextResponse} from 'next/server';
import {z} from 'zod';
import {recordSchema} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){try{sameOrigin(request);const {id}=await params;z.uuid().parse(id);const input=recordSchema.parse(await request.json());const {db,user}=await authenticated();const {data}=checked(await db.from('journey_records').update({...input,end_date:input.end_date||null}).eq('id',id).eq('user_id',user.id).select('id').single());return NextResponse.json({data})}catch(e){return failure(e)}}
