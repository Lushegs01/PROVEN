import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
import {enabledOAuthProviders} from '../../src/lib/auth-providers';

const signInWithOAuth=vi.fn(async(..._args:unknown[])=>({data:{url:'https://example.supabase.co/auth/v1/authorize?provider=google'},error:null}));
vi.mock('@/lib/supabase/server',()=>({database:async()=>({auth:{signInWithOAuth}})}));
const {POST}=await import('../../src/app/api/auth/route');
const post=(body:unknown)=>new Request('http://localhost/api/auth',{method:'POST',headers:{origin:'http://localhost',host:'localhost','content-type':'application/json'},body:JSON.stringify(body)});

describe('social sign-in providers',()=>{
  it('reads a comma-separated list, ignoring case, spaces and unknown names',()=>{expect(enabledOAuthProviders(' Google , apple,github')).toEqual(['google','apple']);expect(enabledOAuthProviders('')).toEqual([]);expect(enabledOAuthProviders(undefined)).toEqual([])});
});

describe('POST /api/auth oauth',()=>{
  const saved=process.env.AUTH_OAUTH_PROVIDERS;
  beforeEach(()=>signInWithOAuth.mockClear());
  afterEach(()=>{process.env.AUTH_OAUTH_PROVIDERS=saved});
  it('refuses a provider that is not enabled',async()=>{process.env.AUTH_OAUTH_PROVIDERS='apple';const r=await POST(post({action:'oauth',provider:'google'}));expect(r.status).toBe(400);expect(signInWithOAuth).not.toHaveBeenCalled()});
  it('returns the provider URL without redirecting server-side',async()=>{process.env.AUTH_OAUTH_PROVIDERS='google';const r=await POST(post({action:'oauth',provider:'google'}));expect(r.status).toBe(200);expect((await r.json()).url).toContain('provider=google');const [args]=signInWithOAuth.mock.calls[0] as [{options:{skipBrowserRedirect:boolean;redirectTo:string}}];expect(args.options.skipBrowserRedirect).toBe(true);expect(args.options.redirectTo).toMatch(/\/auth\/callback$/)});
});
