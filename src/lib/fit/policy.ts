/**
 * PROVEN Fit scoring policy. Versioned: every saved report records the version it was scored with,
 * and a report scored under an older version is flagged as outdated rather than silently rescored.
 * Change weights by adding a new policy version, never by editing a published one.
 */
export const dimensions=['skills','experience','projects','education','assessments','domain'] as const;
export type Dimension=typeof dimensions[number];
export const priorities=['essential','preferred','nice_to_have','eligibility','informational'] as const;
export type Priority=typeof priorities[number];
export type ScoredPriority='essential'|'preferred'|'nice_to_have';

export type ScoringPolicy={
  version:string;
  weights:Record<Dimension,number>;
  multipliers:Record<ScoredPriority,number>;
  fulfilment:{full:1;partial:.5;none:0};
  /** Fewer assessable requirements than this and no score is produced. */
  minimumAssessableRequirements:number;
  /** An assessment result at or above this score fully supports a skill; between partial and pass is partial. */
  assessmentPass:number;
  assessmentPartial:number;
  /** Documented experience at or above this fraction of the required years is partial support. */
  partialExperienceFraction:number;
  bands:{min:number;label:string;summary:string}[];
};

export const policyV1:ScoringPolicy={
  version:'fit-2026.12-v1',
  weights:{skills:35,experience:20,projects:15,education:10,assessments:15,domain:5},
  multipliers:{essential:1.5,preferred:1,nice_to_have:.5},
  fulfilment:{full:1,partial:.5,none:0},
  minimumAssessableRequirements:3,
  assessmentPass:60,
  assessmentPartial:40,
  partialExperienceFraction:.5,
  bands:[
    {min:90,label:'Excellent documented alignment',summary:'Your Professional Passport demonstrates excellent alignment with this opportunity.'},
    {min:75,label:'Strong documented alignment',summary:'Your Professional Passport demonstrates strong alignment with this opportunity.'},
    {min:60,label:'Moderate documented alignment',summary:'Your Professional Passport demonstrates moderate alignment with this opportunity.'},
    {min:40,label:'Limited documented alignment',summary:'Your Professional Passport currently documents limited alignment with this opportunity.'},
    {min:0,label:'Low documented alignment',summary:'Your Professional Passport currently documents low alignment with this opportunity.'},
  ],
};

export const currentPolicy=policyV1;
export const dimensionLabels:Record<Dimension,string>={skills:'Technical and professional skills',experience:'Relevant professional experience',projects:'Projects, achievements and contributions',education:'Education and certifications',assessments:'Assessments and demonstrated competencies',domain:'Industry and domain relevance'};
export function band(score:number,policy:ScoringPolicy=currentPolicy){return policy.bands.find(b=>score>=b.min)??policy.bands[policy.bands.length-1]}
