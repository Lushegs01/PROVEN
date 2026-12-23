// One run of the PROVEN background worker. Plain JavaScript with no Node-only APIs, so the Node script
// (scripts/worker.mjs) and the Supabase Edge Function (supabase/functions/worker) run the same code.
import {signatureMatches, SIGNATURE_BYTES} from '../src/lib/evidence/signature.js';
import {fetchJooble, SYNC_EVERY_MINUTES} from '../src/lib/external/jooble.js';

/** A failure that retrying cannot fix (e.g. a file that fails its integrity check). The job fails at once. */
export class PermanentJobError extends Error {}

/** Attempts before a job fails for good. claim_jobs counts the current attempt. */
export const MAX_ATTEMPTS = 5;

/** Whether an external malware scanner is configured. Without one, uploads get the built-in checks only. */
export const scannerConfigured = (env) => Boolean(env.MALWARE_SCAN_URL && env.MALWARE_SCAN_API_KEY);

/** scan_detail of a file released after the built-in checks alone (no external malware scan). */
export const BASIC_CHECKS = 'basic_checks';

/**
 * The job kinds this worker can finish with the configuration it has. Jobs of other kinds stay queued,
 * untouched, until their provider is configured: a missing email key must not use up attempts.
 * Scans always run: with no scanner configured, a file is released once its built-in checks pass.
 * @param {Record<string, string | undefined>} env
 */
export function configuredKinds(env) {
  const kinds = ['purge_evidence', 'scan'];
  if (env.RESEND_API_KEY && env.EMAIL_FROM) kinds.push('email');
  return kinds;
}

/** Delay before retrying a job that has been tried `attempts` times: 1 min, 2, 4, 8 ... capped at one hour. */
export function retryDelayMs(attempts) {
  return Math.min(3600000, 30000 * 2 ** attempts);
}

function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

const message = (error) => (error instanceof Error ? error.message
  : typeof error?.message === 'string' ? [error.code, error.message].filter(Boolean).join(': ')
  : String(error ?? 'unknown')).slice(0, 200);

