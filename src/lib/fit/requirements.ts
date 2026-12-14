import {z} from 'zod';
import type {Dimension,Priority} from './policy';

export const requirementCategories=['skills','experience','projects','education','assessments','domain','eligibility','informational'] as const;
export const requirementKinds=['skill','soft_skill','experience','project','education','certification','assessment','domain','work_authorisation','licence','location','clearance','availability','other'] as const;
export const educationLevels=['secondary','diploma','bachelor','master','doctorate'] as const;
export type RequirementCategory=Dimension|'eligibility'|'informational';
export type RequirementKind=typeof requirementKinds[number];
export type EducationLevel=typeof educationLevels[number];

/** A normalised, de-duplicated job requirement. This is what is scored and stored with a report. */
export type Requirement={
  id:string;
  description:string;
  source_quote:string;
  category:RequirementCategory;
  priority:Priority;
  kind:RequirementKind;
  /** 'all' = every term is needed ("React and TypeScript"); 'any' = alternatives ("React or Vue"). */
  mode:'all'|'any';
  terms:string[];
  min_years:number|null;
  education_level:EducationLevel|null;
};

export const requirementSchema=z.object({
  id:z.string().regex(/^r\d{1,3}$/),
  description:z.string().min(1).max(600),
  source_quote:z.string().max(600),
  category:z.enum(requirementCategories),
  priority:z.enum(['essential','preferred','nice_to_have','eligibility','informational']),
  kind:z.enum(requirementKinds),
  mode:z.enum(['all','any']),
  terms:z.array(z.string().min(1).max(80)).max(12),
  min_years:z.number().min(0).max(40).nullable(),
  education_level:z.enum(educationLevels).nullable(),
}).strict();
export const requirementSetSchema=z.array(requirementSchema).max(80);

export type JobIdentity={title:string;organisation:string;location:string;employment_type:string;experience_level:string;work_arrangement:string;date_posted:string;application_deadline:string;salary:string};
