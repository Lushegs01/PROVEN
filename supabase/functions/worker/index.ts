// PROVEN background worker as a Supabase Edge Function. pg_cron calls it every minute through
// public.invoke_worker() (migration 0019), authenticating with the shared WORKER_SECRET.
// It runs the same code as `npm run worker` (scripts/worker-core.mjs).
import {createClient} from 'npm:@supabase/supabase-js@2';
import {runWorker} from '../../../scripts/worker-core.mjs';

async function digest(value: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

// Compares fixed-length digests so the time taken does not reveal how much of the secret matched.
async function matches(given: string, expected: string) {
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', {status: 405});
  const secret = Deno.env.get('WORKER_SECRET');
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!secret || !token || !(await matches(token, secret))) return new Response('Unauthorized', {status: 401});
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false, autoRefreshToken: false}});
  try {
    // Five jobs per run keeps a run well inside the Edge Function time limit even when scans are slow.
    return Response.json(await runWorker({db, env: Deno.env.toObject(), batchSize: 5}));
  } catch (error) {
    console.error(JSON.stringify({event: 'worker_run_failed', error: error instanceof Error ? error.message.slice(0, 200) : 'unknown'}));
    return Response.json({error: 'Worker run failed'}, {status: 500});
  }
});
