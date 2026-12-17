import {Shell} from '@/components/shell';
import {workspace} from '@/lib/workspace';
import './workspace.css';
export const dynamic='force-dynamic';
export default async function Layout({children}:{children:React.ReactNode}){const w=await workspace();const unread=w.demo?0:((await w.db!.from('notifications').select('id',{count:'exact',head:true}).eq('user_id',w.user!.id).is('read_at',null)).count??0);return <Shell unread={unread} userId={w.demo?null:w.user!.id} avatarPath={w.demo?null:(w.profile?.avatar_path as string|null)??null} name={w.demo?'Explore PROVEN':w.profile.full_name||'Your workspace'} demo={w.demo} roles={w.roles}>{children}</Shell>}
