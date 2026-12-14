import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {alreadyExists} from '@/lib/evidence/server';

/** Retries what can safely be retried: a failed security check, or an unfinished upload (fresh signed URL). */
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
  sameOrigin(request);const id=z.uuid().parse((await params).id);const {db}=await authenticated();
  const {data:row}=checked(await db.from('evidence').select('storage_path,upload_status,scan_status,withdrawn_at,kind').eq('id',id).single());
  if(!row||row.kind!=='file'||row.withdrawn_at)throw new Error('Evidence unavailable');
  if(row.scan_status==='scan_failed'){checked(await db.rpc('retry_evidence_scan',{eid:id}));return NextResponse.json({retried:'scan'})}
  if(row.upload_status==='pending'){
    const signed=await db.storage.from('evidence').createSignedUploadUrl(row.storage_path,{upsert:false});
    if(signed.error){if(alreadyExists(signed.error))return NextResponse.json({retried:'upload',stored:true});throw signed.error}
    return NextResponse.json({retried:'upload',upload_url:signed.data.signedUrl});
  }
  throw new Error('Evidence unavailable');
}catch(e){return failure(e)}}
