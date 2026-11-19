import {NextResponse} from 'next/server';
import {authenticated} from '@/lib/supabase/server';
import {failure,checked} from '@/lib/http';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){try{const {id}=await params;const {db}=await authenticated();const {data:e}=checked(await db.from('evidence').select('storage_path,scan_status,upload_status').eq('id',id).single());if(!e)throw new Error('Evidence unavailable');if(e.scan_status!=='clean'||e.upload_status!=='uploaded')return NextResponse.json({error:'This evidence is not available until the safety scan passes.'},{status:403});const {data}=checked(await db.storage.from('evidence').createSignedUrl(e.storage_path,60,{download:true}));if(!data)throw new Error('File unavailable');return NextResponse.redirect(data.signedUrl,303)}catch(e){return failure(e)}}

