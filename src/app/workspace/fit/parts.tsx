/** Small presentational pieces shared by the PROVEN Fit pages. */
const tone=(score:number)=>score>=75?'strong':score>=60?'moderate':score>=40?'limited':'low';
export function ScorePill({score,label}:{score:number;label:string}){return <span className={`fit-score-pill ${tone(score)}`} title={label}><b>{score}</b><span className="sr-only"> out of 100, {label}</span></span>}
export function FitDate({date,withTime=false}:{date:string;withTime?:boolean}){return <time dateTime={date}>{new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit'}:{}),timeZone:'Africa/Lagos'}).format(new Date(date))}</time>}
export function Meter({value,label,variant='score'}:{value:number;label:string;variant?:'score'|'coverage'|'category'}){return <div className={`fit-meter ${variant}`} role="img" aria-label={label}><span style={{width:`${Math.max(0,Math.min(100,value))}%`}}/></div>}
export {tone};
