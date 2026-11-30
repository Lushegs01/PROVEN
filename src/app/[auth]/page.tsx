import {notFound} from 'next/navigation';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import {Logo} from '@/components/ui';
import {AuthForm,type OAuthProvider} from '@/components/auth-form';
import {enabledOAuthProviders} from '@/lib/auth-providers';

const modes={'login':'login','register':'register','recover':'recover','reset-password':'password'} as const;
const titles={login:'Welcome back!',register:'Create your account',recover:'Forgot your password?',password:'Set a new password'};
const descriptions={login:'Sign in to your professional workspace.',register:'One identity. A lifetime of progress. Free for students.',recover:'Enter your email and we’ll send you a link to reset it.',password:'Choose a strong password with at least 12 characters.'};

export default async function AuthPage({params,searchParams}:{params:Promise<{auth:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const {auth}=await params;
  if(!Object.hasOwn(modes,auth))notFound();
  const mode=modes[auth as keyof typeof modes];
  const {error}=await searchParams;
  const callbackError=error==='confirmation'?'That confirmation or recovery link is invalid or has expired. Sign in, or request a new link.':error==='oauth'?'Sign-in with that provider didn’t complete. Please try again.':undefined;
  const providers:OAuthProvider[]=enabledOAuthProviders();
  return <main id="main" className="auth-page">
    <div className="auth-box">
      <div className="auth-top">
        <Link href={mode==='login'||mode==='register'?'/':'/login'} className="auth-back" aria-label={mode==='login'||mode==='register'?'Back to home':'Back to sign in'}><ArrowLeft size={18}/></Link>
        <Logo/>
        <span style={{width:40}} aria-hidden="true"/>
      </div>
      <div className="auth-heading"><h1>{titles[mode]}</h1><p>{descriptions[mode]}</p></div>
      {callbackError&&<div className="form-error" role="alert">{callbackError}</div>}
      <AuthForm mode={mode} providers={providers}/>
      {mode==='register'&&<p className="auth-note">Your profile is private by default. You choose what to share.</p>}
    </div>
  </main>;
}
