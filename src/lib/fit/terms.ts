/**
 * Term canonicalisation shared by requirement normalisation and Passport matching. Only spelling variants
 * and abbreviations of the same thing are merged. Related-but-different technologies (Java and JavaScript,
 * React and Vue) are never treated as equivalent.
 */
const synonyms:Record<string,string>={
  'js':'javascript','ecmascript':'javascript','es6':'javascript','ts':'typescript',
  'reactjs':'react','react.js':'react','react js':'react','vuejs':'vue','vue.js':'vue','angularjs':'angular','nextjs':'next.js','next js':'next.js',
  'node':'node.js','nodejs':'node.js','node js':'node.js','expressjs':'express','express.js':'express',
  'postgres':'postgresql','psql':'postgresql','mongo':'mongodb','ms sql':'sql server','mssql':'sql server',
  'k8s':'kubernetes','gcp':'google cloud','google cloud platform':'google cloud','amazon web services':'aws','microsoft azure':'azure',
  'ml':'machine learning','ai':'artificial intelligence','nlp':'natural language processing','cv':'computer vision',
  'ux':'ux design','ui':'ui design','ui/ux':'ui/ux design','ux/ui':'ui/ux design','user experience':'ux design','user interface design':'ui design',
  'git':'version control (git)','github':'version control (git)','version control':'version control (git)',
  'excel':'microsoft excel','ms excel':'microsoft excel','powerpoint':'microsoft powerpoint','ms office':'microsoft office',
  'golang':'go','c sharp':'c#','csharp':'c#','cpp':'c++','py':'python',
  'html5':'html','css3':'css','rest api':'rest','restful':'rest','restful apis':'rest','rest apis':'rest',
  'ci/cd':'continuous integration','cicd':'continuous integration','ci':'continuous integration',
  'b.sc':'bachelor','bsc':'bachelor','b.eng':'bachelor','beng':'bachelor','ba':'bachelor','bachelors':'bachelor','bachelor\'s':'bachelor','bachelor’s':'bachelor','undergraduate degree':'bachelor',
  'msc':'master','m.sc':'master','masters':'master','master\'s':'master','master’s':'master','phd':'doctorate','ph.d':'doctorate',
  'hnd':'diploma','ond':'diploma','ssce':'secondary','waec':'secondary',
  'pm':'project management','seo':'search engine optimisation','search engine optimization':'search engine optimisation',
  'cad':'cad','autocad':'autocad',
};

export function canonicalTerm(term:string){
  const t=term.toLowerCase().normalize('NFKC').replace(/[“”"']/g,'').replace(/\s+/g,' ').replace(/^[\s.,;:()-]+|[\s.,;:()-]+$/g,'').trim();
  return synonyms[t]??t;
}

/** Variants to search for in free text: the canonical term and every spelling that maps to it. */
const reverse=new Map<string,string[]>();
for(const [variant,canon] of Object.entries(synonyms)){const list=reverse.get(canon)??[];list.push(variant);reverse.set(canon,list)}
export function termVariants(term:string){
  const canon=canonicalTerm(term);
  // Very short abbreviations ("ai", "ui", "ts") are too ambiguous to search for in prose.
  return [...new Set([canon,...(reverse.get(canon)??[])])].filter(v=>v.length>=2&&!(v.length<=2&&v!==canon));
}

const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
/** Whole-word, case-insensitive match. "java" does not match "javascript"; "c++" and "node.js" work. */
export function mentions(text:string,term:string){
  if(!text)return false;
  const lower=text.toLowerCase();
  return termVariants(term).some(v=>new RegExp(`(^|[^a-z0-9+#])${escape(v)}($|[^a-z0-9+#])`,'i').test(lower));
}

/** Loose text normalisation used to check that a quote really appears in a posting. */
export const looseText=(s:string)=>s.toLowerCase().normalize('NFKC').replace(/[^a-z0-9+#]+/g,' ').trim();

/** How to show a canonical term to a person: the posting's own spelling when it appears there, else a readable form. */
export function displayTerm(term:string,source=''){
  const canon=canonicalTerm(term);
  for(const v of [canon,...(reverse.get(canon)??[])]){
    const m=new RegExp(`(?<![\\p{L}\\p{N}])${v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\p{L}\\p{N}])`,'iu').exec(source);
    if(m)return m[0];
  }
  if(canon.length<=3)return canon.toUpperCase();
  return canon.charAt(0).toUpperCase()+canon.slice(1);
}
