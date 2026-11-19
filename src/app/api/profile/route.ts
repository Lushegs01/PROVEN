import {NextResponse} from 'next/server';
import {profileSchema} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
export async function PATCH(request:Request){try{sameOrigin(request);const input=profileSchema.parse(await request.json());const {db,user}=await authenticated();checked(await db.from('profiles').update(input).eq('id',user.id));return NextResponse.json({ok:true})}catch(e){return failure(e)}}
