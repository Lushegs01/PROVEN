import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {fileSchema} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
export async function POST(request:Request){try{sameOrigin(request);const input=fileSchema.parse(await request.json());const {db,user}=await authenticated();const id=randomUUID();const path=`${user.id}/${id}`;checked(await db.from('evidence').insert({...input,id,user_id:user.id,kind:'file',storage_path:path}));const {data}=checked(await db.storage.from('evidence').createSignedUploadUrl(path,{upsert:false}));if(!data)throw new Error('Upload URL unavailable');return NextResponse.json({id,upload_url:data.signedUrl})}catch(e){return failure(e)}}

