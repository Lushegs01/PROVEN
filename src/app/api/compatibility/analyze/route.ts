import {NextResponse} from 'next/server';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {analyseInput,runAnalysis,claim,release,type PipelineEvent} from '@/lib/fit/pipeline';
import {aiConfigured} from '@/lib/fit/ai';
import {reportStoreConfigured} from '@/lib/fit/report';
import {normalizeJobUrl} from '@/lib/fit/url';

// Retrieval (≤10 s), model extraction (≤90 s) and scoring run inside this request, with progress streamed.
export const maxDuration=150;
export const dynamic='force-dynamic';

/**
 * POST /api/compatibility/analyze
 * Body: {url, description?, title?, organisation?, reanalyse_of?}. Scores and verification states are
 * never accepted from the client (the schema is strict). Responds with newline-delimited JSON events.
 */
export async function POST(request:Request){
  let key:string|null=null;
  try{
    sameOrigin(request);
    const length=Number(request.headers.get('content-length')||0);if(length>200_000)return NextResponse.json({error:'The request is too large.'},{status:413});
    const input=analyseInput.parse(await request.json());
    const {db,user}=await authenticated();
    if(!reportStoreConfigured())return NextResponse.json({error:'PROVEN Fit report storage is not configured on this deployment.'},{status:503});
    if(!input.reanalyse_of&&!aiConfigured())return NextResponse.json({error:'PROVEN Fit requirement analysis is not configured on this deployment. No analysis was run.'},{status:503});
    checked(await db.rpc('begin_compatibility_analysis'));
    let target=input.reanalyse_of??input.url!;try{if(!input.reanalyse_of)target=normalizeJobUrl(new URL(target))}catch{/* validated in the pipeline */}
    key=`${user.id}:${target}`;
    if(!claim(key))return NextResponse.json({error:'An analysis of this posting is already running.'},{status:409});
    const claimed=key;key=null;
    const encoder=new TextEncoder();
    const stream=new ReadableStream({
      async start(controller){
        const emit=(e:PipelineEvent)=>{try{controller.enqueue(encoder.encode(JSON.stringify(e)+'\n'))}catch{/* client went away */}};
        try{await runAnalysis(input,{db,userId:user.id},emit)}
        catch(e){
          const storage=e instanceof Error&&e.message==='REPORT_STORE_UNCONFIGURED';
          console.error(JSON.stringify({event:'fit_analysis_failed',error_type:e instanceof Error?e.name:'unknown',timestamp:new Date().toISOString()}));
          emit({type:'error',code:storage?'storage':'internal',message:'The analysis could not be completed. Nothing was saved; please try again.'});
        }finally{release(claimed);controller.close()}
      },
    });
    return new Response(stream,{headers:{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }catch(e){if(key)release(key);return failure(e)}
}
