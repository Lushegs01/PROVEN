import type {SupabaseClient} from '@supabase/supabase-js';
import {EVIDENCE_COLUMNS,defaultLimits,type EvidenceLimits,type EvidenceRow} from './formats';

export type EvidenceReview={id:string;evidence_id:string;outcome:string;note:string;created_at:string};

/** The limits the database enforces, so the interface states and pre-checks the same numbers. */
export async function loadEvidenceLimits(db:SupabaseClient):Promise<EvidenceLimits>{
  const [formats,settings]=await Promise.all([db.from('evidence_formats').select('mime_type,max_bytes,enabled'),db.from('evidence_settings').select('max_items_per_record').maybeSingle()]);
  if(formats.error||!formats.data?.length)return defaultLimits;
  return {formats:formats.data as EvidenceLimits['formats'],maxItems:Number(settings.data?.max_items_per_record)||defaultLimits.maxItems};
}

/** A claim's evidence as the caller may see it (row-level security decides), with reviewer feedback grouped by item. */
export async function loadRecordEvidence(db:SupabaseClient,recordId:string){
  const {data,error}=await db.from('evidence').select(EVIDENCE_COLUMNS).eq('record_id',recordId).order('created_at').limit(200);
  if(error)throw error;
  const rows=(data??[]) as unknown as EvidenceRow[];
  const reviews:Record<string,EvidenceReview[]>={};
  if(rows.length){
    const {data:list}=await db.from('evidence_reviews').select('id,evidence_id,outcome,note,created_at').in('evidence_id',rows.map(r=>r.id)).order('created_at',{ascending:false});
    for(const r of (list??[]) as EvidenceReview[])(reviews[r.evidence_id]??=[]).push(r);
  }
  return {rows,reviews};
}
