import {NextResponse} from 'next/server';
import {database} from '@/lib/supabase/server';
export async function GET(request:Request){const url=new URL(request.url);const code=url.searchParams.get('code');if(code){const db=await database();const {error}=await db.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(new URL(url.searchParams.get('next')==='/reset-password'?'/reset-password':'/workspace/profile',url.origin))}// A provider that was cancelled or refused returns ?error=… instead of a code.
return NextResponse.redirect(new URL(`/login?error=${!code&&url.searchParams.has('error')?'oauth':'confirmation'}`,url.origin))}
