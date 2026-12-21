import {describe,it,expect} from 'vitest';
import {workspacePageTitle,workspaceParent} from '../../src/components/workspace-nav';
describe('workspace breadcrumb title',()=>{
  it('names sidebar pages and their sub-pages',()=>{expect(workspacePageTitle('/workspace')).toBe('Overview');expect(workspacePageTitle('/workspace/journey/new')).toBe('My journey')});
  it('names pages that are not in the main sidebar list',()=>{expect(workspacePageTitle('/workspace/settings')).toBe('Settings & privacy');expect(workspacePageTitle('/workspace/notifications')).toBe('Notifications');expect(workspacePageTitle('/workspace/console')).toBe('Verification & issuance');expect(workspacePageTitle('/workspace/candidate/abc')).toBe('Candidate')});
  it('names a record page neutrally, since recruiters open candidates\' records too',()=>expect(workspacePageTitle('/workspace/journey/6c691cf1-4337-407a-a3f9-428a9daf3cc3')).toBe('Journey record'));
  it('names PROVEN Fit and its reports',()=>{expect(workspacePageTitle('/workspace/fit')).toBe('PROVEN Fit');expect(workspacePageTitle('/workspace/fit/abc')).toBe('PROVEN Fit')});
  it('sends employer sub-pages back to the employer workspace',()=>{expect(workspaceParent('/workspace/employer/opportunities/abc')).toBe('/workspace/employer');expect(workspaceParent('/workspace/employer/applications/abc')).toBe('/workspace/employer');expect(workspaceParent('/workspace/opportunities/abc')).toBe('/workspace/opportunities')});
  it('does not match a page whose name only starts the same way',()=>expect(workspacePageTitle('/workspace/skillset')).toBe('Workspace'));
});
