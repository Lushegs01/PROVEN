import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{sameOrigin(request);const {id}=await params;const {skill_id}=z.object({skill_id:z.uuid()}).parse(await request.json());const {db}=await authenticated();checked(await db.from('record_skills').insert({record_id:z.uuid().parse(id),skill_id}));return NextResponse.json({ok:true})}catch(e){return failure(e)}}
