import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {loadReport,staleness} from '@/lib/fit/report';
import {loadPassportRows,buildPassport} from '@/lib/fit/passport';
export const dynamic='force-dynamic';

/** GET /api/compatibility/:id: one of the signed-in person's own reports, including the extracted job. */
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){try{
  const {id}=await params;z.uuid().parse(id);
  const {db,user}=await authenticated();
  const report=await loadReport(db,user.id,id);
  if(!report)throw new Error('Report unavailable');
  const passport=buildPassport(await loadPassportRows(db,user.id));
  return NextResponse.json({data:{...report,outdated:staleness(report.analysis,passport.fingerprint)}},{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e)}}

/** DELETE /api/compatibility/:id: removes the report and its requirement rows. Owner only. */
export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){try{
  sameOrigin(request);
  const {id}=await params;z.uuid().parse(id);
  const {db,user}=await authenticated();
  const {data}=checked(await db.from('compatibility_analyses').delete().eq('id',id).eq('user_id',user.id).select('id'));
  if(!data?.length)throw new Error('Report unavailable');
  return NextResponse.json({ok:true});
}catch(e){return failure(e)}}
