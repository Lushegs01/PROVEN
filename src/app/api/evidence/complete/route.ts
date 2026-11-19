import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
export async function POST(request:Request){try{sameOrigin(request);const {id,sha256}=z.object({id:z.uuid(),sha256:z.string().regex(/^[a-f0-9]{64}$/)}).parse(await request.json());const {db}=await authenticated();checked(await db.rpc('complete_evidence',{eid:id,actual_hash:sha256}));return NextResponse.json({ok:true,scan_status:'unscanned'})}catch(e){return failure(e)}}
