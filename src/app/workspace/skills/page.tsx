import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty} from '@/components/ui';
import {ActionForm} from '@/components/forms';

type Skill={id:string;name:string;category:string};
// PostgREST returns a to-one embed as an object, but its generated types allow an array.
const nameOf=(v:unknown)=>{const o=Array.isArray(v)?v[0]:v;return o&&typeof o==='object'&&'name' in o?String(o.name):''};

export default async function Skills(){
  const w=await workspace();
  let all:Skill[]=[],owned:Skill[]=[];
  if(!w.demo){
    const [a,o]=await Promise.all([
      w.db!.from('skills').select('id,name,skill_categories(name)').order('name'),
      w.db!.from('profile_skills').select('skill_id,skills(name,skill_categories(name))').eq('user_id',w.user!.id),
    ]);
    if(a.error)console.error('[workspace] skills query failed',{code:a.error.code,message:a.error.message});
    if(o.error)console.error('[workspace] profile_skills query failed',{code:o.error.code,message:o.error.message});
    all=(a.data||[]).map(s=>({id:s.id,name:s.name,category:nameOf(s.skill_categories)}));
    owned=(o.data||[]).map(s=>{const sk=Array.isArray(s.skills)?s.skills[0]:s.skills;return {id:s.skill_id,name:nameOf(sk),category:nameOf(sk&&(sk as {skill_categories?:unknown}).skill_categories)}}).sort((x,y)=>x.name.localeCompare(y.name));
  }
  const ownedIds=new Set(owned.map(s=>s.id));
  const available=all.filter(s=>!ownedIds.has(s.id));
  const categories=[...new Set(available.map(s=>s.category||'Other'))].sort();
  return <>
    <SectionHeading eyebrow="CAPABILITY, WITH CONTEXT" title="Skills" description="Connect your abilities to the work that demonstrates them. Selecting a skill is a self-reported claim."/>
    <div className="page-columns">
      <div>{owned.length?owned.map(s=><article className="list-card" key={s.id}>
        <div className="list-card-top"><span>{s.category}</span></div>
        <h2>{s.name}</h2><span className="badge">Self-reported</span>
        <p style={{marginTop:12}}>Link this skill to a journey record to show supporting work. Assessment results are reported separately with the assessor and rubric.</p>
      </article>):<Empty title="What are you learning to do?" description="Add skills from the shared taxonomy, then connect them to real projects, experiences and assessments."/>}</div>
      <aside>{w.demo?null:available.length?<ActionForm action={{action:'skill'}} label="Add skill">
        <h2>Document an ability</h2>
        <label className="field">Skill<select name="skill_id" required defaultValue="">
          <option value="" disabled>Choose a skill</option>
          {categories.map(c=><optgroup key={c} label={c}>{available.filter(s=>(s.category||'Other')===c).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
        </select></label>
        <p className="muted" style={{fontSize:10}}>Technology, agriculture, engineering, business, finance, sciences, education, health, communication, arts and social sciences.</p>
      </ActionForm>:<section className="panel"><div className="panel-body">
        <h2 style={{fontSize:18,marginBottom:10}}>Document an ability</h2>
        <p className="muted" style={{fontSize:12}}>{all.length?'You’ve added every skill in the shared taxonomy.':'The skill list isn’t available right now. Please check back soon.'}</p>
      </div></section>}</aside>
    </div>
  </>}
