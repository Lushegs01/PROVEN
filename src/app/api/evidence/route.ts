import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {EVIDENCE_COLUMNS} from '@/lib/evidence/formats';
import {alreadyExists,evidenceCategory,evidenceDescription,evidenceMime} from '@/lib/evidence/server';

const begin=z.object({record_id:z.uuid(),filename:z.string().trim().min(1).max(400),mime_type:evidenceMime,size_bytes:z.number().int().positive(),
  sha256:z.string().regex(/^[a-f0-9]{64}$/),description:evidenceDescription,category:evidenceCategory}).strict();

/** Starts (or resumes) an upload: the database checks ownership, format, size, limits and duplicates, then storage issues a signed upload URL for the new private object. */
export async function POST(request:Request){try{
  sameOrigin(request);const input=begin.parse(await request.json());const {db}=await authenticated();
  const {data}=checked(await db.rpc('begin_evidence_upload',{rid:input.record_id,file_name:input.filename,declared_mime:input.mime_type,byte_size:input.size_bytes,content_hash:input.sha256,about:input.description,evidence_category:input.category??null}));
  const started=data as {id:string;storage_path:string;resumed:boolean};
  const signed=await db.storage.from('evidence').createSignedUploadUrl(started.storage_path,{upsert:false});
  if(signed.error){if(started.resumed&&alreadyExists(signed.error))return NextResponse.json({id:started.id,resumed:true,stored:true});throw signed.error}
  return NextResponse.json({id:started.id,resumed:started.resumed,upload_url:signed.data.signedUrl});
}catch(e){return failure(e)}}

/** Evidence for one claim, as the caller is allowed to see it (row-level security decides). */
export async function GET(request:Request){try{
  const recordId=z.uuid().parse(new URL(request.url).searchParams.get('record_id'));const {db}=await authenticated();
  const {data}=checked(await db.from('evidence').select(EVIDENCE_COLUMNS).eq('record_id',recordId).order('created_at').limit(200));
  return NextResponse.json({data:data??[]},{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e)}}