async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function scan(db, env, job, fetchImpl) {
  const evidence = check(await db.from('evidence').select('*').eq('id', job.payload.evidence_id).single());
  // Nothing to scan: already decided, withdrawn and deleted, or never finished uploading.
  if (['clean', 'quarantined', 'rejected'].includes(evidence.scan_status) || evidence.purged_at || evidence.upload_status !== 'uploaded') return 'skipped';
  const file = check(await db.storage.from('evidence').download(evidence.storage_path));
  const bytes = new Uint8Array(await file.arrayBuffer());
  // The stored bytes must be exactly what the owner hashed in the browser, and must be the declared format.
  if (bytes.length !== evidence.size_bytes || (await sha256Hex(bytes)) !== evidence.sha256) {
    check(await db.rpc('record_evidence_scan', {eid: evidence.id, verdict: 'rejected', detail: 'integrity_mismatch'}));
    throw new PermanentJobError('File integrity mismatch');
  }
  if (!signatureMatches(evidence.mime_type, bytes.subarray(0, SIGNATURE_BYTES))) {
    check(await db.rpc('record_evidence_scan', {eid: evidence.id, verdict: 'rejected', detail: 'content_mismatch'}));
    throw new PermanentJobError('File signature mismatch');
  }
  // No external scanner: the size, fingerprint and file-type checks above are the whole check.
  if (!scannerConfigured(env)) {
    check(await db.rpc('record_evidence_scan', {eid: evidence.id, verdict: 'clean', detail: BASIC_CHECKS}));
    return 'done';
  }
  const response = await fetchImpl(env.MALWARE_SCAN_URL, {
    method: 'POST',
    headers: {Authorization: `Bearer ${env.MALWARE_SCAN_API_KEY}`, 'Content-Type': 'application/octet-stream', 'Idempotency-Key': job.id},
    body: bytes,
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error(`Scanner returned ${response.status}`);
  const outcome = await response.json();
  if (!['clean', 'infected'].includes(outcome.verdict)) throw new Error('Scanner returned an unsupported verdict');
  const clean = outcome.verdict === 'clean';
  check(await db.rpc('record_evidence_scan', {eid: evidence.id, verdict: clean ? 'clean' : 'quarantined', detail: clean ? null : 'infected'}));
  return 'done';
}

// Deletes the stored bytes of withdrawn-before-review, expired, rejected or quarantined evidence. The row stays.
async function purge(db, job) {
  const evidence = check(await db.from('evidence').select('id,storage_path,purged_at').eq('id', job.payload.evidence_id).single());
  if (!evidence.purged_at && evidence.storage_path) {
    const removed = await db.storage.from('evidence').remove([evidence.storage_path]);
    if (removed.error) throw removed.error;
  }
  check(await db.rpc('mark_evidence_purged', {eid: evidence.id}));
  return 'done';
}

async function email(db, env, job, fetchImpl) {
  const prefs = check(await db.from('privacy_preferences').select('email_notifications').eq('user_id', job.payload.user_id).single());
  if (!prefs.email_notifications) return 'skipped';
  const account = check(await db.auth.admin.getUserById(job.payload.user_id));
  if (!account.user?.email) throw new Error('Recipient address unavailable');
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': job.id},
    body: JSON.stringify({from: env.EMAIL_FROM, to: [account.user.email], subject: job.payload.title, text: job.payload.message}),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
  const delivery = await response.json();
  if (!delivery.id) throw new Error('Provider did not confirm acceptance');
  return 'done';
}

/**
 * Refreshes opportunities from other sites when a sync is due. Jooble runs only when JOOBLE_API_KEY is set.
 * A failure is recorded and the existing listings are kept.
 * @param {{db: any, env: Record<string, string | undefined>, fetch?: (url: string, init: RequestInit) => Promise<Response>, log?: {log: (s: string) => void, error: (s: string) => void}}} options
 */
export async function syncExternalOpportunities({db, env, fetch: fetchImpl = fetch, log = console}) {
  if (!env.JOOBLE_API_KEY) return null;
  if (!check(await db.rpc('claim_external_sync', {src: 'jooble', every_minutes: SYNC_EVERY_MINUTES}))) return null;
  const result = await fetchJooble(env, fetchImpl);
  if (result.items.length) {
    const stored = check(await db.rpc('store_external_opportunities', {src: 'jooble', items: result.items, complete: result.complete}));
    log.log(JSON.stringify({event: 'external_synced', source: 'jooble', stored, complete: result.complete}));
  }
  if (result.error) {
    check(await db.rpc('record_external_sync_failure', {src: 'jooble', detail: result.error}));
    log.error(JSON.stringify({event: 'external_sync_failed', source: 'jooble', error: result.error}));
  } else if (!result.items.length) {
    // Every search succeeded but found nothing: record the successful refresh (and let stale listings expire).
    check(await db.rpc('store_external_opportunities', {src: 'jooble', items: [], complete: true}));
  }
  return {stored: result.items.length, error: result.error, host: result.host, searches: result.searches};
}

/**
 * Runs the worker once: reconciles uploads, sends deadline reminders, refreshes outside listings when due, then processes up to `batchSize` jobs.
 * @param {{db: any, env: Record<string, string | undefined>, batchSize?: number, fetch?: (url: string, init: RequestInit) => Promise<Response>, log?: {log: (s: string) => void, error: (s: string) => void}}} options
 * @returns {Promise<{kinds: string[], swept: unknown, reminded: number, external: unknown, completed: number, failed: number, retrying: number}>}
 */
export async function runWorker({db, env, batchSize = 10, fetch: fetchImpl = fetch, log = console}) {
  const summary = {kinds: configuredKinds(env), swept: null, reminded: 0, external: null, completed: 0, failed: 0, retrying: 0};
  // Reconcile storage and database first: finish uploads whose bytes arrived but whose finalisation was lost,
  // expire uploads that never arrived, and flag stored files that have gone missing.
  try {
    summary.swept = check(await db.rpc('sweep_evidence_uploads'));
    const s = summary.swept;
    if (s && (s.finished || s.expired || s.missing)) log.log(JSON.stringify({event: 'evidence_swept', ...s}));
  } catch (error) {
    log.error(JSON.stringify({event: 'evidence_sweep_failed', error: message(error)}));
  }
  try {
    summary.reminded = check(await db.rpc('send_deadline_reminders')) ?? 0;
    if (summary.reminded) log.log(JSON.stringify({event: 'deadline_reminders_sent', count: summary.reminded}));
  } catch (error) {
    log.error(JSON.stringify({event: 'deadline_reminders_failed', error: message(error)}));
  }
  try {
    summary.external = await syncExternalOpportunities({db, env, fetch: fetchImpl, log});
  } catch (error) {
    log.error(JSON.stringify({event: 'external_sync_failed', error: message(error)}));
  }
  const jobs = check(await db.rpc('claim_jobs', {batch_size: batchSize, kinds: summary.kinds}));
  for (const job of jobs) {
    try {
      let outcome;
      if (job.kind === 'scan') outcome = await scan(db, env, job, fetchImpl);
      else if (job.kind === 'purge_evidence') outcome = await purge(db, job);
      else if (job.kind === 'email') outcome = await email(db, env, job, fetchImpl);
      else throw new PermanentJobError('Unknown job kind');
      check(await db.from('background_jobs').update({status: 'done', last_error: null}).eq('id', job.id));
      summary.completed++;
      log.log(JSON.stringify({event: outcome === 'skipped' ? 'job_skipped' : 'job_completed', id: job.id, kind: job.kind}));
    } catch (error) {
      const terminal = error instanceof PermanentJobError || job.attempts >= MAX_ATTEMPTS;
      if (terminal) summary.failed++;
      else summary.retrying++;
      log.error(JSON.stringify({event: 'job_failed', id: job.id, kind: job.kind, terminal, error: message(error)}));
      if (terminal && job.kind === 'scan' && !(error instanceof PermanentJobError)) {
        try {
          check(await db.rpc('record_evidence_scan', {eid: job.payload.evidence_id, verdict: 'scan_failed', detail: 'scanner_unavailable'}));
        } catch {
          log.error(JSON.stringify({event: 'scan_failure_record_failed', id: job.id}));
        }
      }
      // Recording the failure must not stop the rest of the batch. A job left "running" is reclaimed by claim_jobs after 10 minutes.
      try {
        check(await db.from('background_jobs').update({
          status: terminal ? 'failed' : 'pending',
          available_at: new Date(Date.now() + retryDelayMs(job.attempts)).toISOString(),
          last_error: message(error) || 'Processing failed',
        }).eq('id', job.id));
      } catch {
        log.error(JSON.stringify({event: 'job_status_update_failed', id: job.id}));
      }
    }
  }
  return summary;
}
