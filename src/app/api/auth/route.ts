import { NextResponse } from 'next/server';
import { z } from 'zod';
import { database } from '@/lib/supabase/server';
import { sameOrigin, failure, checked } from '@/lib/http';
import { enabledOAuthProviders, oauthProviders } from '@/lib/auth-providers';

const email = z.string().trim().pipe(z.email('Enter a valid email address.'));
const newPassword = z.string().min(12, 'Use at least 12 characters for your new password.')
  .max(128, 'Use at most 128 characters for your new password.');
const authInput = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('login'), email, password: z.string().min(1, 'Enter your password.') }),
  z.strictObject({
    action: z.literal('register'), email, password: newPassword,
    full_name: z.string().trim().min(2, 'Enter at least 2 characters for your full name.')
      .max(120, 'Use at most 120 characters for your full name.'),
  }),
  z.strictObject({ action: z.literal('recover'), email }),
  z.strictObject({ action: z.literal('password'), password: newPassword }),
  z.strictObject({ action: z.literal('logout') }),
  z.strictObject({ action: z.literal('oauth'), provider: z.enum(oauthProviders) }),
]);

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const parsed = authInput.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }
    const input = parsed.data;
    const db = await database();
    const redirect = (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin) + '/auth/callback';
    let message = 'Saved.';
    switch (input.action) {
      case 'register':
        checked(await db.auth.signUp({
          email: input.email, password: input.password,
          options: { data: { full_name: input.full_name }, emailRedirectTo: redirect },
        }));
        message = 'Check your email to confirm your account.';
        break;
      case 'login': {
        const result = await db.auth.signInWithPassword({ email: input.email, password: input.password });
        if (result.error?.code === 'invalid_credentials') {
          return NextResponse.json({ error: 'The email or password is incorrect.' }, { status: 401 });
        }
        if (result.error?.code === 'email_not_confirmed') {
          return NextResponse.json({ error: 'Confirm your email using the link in your inbox, then sign in.' }, { status: 403 });
        }
        checked(result);
        // Accounts with an authenticator confirm it now, so privileged pages work without a detour to Settings.
        const { data: level } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
        if (level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2') {
          const { data: factors } = await db.auth.mfa.listFactors();
          const factor = factors?.totp.find(f => f.status === 'verified');
          if (factor) return NextResponse.json({ ok: true, mfa: true, factor_id: factor.id });
        }
        break;
      }
      case 'recover':
        checked(await db.auth.resetPasswordForEmail(input.email, { redirectTo: redirect + '?next=/reset-password' }));
        message = 'If an account exists, the provider will send recovery instructions.';
        break;
      case 'password':
        checked(await db.auth.updateUser({ password: input.password }));
        break;
      case 'logout':
        checked(await db.auth.signOut());
        break;
      case 'oauth': {
        if (!enabledOAuthProviders().includes(input.provider)) {
          return NextResponse.json({ error: 'Sign-in with this provider is not enabled.' }, { status: 400 });
        }
        // Supabase stores the PKCE verifier in a cookie here; /auth/callback exchanges the code.
        const { data } = checked(await db.auth.signInWithOAuth({
          provider: input.provider, options: { redirectTo: redirect, skipBrowserRedirect: true },
        }));
        if (!data.url) throw new Error('OAuth URL unavailable');
        return NextResponse.json({ ok: true, url: data.url });
      }
    }
    return NextResponse.json({ ok: true, message });
  } catch (error) {
    return failure(error);
  }
}
