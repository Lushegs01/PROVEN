import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {EVIDENCE_COLUMNS} from '@/lib/evidence/formats';
import {storedContentMatches} from '@/lib/evidence/server';

/** Finishes an upload once the bytes are in storage. Idempotent: finishing twice returns the same state. */
export async function POST(request:Request){try{
  sameOrigin(request);const {id}=z.object({id:z.uuid()}).strict().parse(await request.json());const {db}=await authenticated();
  const {data:row}=checked(await db.from('evidence').select('storage_path,mime_type,upload_status').eq('id',id).single());
  if(!row?.storage_path||!row.mime_type)throw new Error('Evidence unavailable');
  const matches=row.upload_status==='pending'?await storedContentMatches(row.storage_path,row.mime_type):null;
  checked(await db.rpc('finish_evidence_upload',{eid:id,content_matches:matches}));
  const {data}=checked(await db.from('evidence').select(EVIDENCE_COLUMNS).eq('id',id).single());
  return NextResponse.json({data});
}catch(e){return failure(e)}}
