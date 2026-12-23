import type {SoftIconName} from './icons';
/** Workspace sidebar navigation. Shared by the real shell and the landing page's workspace preview so they never drift apart. */
export const workspaceLinks:readonly (readonly [string,string,SoftIconName])[]=[['Overview','/workspace','home'],['Professional profile','/workspace/profile','user'],['My journey','/workspace/journey','folder'],['Evidence library','/workspace/evidence','document'],['Verification','/workspace/verification','shield'],['Credentials','/workspace/credentials','award'],['Skills','/workspace/skills','shapes'],['Assessments','/workspace/assessments','clipboard'],['Opportunities','/workspace/opportunities','briefcase'],['PROVEN Fit','/workspace/fit','target'],['Applications','/workspace/applications','send']];
/** Workspace pages reached outside the main sidebar list, so the top-bar breadcrumb can still name them. */
export const otherWorkspacePages=[['Set up your Passport','/workspace/welcome'],['Settings & privacy','/workspace/settings'],['Notifications','/workspace/notifications'],['Shortlists','/workspace/shortlists'],['Interviews','/workspace/interviews'],['Candidate','/workspace/candidate'],['Employer & recruitment','/workspace/employer'],['Verification & issuance','/workspace/console'],['Assessment provider','/workspace/assessor'],['Platform administration','/workspace/admin']] as const;
/** Breadcrumb label for a workspace path. */
export function workspacePageTitle(pathname:string){if(pathname==='/workspace')return 'Overview';
// A record page is reached from your own journey or from a candidate's profile, so name it neutrally.
if(/^\/workspace\/journey\/[0-9a-f-]{36}$/.test(pathname))return 'Journey record';const match=[...workspaceLinks.slice(1),...otherWorkspacePages].find(([,href])=>pathname===href||pathname.startsWith(href+'/'));return match?match[0]:'Workspace'}
/** Bottom tab bar on phones: three most-used destinations, then More, which opens the full menu. */
export const tabbarLinks:readonly (readonly [string,string,SoftIconName])[]=[['Home','/workspace','home'],['Journey','/workspace/journey','folder'],['Verification','/workspace/verification','shield']];
/** Where the top bar's back button leads: the parent page, or the overview. */
export function workspaceParent(pathname:string){if(pathname==='/workspace')return null;if(pathname.startsWith('/workspace/employer/'))return '/workspace/employer';const parts=pathname.split('/').filter(Boolean);return parts.length>2?'/'+parts.slice(0,-1).join('/'):'/workspace'}
