import {NextResponse} from 'next/server';
import {authenticated} from '@/lib/supabase/server';
import {failure} from '@/lib/http';
import {loadHistory,staleness} from '@/lib/fit/report';
import {loadPassportRows,buildPassport} from '@/lib/fit/passport';
export const dynamic='force-dynamic';

/** GET /api/compatibility/history: the signed-in person's own reports, newest first, with staleness. */
export async function GET(){try{
  const {db,user}=await authenticated();
  const [rows,passport]=await Promise.all([loadHistory(db,user.id),loadPassportRows(db,user.id).then(r=>buildPassport(r))]);
  return NextResponse.json({data:rows.map(r=>({...r,outdated:staleness(r,passport.fingerprint)}))},{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e)}}
