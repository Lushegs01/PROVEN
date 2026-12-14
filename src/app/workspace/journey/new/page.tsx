import {SectionHeading} from '@/components/ui';
import {RecordForm} from '@/components/forms';
import {workspace} from '@/lib/workspace';
import {loadEvidenceLimits} from '@/lib/evidence/load';
import {defaultLimits} from '@/lib/evidence/formats';
export default async function NewRecord(){const w=await workspace();const limits=w.demo?defaultLimits:await loadEvidenceLimits(w.db!);return <><SectionHeading eyebrow="MAKE YOUR PROGRESS VISIBLE" title="Add to your journey" description="Record what happened, your contribution and the abilities you demonstrated, then attach the evidence behind it."/><RecordForm limits={limits}/></>}
