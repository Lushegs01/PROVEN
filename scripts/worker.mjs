// Runs the background worker once from Node (`npm run worker`). Schedule it every minute, or use the
// Supabase Edge Function in supabase/functions/worker, which runs the same code on a pg_cron schedule.
import {createClient} from '@supabase/supabase-js';
import {runWorker} from './worker-core.mjs';

for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) if (!process.env[name]) throw new Error(`${name} is required`);
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {auth: {persistSession: false, autoRefreshToken: false}});
await runWorker({db, env: process.env});
