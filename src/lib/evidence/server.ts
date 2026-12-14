// Server-only helpers for evidence routes (uses the service role; never import from client components).
import {z} from 'zod';
import {adminClient} from '@/lib/supabase/admin';
import {SIGNATURE_BYTES,signatureMatches} from './signature.js';
import {EVIDENCE_CATEGORIES,EVIDENCE_FORMATS} from './formats';

export const evidenceCategory=z.enum(EVIDENCE_CATEGORIES.map(([k])=>k) as [string,...string[]]).nullable().optional();
export const evidenceDescription=z.string().trim().max(1000).optional().default('');
export const evidenceMime=z.enum(EVIDENCE_FORMATS.map(f=>f.mime) as [string,...string[]]);

/**
 * Whether the stored object's first bytes match its declared type, read with the service role through a
 * 60-second signed URL. Returns null when the check cannot run (no service key, storage unreachable); the
 * worker re-checks the whole file before its malware scan in every case.
 */
export async function storedContentMatches(path:string,mime:string):Promise<boolean|null>{
  const admin=adminClient();if(!admin)return null;
  try{
    const {data,error}=await admin.storage.from('evidence').createSignedUrl(path,60);if(error||!data)return null;
    const response=await fetch(data.signedUrl,{headers:{Range:`bytes=0-${SIGNATURE_BYTES-1}`},signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!response.ok||!response.body)return null;
    const reader=response.body.getReader();const chunks:Uint8Array[]=[];let total=0;
    while(total<SIGNATURE_BYTES){const {done,value}=await reader.read();if(done)break;chunks.push(value);total+=value.length}
    await reader.cancel().catch(()=>{});
    const head=new Uint8Array(Math.min(total,SIGNATURE_BYTES));let offset=0;for(const c of chunks){if(offset>=head.length)break;head.set(c.subarray(0,head.length-offset),offset);offset+=c.length}
    return signatureMatches(mime,head);
  }catch{return null}
}

/** A storage error meaning the object is already there (an earlier attempt finished uploading). */
export function alreadyExists(error:unknown){const e=error as {statusCode?:string|number;message?:string}|null;return Boolean(e&&(String(e.statusCode)==='409'||/already exists|duplicate/i.test(e.message??'')))}
