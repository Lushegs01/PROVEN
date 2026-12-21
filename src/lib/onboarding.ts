/** The four first-time setup steps and whether each is done. */
export type SetupStep={key:'about'|'education'|'record'|'privacy';done:boolean};
export function setupSteps({profile,education,records}:{profile:Record<string,unknown>;education:number;records:number}):SetupStep[]{
  const name=String(profile.full_name??'').trim();
  return [
    {key:'about',done:name.length>=2&&Boolean(String(profile.headline??'').trim()||String(profile.location??'').trim())},
    {key:'education',done:education>0},
    {key:'record',done:records>0},
    {key:'privacy',done:Boolean(profile.onboarded_at)},
  ];
}
