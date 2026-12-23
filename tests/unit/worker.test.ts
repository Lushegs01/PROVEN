import {describe, expect, it} from 'vitest';
import {configuredKinds, retryDelayMs, runWorker} from '../../scripts/worker-core.mjs';

type Job = {id: string; kind: string; attempts: number; payload: Record<string, unknown>};
const PDF = new TextEncoder().encode('%PDF-1.7 test document');
async function sha256(bytes: Uint8Array) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource)), (b) => b.toString(16).padStart(2, '0')).join('');
}

// A minimal stand-in for the supabase-js client: records every call the worker makes.
function fakeDb({jobs = [] as Job[], evidence = {} as Record<string, unknown>, file = PDF, emailOptIn = true} = {}) {
  const calls: {rpc: [string, unknown][]; updates: [Record<string, unknown>, string][]; removed: string[][]} = {rpc: [], updates: [], removed: []};
  const db = {
    rpc: async (name: string, args?: unknown) => {
      calls.rpc.push([name, args]);
      if (name === 'claim_jobs') return {data: jobs, error: null};
      if (name === 'sweep_evidence_uploads') return {data: {finished: 0, expired: 0, missing: 0}, error: null};
      if (name === 'send_deadline_reminders') return {data: 0, error: null};
      return {data: null, error: null};
    },
    from: (table: string) => ({
      select: () => ({eq: () => ({single: async () => ({data: table === 'privacy_preferences' ? {email_notifications: emailOptIn} : evidence, error: null})})}),
      update: (values: Record<string, unknown>) => ({eq: async (_: string, id: string) => (calls.updates.push([values, id]), {data: null, error: null})}),
    }),
    storage: {from: () => ({download: async () => ({data: new Blob([file as BlobPart]), error: null}), remove: async (paths: string[]) => (calls.removed.push(paths), {data: null, error: null})})},
    auth: {admin: {getUserById: async () => ({data: {user: {email: 'person@test.example'}}, error: null})}},
  };
  return {db, calls};
}
const quiet = {log: () => {}, error: () => {}};
const scanner = {MALWARE_SCAN_URL: 'https://scanner.test/scan', MALWARE_SCAN_API_KEY: 'k'};

