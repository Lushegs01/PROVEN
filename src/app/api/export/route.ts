import {NextResponse} from 'next/server';
import type {SupabaseClient} from '@supabase/supabase-js';
import {authenticated} from '@/lib/supabase/server';
import {failure,checked} from '@/lib/http';

type Row=Record<string,unknown>;

// Some of these tables' read policies also let verifiers, recruiters or issuers see rows, so every
// query below is filtered explicitly to the requesting person's own data instead of relying on RLS.
const ownedBy:Record<string,{column:string;select?:string}>={
  profiles:{column:'id'},
  privacy_preferences:{column:'user_id'},
  affiliations:{column:'user_id'},
  journey_records:{column:'user_id'},
  evidence:{column:'user_id'},
  profile_skills:{column:'user_id'},
  verification_requests:{column:'requester_id'},
  credentials:{column:'subject_id'},
  assessment_submissions:{column:'user_id'},
  applications:{column:'user_id'},
  saved_opportunities:{column:'user_id'},
  opportunity_alerts:{column:'user_id'},
  // The link token is never stored in readable form; its hash is omitted from the export.
  share_links:{column:'user_id',select:'id,record_ids,expires_at,revoked_at,created_at'},
  sharing_permissions:{column:'user_id'},
  notifications:{column:'user_id'},
  data_requests:{column:'user_id'},
  // PROVEN Fit reports. Their requirement rows are linked below.
  compatibility_analyses:{column:'user_id'},
};

// Rows linked to the person through one of their own records, requests, credentials, submissions or applications.
const linked:{table:string;column:string;parent:string}[]=[
  {table:'record_revisions',column:'record_id',parent:'journey_records'},
  {table:'record_skills',column:'record_id',parent:'journey_records'},
  {table:'verification_decisions',column:'request_id',parent:'verification_requests'},
  {table:'credential_status_history',column:'credential_id',parent:'credentials'},
  {table:'assessment_results',column:'submission_id',parent:'assessment_submissions'},
  {table:'application_history',column:'application_id',parent:'applications'},
  {table:'interviews',column:'application_id',parent:'applications'},
  {table:'compatibility_requirements',column:'analysis_id',parent:'compatibility_analyses'},
];

async function rowsFor(db:SupabaseClient,table:string,column:string,ids:string[]){
  const rows:Row[]=[];
  // Chunk the id list so the request URL stays well within proxy limits.
  for(let i=0;i<ids.length;i+=100){const {data}=checked(await db.from(table).select('*').in(column,ids.slice(i,i+100)));rows.push(...((data||[]) as Row[]))}
  return rows;
}

export async function GET(){try{
  const {db,user}=await authenticated();
  const result:Record<string,unknown>={exported_at:new Date().toISOString(),format:'PROVEN professional passport v2',account:{id:user.id,email:user.email,created_at:user.created_at}};
  await Promise.all(Object.entries(ownedBy).map(async([table,{column,select}])=>{result[table]=checked(await db.from(table).select(select||'*').eq(column,user.id)).data||[]}));
  await Promise.all(linked.map(async({table,column,parent})=>{const ids=(result[parent] as Row[]).map(r=>String(r.id));result[table]=await rowsFor(db,table,column,ids)}));
  return new NextResponse(JSON.stringify(result,null,2),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="proven-professional-passport.json"','Cache-Control':'no-store'}});
}catch(e){return failure(e)}}
