import {Shell} from '@/components/shell';
import {workspace} from '@/lib/workspace';
import './workspace.css';
export const dynamic='force-dynamic';
export default async function Layout({children}:{children:React.ReactNode}){const w=await workspace();return <Shell name={w.demo?'Explore PROVEN':w.profile.full_name||'Your workspace'} demo={w.demo} roles={w.roles}>{children}</Shell>}
