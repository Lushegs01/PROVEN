
import type { EmailOtpType } from '@supabase/supabase-js';
import { database } from '@/lib/supabase/server';

const redirect = (path: string) =>
  new Response(null, {
    status: 303,
    headers: { Location: path },
  });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;

  if (!tokenHash || type !== 'email') {
    return redirect('/login?error=confirmation');
  }

  try {
    const db = await database();
    const { error } = await db.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });

    if (error) {
      console.error('[PROVEN Auth] Email confirmation failed:', error.message);
      return redirect('/login?error=confirmation');
    }

    const { data: { user } } = await db.auth.getUser();

    const { data: profile } = user
      ? await db.from('profiles')
          .select('onboarded_at')
          .eq('id', user.id)
          .maybeSingle()
      : { data: null };

    return redirect(
      profile && !profile.onboarded_at
        ? '/workspace/welcome'
        : '/workspace/profile'
    );
  } catch (error) {
    console.error('[PROVEN Auth] Confirmation exception:', error);
    return redirect('/login?error=confirmation');
  }
}
