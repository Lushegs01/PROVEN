import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {evidenceCategory,evidenceDescription} from '@/lib/evidence/server';

type Params={params:Promise<{id:string}>};
/** Opens a file through a 60-second signed URL after the database re-checks access (and logs non-owner access). */
export async function GET(request:Request,{params}:Params){try{
  const id=z.uuid().parse((await params).id);const mode=new URL(request.url).searchParams.get('mode')==='download'?'download':'preview';
  const {db}=await authenticated();
  const {data}=checked(await db.rpc('authorize_evidence_access',{eid:id,access_mode:mode}));const file=data as {storage_path:string;filename:string};
  const signed=checked(await db.storage.from('evidence').createSignedUrl(file.storage_path,60,mode==='download'?{download:file.filename}:undefined));
  if(!signed.data)throw new Error('Evidence unavailable');
  return NextResponse.redirect(signed.data.signedUrl,{status:303,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
}catch(e){return failure(e)}}

const details=z.object({description:evidenceDescription,category:evidenceCategory}).strict();
export async function PATCH(request:Request,{params}:Params){try{
  sameOrigin(request);const id=z.uuid().parse((await params).id);const input=details.parse(await request.json());const {db}=await authenticated();
  checked(await db.rpc('update_evidence_details',{eid:id,about:input.description,evidence_category:input.category??null}));
  return NextResponse.json({ok:true});
}catch(e){return failure(e)}}

/** Withdraws evidence. The row and its history remain; files no reviewer saw are deleted from storage by the worker. */
export async function DELETE(request:Request,{params}:Params){try{
  sameOrigin(request);const id=z.uuid().parse((await params).id);
  const body=await request.json().catch(()=>({}));const {reason}=z.object({reason:z.string().trim().max(500).optional().default('')}).parse(body);
  const {db}=await authenticated();checked(await db.rpc('withdraw_evidence',{eid:id,reason}));
  return NextResponse.json({ok:true});
}catch(e){return failure(e)}}
