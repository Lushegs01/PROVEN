/**
 * Social sign-in providers to offer, from AUTH_OAUTH_PROVIDERS (comma-separated: "google,apple").
 * Only list a provider once it is enabled and configured in Supabase Auth; unlisted providers
 * are neither shown on the sign-in page nor accepted by /api/auth.
 */
export const oauthProviders=['google','apple'] as const;
export type OAuthProviderName=typeof oauthProviders[number];
export function enabledOAuthProviders(value=process.env.AUTH_OAUTH_PROVIDERS):OAuthProviderName[]{return oauthProviders.filter(p=>(value||'').split(',').map(s=>s.trim().toLowerCase()).includes(p))}
