import {NextResponse} from 'next/server';
import {z} from 'zod';
import {secureUrl} from '@/lib/domain';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {evidenceCategory,evidenceDescription} from '@/lib/evidence/server';

const link=z.object({record_id:z.uuid(),label:z.string().trim().min(3).max(180),external_url:secureUrl.pipe(z.string().max(2000)),description:evidenceDescription,category:evidenceCategory}).strict();
/** Attaches an external HTTPS reference. A link supports a claim; it never verifies it. */
export async function POST(request:Request){try{
  sameOrigin(request);const input=link.parse(await request.json());const {db}=await authenticated();
  const {data}=checked(await db.rpc('add_evidence_link',{rid:input.record_id,link_label:input.label,link_url:input.external_url,about:input.description,evidence_category:input.category??null}));
  return NextResponse.json({id:data},{status:201});
}catch(e){return failure(e)}}
