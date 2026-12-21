import {createClient} from '@supabase/supabase-js';
import {createHash} from 'node:crypto';
import {signatureMatches} from '../src/lib/evidence/signature.js';
const required=['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
for(const name of required)if(!process.env[name])throw new Error(`${name} is required`);
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
function check(result){if(result.error)throw result.error;return result.data}
// A failure that retrying cannot fix (e.g. a file that fails its integrity check). The job fails at once.
class PermanentJobError extends Error{}
// Reconcile storage and database first: finish uploads whose bytes arrived but whose finalisation was lost,
// expire uploads that never arrived, and flag stored files that have gone missing.
try{const swept=check(await db.rpc('sweep_evidence_uploads'));if(swept.finished||swept.expired||swept.missing)console.log(JSON.stringify({event:'evidence_swept',...swept}))}catch(error){console.error(JSON.stringify({event:'evidence_sweep_failed',error:error instanceof Error?error.message.slice(0,200):'unknown'}))}
try{const reminded=check(await db.rpc('send_deadline_reminders'));if(reminded)console.log(JSON.stringify({event:'deadline_reminders_sent',count:reminded}))}catch(error){console.error(JSON.stringify({event:'deadline_reminders_failed',error:error instanceof Error?error.message.slice(0,200):String(error).slice(0,200)}))}
const jobs=check(await db.rpc('claim_jobs',{batch_size:10}));
for(const job of jobs){try{if(job.kind==='scan'){
const evidence=check(await db.from('evidence').select('*').eq('id',job.payload.evidence_id).single());
// Nothing to scan: already decided, withdrawn and deleted, or never finished uploading.
if(['clean','quarantined','rejected'].includes(evidence.scan_status)||evidence.purged_at||evidence.upload_status!=='uploaded'){check(await db.from('background_jobs').update({status:'done'}).eq('id',job.id));continue}
if(!process.env.MALWARE_SCAN_URL||!process.env.MALWARE_SCAN_API_KEY)throw new Error('Malware scanner is unconfigured');
const file=check(await db.storage.from('evidence').download(evidence.storage_path));const bytes=Buffer.from(await file.arrayBuffer());const hash=createHash('sha256').update(bytes).digest('hex');
// The stored bytes must be exactly what the owner hashed in the browser, and must be the declared format.
if(bytes.length!==evidence.size_bytes||hash!==evidence.sha256){check(await db.rpc('record_evidence_scan',{eid:evidence.id,verdict:'rejected',detail:'integrity_mismatch'}));throw new PermanentJobError('File integrity mismatch')}
if(!signatureMatches(evidence.mime_type,new Uint8Array(bytes.buffer,bytes.byteOffset,Math.min(bytes.length,1024)))){check(await db.rpc('record_evidence_scan',{eid:evidence.id,verdict:'rejected',detail:'content_mismatch'}));throw new PermanentJobError('File signature mismatch')}
const response=await fetch(process.env.MALWARE_SCAN_URL,{method:'POST',headers:{Authorization:`Bearer ${process.env.MALWARE_SCAN_API_KEY}`,'Content-Type':'application/octet-stream','Idempotency-Key':job.id},body:bytes,signal:AbortSignal.timeout(120000)});if(!response.ok)throw new Error(`Scanner returned ${response.status}`);const outcome=await response.json();if(!['clean','infected'].includes(outcome.verdict))throw new Error('Scanner returned an unsupported verdict');
check(await db.rpc('record_evidence_scan',{eid:evidence.id,verdict:outcome.verdict==='clean'?'clean':'quarantined',detail:outcome.verdict==='clean'?null:'infected'}));
}else if(job.kind==='purge_evidence'){
// Deletes the stored bytes of withdrawn-before-review, expired, rejected or quarantined evidence. The row stays.
const evidence=check(await db.from('evidence').select('id,storage_path,purged_at').eq('id',job.payload.evidence_id).single());
if(!evidence.purged_at&&evidence.storage_path){const removed=await db.storage.from('evidence').remove([evidence.storage_path]);if(removed.error)throw removed.error}
check(await db.rpc('mark_evidence_purged',{eid:evidence.id}));
}else if(job.kind==='email'){
if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error('Email provider is unconfigured');
const prefs=check(await db.from('privacy_preferences').select('email_notifications').eq('user_id',job.payload.user_id).single());if(!prefs.email_notifications){check(await db.from('background_jobs').update({status:'done'}).eq('id',job.id));continue}
const account=check(await db.auth.admin.getUserById(job.payload.user_id));if(!account.user?.email)throw new Error('Recipient address unavailable');
const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':job.id},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[account.user.email],subject:job.payload.title,text:job.payload.message}),signal:AbortSignal.timeout(30000)});if(!response.ok)throw new Error(`Email provider returned ${response.status}`);const delivery=await response.json();if(!delivery.id)throw new Error('Provider did not confirm acceptance');
}else throw new PermanentJobError('Unknown job kind');
check(await db.from('background_jobs').update({status:'done',last_error:null}).eq('id',job.id));console.log(JSON.stringify({event:'job_completed',id:job.id,kind:job.kind}));
}catch(error){const terminal=error instanceof PermanentJobError||job.attempts>=5;console.error(JSON.stringify({event:'job_failed',id:job.id,terminal}));
if(terminal&&job.kind==='scan'&&!(error instanceof PermanentJobError)){try{check(await db.rpc('record_evidence_scan',{eid:job.payload.evidence_id,verdict:'scan_failed',detail:'scanner_unavailable'}))}catch{console.error(JSON.stringify({event:'scan_failure_record_failed',id:job.id}))}}
// Recording the failure must not stop the rest of the batch. A job left "running" is reclaimed by claim_jobs after 10 minutes.
try{check(await db.from('background_jobs').update({status:terminal?'failed':'pending',available_at:new Date(Date.now()+Math.min(3600000,30000*2**job.attempts)).toISOString(),last_error:error instanceof Error?error.message.slice(0,200):'Processing failed'}).eq('id',job.id))}catch{console.error(JSON.stringify({event:'job_status_update_failed',id:job.id}))}}}
