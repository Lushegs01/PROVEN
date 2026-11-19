// Explicitly disposable DEVELOPMENT Supabase project only. Never creates fake partners.
import {createClient} from '@supabase/supabase-js';
if(process.env.ALLOW_DEMO_SEED!=='development-only')throw new Error('Set ALLOW_DEMO_SEED=development-only against an isolated development project');
if(!process.env.DEMO_PASSWORD||process.env.DEMO_PASSWORD.length<16)throw new Error('Provide a unique DEMO_PASSWORD of at least 16 characters');
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
for(const [email,name] of [['student@proven.example','DEMO Student'],['verifier@proven.example','DEMO Verifier'],['recruiter@proven.example','DEMO Recruiter'],['assessor@proven.example','DEMO Assessor']]){const {error}=await db.auth.admin.createUser({email,password:process.env.DEMO_PASSWORD,email_confirm:true,user_metadata:{full_name:name}});if(error)throw error;console.log(`Created development account: ${email}`)}
console.log('No memberships or verified organisations created. Grant test authority explicitly in your isolated project.');
