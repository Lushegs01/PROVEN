'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {Eye,EyeOff,LoaderCircle,LockKeyhole,Mail,UserRound,type LucideIcon} from 'lucide-react';
import {submit} from './forms';
import {CodeForm} from './mfa';

export type AuthMode='login'|'register'|'recover'|'password';
export type OAuthProvider='google'|'apple';

const buttonLabel:Record<AuthMode,string>={login:'Log in',register:'Sign up',recover:'Send recovery link',password:'Update password'};

function Input({label,name,type='text',icon:Icon,placeholder,autoComplete,minLength,maxLength,required=true,help,marked=false}:{label:string;name:string;type?:string;icon:LucideIcon;placeholder:string;autoComplete:string;minLength?:number;maxLength?:number;required?:boolean;help?:string;marked?:boolean}){
  const [visible,setVisible]=useState(false);
  const isPassword=type==='password';
  return <label className="auth-field">
    <span>{label}{marked&&<span className="required" aria-hidden="true">*</span>}</span>
    <span className="auth-input">
      <Icon size={17} aria-hidden="true"/>
      <input name={name} type={isPassword&&visible?'text':type} placeholder={placeholder} autoComplete={autoComplete} minLength={minLength} maxLength={maxLength} required={required}/>
      {isPassword&&<button type="button" className="auth-eye" onClick={()=>setVisible(v=>!v)} aria-label={visible?'Hide password':'Show password'} aria-pressed={visible}>{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button>}
    </span>
    {help&&<small>{help}</small>}
  </label>;
}

function GoogleMark(){return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>}
function AppleMark(){return <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.37 12.67c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.89-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.79 1.3 10.34.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84 1.57 0 2.01.84 3.38.81 1.4-.02 2.29-1.27 3.14-2.53.99-1.45 1.4-2.86 1.42-2.93-.03-.01-2.72-1.04-2.73-4.12zM13.79 5.03c.72-.87 1.2-2.07 1.07-3.27-1.03.04-2.28.69-3.02 1.55-.66.77-1.25 1.99-1.09 3.17 1.15.09 2.32-.58 3.04-1.45z"/></svg>}

export function AuthForm({mode,providers=[]}:{mode:AuthMode;providers?:OAuthProvider[]}){
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const [factor,setFactor]=useState('');
  const fresh=mode!=='login';
  async function oauth(provider:OAuthProvider){setError('');setBusy(true);try{const result=await submit('/api/auth',{action:'oauth',provider});if(!result.url)throw new Error('Sign-in with this provider is unavailable.');window.location.assign(result.url)}catch(e){setError(e instanceof Error?e.message:'Sign-in with this provider is unavailable.');setBusy(false)}}
  if(factor)return <div className="auth-form">
    <h2 style={{fontSize:20}}>Enter your authenticator code</h2>
    <p className="muted" style={{fontSize:13}}>Open your authenticator app and enter the 6-digit code for PROVEN. Administrator, verifier and issuer actions need it.</p>
    <CodeForm factorId={factor} label="Verify and continue" onVerified={()=>router.push('/workspace')}/>
    <button type="button" className="text-link" onClick={()=>router.push('/workspace')}>Skip for now</button>
  </div>;
  return <>
    <form className="auth-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');setSuccess('');const values:Record<string,unknown>={action:mode};new FormData(e.currentTarget).forEach((v,k)=>{if(k!=='terms')values[k]=v});try{const result=await submit('/api/auth',values);if(mode==='login'){if(result.mfa&&result.factor_id){setFactor(result.factor_id);return}router.push('/workspace');return}if(mode==='password'){router.push('/workspace/settings');return}setSuccess(result.message||'Saved.')}catch(err){setError(err instanceof Error?err.message:'Connection failed. Your form has been preserved.')}finally{setBusy(false)}}}>
      {mode==='register'&&<Input label="Full name" name="full_name" icon={UserRound} placeholder="Enter your full name" autoComplete="name" minLength={2} maxLength={120} marked/>}
      {mode!=='password'&&<Input label="Email address" name="email" type="email" icon={Mail} placeholder="Enter your email" autoComplete="email" marked={mode==='register'}/>}
      {mode!=='recover'&&<Input label={mode==='password'?'New password':'Password'} name="password" type="password" icon={LockKeyhole} placeholder={mode==='password'?'Enter a new password':'Enter your password'} autoComplete={fresh?'new-password':'current-password'} minLength={fresh?12:undefined} maxLength={fresh?128:undefined} help={fresh?'Use 12 to 128 characters.':undefined} marked={mode==='register'}/>}
      {mode==='login'&&<div className="auth-row"><span/><Link href="/recover">Forgot password?</Link></div>}
      {mode==='register'&&<label className="auth-check"><input type="checkbox" name="terms" required/><span>I agree with the <Link href="/privacy">privacy principles</Link></span></label>}
      {error&&<p role="alert" className="form-error">{error}</p>}
      {success&&<p role="status" className="form-success">{success}</p>}
      <button className="button" disabled={busy} aria-busy={busy||undefined}>{busy&&<LoaderCircle className="spin" size={17}/>}{busy?'Please wait…':buttonLabel[mode]}</button>
    </form>
    {(mode==='login'||mode==='register')&&providers.length>0&&<>
      <p className="auth-divider">Or continue with</p>
      <div className="auth-social">
        {providers.includes('google')&&<button type="button" disabled={busy} onClick={()=>oauth('google')}><GoogleMark/>Google</button>}
        {providers.includes('apple')&&<button type="button" disabled={busy} onClick={()=>oauth('apple')}><AppleMark/>Apple</button>}
      </div>
    </>}
    <p className="auth-switch">{mode==='login'?<>Don’t have an account? <Link href="/register">Sign up</Link></>:mode==='register'?<>Have an account? <Link href="/login">Log in</Link></>:<>Remembered it? <Link href="/login">Log in</Link></>}</p>
  </>;
}
