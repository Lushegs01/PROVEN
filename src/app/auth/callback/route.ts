import {database} from '@/lib/supabase/server';

// Redirect with a relative Location, so the browser stays on the host it called: the one the session cookies
// were just set for. An absolute URL is unsafe here: NextResponse.redirect rewrites loopback hosts such as
// 127.0.0.1 to "localhost", and behind a proxy request.url can carry an internal host. Either way the person
// would land signed out, and a password reset would then be refused as cross-origin.
const redirect=(path:string)=>new Response(null,{status:307,headers:{Location:path}});

export async function GET(request:Request){
  const url=new URL(request.url);const code=url.searchParams.get('code');
  if(code){
    const db=await database();const {error}=await db.auth.exchangeCodeForSession(code);
    if(!error){
      if(url.searchParams.get('next')==='/reset-password')return redirect('/reset-password');
      // First sign-in (email confirmation or a new Google account): start the guided setup.
      const {data:{user}}=await db.auth.getUser();
      const {data:profile}=user?await db.from('profiles').select('onboarded_at').eq('id',user.id).maybeSingle():{data:null};
      return redirect(profile&&!profile.onboarded_at?'/workspace/welcome':'/workspace/profile');
    }
  }
  // A provider that was cancelled or refused returns ?error=… instead of a code.
  return redirect(`/login?error=${!code&&url.searchParams.has('error')?'oauth':'confirmation'}`);
}
