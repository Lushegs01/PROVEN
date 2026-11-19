import {NextResponse} from 'next/server';
import {z} from 'zod';
import {database} from '@/lib/supabase/server';
import {checkCredential} from '@/lib/credentials';
import {failure,checked} from '@/lib/http';
export async function GET(request:Request){try{const id=z.uuid().parse(new URL(request.url).searchParams.get('id'));const key=process.env.CREDENTIAL_PUBLIC_KEY,issuer=process.env.CREDENTIAL_ISSUER_URL;if(!key||!issuer)return NextResponse.json({valid:false,error:'Cryptographic checking is unavailable: issuer key is not configured.'},{status:503});const db=await database();const {data}=checked(await db.rpc('credential_check',{cid:id}));if(!data)return NextResponse.json({valid:false,error:'Credential not found'},{status:404});const payload=checkCredential(data.proof,key.replace(/\\n/g,'\n'),issuer);if(payload.id!=='urn:uuid:'+id||payload.credentialSubject.id!=='urn:uuid:'+data.subject_id||payload.credentialSubject.recordId!==data.record_id){
// PostgreSQL JSONB key ordering is not significant. Compare parsed bindings, not serialized key order.
if(payload.id!=='urn:uuid:'+id||payload.credentialSubject.id!=='urn:uuid:'+data.subject_id||payload.credentialSubject.recordId!==data.record_id)throw new Error('Credential binding mismatch');
}const expectedStatus=`${process.env.NEXT_PUBLIC_APP_URL}/api/credentials/check?id=${id}`;if(payload.credentialStatus.id!==expectedStatus)throw new Error('Status endpoint mismatch');return NextResponse.json({valid:data.status==='Verified'&&data.issuer_verified,status:data.status,signature:'valid',issuer:data.issuer_verified?'verified organisation':'organisation no longer verified',credential:payload},{headers:{'Cache-Control':'no-store'}})}catch(e){if(e instanceof Error&&/signature|expired|valid|issuer|key|binding|Status/.test(e.message))return NextResponse.json({valid:false,error:e.message},{status:422});return failure(e)}}


