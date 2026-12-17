import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
const noStore={'Cache-Control':'no-store'};
export async function GET(){try{const {db}=await authenticated();const [{data},{data:level}]=await Promise.all([db.auth.mfa.listFactors(),db.auth.mfa.getAuthenticatorAssuranceLevel()]);return NextResponse.json({factors:data?.totp.map(f=>({id:f.id,status:f.status,friendly_name:f.friendly_name}))||[],verified:level?.currentLevel==='aal2'},{headers:noStore})}catch(e){return failure(e)}}
export async function POST(request:Request){try{sameOrigin(request);const input=z.discriminatedUnion('action',[z.object({action:z.literal('enroll')}),z.object({action:z.literal('verify'),factor_id:z.uuid(),code:z.string().trim().regex(/^\d{6}$/,'Enter the 6-digit code from your authenticator app.')})]).parse(await request.json());const {db}=await authenticated();
if(input.action==='enroll'){
  // An abandoned setup leaves an unverified factor that blocks a new one with the same name; start over cleanly.
  const {data:existing}=await db.auth.mfa.listFactors();for(const f of existing?.all??[])if(f.factor_type==='totp'&&f.status!=='verified')await db.auth.mfa.unenroll({factorId:f.id});
  const count=existing?.totp.length??0;
  const {data}=checked(await db.auth.mfa.enroll({factorType:'totp',friendlyName:count?`PROVEN authenticator ${count+1}`:'PROVEN authenticator'}));if(!data)throw new Error('Enrollment unavailable');
  return NextResponse.json({id:data.id,qr_code:data.totp.qr_code,secret:data.totp.secret},{headers:noStore})}
const {data}=checked(await db.auth.mfa.challengeAndVerify({factorId:input.factor_id,code:input.code}));if(!data)throw new Error('Verification failed');return NextResponse.json({ok:true},{headers:noStore})}catch(e){return failure(e)}}
