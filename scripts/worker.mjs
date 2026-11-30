import {createClient} from '@supabase/supabase-js';
import {createHash} from 'node:crypto';
const required=['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
for(const name of required)if(!process.env[name])throw new Error(`${name} is required`);
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
function check(result){if(result.error)throw result.error;return result.data}
// A failure that retrying cannot fix (e.g. a file that fails its integrity check). The job fails at once.
class PermanentJobError extends Error{}
const jobs=check(await db.rpc('claim_jobs',{batch_size:10}));
for(const job of jobs){try{if(job.kind==='scan'){
if(!process.env.MALWARE_SCAN_URL||!process.env.MALWARE_SCAN_API_KEY)throw new Error('Malware scanner is unconfigured');
const evidence=check(await db.from('evidence').select('*').eq('id',job.payload.evidence_id).single());
if(evidence.scan_status==='clean'){check(await db.from('background_jobs').update({status:'done'}).eq('id',job.id));continue}
const file=check(await db.storage.from('evidence').download(evidence.storage_path));const bytes=Buffer.from(await file.arrayBuffer());const hash=createHash('sha256').update(bytes).digest('hex');
const signatureOkay=(evidence.mime_type==='application/pdf'&&bytes.subarray(0,5).toString()==='%PDF-')||(evidence.mime_type==='image/png'&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||(evidence.mime_type==='image/jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||(evidence.mime_type==='image/webp'&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP');
if(!signatureOkay||hash!==evidence.sha256||bytes.length!==evidence.size_bytes){check(await db.from('evidence').update({scan_status:'quarantined'}).eq('id',evidence.id));throw new PermanentJobError('File integrity or MIME signature mismatch')}
const response=await fetch(process.env.MALWARE_SCAN_URL,{method:'POST',headers:{Authorization:`Bearer ${process.env.MALWARE_SCAN_API_KEY}`,'Content-Type':'application/octet-stream','Idempotency-Key':job.id},body:bytes,signal:AbortSignal.timeout(60000)});if(!response.ok)throw new Error(`Scanner returned ${response.status}`);const outcome=await response.json();if(!['clean','infected'].includes(outcome.verdict))throw new Error('Scanner returned an unsupported verdict');check(await db.from('evidence').update({scan_status:outcome.verdict==='clean'?'clean':'quarantined'}).eq('id',evidence.id));
}else if(job.kind==='email'){
if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error('Email provider is unconfigured');
const prefs=check(await db.from('privacy_preferences').select('email_notifications').eq('user_id',job.payload.user_id).single());if(!prefs.email_notifications){check(await db.from('background_jobs').update({status:'done'}).eq('id',job.id));continue}
const account=check(await db.auth.admin.getUserById(job.payload.user_id));if(!account.user?.email)throw new Error('Recipient address unavailable');
const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':job.id},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[account.user.email],subject:job.payload.title,text:job.payload.message}),signal:AbortSignal.timeout(30000)});if(!response.ok)throw new Error(`Email provider returned ${response.status}`);const delivery=await response.json();if(!delivery.id)throw new Error('Provider did not confirm acceptance');
}else throw new PermanentJobError('Unknown job kind');
check(await db.from('background_jobs').update({status:'done',last_error:null}).eq('id',job.id));console.log(JSON.stringify({event:'job_completed',id:job.id,kind:job.kind}));
}catch(error){const terminal=error instanceof PermanentJobError||job.attempts>=5;console.error(JSON.stringify({event:'job_failed',id:job.id,terminal}));
// Recording the failure must not stop the rest of the batch. A job left "running" is reclaimed by claim_jobs after 10 minutes.
try{check(await db.from('background_jobs').update({status:terminal?'failed':'pending',available_at:new Date(Date.now()+Math.min(3600000,30000*2**job.attempts)).toISOString(),last_error:error instanceof Error?error.message.slice(0,200):'Processing failed'}).eq('id',job.id))}catch{console.error(JSON.stringify({event:'job_status_update_failed',id:job.id}))}}}