describe('background worker', () => {
  it('claims only the kinds its configuration can finish', async () => {
    expect(configuredKinds({})).toEqual(['purge_evidence', 'scan']);
    expect(configuredKinds({...scanner, RESEND_API_KEY: 'r', EMAIL_FROM: 'PROVEN <a@b.c>'})).toEqual(['purge_evidence', 'scan', 'email']);
    const {db, calls} = fakeDb();
    await runWorker({db, env: {}, batchSize: 5, log: quiet});
    expect(calls.rpc.map(([name]) => name)).toEqual(['sweep_evidence_uploads', 'send_deadline_reminders', 'claim_jobs']);
    expect(calls.rpc[2][1]).toEqual({batch_size: 5, kinds: ['purge_evidence', 'scan']});
  });

  it('records a clean verdict when the stored file matches and the scanner passes it', async () => {
    const evidence = {id: 'e1', scan_status: 'unscanned', upload_status: 'uploaded', storage_path: 'u/f.pdf', size_bytes: PDF.length, sha256: await sha256(PDF), mime_type: 'application/pdf'};
    const {db, calls} = fakeDb({jobs: [{id: 'j1', kind: 'scan', attempts: 1, payload: {evidence_id: 'e1'}}], evidence});
    const sent: RequestInit[] = [];
    const summary = await runWorker({db, env: scanner, log: quiet, fetch: async (_: string, init: RequestInit) => (sent.push(init), Response.json({verdict: 'clean'}))});
    expect(sent[0].headers).toMatchObject({'Idempotency-Key': 'j1'});
    expect(calls.rpc).toContainEqual(['record_evidence_scan', {eid: 'e1', verdict: 'clean', detail: null}]);
    expect(calls.updates.at(-1)).toEqual([{status: 'done', last_error: null}, 'j1']);
    expect(summary).toMatchObject({completed: 1, failed: 0});
  });

  it('releases a file after the built-in checks when no scanner is configured', async () => {
    const evidence = {id: 'e1', scan_status: 'unscanned', upload_status: 'uploaded', storage_path: 'u/f.pdf', size_bytes: PDF.length, sha256: await sha256(PDF), mime_type: 'application/pdf'};
    const {db, calls} = fakeDb({jobs: [{id: 'j1', kind: 'scan', attempts: 1, payload: {evidence_id: 'e1'}}], evidence});
    const summary = await runWorker({db, env: {}, log: quiet, fetch: async () => { throw new Error('no scanner to call'); }});
    expect(calls.rpc).toContainEqual(['record_evidence_scan', {eid: 'e1', verdict: 'clean', detail: 'basic_checks'}]);
    expect(summary).toMatchObject({completed: 1, failed: 0});
  });

  it('still rejects a mismatched file when no scanner is configured', async () => {
    const evidence = {id: 'e1', scan_status: 'unscanned', upload_status: 'uploaded', storage_path: 'u/f.png', size_bytes: PDF.length, sha256: await sha256(PDF), mime_type: 'image/png'};
    const {db, calls} = fakeDb({jobs: [{id: 'j1', kind: 'scan', attempts: 1, payload: {evidence_id: 'e1'}}], evidence});
    await runWorker({db, env: {}, log: quiet});
    expect(calls.rpc).toContainEqual(['record_evidence_scan', {eid: 'e1', verdict: 'rejected', detail: 'content_mismatch'}]);
  });

  it('rejects a file whose bytes differ from what the owner uploaded, without calling the scanner', async () => {
    const evidence = {id: 'e1', scan_status: 'unscanned', upload_status: 'uploaded', storage_path: 'u/f.pdf', size_bytes: PDF.length, sha256: 'f'.repeat(64), mime_type: 'application/pdf'};
    const {db, calls} = fakeDb({jobs: [{id: 'j1', kind: 'scan', attempts: 1, payload: {evidence_id: 'e1'}}], evidence});
    const summary = await runWorker({db, env: scanner, log: quiet, fetch: async () => { throw new Error('scanner must not be called'); }});
    expect(calls.rpc).toContainEqual(['record_evidence_scan', {eid: 'e1', verdict: 'rejected', detail: 'integrity_mismatch'}]);
    expect(calls.updates.at(-1)?.[0]).toMatchObject({status: 'failed', last_error: 'File integrity mismatch'});
    expect(summary.failed).toBe(1);
  });

  it('records a database error’s message, not "[object Object]"', async () => {
    const evidence = {id: 'e1', scan_status: 'unscanned', upload_status: 'uploaded', storage_path: 'u/f.pdf', size_bytes: PDF.length, sha256: await sha256(PDF), mime_type: 'application/pdf'};
    const {db, calls} = fakeDb({jobs: [{id: 'j1', kind: 'scan', attempts: 1, payload: {evidence_id: 'e1'}}], evidence});
    const rpc = db.rpc;
    db.rpc = async (name: string, args?: unknown) => name === 'record_evidence_scan' ? (calls.rpc.push([name, args]), {data: null, error: {code: '23514', message: 'violates check constraint'}} as never) : rpc(name, args);
    expect(await runWorker({db, env: {}, log: quiet, fetch: async () => new Response('{}')})).toMatchObject({retrying: 1});
    expect(calls.updates.at(-1)?.[0]).toMatchObject({status: 'pending', last_error: '23514: violates check constraint'});
  });

  it('retries a failing scan with backoff, then marks the evidence scan_failed on the last attempt', async () => {
    const evidence = {id: 'e1', scan_status: 'unscanned', upload_status: 'uploaded', storage_path: 'u/f.pdf', size_bytes: PDF.length, sha256: await sha256(PDF), mime_type: 'application/pdf'};
    const down = async () => new Response('busy', {status: 503});
    const first = fakeDb({jobs: [{id: 'j1', kind: 'scan', attempts: 1, payload: {evidence_id: 'e1'}}], evidence});
    expect(await runWorker({db: first.db, env: scanner, log: quiet, fetch: down})).toMatchObject({retrying: 1, failed: 0});
    expect(first.calls.updates.at(-1)?.[0]).toMatchObject({status: 'pending', last_error: 'Scanner returned 503'});
    expect(retryDelayMs(1)).toBe(60000);
    expect(retryDelayMs(20)).toBe(3600000);
    const last = fakeDb({jobs: [{id: 'j1', kind: 'scan', attempts: 5, payload: {evidence_id: 'e1'}}], evidence});
    expect(await runWorker({db: last.db, env: scanner, log: quiet, fetch: down})).toMatchObject({retrying: 0, failed: 1});
    expect(last.calls.rpc).toContainEqual(['record_evidence_scan', {eid: 'e1', verdict: 'scan_failed', detail: 'scanner_unavailable'}]);
  });

  it('deletes the stored bytes of purged evidence and skips email for people who opted out', async () => {
    const purge = fakeDb({jobs: [{id: 'j1', kind: 'purge_evidence', attempts: 1, payload: {evidence_id: 'e1'}}], evidence: {id: 'e1', storage_path: 'u/f.pdf', purged_at: null}});
    await runWorker({db: purge.db, env: {}, log: quiet});
    expect(purge.calls.removed).toEqual([['u/f.pdf']]);
    expect(purge.calls.rpc).toContainEqual(['mark_evidence_purged', {eid: 'e1'}]);
    const mail = fakeDb({jobs: [{id: 'j2', kind: 'email', attempts: 1, payload: {user_id: 'u1', title: 'T', message: 'M'}}], emailOptIn: false});
    const summary = await runWorker({db: mail.db, env: {RESEND_API_KEY: 'r', EMAIL_FROM: 'a@b.c'}, log: quiet, fetch: async () => { throw new Error('must not send'); }});
    expect(summary.completed).toBe(1);
  });
});
