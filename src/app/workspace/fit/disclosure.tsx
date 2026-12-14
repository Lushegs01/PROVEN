import {ShieldCheck} from 'lucide-react';
import {aiProvider,aiProviderLabel} from '@/lib/fit/ai';

/** Shown wherever a person can start an analysis that sends posting text to the AI provider. Server-rendered. */
export function AiDisclosure(){
  return <p className="fit-disclosure"><ShieldCheck size={14} aria-hidden="true"/>Only the job posting’s text is sent to PROVEN’s AI provider, {aiProviderLabel()}, to identify requirements.{aiProvider()==='gemini'?' Google may use text sent through its free tier to improve its products.':''} Your Passport is never sent; it is compared on PROVEN’s servers by fixed, published rules. Reports are private to you.</p>;
}
