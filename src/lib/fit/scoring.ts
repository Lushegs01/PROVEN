import {currentPolicy,dimensions,band,type Dimension,type ScoringPolicy,type ScoredPriority} from './policy';
import type {RequirementResult} from './matcher';

/**
 * CompatibilityScoringEngine. Pure and deterministic; the language model never sees or sets a score.
 *
 *   effective weight(r) = categoryShare(c) × multiplier(r) / Σ multiplier(requirements in c)
 *   categoryShare(c)    = policy weight(c) / Σ policy weight(categories that have assessable requirements)
 *   score               = round(100 × Σ weight × fulfilment / Σ weight)
 *
 * Categories with no assessable requirement drop out and their weight is redistributed, so nobody is
 * penalised for a dimension the posting does not ask about. Unassessable, eligibility and informational
 * requirements are excluded from both sums. Verified Evidence Coverage is reported separately:
 *   coverage = Σ weight × fulfilment × verified / Σ weight × fulfilment
 */
export type CategoryBreakdown={dimension:Dimension;share:number;points:number;maxPoints:number;requirements:number};
export type ScoreResult=
  {status:'completed';score:number;coverage:number|null;band:{label:string;summary:string};weights:Map<RequirementResult,number>;breakdown:CategoryBreakdown[];assessable:number}|
  {status:'insufficient_job_data';weights:Map<RequirementResult,number>;assessable:number;reason:string};

const scored=(r:RequirementResult)=>r.fulfilment!==null&&['essential','preferred','nice_to_have'].includes(r.requirement.priority)&&(dimensions as readonly string[]).includes(r.requirement.category);

export function scoreResults(results:RequirementResult[],policy:ScoringPolicy=currentPolicy):ScoreResult{
  const weights=new Map<RequirementResult,number>();
  const assessable=results.filter(scored);
  for(const r of results)weights.set(r,0);
  if(assessable.length<policy.minimumAssessableRequirements)return {status:'insufficient_job_data',weights,assessable:assessable.length,reason:assessable.length?`Only ${assessable.length} requirement${assessable.length===1?'':'s'} in this posting could be checked against Passport records. At least ${policy.minimumAssessableRequirements} are needed for a meaningful score.`:'No requirements in this posting could be checked against Passport records.'};
  const present=dimensions.filter(d=>assessable.some(r=>r.requirement.category===d));
  const total=present.reduce((s,d)=>s+policy.weights[d],0);
  const breakdown:CategoryBreakdown[]=[];
  let achieved=0,matched=0,verified=0;
  for(const d of present){
    const share=policy.weights[d]/total;
    const inCat=assessable.filter(r=>r.requirement.category===d);
    const sumM=inCat.reduce((s,r)=>s+policy.multipliers[r.requirement.priority as ScoredPriority],0);
    let points=0;
    for(const r of inCat){
      const w=share*policy.multipliers[r.requirement.priority as ScoredPriority]/sumM;
      weights.set(r,w);
      const f=r.fulfilment!;points+=w*f;achieved+=w*f;matched+=w*f;if(r.verified)verified+=w*f;
    }
    breakdown.push({dimension:d,share,points:Math.round(points*1000)/10,maxPoints:Math.round(share*1000)/10,requirements:inCat.length});
  }
  // Σ weight is 1 by construction; divide anyway so the formula reads as specified and survives rounding.
  const sumW=[...weights.values()].reduce((s,w)=>s+w,0);
  const score=Math.max(0,Math.min(100,Math.round(100*achieved/sumW)));
  const coverage=matched>0?Math.round(100*verified/matched):null;
  const b=band(score,policy);
  return {status:'completed',score,coverage,band:{label:b.label,summary:b.summary},weights,breakdown,assessable:assessable.length};
}
