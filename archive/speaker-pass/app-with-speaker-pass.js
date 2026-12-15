{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const YN='sel:UNKNOWN|Yes|No';
const SEGS=['Route 1','Route 2','Route 3'];
const LANGS=['Hindi','English','Marathi','Hindi + English','Marathi + English','Marathi + Hindi','Marathi + Hindi + English'];
const FW='PF2';
const FIELDS_BASE=[
['Quick','CALL_ID','Call ID','','Filled from the file name'],['Quick','TRANSCRIPT_LANGUAGE','Transcript language','sel:UNKNOWN|'+LANGS.join('|')],
['Visit','AUDIT_DATE','Audit date','','YYYY-MM-DD, today if blank'],['Visit','QA_NAME','QA name',''],['Visit','COACH','Coach',''],['Visit','STORE','Store',''],['Visit','CUSTOMER_NAME','Customer name',''],['Visit','VISIT_DURATION','Visit duration (min)','']];
let FIELDS=FIELDS_BASE;
/* the CRM fields come from the framework's DATA INPUTS column (rubric.json → crm) */
function fieldsFromRB(rb){const c=(rb.crm||[]).filter(x=>x.key).map(x=>[x.group,x.key,x.var,x.type||'',x.hint||'']);
  return[...FIELDS_BASE.filter(f=>f[0]==='Quick'),...c.filter(f=>f[0]==='Quick'),...FIELDS_BASE.filter(f=>f[0]!=='Quick'),...c.filter(f=>f[0]!=='Quick')]}
const RENAME={CONTINUING_STARTING_NEW:'CONTINUING_OR_NEW',PREV_SCALP_SCORE:'PREVIOUS_SCALP_SCORE',COACH_NAME:'COACH',KIT_CONTENTS:'KIT_PRODUCTS',CRM_STAGE:'HAIR_STAGE',PREV_STORE_VISITS:'PRIOR_VISITS',ONLINE_STAGE:'ONLINE_TEST_RESULT',ROOT_CAUSE:'ROOT_CAUSES',RECORDING_START_TIME:'RECORDING_START',KIT_PURCHASED:'ORDER_PLACED',FOLLOWUP_BOOKING:'FOLLOWUP_SCALP_TEST',PREFERRED_LANGUAGE:'TRANSCRIPT_LANGUAGE',LANGUAGE:'TRANSCRIPT_LANGUAGE'};
const migrate=v=>{const o={...(v||{})};for(const[a,b]of Object.entries(RENAME))if(o[a]&&!o[b])o[b]=o[a];
  if(o.TRANSCRIPT_LANGUAGE==='Hinglish')o.TRANSCRIPT_LANGUAGE='Hindi + English';if(/^(before|after) greeting$/.test(o.RECORDING_START||''))o.RECORDING_START=o.RECORDING_START[0].toUpperCase()+o.RECORDING_START.slice(1);
  const m=String(o.PLAN_CHOSEN||'').match(/^(\d+)-month$/);if(m)o.PLAN_CHOSEN=m[1]+(m[1]==='1'?' month':' months');return o};
const grp=id=>ROWDEF(id)?.section||'Other';
const DIAG={A:'Applicability: wrong route, call fact or NA rule',B:'Evidence missed: the content was there and was not picked up',C:'Threshold: too strict or too lenient on “enough”',D:'Severity: Normal vs Critical',E:'Rule gap: the rubric is silent here',F:'Rule conflict: written rule vs how the auditor applies it',G:'Transcript error: text or speaker labels wrong',H:'CRM variable missing or wrong'};
const ERRTYPE={A:'Auto QA error',B:'Auto QA error',C:'Auto QA error',D:'Framework update',E:'Framework update',F:'Framework update',G:'Transcript error',H:'CRM variable error'};
const DEMO={CALL_ID:'SAMPLE-001',STORE:'Sample store',COACH:'Coach A',QA_NAME:'QA reviewer',CONSULTATION_ROUTE:'Route 1',GENDER:'Male',AGE:'29',HAIR_STAGE:'Stage 3',KIT_PRODUCTS:'Minoxidil 5%, Hair Ras 05, Scalp Oil, Defence Shampoo',SERUM_IN_KIT:'Minoxidil',PLAN_CHOSEN:'5 months',ORDER_PLACED:'Yes',PAYMENT_MODE:'EMI',VISIT_DURATION:'14',TRANSCRIPT_LANGUAGE:'Marathi + Hindi + English'};
const DEMO_T=`[00:03] Coach: नमस्कार सर, Traya मध्ये तुमचं स्वागत आहे. माझं नाव प्रिया. तुमचं नाव काय?
[00:09] Customer: मी राहुल.
[00:12] Coach: बसा ना राहुल सर, पाणी घेणार?
[00:40] Coach: Aaj hum aapka hair test aur scalp test karenge, lifestyle aur medical history ke baare mein poochenge. Uske baad aapka case hamare in-house doctor review karenge, aur doctor ki approval ke baad hi kit dispatch hoga.
[01:30] Coach: तुम्ही आधी कोणती hair treatment घेतली आहे का? PRP, transplant, Minoxidil?
[01:36] Customer: नाही, काही नाही.
[01:41] Coach: BP, heart, thyroid चा काही त्रास? कोणती औषधं चालू आहेत?
[01:49] Customer: नाही. फक्त कधी कधी डोकं खूप दुखतं, migraine सारखं.
[01:55] Coach: ठीक आहे. झोप कशी आहे, stress?
[02:03] Customer: Office ka stress hai, neend 5-6 ghante.
[04:10] Coach: Ye Beacon device aapke scalp ki health, density, thickness aur follicle condition check karta hai, taaki plan personalise ho aur aage progress track kar sakein.
[06:20] Coach: तुमचा stage तीन आहे, screen वर बघा.
[07:30] Coach: Traya mein hum 3 sciences use karte hain: Dermatology, Ayurveda aur Nutrition.
[08:05] Coach: Aapke kit mein 4 products hain: Minoxidil 5% regrowth ke liye, Hair Ras 05 stress ke liye, Scalp Oil aur Defence Shampoo.
[09:10] Coach: Minoxidil 1 ml सकाळी, 1 ml रात्री, फक्त hair-loss area वर, massage नाही करायचा.
[10:15] Coach: सुरुवातीच्या काही आठवड्यांत थोडे जास्त केस गळू शकतात, हे normal आहे.
[11:30] Coach: 5 महिन्यांत visible improvement दिसेल, hairline maintain राहील.
[12:40] Customer: Thoda mehenga hai…
[12:45] Coach: Bulk plans pe EMI bhi hai, aaj sirf one-third payment.
[13:50] Coach: अजून काही प्रश्न? Thank you, Traya निवडल्याबद्दल धन्यवाद.`;

const BASE_CONTRACT=`

<app_output_contract>
You are running inside the Presale Auto-QA dashboard. The dashboard renders your answer, so reply with ONE valid JSON object and nothing else: no prose, no markdown fences. All rubric logic, precedence, evidence and status rules above still apply; only the output format changes. The dashboard keeps the Side Panel itself, so do not write one. Use the row IDs exactly as in <in_store_framework> (e.g. "7.4", "OH-07", "SOP-02"). Quote evidence in the language and script it was transcribed in, with an English gloss in [brackets] when it is not English; write everything else in English.
</app_output_contract>`;

let EDGES='',EDGES_SAVED='';
let RB=null, PROMPT_DEFAULT='', PROMPT='', db=null, sample=null, downloads=null;
let S=fresh();
let RULES={};
let VERSION='P-v5';let ALLCAL=new Set();
let abortCtl=null;
function fresh(){return{spk:null,auditAt:0,tlines:0,trimmed:null,id:'',file:'',created:0,fw:'',old:false,vars:{},transcript:'',audit:null,latest:null,manual:'',manualRows:null,manualFacts:null,manualSrc:'',cmp:null,log:[],edges:[],ver:null}}
const ROWDEF=id=>RB?.rows.find(r=>r.id===id);
const ORDER=id=>{const i=RB?RB.rows.findIndex(r=>r.id===id):-1;return i<0?900:i};
let RK='';const rkOf=v=>{const m=String(v||'').match(/route\s*([123])/i);return m?m[1]:''};
const isCrit=(id,rk=RK)=>{const d=ROWDEF(id);if(!d)return false;return rk&&d.critR?!!d.critR[rk]:!!d.crit};
const formOf=rk=>{const F=RB?.forms?.[rk==='1'?'1':'2'];if(F&&!F._p){let n=0,prev=null;const pre=F.items[0].id[0];for(const i of F.items){if(i.par!==prev){n++;prev=i.par}i.pno=pre+String(n).padStart(2,'0')}F._p=1}return F};
const lineOf=(id,rk)=>(formOf(rk)?.items||[]).filter(i=>i.rows.includes(id));
const bauTxt=d=>!RB?.forms?'':[['1','Route 1'],['2','Routes 2–3']].map(([k,l])=>{const L=lineOf(d.id,k);return `${l} (${formOf(k).name}): ${L.length?L.map(i=>`${i.pno} ${i.par}${i.subs[0]?' – '+i.subs[0].split(':')[0].slice(0,60):''} (${i.w||'no'} marks${i.crit?', critical':''})`).join('; '):'not on the form'}`}).join(' · ');
/* BAU form score: each weighted line of the route's BAU form (Route 1: Presales new cx Consultation; Routes 2–3: Repeat Cx visit in store)
   is earned when every framework check it covers that was scored passed, lost if any failed, and left out when none was scored (NA / Needs CRM). */
function bauOf(rows,rk){const F=formOf(rk);if(!rk||!F)return null;const out=Object.fromEntries(rows.map(r=>[r.id,outOf(r)]));
  /* the form carries 100 marks: a line keeps its marks unless one of its scored checks failed; a line that does not apply on this visit (NA) or waits on CRM data keeps its marks too */
  const items=F.items.map(it=>{const sc=it.rows.filter(id=>/Fail|^Pass$/.test(out[id]||''));const bad=sc.filter(id=>out[id]!=='Pass');const crm=it.rows.some(id=>out[id]==='Needs CRM');
    const unf=it.rows.some(id=>!out[id]);const state=bad.length?'Lost':sc.length?'Earned':crm?'Needs CRM':unf?'Not filled':'NA';return{...it,scored:sc,bad,state,got:state==='Lost'?0:it.w,outs:Object.fromEntries(it.rows.map(id=>[id,out[id]||'']))}});
  items.forEach((i,k)=>{i.first=!k||items[k-1].pno!==i.pno;i.last=k===items.length-1||items[k+1].pno!==i.pno;i.span=items.filter(x=>x.pno===i.pno).length});
  const pos=items.reduce((t,x)=>t+x.w,0),earn=items.reduce((t,x)=>t+x.got,0);
  const groups=items.filter(i=>i.w>0&&i.scored.length).map(i=>({g:i.par,w:i.w,ok:i.state==='Earned',ids:i.scored,bad:i.bad}));
  return{form:F.name,unfilled:items.filter(i=>i.state==='Not filled'),items,groups,possible:pos,earned:earn,pct:pos?Math.round(earn/pos*1000)/10:0,lost:items.filter(i=>i.state==='Lost')}}
/* Status of a form part from the rubric outcomes of the checks behind it: any Critical Fail → Critical Fail; else any Normal Fail → Fail;
   else any Pass → Pass; none scored → NA (a part waiting on CRM data is NA too, with a note) */
const stTxt=i=>i.bad.some(id=>i.outs?.[id]==='Critical Fail')?'Critical Fail':i.state==='Lost'?'Fail':i.state==='Earned'?'Pass':'NA';
const ST_C={'Pass':'#0a8f4e','Fail':'#c77700','Critical Fail':'#d63333','NA':'#8a8f98'};
const stCell=i=>{const t=stTxt(i);return `<span class="st" style="background:${ST_C[t]};color:#fff;border-radius:4px;padding:1px 7px;font-size:12px;font-weight:600;white-space:nowrap">${t}</span>${i.bad.length?` <span class="note mut">${esc(i.bad.join(', '))}</span>`:''}${i.state==='Needs CRM'?' <span class="note mut">needs CRM data</span>':''}${i.state==='Not filled'?' <span class="note mut" style="color:#b32121">not filled by Claude: fill the rubric again</span>':''}`};
const lineName=i=>`${i.par}${i.subs.length&&/:/.test(i.subs[0])?' – '+i.subs[0].split(':')[0]:''}`;
const checkName=id=>ROWDEF(id)?.check||'';
const normId=id=>{let s=String(id||'').trim().toUpperCase().replace(/^#/,'');const m=s.match(/^(OH|SOP)[-\s]?0?(\d{1,2})$/);if(m)return m[1]+'-'+m[2].padStart(2,'0');return s.toLowerCase()};
const OUT=['Pass','Normal Fail','Critical Fail','NA','Needs CRM'];
function normStatus(s){s=String(s||'').trim();const l=s.toLowerCase();if(!l)return'';if(/क्रिटिकल|गंभीर/.test(s))return'Critical Fail';if(/लागू\s*(नाही|नहीं)/.test(s))return'NA';if(/फेल|फ़ेल|अनुत्तीर्ण/.test(s))return'Normal Fail';if(/पास|उत्तीर्ण/.test(s))return'Pass';if(/critical|^cf$|fatal/.test(l))return'Critical Fail';if(/normal|^nf$|markdown|^fail|not met|^no$/.test(l))return'Normal Fail';if(/needs crm|^crm/.test(l))return'Needs CRM';if(/^n\/?a|not applicable/.test(l))return'NA';if(/pass|^yes$|^met$|✓/.test(l))return'Pass';return s}

/* ---------- form ---------- */
function fieldHtml([,k,l,t,h]){
    const lab=`<label for="f-${k}">${esc(l)} <span class="k">${k}</span>`;
    if(t.startsWith('sel:'))return `${lab}<select id="f-${k}" data-k="${k}">${t.slice(4).split('|').map(o=>o==='UNKNOWN'?'<option value="UNKNOWN">From transcript</option>':`<option>${esc(o)}</option>`).join('')}</select>${k==='CONSULTATION_ROUTE'?'<span class="note" id="segHint"></span>':k==='TRANSCRIPT_LANGUAGE'?'<span class="note" id="langHint"></span>':''}</label>`;
    if(t==='ta')return `<div class="wide">${lab}<textarea id="f-${k}" data-k="${k}" placeholder="${esc(h||'Work out from the transcript')}" style="min-height:64px"></textarea></label></div>`;
    return `${lab}<input id="f-${k}" data-k="${k}" placeholder="${esc(h||'Work out from the transcript')}"></label>`}
function renderForm(){
  const quick=FIELDS.filter(f=>f[0]==='Quick'),rest=FIELDS.filter(f=>f[0]!=='Quick');const groups=[...new Set(rest.map(f=>f[0]))];
  $('#form').innerHTML=`<div class="grid" style="margin-top:0">${quick.map(fieldHtml).join('')}</div>
  <details class="more" id="allVars" style="margin-top:14px"><summary>All CRM fields (optional) <span class="note" id="varCount"></span></summary><p class="note" style="margin:6px 0 10px">Only worth filling when the CRM is open anyway, or to settle something the transcript gets wrong. Once CRM access is set up, these can be fetched automatically.</p>
  ${groups.map(g=>`<details class="grp"><summary>${esc(g)}</summary><div class="grid">${rest.filter(f=>f[0]===g).map(fieldHtml).join('')}</div></details>`).join('')}</details>`;
}
function fillForm(){for(const el of document.querySelectorAll('[data-k]')){const v=S.vars[el.dataset.k];if(el.tagName==='SELECT')el.value=v&&[...el.options].some(o=>o.value===v)?v:el.options[0].value;else el.value=v||''}
  $('#transcript').value=S.transcript;$('#manual').value=S.manual;segHint();varCount();if(VIEW==='setup')varChips()}
function readForm(){for(const el of document.querySelectorAll('[data-k]'))S.vars[el.dataset.k]=el.value.trim();S.transcript=$('#transcript').value;S.manual=$('#manual').value;segHint();varCount();if(VIEW==='setup')varChips()}
function varCount(){const el=$('#varCount');if(!el)return;const n=FIELDS.filter(f=>f[0]!=='Quick'&&S.vars[f[1]]&&S.vars[f[1]]!=='UNKNOWN').length;el.textContent=n?`· ${n} filled`:'· none filled, all worked out from the transcript'}
function saveDraft(){}
function deriveSeg(v){if(SEGS.includes(v.CONSULTATION_ROUTE))return[v.CONSULTATION_ROUTE,'from the CRM'];const n=parseInt(v.PRIOR_VISITS,10);
  if(n>=1)return['Route 3','derived: 1+ earlier store visits'];if(v.CUSTOMER_TYPE==='Online first')return['Route 2','derived: online first'];if(v.CUSTOMER_TYPE==='Offline first'&&n===0)return['Route 1','derived: offline first + 0 store visits'];return['','not set: the audit works it out from the transcript']}
function segHint(){const h=$('#segHint');if(h){const[s,w]=deriveSeg(S.vars);h.textContent=SEGS.includes(S.vars.CONSULTATION_ROUTE)?'':s?`${s} (${w})`:'Route 1, 2 or 3 sets which checks apply, how critical they are and their weight'}
  const l=$('#langHint');if(l){const d=LANGS.includes(S.vars.TRANSCRIPT_LANGUAGE)?'':detectLang(S.transcript);l.textContent=LANGS.includes(S.vars.TRANSCRIPT_LANGUAGE)?'':d?'Detected: '+d:'Hindi, Marathi, English or a mix: detected from the transcript'}}

/* ---------- prompt ---------- */
function rulesBlock(){
  const live=Object.values(RULES).filter(r=>['Adopted','Provisional','Conflict'].includes(r.status)).sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
  return live.map(r=>`${r.id} [${r.row}] ${r.text} (source: manual audit ${r.callId}, ${r.date}) ${r.status}${r.flags?.length?' ⚠ '+r.flags.join(', '):''}`).join('\n');
}
const edited=()=>PROMPT!==PROMPT_DEFAULT;
const verLabel=()=>VERSION+(edited()?' (edited)':'')+(RB&&EDGES!==RB.edgeText?' + team edge cases':'');
function edgeState(){const el=$('#edgeState');if(!el)return;const n=(EDGES.match(/^\s*\S/gm)||[]).length;el.textContent=`${n} lines · ${RB&&EDGES===RB.edgeText?'the framework’s own list (Hasina’s required edge cases)':'edited for the team'}${EDGES!==EDGES_SAVED?' · unsaved changes':''}`;$('#hdr').textContent=`Prompt ${verLabel()}`}
function varsFor(mode,st=S){const v={...st.vars,MODE:mode,PROMPT_VERSION:verLabel(),TRANSCRIPT:labelledTranscript(st)||'(empty)',MANUAL_AUDIT:mode==='COMPARE'?(manualText(st)||'(none)'):'(not used in AUDIT mode)',CALIBRATION_RULES:rulesBlock()||'(none yet)',EDGE_CASES:EDGES||'(none)'};
  const[seg]=deriveSeg(st.vars);if(seg)v.CONSULTATION_ROUTE=seg;if(!LANGS.includes(v.TRANSCRIPT_LANGUAGE)){const d=detectLang(st.transcript);if(d)v.TRANSCRIPT_LANGUAGE=d+' (detected by the app)'}if(!v.AUDIT_DATE)v.AUDIT_DATE=today();return v}
function build(mode,tail,st=S){const v=varsFor(mode,st);
  return PROMPT.replace(/\{\{([A-Z0-9_]+)\}\}/g,(m,k)=>(v[k]&&v[k]!=='UNKNOWN'&&v[k]!=='')?v[k]:'UNKNOWN')+BASE_CONTRACT+'\n\n'+tail}
function varChips(){const el=$('#pVars');if(!el)return;const v=varsFor('AUDIT');const keys=[...new Set([...PROMPT.matchAll(/\{\{([A-Z0-9_]+)\}\}/g)].map(m=>m[1]))];
  const app=new Set(['MODE','PROMPT_VERSION','TRANSCRIPT','MANUAL_AUDIT','CALIBRATION_RULES','AUDIT_DATE','EDGE_CASES']);const user=keys.filter(k=>!app.has(k));const filled=user.filter(k=>v[k]&&v[k]!=='UNKNOWN');
  el.innerHTML=`<p class="note">The transcript and calibration rules are inserted automatically. ${filled.length} of ${user.length} CRM variables are filled; the rest go in as UNKNOWN, which tells the audit to work them out from the transcript.</p><details style="margin-top:6px"><summary class="note" style="cursor:pointer">Show variables</summary><div class="chips" style="margin-top:6px">${user.map(k=>`<span class="tag ${filled.includes(k)?'on':''}" data-tip="${esc(filled.includes(k)?String(v[k]).slice(0,120):'UNKNOWN')}">{{${esc(k)}}}</span>`).join('')}</div></details>`;
  $('#pState').textContent=edited()?`Edited: runs are labelled ${verLabel()}.`:`Unedited ${VERSION} prompt.`;$('#pReset').disabled=!edited()}
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
async function ask(input,prog,ctl){
  if(!sample)throw new Error('Asking Claude is not available in this view. Open the page on claude.ai while signed in.');
  if(!ctl)ctl=abortCtl=new AbortController();
  const r=await sample(input,{modelTier:'complex',cache:false,signal:ctl.signal,onText:({text})=>{prog&&prog(text.length>20?`Claude is writing the answer: ${text.length.toLocaleString()} characters so far.`:'Claude is reading the transcript and the rubric.')}});
  let t=r.text.trim().replace(/^```(?:json)?\s*/,'').replace(/```\s*$/,'');
  const a=t.indexOf('{'),b=t.lastIndexOf('}');
  if(a<0||b<a)throw new Error('Claude did not return JSON. Try again.');
  return JSON.parse(t.slice(a,b+1));
}

/* ---------- audit: fill the rubric ---------- */
/* The answer is written in a compact array form: writing it is most of an audit's time, so every character counts. */
const AUDIT_TASK=(ids,withFacts=true)=>{ids=ids||RB.rows.map(r=>r.id);return `APP TASK (AUDIT MODE): fill the in-store framework for this call, using the route's own applicability.${withFacts?' First the call facts, then the rows below.':' Settle the route the same way (step 0), then fill ONLY the rows below; another request fills the other rows and the call facts.'}
Reply with ONE compact JSON object on as few lines as possible (no indentation), exactly in this shape:
{"route":["Route 1|Route 2|Route 3","CRM|derived|transcript"],"lang":"languages spoken, e.g. Marathi + Hindi + English",${withFacts?`
 "facts":[[n,"answer (Yes | No | NA | the value)","CRM|transcript|inferred","quote ≤15 words + [gloss], or empty","mm:ss"]],`:''}
 "rows":[["id","outcome","what the coach did, ≤20 words","quote ≤20 words in the original script + [gloss], or 'No mention found mm:ss–mm:ss'","mm:ss","rule or condition used, ≤12 words (e.g. '#10', 'G7-screen', 'CAL-004')","H|M|L","flags"]],
 "ti":["transcript issues"],"crm":["CRM variable risks"]}
outcome is one of: Pass, Normal Fail, Critical Fail, NA, Needs CRM (and among the row's allowed outcomes).
flags: letters, or "" for none: R = needs human review, S = shown on screen only (G7), T = transcript risk.
A row that is NA is written as just ["id","NA"], nothing else. Leave out empty trailing fields. Keep every text short: the dashboard shows the framework's own conditions next to your answer.${withFacts?`
"facts" holds all ${RB.facts.length} facts, n = 1…${RB.facts.length}: ${RB.facts.map(f=>f.n+' '+f.fact).join('; ')}.`:''}
"rows" holds EVERY one of these rows, in this order: ${ids.join(', ')}.`};
/* compact answer → the dashboard's row objects (older saved audits are already objects) */
function expandAudit(j){if(Array.isArray(j.route))j.route={value:j.route[0],source:j.route[1]||''};if(j.lang&&!j.language)j.language=j.lang;
  if(Array.isArray(j.facts)&&!j.call_facts)j.call_facts=j.facts.map(f=>Array.isArray(f)?{n:f[0],answer:f[1],source:f[2]||'',evidence:f[3]||'',timestamp:f[4]||''}:f);
  if(Array.isArray(j.rows))j.rows=j.rows.map(r=>{if(!Array.isArray(r))return r;const fl=String(r[7]||'');const o=r[1]||'';
    return{id:r[0],outcome:o,applies:/^NA$/i.test(o)?'NA':'Yes',auditor_judges:r[2]||'',evidence:r[3]||'',timestamp:r[4]||'',reasoning:r[5]||'',rules_applied:(String(r[5]||'').match(/#\d+|CAL-\d+[a-z]?|E-\d+|G\d+/g)||[]),confidence:{H:'High',M:'Med',L:'Low'}[r[6]]||r[6]||'',human_review:fl.includes('R'),g7_screen:fl.includes('S'),transcript_risk:fl.includes('T')}});
  if(j.ti&&!j.transcript_issues)j.transcript_issues=j.ti;if(j.crm&&!j.crm_variable_risks)j.crm_variable_risks=j.crm;return j}
let SPLIT=(()=>{try{return localStorage.getItem('aqa-split')!=='0'}catch(_){return true}})();
/* one audit = one request, or two run side by side (sections 1–4 with the call facts, then 5–8 with the objection and SOP rows) */
async function fullAudit(st,prog,ctl){const j=await fullAudit0(st,prog,ctl);
  const miss=(j.rows||[]).filter(r=>r.missing).map(r=>r.id);
  if(miss.length){prog&&prog(`Claude left out ${miss.length} check${miss.length>1?'s':''} (${miss.slice(0,6).join(', ')}${miss.length>6?'…':''}); asking for ${miss.length>1?'them':'it'} again…`);
    try{const k=expandAudit(await ask(build('AUDIT',AUDIT_TASK(miss,false),st),null,ctl));const by={};for(const r of(k.rows||[])){const id=normId(r.id);by[id]={...r,id,outcome:normStatus(r.outcome||r.status)}}
      j.rows=j.rows.map(r=>r.missing&&by[r.id]&&by[r.id].outcome?{...by[r.id],refilled:true}:r)}catch(e){if(e?.name==='AbortError'||e?.code==='aborted')throw e}
    const still=j.rows.filter(r=>r.missing).map(r=>r.id);if(still.length)(j.transcript_issues=j.transcript_issues||[]).push(`Not filled by Claude even after asking again: ${still.join(', ')}. Fill the rubric again before using this score.`)}
  return j}
async function fullAudit0(st,prog,ctl){
  if(!SPLIT)return normAudit(expandAudit(await ask(build('AUDIT',AUDIT_TASK(),st),prog,ctl)));
  const ids=RB.rows.map(r=>r.id),cut=ids.findIndex(id=>/^5\./.test(id)),A=ids.slice(0,cut),Bi=ids.slice(cut);
  const own=ctl||new AbortController();if(!ctl)abortCtl=own;const len=[0,0];const say=k=>t=>{const m=String(t).match(/([\d,]+) characters/);len[k]=m?+m[1].replace(/,/g,''):len[k];prog&&prog(len[0]+len[1]?`Claude is writing two halves side by side: ${(len[0]+len[1]).toLocaleString()} characters so far.`:'Claude is reading the transcript and the rubric (two requests side by side).')};
  let a,b;try{[a,b]=await Promise.all([ask(build('AUDIT',AUDIT_TASK(A,true),st),say(0),own),ask(build('AUDIT',AUDIT_TASK(Bi,false),st),say(1),own)].map(p=>p.catch(e=>{own.abort();throw e})))}
  finally{}
  a=expandAudit(a);b=expandAudit(b);
  const inA=new Set(A),inB=new Set(Bi);/* each half answers only for its own rows: a row the other half also wrote is ignored */
  const j={...a,rows:[...(a.rows||[]).filter(r=>inA.has(normId(r.id))),...(b.rows||[]).filter(r=>inB.has(normId(r.id)))],transcript_issues:[...(a.transcript_issues||[]),...(b.transcript_issues||[])],crm_variable_risks:[...new Set([...(a.crm_variable_risks||[]),...(b.crm_variable_risks||[])])]};
  const ra=a.route?.value||'',rb=b.route?.value||'';if(ra&&rb&&rkOf(ra)!==rkOf(rb))j.transcript_issues.push(`The two halves of the audit read the route differently (${ra} vs ${rb}); ${ra} is used. Check rows 5.1 onwards.`);
  return normAudit(j)}
function normAudit(j){if(j.route&&!j.segment)j.segment=typeof j.route==='string'?{value:j.route}:j.route;const by={};for(const r of(j.rows||j.results||[])){const id=normId(r.id);by[id]={...r,id,outcome:normStatus(r.outcome||r.status)}}
  j.rows=RB.rows.map(d=>by[d.id]||{id:d.id,applies:'',outcome:'',missing:true});
  j.call_facts=(j.call_facts||[]).map(f=>({...f,n:+String(f.n||f.id||'').replace(/\D/g,'')}));return j}
async function runAudit(o={}){
  readForm();const progEl=$('#auditProg');const say=o.prog||(t=>progEl.textContent=t);
  if(SPK_TRAIN&&S.transcript.trim()&&!S.spk?.confirmed){$('#auditErr').textContent='';if(!spkValid(S)){await spkRunHere()}SPK_MSG='Training stage: check who said each line below and press “Confirm speakers”. Then fill the rubric.';renderSpeakers();$('#spkCard')?.scrollIntoView({behavior:'smooth'});return false}
  if(!S.transcript.trim()){$('#auditErr').textContent=S.trimmed?'This call\'s transcript was removed after its report went to Drive. Add the transcript again to fill the rubric again.':'Add or paste a transcript first.';return false}
  if(!RB||!PROMPT){$('#auditErr').textContent='The rubric and prompt are still loading. Try again in a moment.';return false}
  if(!sample){$('#auditErr').textContent='Asking Claude is not available in this view. Open the page on claude.ai while signed in.';return false}
  if(!S.vars.CALL_ID){S.vars.CALL_ID='CALL-'+Date.now().toString(36).toUpperCase();fillForm()}
  $('#auditErr').textContent='';$('#runAudit').disabled=true;progEl.classList.add('pulse');
  try{
    say(`Sending the prompt (${Math.round(PROMPT.length/1000)}k characters) and the transcript to Claude${SPLIT?' as two requests side by side':''}. A long call usually takes 1–2 minutes.`);
    if(!spkValid(S)){say('Step 1 of 2: identifying the speakers…');try{await runSpeakers(S,t=>say('Step 1 of 2, speakers: '+t));await saveCall();renderSpeakers()}catch(e){if(e?.name==='AbortError'||e?.code==='aborted')throw e;SPK_MSG='Speakers could not be labelled ('+(e.message||e)+'): the rubric was filled from the unlabelled transcript.'}}
    say('Step 2 of 2: filling the rubric…');const j=await fullAudit(S,t=>say('Step 2 of 2: '+t));S.auditAt=Date.now();
    say('Saving the filled rubric…');
    S.audit=j;S.latest=null;S.fw=FW;S.old=false;S.ver=verLabel();S.cmp=null;S.edges=[];S.log=[{t:'base',text:`Baseline audit with ${verLabel()}: rubric filled, no manual audit yet.`}];
    FILT='all';AV='base';await saveCall();renderAll();if(!o.quiet)show('audit');recordReport(S,S.audit,REPORTS.some(r=>r.callKey===S.id)?'Re-filled':'Filled');return true
  }catch(e){const m=e.code==='not_granted'?'Permission to ask Claude was declined.':e.name==='AbortError'||e.code==='aborted'?'Stopped.':(e.message||String(e));$('#auditErr').textContent=m;if(o.prog)o.prog('Failed: '+m);return false}
  finally{$('#runAudit').disabled=false;progEl.classList.remove('pulse');progEl.textContent=''}
}
const stCls=s=>({'Pass':'Pass','Normal Fail':'NF','Critical Fail':'CF','NA':'NA','Needs CRM':'CRM'}[s]||'X');
const stamp=s=>`<span class="st ${stCls(s)}">${esc(s||'—')}</span>`;
const outOf=r=>normStatus(r?.outcome||r?.status);
function allowedOf(d){const a=String(d?.allowed||'');return OUT.filter(o=>o!=='Needs CRM'&&new RegExp('\\b'+o.replace(' ','\\s')+'\\b').test(a))}
function ruleCheck(r){const d=ROWDEF(r.id);if(!d||r.missing)return['Row missing from the audit'];const o=outOf(r),al=allowedOf(d),w=[],ap=String(r.applies||'');
  if(o&&o!=='Needs CRM'&&al.length&&!al.includes(o))w.push(`${o} is not an allowed outcome (${d.allowed})`);
  if(/^NA$/i.test(ap)&&o&&o!=='NA')w.push('Scored although Applies? is NA');
  if(/^Yes$/i.test(ap)&&o==='NA')w.push('NA although Applies? is Yes');
  if(o&&!/^(NA|Needs CRM)$/.test(o)&&!String(r.evidence||'').trim())w.push('No evidence quoted');
  return w}
function scoreOf(rows,rk=''){const c={pass:0,normal_fail:0,critical_fail:0,na:0,needs_crm:0};for(const r of rows){const k={'Pass':'pass','Normal Fail':'normal_fail','Critical Fail':'critical_fail','NA':'na','Needs CRM':'needs_crm'}[outOf(r)];if(k)c[k]++}
  const d=c.pass+c.normal_fail+c.critical_fail;c.pass_rate=d?Math.round(c.pass/d*1000)/10:0;c.escalate=c.critical_fail>0;c.bau=bauOf(rows,rk);c.call_score=c.bau?c.bau.pct:null;return c}
const SORDER=['Pass','Normal Fail','Critical Fail','Needs CRM','NA'];
const kpi=(lab,val,sub,cls='')=>`<div class="kpi ${cls}"><small>${esc(lab)}</small><b>${esc(val)}</b>${sub?`<span>${esc(sub)}</span>`:''}</div>`;
const emptyCard=(t,p,go,btn)=>`<div class="card emptycard"><h2>${esc(t)}</h2><p class="note" style="margin-bottom:16px">${esc(p)}</p>${go?`<button class="btn" data-go="${go}">${esc(btn)}</button>`:''}</div>`;
const legend=()=>`<div class="legend">${SORDER.map(s=>`<span class="st ${stCls(s)}">${esc(s)}</span>`).join('')}</div>`;
const rowsOf=a=>{if(!a)return[];const list=(a.rows||a.results||[]).map(r=>({...r,id:normId(r.id),outcome:outOf(r)}));return list.sort((x,y)=>ORDER(x.id)-ORDER(y.id))};
const scored=a=>rowsOf(a).filter(r=>r.outcome);
const onForm=(id,rk)=>{const F=formOf(rk);return !F||F.items.some(i=>i.rows.includes(id))};
const shownOf=a=>{const rk=rkOf(segOf(a));return rowsOf(a).filter(r=>onForm(r.id,rk))};
const formLine=(id,rk)=>lineOf(id,rk).map(i=>`${i.pno} ${lineName(i)}`).join(' · ');
let FILT='all',AV='base';
const viewAudit=()=>AV==='latest'&&S.latest?S.latest:S.audit;
const segOf=a=>a?.segment?.value||'';
function renderAudit(){
  const a=viewAudit();if(!a||!RB){$('#auditOut').innerHTML=emptyCard('No audit for this call yet','Load the transcript under New audit, check the variables and prompt, and run it. The filled rubric appears here.','setup','Start a new audit');return}
  const rk=rkOf(segOf(a)),res=shownOf(a).filter(r=>r.outcome),sc=scoreOf(res,rk),n=sc.pass+sc.normal_fail+sc.critical_fail,B=sc.bau;
  const cfs=res.filter(r=>r.outcome==='Critical Fail'),nfs=res.filter(r=>r.outcome==='Normal Fail');
  const warn=shownOf(a).filter(r=>ruleCheck(r).length);
  const hr=res.filter(r=>r.human_review||r.g7_screen||r.transcript_risk||r.confidence==='Low');
  const groups=[];for(const r of res){const g=grp(r.id);let o=groups.find(x=>x.g===g);if(!o)groups.push(o={g,rows:[]});o.rows.push(r)}
  const crit=res.filter(r=>isCrit(r.id)&&!/^(OH|SOP)/.test(r.id));
  const facts=RB.facts.map(f=>({...f,...(a.call_facts||[]).find(x=>x.n===f.n)}));
  $('#auditOut').innerHTML=`
  <div class="row" style="margin-bottom:4px"><button class="btn ghost" data-v="reports" type="button">See this call's reports</button><span class="note">Every filled rubric is saved under Reports and added to the Google Sheet.</span></div>
  ${B?.unfilled?.length?`<div class="card" style="border-color:var(--s-cf)"><b>${B.unfilled.length} part${B.unfilled.length>1?'s':''} of the form could not be scored:</b> <span class="note">Claude did not fill ${esc(B.unfilled.flatMap(i=>i.rows.filter(id=>!rowsOf(a).find(r=>r.id===id)?.outcome)).join(', '))}. Fill the rubric again before using this score.</span></div>`:''}
  ${S.latest?`<div class="chips" id="av">${[['base','Baseline audit'],['latest','After calibration']].map(([k,l])=>`<button data-av="${k}" aria-pressed="${AV===k}">${l}</button>`).join('')}</div>`:''}
  <div class="kpis">
    ${kpi('Consultation route',segOf(a)||'Not set',[a.segment?.source&&'Source: '+a.segment.source,a.language].filter(Boolean).join(' · '),'txt')}
    ${B?kpi('Audit score',`${B.earned} / ${B.possible}`,'marks',sc.escalate?'alarm':'hero'):kpi('Audit score','–','Set or detect the route to score the call','txt')}
    ${kpi('Critical fails',String(sc.critical_fail),cfs.map(r=>r.id).join(', ')||'None')}
    ${kpi('Normal fails',String(sc.normal_fail),nfs.map(r=>r.id).join(', ')||'None')}
    ${kpi('Rule warnings',String(warn.length),warn.length?warn.map(r=>r.id).slice(0,8).join(', '):'All outcomes within the rules')}
  </div>
  ${B?`<div class="card"><div class="cardh"><h2>Audit score</h2></div>
    <details class="more"><summary>${B.earned} of ${B.possible} marks · ${B.lost.length} part${B.lost.length===1?'':'s'} lost${B.lost.length?`: ${esc(B.lost.map(i=>i.pno+' '+lineName(i)).join(', '))}`:''}</summary><div class="scroll"><table class="stack bauT"><thead><tr><th>#</th><th>Parameter</th><th>What to check</th><th>Status</th><th class="num">Marks</th></tr></thead><tbody>${B.items.map(i=>`<tr class="${stTxt(i)==='Critical Fail'?'lostr':stTxt(i)==='Fail'?'failr':stTxt(i)==='NA'?'dim':''}">${i.first?`<td class="id" rowspan="${i.span}">${esc(i.pno)}</td><td rowspan="${i.span}"><b>${esc(i.par)}</b></td>`:''}<td class="note">${esc(i.subs.join(' · ').slice(0,220))}<div>Checks: ${esc(i.rows.join(', '))}</div></td><td>${stCell(i)}</td><td class="num">${i.got} / ${i.w}</td></tr>`).join('')}<tr><td></td><td colspan="2"><b>Total</b></td><td><b>${B.pct}%</b></td><td class="num"><b>${B.earned} / ${B.possible}</b></td></tr></tbody></table></div></details></div>`:''}
  <div class="card"><div class="cardh"><h2>Call facts</h2><p class="note">Route, Continuing / Starting New and the other facts the audit settled first. They decide which form and which lines apply.</p></div>
    <details class="more"><summary>Show the call facts (inputs to the audit, not scored)</summary><div class="scroll"><table class="stack"><thead><tr><th class="num">#</th><th>Fact</th><th>Answer</th><th>Source &amp; evidence</th><th>Used in</th></tr></thead><tbody>${facts.map(f=>`<tr><td class="num">${f.n}</td><td>${esc(f.fact)}</td><td><b>${esc(f.answer??'—')}</b></td><td>${esc(f.source||'')}${f.evidence?` · <q>${esc(f.evidence)}</q> <span class="ts">${esc(f.timestamp||'')}</span>`:''}${f.note?`<div class="note">${esc(f.note)}</div>`:''}</td><td class="note">${esc(String(f.effect||'').replace(/^Used in /,''))}</td></tr>`).join('')}</tbody></table></div></details>
  </div>
  <div>
    <div class="card"><div class="cardh"><h2>Critical checks</h2><p class="note">Critical for ${esc(segOf(a)||'this route')} A critical fail is shown in red and loses that part's marks.</p></div>
      <div class="strip">${crit.map(r=>`<div class="ct" style="--c:var(--s-${({Pass:'pass',NF:'nf',CF:'cf',NA:'na',CRM:'crm'})[stCls(r.outcome)]||'na'})" data-tip="${esc(r.reasoning||'')}"><b>${esc(r.id)}</b><div>${esc(checkName(r.id))}</div><span class="st ${stCls(r.outcome)}">${esc(r.outcome)}</span></div>`).join('')}</div>
    </div>
  </div>
  <div class="card"><div class="cardh"><h2>Filled rubric</h2><div class="row"><button class="btn sm ghost" data-copy="rubTsv">Copy as rows</button></div>
    <p class="note">Only the checks that count towards the audit score are shown; each one names its parameter. Open a check to see its Pass, Fail and NA conditions. Evidence is quoted as spoken, with an English gloss.</p>
    <div class="chips" id="filt">${[['all','All rows'],['scored','Scored'],['fail','Fails'],['crit','Critical'],['warn','Rule warnings'],['review','Human review'],['na','NA & Needs CRM']].map(([k,l])=>`<button data-f="${k}" aria-pressed="${FILT===k}">${l}</button>`).join('')}</div></div>
    <div class="scroll"><table class="stack rub"><thead><tr><th>#</th><th>Check</th><th>Applies?</th><th>Outcome</th><th>Rule check</th><th>Auditor judges</th><th>Evidence (quote + time)</th></tr></thead><tbody id="auditBody"></tbody></table></div>
    <pre id="rubTsv" hidden>${esc(rubricTsv(a))}</pre>
  </div>
  <div class="cols">
    <div class="card"><div class="cardh"><h2>Transcript</h2><p class="note">${esc([a.language&&'Spoken: '+a.language,S.vars.TRANSCRIPT_LANGUAGE&&S.vars.TRANSCRIPT_LANGUAGE!=='UNKNOWN'&&'Set: '+S.vars.TRANSCRIPT_LANGUAGE].filter(Boolean).join(' · ')||'Language not reported')}</p></div>
      ${(a.script_checks||[]).length?`<table class="stack"><thead><tr><th>ID</th><th>Check</th><th>Result</th><th>Evidence / reasoning</th></tr></thead><tbody>${a.script_checks.map(c=>`<tr><td class="id">${esc(c.id)}</td><td>${esc(c.check)}</td><td><span class="st ${c.status==='Pass'?'Pass':c.status==='Miss'?'NF':'NA'}">${esc(c.status)}</span></td><td>${c.evidence?`<q>${esc(c.evidence)}</q> <span class="ts">${esc(c.timestamp||'')}</span><br>`:''}<span class="note">${esc(c.reasoning)}</span></td></tr>`).join('')}</tbody></table>`:`<h3>Transcript issues</h3>${(a.transcript_issues||[]).length?`<ul style="margin:6px 0 0;padding-inline-start:18px">${a.transcript_issues.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="empty" style="margin-top:6px">None spotted</p>'}`}
    </div>
    <div class="card"><div class="cardh"><h2>Flags</h2></div>
      <h3>Human review suggested</h3><p style="margin:6px 0 14px">${hr.length?hr.map(r=>`<span class="tag" data-tip="${esc(r.reasoning||'')}">${esc(r.id)}</span>`).join(''):'<span class="empty">None</span>'}</p>
      <h3>CRM variable risks</h3>${(a.crm_variable_risks||[]).length?`<ul style="margin:6px 0 0;padding-inline-start:18px">${a.crm_variable_risks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="empty" style="margin-top:6px">None</p>'}
    </div>
  </div>
  <div class="card"><div class="row"><button class="btn" data-go="compare">Next: compare with the manual auditor</button><span class="note">Prompt ${esc(S.ver||VERSION)}</span></div></div>`;
  renderAuditBody();
}
function renderAuditBody(){const b=$('#auditBody');const a=viewAudit();if(!b||!a)return;
  const rk=rkOf(segOf(a));const res=shownOf(a).filter(r=>{const o=r.outcome;return FILT==='all'||(FILT==='scored'&&/Fail|^Pass$/.test(o))||(FILT==='fail'&&/Fail/.test(o))||(FILT==='crit'&&isCrit(r.id))||(FILT==='warn'&&ruleCheck(r).length)||(FILT==='review'&&(r.human_review||r.g7_screen||r.transcript_risk||r.confidence==='Low'))||(FILT==='na'&&/^(NA|Needs CRM)$/.test(o))});
  b.innerHTML=res.length?res.map(r=>{const d=ROWDEF(r.id)||{};const w=ruleCheck(r);const seg=segOf(a);return `<tr class="${/^NA$/.test(r.outcome)?'dim':''}"><td class="id">${esc(r.id)}${isCrit(r.id)?'<div class="crit">CRITICAL</div>':''}</td>
    <td><details class="fx"><summary>${esc(d.check||r.id)}</summary><dl><dt>Applies</dt><dd>${esc(d.applies)}</dd><dt>Counts towards</dt><dd>${esc(bauTxt(d))}</dd><dt>Checks</dt><dd>${esc(d.purpose)}</dd><dt>Pass when</dt><dd>${(d.passWhen||[]).map(x=>`<div>• ${esc(x)}</div>`).join('')}</dd><dt>Fail when</dt><dd>${(d.failWhen||[]).map(x=>`<div>• ${esc(x)}</div>`).join('')}</dd>${d.na&&d.na!=='-'?`<dt>NA</dt><dd>${esc(d.na)}</dd>`:''}<dt>Allowed outcomes</dt><dd>${esc(d.allowed)}</dd></dl></details><div class="note">${esc(formLine(r.id,rk)||grp(r.id))}</div></td>
    <td>${esc(r.applies||'—')}</td><td>${stamp(r.outcome)}${r.confidence?`<div class="note">${esc(r.confidence)} confidence</div>`:''}</td>
    <td>${w.length?w.map(x=>`<div class="warn">⚠ ${esc(x)}</div>`).join(''):'<span class="ok">✓</span>'}</td>
    <td>${esc(r.auditor_judges||'')}${r.reasoning?`<div class="note">${esc(r.reasoning)}</div>`:''}<div>${(r.rules_applied||[]).map(x=>`<span class="tag">${esc(x)}</span>`).join('')}${r.g7_screen?'<span class="tag">G7-screen</span>':''}${r.transcript_risk?'<span class="tag">Transcript risk</span>':''}</div></td>
    <td>${r.evidence?`<q>${esc(r.evidence)}</q>`:''} <span class="ts">${esc(r.timestamp||'')}</span></td></tr>`}).join(''):'<tr><td colspan="7" class="empty">No rows match this filter.</td></tr>'}
const cl=s=>String(s??'').replace(/[\t\n\r]+/g,' ');
function rubricTsv(a){const seg=segOf(a);return['#\tCheck\tApplies?\tOutcome\tRule check\tAuditor judges\tEvidence (quote + time)',...shownOf(a).map(r=>[r.id,checkName(r.id),r.applies,r.outcome,ruleCheck(r).join('; ')||'OK',r.auditor_judges,(r.evidence||'')+(r.timestamp?' ['+r.timestamp+']':'')].map(cl).join('\t'))].join('\n')}

/* ---------- xlsx ---------- */
function loadScript(src){return new Promise((ok,no)=>{const e=document.createElement('script');e.src=src;e.onload=ok;e.onerror=()=>no(new Error('Could not load '+src.split('/').pop()));document.head.appendChild(e)})}
async function downloadXlsx(btn){const err=$('#xlsxErr');err.textContent='';
  if(!downloads){err.textContent='Downloads are not available in this view. Use “Copy as rows” instead.';return}
  try{if(!window.XLSX)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    const a=viewAudit(),seg=segOf(a),rk=rkOf(seg),sc=scoreOf(scored(a),rk),wb=XLSX.utils.book_new();
    const add=(name,aoa,w)=>{const ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=w.map(x=>({wch:x}));XLSX.utils.book_append_sheet(wb,ws,name)};
    add('Summary',[['Presale auto QA: filled rubric'],['Call ID',S.vars.CALL_ID],['Audit date',S.vars.AUDIT_DATE||today()],['Coach',S.vars.COACH||''],['Store',S.vars.STORE||''],['Prompt version',S.ver||VERSION],['Audit shown',AV==='latest'&&S.latest?'After calibration':'Baseline'],['Consultation route',seg],['Transcript language',a.language||S.vars.TRANSCRIPT_LANGUAGE||''],['Audit score (marks)',sc.bau?`${sc.bau.earned} / ${sc.bau.possible}`:''],['Critical fails',shownOf(a).filter(r=>r.outcome==='Critical Fail').map(r=>r.id).join(', ')||'None'],['Rule warnings',shownOf(a).filter(r=>ruleCheck(r).length).length],...(S.cmp?(()=>{const CR=S.cmp.rows.filter(r=>onForm(r.id,rk)),b=conf(CR,'base'),n=conf(CR,'cur');return[['Recall (form checks): true pass ÷ (true pass + false fail)',`${fmtP(b.recall)} → ${fmtP(n.recall)}`],['Specificity: true fail ÷ (true fail + false pass)',`${fmtP(b.spec)} → ${fmtP(n.spec)}`],['True pass / false fail / true fail / false pass (now)',`${n.tp} / ${n.fn} / ${n.tn} / ${n.fp}`]]})():[]),['Parts lost',sc.bau?sc.bau.lost.map(i=>i.pno+' '+lineName(i)).join('; ')||'None':'']],[34,50]);
    add('Presale rubric',[['#','Parameter','Check','Applies?','Outcome','Rule check','Auditor judges','Evidence (quote + time)','Auto QA reasoning','Confidence','Applies when (fixed)','Pass when (fixed)','Fail when (fixed)','NA condition (fixed)','Allowed outcomes (fixed)','Data inputs (fixed)','Critical (this route)','Parameter (this route)'],
      ...shownOf(a).map(r=>{const d=ROWDEF(r.id)||{};return[r.id,rk?formLine(r.id,rk):d.section||'',(d.check||'')+(isCrit(r.id,rk)?' (Critical)':''),r.applies||'',r.outcome||'',ruleCheck(r).map(x=>'⚠ '+x).join('; ')||'OK',r.auditor_judges||'',(r.evidence||'')+(r.timestamp?' ['+r.timestamp+']':''),r.reasoning||'',r.confidence||'',d.applies||'',(d.passWhen||[]).join('\n'),(d.failWhen||[]).join('\n'),d.na||'',d.allowed||'',(d.inputs||[]).join(', '),rk?(isCrit(r.id,rk)?'Yes':'No'):'',rk?lineOf(r.id,rk).map(i=>`${i.pno} ${lineName(i)} (${i.w})`).join('; ')||'Not on the form':'']})],[7,26,34,12,13,30,40,45,45,10,40,60,60,30,24,40,10,40]);
    if(sc.bau)add('Audit score',[['Audit score · '+sc.bau.earned+' / '+sc.bau.possible+' marks'],['#','Category','Parameter','What to check','Status','Marks','Framework checks','Failed checks'],...sc.bau.items.map(i=>[i.pno,i.cat,i.par,i.subs.join('\n'),stTxt(i)+(i.state==='Needs CRM'?' (needs CRM data)':''),`${i.got} / ${i.w}`,i.rows.join(', '),i.bad.join(', ')]),['','','Total','',sc.bau.pct+'%',`${sc.bau.earned} / ${sc.bau.possible}`,'','']],[6,18,34,60,22,9,30,16]);
    if(S.cmp){add('Auto vs manual',[['#','Check','Auto (baseline)','Manual','Auto (now)','Match','Verdict (baseline)','Verdict (now)','Error type','Manual comment','What was leaking','Condition fixed (CAL)'],...S.cmp.rows.filter(r=>onForm(r.id,rk)).map(r=>[r.id,checkName(r.id),r.base,r.manual,r.cur,r.cur===r.manual?'Yes':'No',vclass(r.base,r.manual),vclass(r.cur,r.manual),r.base===r.manual?'':(r.err||'Unresolved'),r.comment,r.leak||'',r.cal?`${r.cal}: ${RULES[r.cal]?.text||''}`:''])],[7,34,14,14,14,8,14,14,18,50,50,60]);
      add('Leaks & fixes',[['Iteration','Row','Auto → Manual','What was leaking','Diagnosis code','Condition before','Condition after (fix)','CAL rule','Re-audit','Result'],...S.log.filter(l=>l.t==='it'&&onForm(normId(l.row),rk)).reverse().map(l=>[l.n,`${l.row} ${l.sub}`,`${l.auto} → ${l.manual}`,l.diag,l.code?`${l.code} ${DIAG[l.code]||''}`:'',l.before,l.after,l.cal,l.re,l.result])],[9,30,24,50,30,45,55,10,14,30])}
    const rs=Object.values(RULES).sort((x,y)=>x.id.localeCompare(y.id,undefined,{numeric:true}));
    if(rs.length)add('Calibration rules',[['CAL ID','Row','Type','Rule','Status','From call','Date','Flags'],...rs.map(r=>[r.id,r.row,r.type,r.text,r.status,r.callId,r.date,(r.flags||[]).join(', ')])],[10,8,14,80,12,16,12,16]);
    const buf=XLSX.write(wb,{bookType:'xlsx',type:'array'});
    await downloads.save({filename:`Filled rubric ${String(S.vars.CALL_ID||'call').replace(/[\\/:*?"<>|]/g,'-')}.xlsx`,data:new Uint8Array(buf)});
    btn.textContent='Saved';setTimeout(()=>btn.textContent='Download filled rubric (.xlsx)',2200)}
  catch(e){if(e?.code==='declined')return;err.textContent=e?.code==='rate_limited'?'A save is already open: finish it, then try again.':'Could not create the file: '+(e?.message||e)}}


/* ---------- PDF report of the scoring ---------- */
const curCtx=()=>({a:viewAudit(),vars:S.vars,ver:S.ver||VERSION,cmp:S.cmp,log:S.log||[],kind:AV==='latest'&&S.latest?'After calibration':'Baseline'});
function reportHtml(ctx){ctx=ctx||curCtx();
  const a=ctx.a,seg=segOf(a),rk=rkOf(seg),all=shownOf(a),res=all.filter(r=>r.outcome),sc=scoreOf(res,rk),B=sc.bau,v=ctx.vars||{};
  const n=sc.pass+sc.normal_fail+sc.critical_fail,cfs=res.filter(r=>r.outcome==='Critical Fail'),nfs=res.filter(r=>r.outcome==='Normal Fail'),crm=res.filter(r=>r.outcome==='Needs CRM');
  const C={Pass:'#0a8f4e','Normal Fail':'#c77700','Critical Fail':'#d63333',NA:'#8a8f98','Needs CRM':'#5b5fc7'};
  const st=s=>`<span class="st" style="background:${C[s]||'#8a8f98'}">${esc(s||'—')}</span>`;
  const ev=r=>`${r.evidence?`<q>${esc(r.evidence)}</q>`:''}${r.timestamp?` <span class="ts">[${esc(r.timestamp)}]</span>`:''}`;
  const failRows=list=>list.length?`<table class="fails"><thead><tr><th style="width:44px">#</th><th style="width:150px">Check</th><th>What happened</th><th style="width:190px">Evidence</th></tr></thead><tbody>${list.map(r=>`<tr class="${r.outcome==='Critical Fail'?'cf':'nf'}"><td class="id">${esc(r.id)}</td><td>${esc(checkName(r.id))}${isCrit(r.id,rk)?'<div class="crit">CRITICAL</div>':''}<div class="mut">${esc(formLine(r.id,rk)||grp(r.id))}</div></td><td>${esc(r.auditor_judges||'')}${r.reasoning?`<div class="mut">${esc(r.reasoning)}</div>`:''}</td><td>${ev(r)}</td></tr>`).join('')}</tbody></table>`:'<p class="mut">None.</p>';
  const hrRows=res.filter(r=>r.human_review||r.g7_screen||r.transcript_risk||r.confidence==='Low');
  const whyRev=r=>[r.human_review&&'Marked for review',r.confidence==='Low'&&'Low confidence',r.transcript_risk&&'Transcript risk',r.g7_screen&&'Shown on screen, not heard'].filter(Boolean).join(' · ');
  const CRMV=new Set((RB.crm||[]).filter(x=>x.key).map(x=>x.var));const crmNeed=id=>{const d=ROWDEF(id)||{};return(d.inputs||[]).filter(x=>CRMV.has(x)&&!/^Consultation route$/.test(x)).join(', ')||'CRM record for this check'};
  const secs=[];for(const r of all){const g=grp(r.id);let o=secs.find(x=>x.g===g);if(!o)secs.push(o={g,c:{}});o.c[r.outcome||'Not filled']=(o.c[r.outcome||'Not filled']||0)+1}
  const facts=RB.facts.map(f=>({...f,...(a.call_facts||[]).find(x=>x.n===f.n)})).filter(f=>f.answer!=null&&f.answer!=='');
  const cmp=ctx.cmp?(()=>{const CR=ctx.cmp.rows.filter(r=>onForm(r.id,rk));if(!CR.length)return'';const b=conf(CR,'base'),c=conf(CR,'cur'),ab=acc(CR,'base'),an=acc(CR,'cur');const mm=CR.filter(r=>r.cur!==r.manual);
    return `<h2>Auto QA vs manual auditor</h2>
    <div class="kp">${[['Agreement',`${ab.all}% → ${an.all}%`,'baseline → now'],['Recall',`${fmtP(b.recall)} → ${fmtP(c.recall)}`,'true pass ÷ (true pass + false fail)'],['Specificity',`${fmtP(b.spec)} → ${fmtP(c.spec)}`,'true fail ÷ (true fail + false pass)'],['Now',`${c.tp} / ${c.fn} / ${c.tn} / ${c.fp}`,'true pass / false fail / true fail / false pass']].map(([l,x,s])=>`<div><small>${l}</small><b>${esc(x)}</b><span>${esc(s)}</span></div>`).join('')}</div>
    ${mm.length?`<h3>Still different from the manual auditor (${mm.length})</h3><table><thead><tr><th style="width:44px">#</th><th>Check</th><th style="width:90px">Auto now</th><th style="width:90px">Manual</th><th>Manual comment</th></tr></thead><tbody>${mm.map(r=>`<tr><td class="id">${esc(r.id)}</td><td>${esc(checkName(r.id))}</td><td>${st(r.cur)}</td><td>${st(r.manual)}</td><td>${esc(r.comment||'')}</td></tr>`).join('')}</tbody></table>`:'<p>Every check scored by both now matches the manual auditor.</p>'}
    ${ctx.log.some(l=>l.t==='it'&&onForm(normId(l.row),rk))?`<h3>Leaks found and conditions fixed</h3><table><thead><tr><th style="width:60px">Row</th><th>What was leaking</th><th>Condition fixed</th><th style="width:70px">Rule</th></tr></thead><tbody>${ctx.log.filter(l=>l.t==='it'&&onForm(normId(l.row),rk)).reverse().map(l=>`<tr><td class="id">${esc(l.row)}</td><td>${esc(l.diag||'')}</td><td>${esc(l.after||'')}</td><td>${esc(l.cal||'')}</td></tr>`).join('')}</tbody></table>`:''}`})():'';
  const head=[['Call',v.CALL_ID],['Coach',v.COACH],['Store',v.STORE],['Customer',v.CUSTOMER_NAME],['Audit date',v.AUDIT_DATE||today()],['QA',v.QA_NAME],['Route',seg||'Not set'],['Language',a.language||v.TRANSCRIPT_LANGUAGE],['Prompt',ctx.ver],['Audit shown',ctx.kind]].filter(x=>x[1]&&x[1]!=='UNKNOWN');
  return `<div class="rp"><style>
  .rp{width:700px;padding:0;color:#15181d;font:11px/1.45 Inter,'Noto Sans Devanagari',system-ui,sans-serif;background:#fff}
  .rp h1{font:600 21px 'Space Grotesk',Inter,sans-serif;margin:0 0 2px}.rp h2{font:600 14.5px 'Space Grotesk',Inter,sans-serif;margin:18px 0 7px;padding-top:4px;border-top:2px solid #15181d}.rp h3{font-size:12px;margin:12px 0 5px}
  .rp .mut{color:#5d636e;font-size:10px}.rp .meta{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 12px;margin:10px 0 12px}.rp .meta div small{display:block;color:#5d636e;font-size:9px;text-transform:uppercase;letter-spacing:.04em}.rp .meta div b{font-weight:600}
  .rp .top{display:grid;grid-template-columns:1.3fr 1fr 1fr 1fr;gap:8px}.rp .top>div,.rp .kp>div{border:1px solid #dfe2e7;border-radius:8px;padding:8px 10px}.rp small{color:#5d636e;font-size:9.5px}.rp .top b,.rp .kp b{display:block;font:600 17px 'Space Grotesk',Inter,sans-serif;margin:2px 0}.rp .top span,.rp .kp span{color:#5d636e;font-size:9.5px}
  .rp .res.bad{background:#fdecec;border-color:#d63333}.rp .res.bad b{color:#b32121}.rp .res.good{background:#e8f6ee;border-color:#0a8f4e}.rp .res.good b{color:#0a7040}
  .rp .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  .rp table{width:100%;border-collapse:collapse;margin:4px 0}.rp th{text-align:left;font-size:9.5px;color:#5d636e;font-weight:600;border-bottom:1px solid #c9cdd4;padding:4px 5px}.rp td{border-bottom:1px solid #eceef1;padding:4px 5px;vertical-align:top}.rp tr{page-break-inside:avoid;break-inside:avoid}.rp .bauT td{border-bottom:1px solid #dfe2e7}
  .rp .id{font-weight:600;white-space:nowrap}.rp .crit{display:block;margin-top:1px;font-size:8px;font-weight:700;color:#b32121;letter-spacing:.04em}.rp .st{display:inline-block;color:#fff;border-radius:4px;padding:1px 6px;font-size:9.5px;font-weight:600;white-space:nowrap}
  .rp q{font-style:italic}.rp q:before,.rp q:after{content:'"'}.rp .ts{color:#5d636e;font-size:9.5px}.rp .num{text-align:right}.rp .blk{page-break-inside:avoid;break-inside:avoid}.rp .lost{color:#b32121;font-weight:600}.rp .ok{color:#0a7040;font-weight:600}
  .rp .top{grid-template-columns:1fr 1fr}.rp .top .hl{background:#eef4ff;border-color:#4b6bd6}.rp .top .bad{background:#fdecec;border-color:#d63333}.rp .top .warnb{background:#fff4e0;border-color:#c77700}.rp .top b span{font-size:inherit;color:inherit}.rp .top b .cfc,.rp .cfc{color:#b32121}.rp .top b .nfc,.rp .nfc{color:#a35f00}.rp .nfc{color:#a35f00}
  .rp .explain{border:1px solid #dfe2e7;border-left:4px solid #4b6bd6;border-radius:8px;padding:8px 12px;margin:10px 0 4px;background:#fafbfc}.rp .explain p{margin:4px 0}
  .rp tr.cf td{background:#fdecec}.rp tr.nf td{background:#fff4e0}.rp tr.lostr td{background:#fdf3f3}.rp h2.cfh{color:#b32121;border-top-color:#d63333}.rp h2.nfh{color:#a35f00;border-top-color:#c77700}.rp ul{margin:4px 0;padding-left:18px}
  .rp .foot{margin-top:16px;color:#5d636e;font-size:9px;border-top:1px solid #dfe2e7;padding-top:6px}
  </style>
  <h1>Traya in-store Auto-QA report</h1><div class="mut">FINAL In-Store Auto-QA Framework (14 Dec) · generated ${esc(new Date(ctx.created||Date.now()).toLocaleString())}</div>
  <div class="meta">${head.map(([l,x])=>`<div><small>${esc(l)}</small><b>${esc(x)}</b></div>`).join('')}</div>
  <div class="top blk">
    <div class="hl"><small>Audit score</small><b>${B?`${B.earned} / ${B.possible}`:'–'}</b><span>${B?`marks · ${B.lost.length} part${B.lost.length===1?'':'s'} lost`:'Route not set, so no form applies'}</span></div>
    <div class="${sc.critical_fail?'bad':sc.normal_fail?'warnb':''}"><small>Fails</small><b><span class="cfc">${sc.critical_fail} critical</span> · <span class="nfc">${sc.normal_fail} normal</span></b><span>${hrRows.length} need human review · ${crm.length} need CRM · ${sc.na} NA</span></div></div>
  ${B?`  <h2>Audit score</h2>
  <table class="bauT"><thead><tr><th style="width:32px">#</th><th style="width:140px">Parameter</th><th>What to check</th><th style="width:100px">Status</th><th class="num" style="width:52px">Marks</th></tr></thead><tbody>${B.items.map(i=>`<tr class="${stTxt(i)==='Critical Fail'?'cf':stTxt(i)==='Fail'?'nf':''}${i.last?'':' pcont'}">${i.first?`<td class="id" rowspan="${i.span}">${esc(i.pno)}</td><td rowspan="${i.span}"><b>${esc(i.par)}</b></td>`:''}<td class="mut">${esc(i.subs.join(' · ').slice(0,200))}<div>Checks: ${esc(i.rows.join(', '))}</div></td><td>${stCell(i)}</td><td class="num">${i.got} / ${i.w}</td></tr>`).join('')}<tr><td></td><td colspan="2"><b>Total</b></td><td><b>${B.pct}%</b></td><td class="num"><b>${B.earned} / ${B.possible}</b></td></tr></tbody></table>`:''}
  <h2 class="cfh">Critical fails (${cfs.length})</h2>${failRows(cfs)}
  <h2 class="nfh">Normal fails (${nfs.length})</h2>${failRows(nfs)}
  <h2>Needs human review (${hrRows.length})</h2><p class="mut">Checks the auto audit is not sure about: a QA should listen to these parts of the call before the result is final.</p>
  ${hrRows.length?`<table><thead><tr><th style="width:44px">#</th><th style="width:150px">Check</th><th style="width:84px">Auto outcome</th><th style="width:120px">Why review</th><th>Reasoning</th><th style="width:170px">Evidence</th></tr></thead><tbody>${hrRows.map(r=>`<tr><td class="id">${esc(r.id)}</td><td>${esc(checkName(r.id))}${isCrit(r.id,rk)?'<div class="crit">CRITICAL</div>':''}</td><td>${st(r.outcome)}</td><td>${esc(whyRev(r))}</td><td>${esc(r.reasoning||r.auditor_judges||'')}</td><td>${ev(r)}</td></tr>`).join('')}</tbody></table>`:'<p class="mut">None.</p>'}
  ${(a.transcript_issues||[]).filter(x=>x&&!/^none$/i.test(x)).length?`<h3>Transcript issues</h3><ul>${a.transcript_issues.filter(x=>x&&!/^none$/i.test(x)).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
  <h2>Needs CRM information (${crm.length})</h2><p class="mut">Checks that turn on CRM data the transcript cannot show. They are left out of both scores until the CRM data is added and the call is filled again.</p>
  ${crm.length?`<table><thead><tr><th style="width:44px">#</th><th style="width:160px">Check</th><th style="width:190px">CRM data needed</th><th>What the transcript shows</th></tr></thead><tbody>${crm.map(r=>`<tr><td class="id">${esc(r.id)}</td><td>${esc(checkName(r.id))}${isCrit(r.id,rk)?'<div class="crit">CRITICAL</div>':''}</td><td>${esc(crmNeed(r.id))}</td><td>${esc(r.auditor_judges||r.reasoning||'')}${ev(r)?`<div>${ev(r)}</div>`:''}</td></tr>`).join('')}</tbody></table>`:'<p class="mut">None.</p>'}
  ${(a.crm_variable_risks||[]).length?`<h3>CRM data that looks wrong or missing</h3><ul>${a.crm_variable_risks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
  <h2>Filled rubric: every scored check on the form</h2><table><thead><tr><th style="width:44px">#</th><th style="width:170px">Check</th><th style="width:84px">Outcome</th><th>Auditor judges</th><th style="width:200px">Evidence</th></tr></thead><tbody>${all.filter(r=>r.outcome&&r.outcome!=='NA').map(r=>`<tr class="${r.outcome==='Critical Fail'?'cf':r.outcome==='Normal Fail'?'nf':''}"><td class="id">${esc(r.id)}</td><td>${esc(checkName(r.id))}${isCrit(r.id,rk)?'<div class="crit">CRITICAL</div>':''}</td><td>${st(r.outcome)}</td><td>${esc(r.auditor_judges||'')}</td><td>${ev(r)}</td></tr>`).join('')}</tbody></table>
  <p class="mut">NA (not applicable on this visit): ${esc(all.filter(r=>r.outcome==='NA').map(r=>r.id).join(', ')||'none')}${all.some(r=>!r.outcome)?` · Not filled: ${esc(all.filter(r=>!r.outcome).map(r=>r.id).join(', '))}`:''}</p>
  ${cmp}
  <div class="foot">Scored by Auto QA with prompt ${esc(ctx.ver)}. Only the checks that count towards the audit score are shown. Evidence is quoted as transcribed, with an English gloss where it is not English.</div></div>`}
/* builds the report PDF from a report context; one at a time (PDF_Q) so batches of many calls stay light */
let PDF_Q=Promise.resolve();
function makePdf(ctx,q){const job=PDF_Q.then(()=>makePdf0(ctx,q));PDF_Q=job.catch(()=>{});return job}
async function makePdf0(ctx,q={sc:1.4,jpg:0.72}){let host=null;
  try{if(!window.html2canvas)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
    if(!window.jspdf)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    if(q.png&&!window.pako)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pako/2.1.0/pako.min.js');
    if(q.png&&!window.UPNG)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/upng-js/2.1.0/UPNG.min.js');
    await document.fonts?.ready;
    host=document.createElement('div');host.style.cssText='position:absolute;left:0;top:0;width:700px;background:#fff;z-index:-1;pointer-events:none';host.innerHTML=reportHtml(ctx);document.body.appendChild(host);
    const el=host.firstElementChild,top0=el.getBoundingClientRect().top;
    /* safe places to cut a page: the bottom of every table row, block and heading */
    const cuts=[...el.querySelectorAll('tr:not(.pcont),.blk,h2,h3,p,.meta,.foot')].map(x=>x.getBoundingClientRect().bottom-top0).concat(el.offsetHeight).sort((a,b)=>a-b);
    const heads=[...el.querySelectorAll('h2,h3')].map(x=>x.getBoundingClientRect().top-top0);
    const SC=q.sc,cv=await html2canvas(el,{scale:SC,backgroundColor:'#ffffff',useCORS:true,scrollX:0,scrollY:-window.scrollY,windowWidth:700,width:700,height:el.offsetHeight});
    const {jsPDF}=window.jspdf,pdf=new jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
    const M=10,PW=210-2*M,PH=297-2*M-6,pxPerMm=700/PW,pageH=PH*pxPerMm;
    let y=0,page=0;const total=el.offsetHeight;
    while(y<total-1){let end=Math.min(y+pageH,total);
      if(end<total){let c=cuts.filter(v=>v>y+40&&v<=end).pop();if(c==null)c=end;
        const h=heads.find(t=>t>y+40&&t<c&&c-t<60);if(h!=null)c=h-2;end=c}
      const sl=document.createElement('canvas');sl.width=cv.width;sl.height=Math.ceil((end-y)*SC);
      sl.getContext('2d').drawImage(cv,0,Math.floor(y*SC),cv.width,sl.height,0,0,cv.width,sl.height);
      if(page)pdf.addPage();
      if(q.png){/* text pages: a small palette PNG keeps text sharp at a fraction of the JPEG size */const im=sl.getContext('2d').getImageData(0,0,sl.width,sl.height);
        const png=UPNG.encode([im.data.buffer],sl.width,sl.height,q.colors);pdf.addImage(new Uint8Array(png),'PNG',M,M,PW,(end-y)/pxPerMm,undefined,'FAST')}
      else pdf.addImage(sl.toDataURL('image/jpeg',q.jpg),'JPEG',M,M,PW,(end-y)/pxPerMm,undefined,'FAST');
      page++;y=end}
    const n=pdf.getNumberOfPages(),cid=String(ctx.vars?.CALL_ID||'').slice(0,60);for(let k=1;k<=n;k++){pdf.setPage(k);pdf.setFontSize(8);pdf.setTextColor(120);pdf.text(`Auto-QA report · ${cid} · page ${k} of ${n}`,M,297-6)}
    return pdf.output('arraybuffer')}
  finally{host?.remove()}}

/* ---------- speaker pass: who said each line, labelled once per call, corrected by QA, trained by the team ---------- */
const SPK={C:'Coach',K:'Customer',S:'Other staff',O:'Other person','?':'Unclear'},SPK_ORDER=['C','K','S','O','?'],SPKUI={C:'Receptionist / coach',K:'Customer',S:'Other staff',O:'Other person','?':'Unclear'};
let SPK_TRAIN=true;/* training stage: speakers are reviewed and confirmed before any rubric is filled */
const spkAcc=sp=>{if(!sp?.codes)return null;const a=sp.auto||sp.codes,c=sp.codes,sg=new Set((sp.split||[]).map(x=>(Array.isArray(x)?x[0]:x)-1));let r=0;for(let k=0;k<c.length;k++)if(a[k]===c[k]&&!(sp.parts?.[k]&&!sg.has(k)))r++;return{right:r,total:c.length,pct:c.length?Math.round(r/c.length*1000)/10:0}};
let SPK_MSG='',SPK_PROMPT_DEFAULT='',SPK_PROMPT='',SPK_RULES=[],SPK_EX=[],SPK_FILT='all',SPK_BUSY=false,SPK_LEARNED=0;
const hashT=t=>{let h=0;const x=String(t||'');for(let i=0;i<x.length;i++)h=(h*31+x.charCodeAt(i))>>>0;return h.toString(36)+':'+x.length};
const spkVer=()=>'S-v1'+(SPK_RULES.filter(r=>r.status==='Adopted').length?'+'+SPK_RULES.filter(r=>r.status==='Adopted').length+' rules':'');
function tLines(t){const out=[];String(t||'').split('\n').forEach((raw,i)=>{const s0=raw.trim();if(!s0||/^\[(Transcript:|No coach|Speakers labelled)/.test(s0))return;
  const m=s0.match(/^\[([^\]]+)\]\s*(.*)$/);let ts='',rest=s0;if(m){ts=m[1];rest=m[2]}if(!rest||/^\(no speech transcribed/.test(rest))return;
  const sm=rest.match(/^([^:\[\]{}]{1,24}):\s+(.*)$/);let sp='',text=rest;if(sm&&/^(coach|customer|agent|client|caller|staff|speaker|spk|other|unclear|कोच|ग्राहक|कस्टमर|s\d|speaker ?\d)/i.test(sm[1].trim())){sp=sm[1].trim();text=sm[2]}
  out.push({i,ts,sp,text})});return out}
const spkValid=st=>!!(st?.spk&&st.spk.hash===hashT(st.transcript)&&st.spk.codes);
const fromFileLabel=sp=>{const r=roleName(sp);return r==='Coach'?'C':r==='Customer'?'K':''};
/* the transcript every audit reads: each line carries its speaker */
function labelledTranscript(st){const t=st.transcript||'';if(!spkValid(st))return t;const L=tLines(t),by={};L.forEach((x,k)=>by[x.i]=k);const c=st.spk.codes,ed=st.spk.edited||'';
  const head=`[Speakers labelled once per call by the speaker pass (${st.spk.ver||'S-v1'})${ed.includes('1')?', corrected by QA where marked':''}: Coach, Customer, Other staff, Other person, Unclear. Trust these labels; for Unclear lines decide from content and tag Transcript risk.]`;
  const out=[head];t.split('\n').forEach((raw,i)=>{if(/^\s*\[No coach \/ customer labels/.test(raw))return;const k=by[i];if(k==null){out.push(raw);return}const x=L[k],pt=st.spk.parts?.[k],tag=`${x.ts?'['+x.ts+'] ':''}`;if(pt&&pt.at>0&&pt.at<x.text.length){const[a,b2]=spkCut(x.text,pt.at);out.push(`${tag}${SPK[c[k]]||'Unclear'} (QA): ${a}`);out.push(`${tag}${SPK[pt.code]||'Unclear'} (QA): ${b2}`);return}out.push(`${tag}${SPK[c[k]]||'Unclear'}${ed[k]==='1'?' (QA)':''}: ${x.text}`)});return out.join('\n')}
const SPK_TASK=n=>`\n\nAPP TASK (SPEAKER PASS). Label all ${n} numbered lines. Reply with ONE compact JSON object, nothing else:
{"speakers":[[1,"C","H"],[2,"K","M"]],"voices":"one line: how many voices you heard and how you told them apart","split":[[line number,"the first 2-6 words where the second person starts, copied exactly from the line","code of that second person"]],"notes":["short notes on lines you were unsure of"]}
Codes: C Coach, K Customer, S Other staff, O Other person, ? Unclear. Confidence: H high, M medium, L low. One entry per line, in order, every line from 1 to ${n}.`;
function spkRulesTxt(){const a=SPK_RULES.filter(r=>r.status==='Adopted');return a.length?a.map(r=>`${r.id}. ${r.text}`).join('\n'):'(none yet)'}
function spkExTxt(){const by={};for(const e of SPK_EX)(by[e.call]=by[e.call]||[]).push(e);const calls=Object.values(by);const ex=[];for(let i=0;ex.length<60&&calls.some(l=>l.length>i);i++)for(const l of calls){const e=l[l.length-1-i];if(e&&ex.length<60)ex.push(e)}return ex.length?ex.map(e=>e.split?`- Line: "${String(e.text).slice(0,220)}" holds TWO speakers: "${String(e.a).slice(0,120)}" = ${SPK[e.ac]}, then "${String(e.b).slice(0,120)}" = ${SPK[e.bc]}`:`- Before: "${String(e.prev||'').slice(0,140)}" [${SPK[e.prevC]||'?'}] → Line: "${String(e.text).slice(0,200)}" = ${SPK[e.to]} (the pass said ${SPK[e.from]||'?'})${e.note?' · '+e.note:''}`).join('\n'):'(none yet)'}
function spkInput(st){const L=tLines(st.transcript);const num=L.map((x,k)=>`{${k+1}} ${x.ts?'['+x.ts+'] ':''}${x.sp?'('+x.sp+') ':''}${x.text}`).join('\n');
  return{L,input:(SPK_PROMPT||SPK_PROMPT_DEFAULT).replace('{{SPEAKER_RULES}}',spkRulesTxt()).replace('{{SPEAKER_EXAMPLES}}',spkExTxt()).replace('{{TRANSCRIPT}}',num)+SPK_TASK(L.length)}}
async function runSpeakers(st,prog,ctl){const{L,input}=spkInput(st);if(!L.length)throw new Error('No transcript lines to label.');
  /* a file that already names Coach and Customer on almost every line needs no pass */
  const fl=L.map(x=>fromFileLabel(x.sp));if(fl.filter(Boolean).length>=L.length*0.9&&fl.includes('C')&&fl.includes('K')){st.spk={hash:hashT(st.transcript),codes:fl.map(c=>c||'?').join(''),conf:fl.map(c=>c?'H':'L').join(''),edited:'0'.repeat(L.length),ver:'file labels',at:Date.now(),voices:'Taken from the labels in the transcript file',notes:[],split:[]};return st.spk}
  if(!PROMPT&&!SPK_PROMPT_DEFAULT)throw new Error('The speaker prompt is still loading.');
  const j=await ask(input,prog,ctl);const codes=Array(L.length).fill('?'),conf=Array(L.length).fill('L');
  for(const e of(j.speakers||[])){const n=+(Array.isArray(e)?e[0]:e.n)-1;const c=String(Array.isArray(e)?e[1]:e.s||'').toUpperCase().slice(0,1);if(n>=0&&n<L.length&&SPK[c]){codes[n]=c;conf[n]=String((Array.isArray(e)?e[2]:e.c)||'M').toUpperCase().slice(0,1)}}
  /* a re-run never overwrites a label the QA team corrected */
  const old=spkValid(st)?st.spk:null,ed=Array(L.length).fill('0');const auto=codes.join('');const keepParts={};if(old)for(let k=0;k<L.length;k++)if((old.edited||'')[k]==='1'){codes[k]=old.codes[k];conf[k]='H';ed[k]='1';if(old.parts?.[k])keepParts[k]=old.parts[k]}
  st.spk={hash:hashT(st.transcript),codes:codes.join(''),conf:conf.join(''),edited:ed.join(''),auto,ver:spkVer(),at:Date.now(),voices:String(j.voices||'').slice(0,300),notes:(j.notes||[]).slice(0,12).map(x=>String(x).slice(0,240)),split:(j.split||[]).slice(0,80).map(x=>Array.isArray(x)?[+x[0],String(x[1]||'').slice(0,80),String(x[2]||'').toUpperCase().slice(0,1)]:+x),parts:keepParts,keep:{}};return st.spk}
async function spkRunHere(){if(SPK_BUSY)return;SPK_MSG='';readForm();if(!S.transcript.trim()){$('#spkInfo').textContent='Add a transcript first.';return}if(!sample){$('#spkInfo').textContent='Asking Claude is not available in this view: open the page on claude.ai.';return}
  SPK_BUSY=true;renderSpeakers();const pr=$('#spkProg');pr.classList.add('pulse');
  try{await runSpeakers(S,t=>pr.textContent='Identifying speakers… '+t);if(!S.vars.CALL_ID){S.vars.CALL_ID='CALL-'+Date.now().toString(36).toUpperCase();fillForm()}await saveCall()}
  catch(e){SPK_MSG='Could not label speakers: '+(e.message||e)}finally{SPK_BUSY=false;pr.classList.remove('pulse');pr.textContent='';renderSpeakers();tInfo()}}
let spkSaveT=null;
/* lines that hold two speakers: where the second one starts (pass suggestion) and the split the QA team made */
function spkSug(sp,L){const m={};for(const x of(sp?.split||[])){const n=Array.isArray(x)?x[0]:x,k=n-1;if(!L[k])continue;let at=null,code='';if(Array.isArray(x)){const ph=String(x[1]||'').trim();code=SPK[x[2]]?x[2]:'';if(ph){const i=L[k].text.toLowerCase().indexOf(ph.toLowerCase());if(i>0)at=i}}m[k]={at,code}}return m}
const spkCut=(text,at)=>[text.slice(0,at).trim(),text.slice(at).trim()];
let SPK_PICK=null;
function spkSplit(k,at,code2){if(!spkValid(S))return;const L=tLines(S.transcript),x=L[k];if(!x||!(at>0&&at<x.text.length))return;const sp=S.spk;sp.parts=sp.parts||{};
  const codes=sp.codes.split('');if(!code2)code2=codes[k]==='C'?'K':'C';sp.parts[k]={at,code:code2};if(sp.keep)delete sp.keep[k];if(!sp.auto)sp.auto=sp.codes;
  const ed=(sp.edited||'').padEnd(codes.length,'0').split('');ed[k]='1';sp.edited=ed.join('');if(sp.confirmed)sp.confirmed=null;SPK_PICK=null;spkSplitEx(k);spkSaveSoon()}
function spkSplitEx(k){const L=tLines(S.transcript),x=L[k],sp=S.spk,p=sp.parts?.[k];const i=SPK_EX.findIndex(e=>e.call===(S.vars.CALL_ID||'')&&e.line===k+1);if(!p){if(i>=0&&SPK_EX[i].split)SPK_EX.splice(i,1);return}
  const[a,b]=spkCut(x.text,p.at);const ex={call:S.vars.CALL_ID||'',line:k+1,text:x.text,prev:L[k-1]?.text||'',prevC:sp.codes[k-1]||'',next:L[k+1]?.text||'',from:(sp.auto||sp.codes)[k],to:sp.codes[k],split:true,a,ac:sp.codes[k],b,bc:p.code,at:Date.now(),learned:false};if(i>=0)SPK_EX[i]=ex;else SPK_EX.push(ex)}
function spkUnsplit(k){const sp=S.spk;if(!sp?.parts?.[k])return;delete sp.parts[k];const ed=(sp.edited||'').split('');if((sp.auto||sp.codes)[k]===sp.codes[k])ed[k]='0';sp.edited=ed.join('');if(sp.confirmed)sp.confirmed=null;spkSplitEx(k);spkSaveSoon()}
function spkKeep(k){const sp=S.spk;sp.keep=sp.keep||{};sp.keep[k]=true;SPK_PICK=null;spkSaveSoon()}
function spkSet2(k,c){const p=S.spk?.parts?.[k];if(!p)return;p.code=c;if(S.spk.confirmed)S.spk.confirmed=null;spkSplitEx(k);spkSaveSoon()}
function spkSaveSoon(){clearTimeout(spkSaveT);spkSaveT=setTimeout(async()=>{await saveCall();if(db)try{await db.doc('meta/spk_examples').set({items:SPK_EX.slice(-400)})}catch(_){}},600);renderSpeakers(true);renderPipeline()}
function spkSet(k,c){if(!spkValid(S))return;if(S.spk.confirmed){S.spk.confirmed=null}const L=tLines(S.transcript);const codes=S.spk.codes.split(''),ed=(S.spk.edited||'0'.repeat(codes.length)).padEnd(codes.length,'0').split('');const from=S.spk.auto?.[k]??codes[k];
  if(!S.spk.auto)S.spk.auto=S.spk.codes;codes[k]=c;ed[k]=c===S.spk.auto[k]?'0':'1';S.spk.codes=codes.join('');S.spk.edited=ed.join('');
  /* every correction is a training example for the whole team */
  if(c!==S.spk.auto[k]){const ex={call:S.vars.CALL_ID||'',line:k+1,text:L[k]?.text||'',prev:L[k-1]?.text||'',prevC:codes[k-1]||'',next:L[k+1]?.text||'',from:S.spk.auto[k],to:c,at:Date.now(),learned:false};
    const i=SPK_EX.findIndex(e=>e.call===ex.call&&e.line===ex.line);if(i>=0)SPK_EX[i]=ex;else SPK_EX.push(ex)}
  else{const i=SPK_EX.findIndex(e=>e.call===(S.vars.CALL_ID||'')&&e.line===k+1);if(i>=0)SPK_EX.splice(i,1)}
  clearTimeout(spkSaveT);spkSaveT=setTimeout(async()=>{await saveCall();if(db)try{await db.doc('meta/spk_examples').set({items:SPK_EX.slice(-400)})}catch(_){}},600);renderSpeakers(true);renderPipeline()}
const SPK_LEARN_TASK=(items)=>`APP TASK (SPEAKER TRAINING). The QA team corrected the speaker pass on Traya in-store consultation transcripts (Hindi, Marathi, English, mixed). Each correction shows the line before, the line, the line after, what the pass said and the right speaker.
Propose at most 5 GENERAL rules that would have given the right speaker, written like the cues in the speaker prompt: short, testable, about what the line does, turn-taking, pronouns, verb gender, who is addressed or typical phrases in these languages. Never name one customer, store or call. Do not repeat or contradict an adopted rule. If a correction looks like a one-off slip, say so instead of making a rule.
Adopted rules:\n${spkRulesTxt()}\nCorrections:\n${items.map((e,i)=>`${i+1}. before: "${String(e.prev).slice(0,160)}" [${SPK[e.prevC]||'?'}] | line: "${String(e.text).slice(0,220)}" | after: "${String(e.next).slice(0,160)}" | ${e.split?`TWO speakers: "${String(e.a).slice(0,100)}" = ${SPK[e.ac]} then "${String(e.b).slice(0,100)}" = ${SPK[e.bc]}`:`pass said ${SPK[e.from]||'?'} → right: ${SPK[e.to]}`}`).join('\n')}
Reply with ONE JSON object: {"rules":[{"text":"the rule","why":"what it fixes","fixes":[1,2]}],"one_offs":[3]}`;
async function spkLearn(auto){const items=SPK_EX.filter(e=>!e.learned);if(!items.length){if(auto)return 0;SPK_MSG='No new corrections to learn from yet: change a label in the list first.';renderSpeakers();return}if(!sample)return;
  SPK_BUSY=true;renderSpeakers();const pr=$('#spkProg');pr.classList.add('pulse');
  try{const j=await ask(SPK_LEARN_TASK(items.slice(-60)),t=>pr.textContent='Learning from your corrections… '+t);let n=SPK_RULES.reduce((m,r)=>Math.max(m,+r.id.slice(4)||0),0);
    for(const r of(j.rules||[]).slice(0,5)){if(!r.text)continue;n++;SPK_RULES.push({id:'SPK-'+String(n).padStart(3,'0'),text:String(r.text).slice(0,400),why:String(r.why||'').slice(0,300),status:auto?'Adopted':'Proposed',auto:!!auto,date:today(),from:[...new Set(items.map(e=>e.call))].slice(0,5).join(', ')})}
    for(const e of items)e.learned=true;if(db){await db.doc('meta/spk_rules').set({rules:SPK_RULES});await db.doc('meta/spk_examples').set({items:SPK_EX.slice(-400)})}
    if(auto)return(j.rules||[]).length;
    SPK_MSG=(j.rules||[]).length?`${(j.rules||[]).length} rule${j.rules.length>1?'s':''} proposed below: adopt the ones that are right.`:'No general rule found: the corrections are kept as examples, which the speaker pass already uses.'}
  catch(e){SPK_MSG='Could not learn: '+(e.message||e);if(auto)return 0}finally{SPK_BUSY=false;pr.classList.remove('pulse');pr.textContent='';renderSpeakers()}}
async function spkConfirm(){if(!spkValid(S)||SPK_BUSY)return;const acc=spkAcc(S.spk);S.spk.confirmed={at:Date.now(),acc};const nCorr=[...(S.spk.edited||'')].filter(x=>x==='1').length;
  SPK_BUSY=true;renderSpeakers();const pr=$('#spkProg');pr.classList.add('pulse');pr.textContent='Saving and learning from your corrections…';let n=0;
  try{await saveCall();if(db)try{await db.doc('meta/spk_examples').set({items:SPK_EX.slice(-400)})}catch(_){}
    if((S.spk.role||'train')==='train'&&nCorr&&sample)n=await spkLearn(true)||0}finally{SPK_BUSY=false;pr.classList.remove('pulse');pr.textContent=''}
  SPK_MSG=`Confirmed. The speaker pass got ${acc.right} of ${acc.total} lines right (${acc.pct}%).${nCorr?` ${nCorr} correction${nCorr>1?'s':''} saved for training${n?`, ${n} new rule${n>1?'s':''} learned and adopted`:''}.`:''} ${SPK_TRAIN?'You can now fill the rubric for this call.':''}`;
  renderSpeakers();renderPipeline()}
async function spkRole(role){if(!spkValid(S))return;S.spk.role=role;await saveCall();renderSpeakers();renderPipeline()}
async function spkTrainSet(on){SPK_TRAIN=on;if(db)try{await db.doc('meta/spk_mode').set({training:on})}catch(_){}renderSpeakers();renderPipeline()}
async function spkRuleSet(id,status){const r=SPK_RULES.find(x=>x.id===id);if(!r)return;r.status=status;if(db)try{await db.doc('meta/spk_rules').set({rules:SPK_RULES})}catch(_){}renderSpeakers()}
function spkProgress(){const rows=IDX.filter(c=>c.spk);const tr=rows.filter(c=>c.spk.role!=='test'&&c.spk.conf),te=rows.filter(c=>c.spk.role==='test'&&c.spk.conf);
  const avg=l=>l.length?Math.round(l.reduce((t,c)=>t+(c.spk.acc?.pct||0),0)/l.length*10)/10:null;return{rows,tr,te,avgTr:avg(tr),avgTe:avg(te)}}
function renderSpeakers(keepScroll){const el=$('#spkOut');if(!el)return;const t=S.transcript||'';const info=$('#spkInfo');
  const pend=SPK_EX.filter(e=>!e.learned).length,prop=SPK_RULES.filter(r=>r.status==='Proposed');$('#spkLearn').disabled=SPK_BUSY||!pend;$('#spkLearn').textContent=`Learn from corrections${pend?` (${pend})`:''}`;$('#spkRun').disabled=SPK_BUSY||!t.trim();
  const P2=spkProgress();
  const progress=`<div class="card" style="margin:0 0 12px;background:var(--gs)"><div class="row" style="justify-content:space-between"><b>Speaker training</b><label class="note" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="spkTrainT" ${SPK_TRAIN?'checked':''} style="width:16px;height:16px;min-height:0;padding:0"> Training stage: confirm speakers before any rubric is filled</label></div>
    <p class="note" style="margin:6px 0 0">Training transcripts confirmed: <b>${P2.tr.length}</b>${P2.avgTr!=null?` · the pass got <b>${P2.avgTr}%</b> of lines right before your corrections`:''} · Test transcripts confirmed: <b>${P2.te.length}</b>${P2.avgTe!=null?` · accuracy on tests <b>${P2.avgTe}%</b>`:''} · ${SPK_RULES.filter(r=>r.status==='Adopted').length} rules · ${SPK_EX.length} corrected lines</p>
    ${P2.tr.length+P2.te.length?`<p class="note" style="margin:4px 0 0">${[...P2.tr,...P2.te].sort((a,b)=>a.spk.conf-b.spk.conf).map(c=>`${esc(c.id)} ${c.spk.role==='test'?'(test)':''} ${c.spk.acc?.pct??'–'}%`).join(' → ')}</p>`:''}</div>`;
  const train=`<details class="more" style="margin-top:12px"${prop.length?' open':''}><summary>Rules and prompt · ${SPK_RULES.filter(r=>r.status==='Adopted').length} rules adopted · ${SPK_EX.length} corrected lines saved${prop.length?` · <b>${prop.length} to review</b>`:''}</summary>
    <p class="note" style="margin:6px 0">Every label you change is saved as an example and sent with the next speaker pass. When you confirm a training transcript, Claude turns your corrections into general rules and adopts them; reject any that are wrong.</p>
    ${SPK_RULES.length?`<table class="stack"><thead><tr><th>Rule</th><th>Text</th><th>Status</th></tr></thead><tbody>${SPK_RULES.slice().reverse().map(r=>`<tr><td class="id">${esc(r.id)}</td><td>${esc(r.text)}${r.why?`<div class="note">${esc(r.why)}</div>`:''}</td><td style="white-space:nowrap"><select data-spkrule="${esc(r.id)}">${['Proposed','Adopted','Rejected'].map(x=>`<option${x===r.status?' selected':''}>${x}</option>`).join('')}</select>${r.auto?'<div class="note">learned on confirm</div>':''}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">No rules yet.</p>'}
    <details class="more" style="margin-top:10px"><summary>View and edit the speaker prompt <span class="note">${SPK_PROMPT!==SPK_PROMPT_DEFAULT?'(edited in this browser)':''}</span></summary><textarea class="big" id="spkPromptTa" spellcheck="false" style="margin-top:8px;min-height:420px">${esc(SPK_PROMPT)}</textarea><div class="row" style="margin-top:6px"><button class="btn sm ghost" id="spkPReset" type="button"${SPK_PROMPT===SPK_PROMPT_DEFAULT?' disabled':''}>Reset to the saved version</button></div></details></details>`;
  if(!t.trim()){el.innerHTML=progress+train;if(info&&!SPK_BUSY)info.textContent=S.trimmed?'Transcript removed after the report went to Drive.':'Add a transcript to label its speakers.';return}
  if(!spkValid(S)){el.innerHTML=`${progress}<p class="note">${S.spk?'The transcript changed since the speakers were labelled: identify them again.':'Press “Identify speakers”. You then check every line, confirm, and only then fill the rubric.'}</p>${train}`;if(info&&!SPK_BUSY)info.textContent=SPK_MSG||'';return}
  const L=tLines(t),c=S.spk.codes,cf=S.spk.conf||'',ed=S.spk.edited||'',auto=S.spk.auto||c;const cnt=k=>[...c].filter(x=>x===k).length;const nEd=[...ed].filter(x=>x==='1').length;const conf=S.spk.confirmed;const role=S.spk.role||'train';
  if(info&&!SPK_BUSY)info.textContent=(SPK_MSG?SPK_MSG+' — ':'')+`${L.length} lines · ${SPK_ORDER.map(k=>`${SPKUI[k]} ${cnt(k)}`).join(' · ')}${nEd?` · ${nEd} corrected by you`:''} · ${S.spk.ver||''}`;
  const sug=spkSug(S.spk,L);const show=L.map((x,k)=>k).filter(k=>SPK_FILT==='all'||(SPK_FILT==='doubt'&&(c[k]==='?'||cf[k]==='L'||(sug[k]&&!(S.spk.keep||{})[k]&&!(S.spk.parts||{})[k])))||(SPK_FILT==='edited'&&ed[k]==='1')||SPK_FILT===c[k]);
  const col={C:'#0a7040',K:'#1d4ed8',S:'#8a5a00',O:'#6b21a8','?':'#b32121'};
  const parts=S.spk.parts||{},keep=S.spk.keep||{};
  const spkText=(k,L,sug)=>{const x=L[k],p=parts[k];if(SPK_PICK===k){let o='',last=0;for(const m of x.text.matchAll(/\S+/g)){o+=esc(x.text.slice(last,m.index));o+=m.index>0?`<button type="button" data-spkcut="${k}:${m.index}" style="border:1px dashed var(--line);background:none;border-radius:4px;padding:0 3px;cursor:pointer;font:inherit">${esc(m[0])}</button>`:esc(m[0]);last=m.index+m[0].length}return `<div class="note">Click the word where the second person starts:</div>${o}`}
    if(p){const[a,b]=spkCut(x.text,p.at);return `<div>${esc(a)}</div><div style="border-top:1px dashed var(--line);margin-top:4px;padding-top:4px">${esc(b)}</div>`}
    const g=sug[k];if(g&&g.at&&!keep[k])return `${esc(x.text.slice(0,g.at))}<b style="color:#b32121"> │ </b>${esc(x.text.slice(g.at))}`;return esc(x.text.slice(0,320))};
  const spkRowExtra=(k,L,sug)=>{const p=parts[k],g=sug[k];const link=(a,t)=>`<button type="button" class="btn sm ghost" ${a} style="padding:2px 8px;margin:4px 4px 0 0">${t}</button>`;
    if(SPK_PICK===k)return `<div>${link('data-spkpick="-1"','Cancel')}</div>`;
    if(p)return `<div class="note">Split into two speakers by you.</div><div>${link(`data-spkunsplit="${k}"`,'Undo split')}${link(`data-spkpick="${k}"`,'Split elsewhere')}</div>`;
    if(g&&!keep[k])return `<div class="note bad">May hold two speakers${g.at?`: the pass thinks ${esc(SPKUI[g.code]||'someone else')} starts at the │`:''}.</div><div>${g.at?link(`data-spksplit="${k}:${g.at}:${g.code||''}"`,'Split here'):''}${link(`data-spkpick="${k}"`,g.at?'Split elsewhere':'Choose where to split')}${link(`data-spkkeep="${k}"`,'Keep as one line')}</div>`;
    return `<div style="margin-top:2px"><button type="button" class="linkb note" data-spkpick="${k}" style="font-size:12px">split line</button></div>`};
  const btn2=(k,x)=>{const cur=parts[k]?.code;return `<button type="button" data-spkset2="${k}:${x==='?'?'U':x}" aria-pressed="${cur===x}" style="padding:3px 8px;font-size:12px;border-radius:6px;border:1px solid ${cur===x?col[x]:'var(--line)'};background:${cur===x?col[x]:'transparent'};color:${cur===x?'#fff':'inherit'};cursor:pointer">${x==='C'?'Receptionist':x==='K'?'Customer':x==='S'?'Other staff':x==='O'?'Other':'Unclear'}</button>`};
  const btn=(k,x)=>`<button type="button" data-spkset="${k}:${x==='?'?'U':x}" aria-pressed="${c[k]===x}" style="padding:3px 8px;font-size:12px;border-radius:6px;border:1px solid ${c[k]===x?col[x]:'var(--line)'};background:${c[k]===x?col[x]:'transparent'};color:${c[k]===x?'#fff':'inherit'};cursor:pointer">${x==='C'?'Receptionist':x==='K'?'Customer':x==='S'?'Other staff':x==='O'?'Other':'Unclear'}</button>`;
  el.innerHTML=`${progress}
   <div class="row" style="margin-bottom:8px"><span class="note">This transcript is for</span><div class="chips" style="margin:0">${[['train','Training'],['test','Test']].map(([k,l])=>`<button data-spkrole="${k}" aria-pressed="${role===k}">${l}</button>`).join('')}</div>
     <button class="btn ${conf?'ghost':''}" id="spkConfirm" type="button"${SPK_BUSY?' disabled':''}>${conf?`✓ Confirmed · pass was ${conf.acc.pct}% right`:`Confirm speakers${nEd?` (${nEd} corrected)`:''}`}</button>
     ${SPK_TRAIN&&!conf?'<span class="note bad">The rubric can be filled once you confirm.</span>':''}</div>
   ${S.spk.voices?`<p class="note" style="margin:0 0 6px">${esc(S.spk.voices)}</p>`:''}<div class="chips" id="spkFilt" style="margin-bottom:8px">${[['all','All lines'],['doubt','Unclear & low confidence'],['edited','Corrected'],['C','Receptionist / coach'],['K','Customer'],['S','Other staff'],['O','Other person']].map(([k,l])=>`<button data-spkf="${k}" aria-pressed="${SPK_FILT===k}">${l}</button>`).join('')}</div>
   <div class="scroll" style="max-height:560px;overflow:auto" id="spkScroll"><table class="stack"><thead><tr><th class="num">#</th><th>Time</th><th>Said</th><th>Who said it</th></tr></thead><tbody>${show.map(k=>`<tr${ed[k]==='1'?' style="background:var(--gs)"':''}><td class="num note">${k+1}</td><td class="ts">${esc(L[k].ts)}</td><td>${spkText(k,L,sug)}${L[k].sp?`<div class="note">file label: ${esc(L[k].sp)}</div>`:''}${spkRowExtra(k,L,sug)}</td><td style="white-space:nowrap"><div style="display:flex;gap:4px;flex-wrap:wrap">${S.spk.parts?.[k]?'<span class="note">1st part:</span>':''}${SPK_ORDER.map(x=>btn(k,x)).join('')}</div>${S.spk.parts?.[k]?`<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px"><span class="note">2nd part:</span>${SPK_ORDER.map(x=>btn2(k,x)).join('')}</div>`:''}<div class="note">${ed[k]==='1'?`you · the pass said ${esc(SPKUI[auto[k]])}`:`pass: ${({H:'sure',M:'fairly sure',L:'unsure'}[cf[k]]||'')}`}</div></td></tr>`).join('')||'<tr><td colspan="4" class="empty">No lines match this filter.</td></tr>'}</tbody></table></div>
   ${(S.spk.notes||[]).length?`<p class="note" style="margin-top:6px">${esc(S.spk.notes.join(' · '))}</p>`:''}${train}`;
  if(keepScroll&&window.__spkTop!=null){const sc=$('#spkScroll');if(sc)sc.scrollTop=window.__spkTop}}

/* ---------- reports log: every filled rubric is kept and appended to the team's Google Sheet ---------- */
const SHEET_ID='16SF1-SbQHkAuLsnTOhRZoj9t9SKYFxVw31huH2LCn-w',SHEET_URL='https://docs.google.com/spreadsheets/d/'+SHEET_ID+'/edit';
const PDF_FOLDER='1qeuP4T4EGoKvO_EKT135F4BiwH-IMVnG',PDF_FOLDER_URL='https://drive.google.com/drive/folders/'+PDF_FOLDER;let FILE_ARGS=null;
let mcpNS=null,REPORTS=[],REP_OPEN=null,REP_LOADED=false;
const safeCell=x=>{if(x==null)return'';if(typeof x==='number'||typeof x==='boolean')return x;const t=String(x).slice(0,45000);return /^[=+\-@]/.test(t)?"'"+t:t};
const flagsOf=r=>[r.human_review&&'Human review',r.confidence==='Low'&&'Low confidence',r.transcript_risk&&'Transcript risk',r.g7_screen&&'Shown on screen'].filter(Boolean);
function repSummary(R){const a=R.audit,rk=rkOf(segOf(a)),shown=rowsOf(a).filter(r=>onForm(r.id,rk)),res=shown.filter(r=>r.outcome),sc=scoreOf(res,rk);return{rk,shown,res,sc,B:sc.bau}}
function makeReport(st,a,kind){const{sc,B,res}=repSummary({audit:a});const t=Date.now();
  return{rid:did(st.vars.CALL_ID||st.id||'call')+'__'+t.toString(36),callKey:st.id,callId:st.vars.CALL_ID||'',file:st.file||'',folder:st.folder||'',created:t,kind,ver:st.ver||verLabel(),
    vars:JSON.parse(JSON.stringify(st.vars||{})),audit:JSON.parse(JSON.stringify(a)),cmp:st.cmp?JSON.parse(JSON.stringify(st.cmp)):null,log:JSON.parse(JSON.stringify((st.log||[]).slice(0,40))),
    route:segOf(a),form:B?.form||'',earned:B?B.earned:null,possible:B?B.possible:null,crit:sc.critical_fail,normal:sc.normal_fail,review:res.filter(r=>flagsOf(r).length).length,sheet:{status:'pending',parts:{}}}}
const repIndex=R=>{const{rid,callKey,callId,file,folder,created,kind,ver,route,form,earned,possible,crit,normal,review,sheet,pdf}=R;return{rid,callKey,callId,file,folder,created,kind,ver,route,form,earned,possible,crit,normal,review,sheet,pdf:pdf||null,sig:R.sig||'',coach:R.vars?.COACH||'',store:R.vars?.STORE||''}};
async function saveReport(R){if(!db)return;try{await db.doc('reportidx/'+R.rid).set(repIndex(R));await db.doc('reports/'+R.rid).set(JSON.parse(JSON.stringify(R)))}catch(e){R.saveErr=e.message;$('#dbNote').textContent='Report not saved: '+e.message}}
const sigOf=a=>{let h=0;const t=JSON.stringify((a?.rows||[]).map(r=>[r.id,r.outcome,r.evidence||'',r.timestamp||'']));for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))>>>0;return h.toString(36)+':'+t.length};
async function recordReport(st,a,kind){if(!a)return null;const sig=sigOf(a);const last=REPORTS.find(x=>x.callId===(st.vars.CALL_ID||''));if(last&&last.sig===sig)return last;const R=makeReport(st,a,kind);R.sig=sig;REPORTS.unshift(R);renderReports();await saveReport(R);await sendToSheet(R);return R}
function sheetRows(R){const{res,sc,B}=repSummary(R),v=R.vars||{},when=new Date(R.created).toLocaleString();const ids=o=>res.filter(r=>r.outcome===o).map(r=>r.id).join(', ');
  const link=R.pdf?.url||(R.pdf?.error?'PDF not uploaded: '+R.pdf.error:'');
  return[['Reports',[[R.rid,when,R.callId,R.file,R.folder,v.COACH||'',v.STORE||'',v.AUDIT_DATE||'',R.route||'',R.ver,R.kind,B?`${B.earned} / ${B.possible}`:'',B?B.lost.length:'',sc.critical_fail,sc.normal_fail,ids('Critical Fail'),ids('Normal Fail'),res.filter(r=>flagsOf(r).length).length,res.filter(r=>r.outcome==='Needs CRM').length,link]]]]}
const PDF_HARD=new Set(['server_not_connected','needs_reauth','not_in_manifest','blocked_by_policy','selection_required','self_only','capability_disabled','not_granted','held_export','response_too_large']);
const b64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
function reportDocHtml(ctx){const a=ctx.a,seg=segOf(a),rk=rkOf(seg),all=shownOf(a),res=all.filter(r=>r.outcome),sc=scoreOf(res,rk),B=sc.bau,v=ctx.vars||{};
  const C={Pass:'#0a7040','Fail':'#a35f00','Normal Fail':'#a35f00','Critical Fail':'#b32121',NA:'#6b7280','Needs CRM':'#4b4fb0'},BG={Pass:'#e8f6ee','Fail':'#fff4e0','Normal Fail':'#fff4e0','Critical Fail':'#fdecec'};
  const td='border:1px solid #c9cdd4;padding:4px 6px;vertical-align:top;font-size:10pt',th=td+';background:#eef1f4;font-weight:bold';
  const st=t=>`<span style="color:${C[t]||'#333'};font-weight:bold">${esc(t||'—')}</span>`;const ev=r=>`${r.evidence?`<i>"${esc(r.evidence)}"</i>`:''}${r.timestamp?` [${esc(r.timestamp)}]`:''}`;
  const tbl=(h,rows,w)=>`<table style="border-collapse:collapse;width:100%">${w?`<colgroup>${w.map(x=>`<col style="width:${x}%" width="${x}%">`).join('')}</colgroup>`:''}<tr>${h.map((x,k)=>`<th style="${th}${w?`;width:${w[k]}%`:''}"${w?` width="${w[k]}%"`:''}>${esc(x)}</th>`).join('')}</tr>${rows.join('')}</table>`;
  const list=(ttl,rs,cols)=>`<h2>${esc(ttl)} (${rs.length})</h2>${rs.length?tbl(cols[0],rs.map(cols[1]),cols[2]):'<p>None.</p>'}`;
  const cfs=res.filter(r=>r.outcome==='Critical Fail'),nfs=res.filter(r=>r.outcome==='Normal Fail'),hr=res.filter(r=>flagsOf(r).length),crm=res.filter(r=>r.outcome==='Needs CRM');
  const failCols=[['#','Check','Parameter','What happened','Evidence'],r=>`<tr><td style="${td}"><b>${esc(r.id)}</b></td><td style="${td}">${esc(checkName(r.id))}</td><td style="${td}">${esc(formLine(r.id,rk))}</td><td style="${td}">${esc(r.auditor_judges||'')}${r.reasoning?`<br><span style="color:#6b7280">${esc(r.reasoning)}</span>`:''}</td><td style="${td}">${ev(r)}</td></tr>`,[7,17,18,33,25]];
  const meta=[['Call',v.CALL_ID],['Coach',v.COACH],['Store',v.STORE],['Audit date',v.AUDIT_DATE],['Route',seg||'Not set'],['Language',a.language||v.TRANSCRIPT_LANGUAGE],['Prompt',ctx.ver],['Audit type',ctx.kind],['Generated',new Date(ctx.created||Date.now()).toLocaleString()]].filter(x=>x[1]&&x[1]!=='UNKNOWN');
  return `<html><head><meta charset="utf-8"><title>Auto-QA report</title></head><body style="font-family:Arial,sans-serif">
  <h1>Traya in-store Auto-QA report</h1>
  <table style="border-collapse:collapse;border:none">${meta.map(([k,x])=>`<tr><td style="border:none;padding:2px 12px 2px 0;color:#6b7280">${esc(k)}</td><td style="border:none;padding:2px 0"><b>${esc(x)}</b></td></tr>`).join('')}</table>
  <p style="font-size:16pt"><b>Audit score: ${B?`${B.earned} / ${B.possible}`:'–'}</b> &nbsp; <span style="color:#b32121"><b>${sc.critical_fail} critical</b></span> · <span style="color:#a35f00"><b>${sc.normal_fail} normal</b></span> fails · ${hr.length} need human review · ${crm.length} need CRM</p>
  ${B?`<h2>Audit score</h2>${tbl(['#','Parameter','What to check','Status','Marks'],B.items.map(i=>`<tr>${i.first?`<td style="${td}" rowspan="${i.span}"><b>${esc(i.pno)}</b></td><td style="${td}" rowspan="${i.span}"><b>${esc(i.par)}</b></td>`:''}<td style="${td}">${esc(i.subs.join(' · ').slice(0,260))}<br><span style="color:#6b7280">Checks: ${esc(i.rows.join(', '))}</span></td><td style="${td};background:${BG[stTxt(i)]||'#ffffff'}">${st(stTxt(i))}${i.bad.length?`<br>${esc(i.bad.join(', '))}`:''}${i.state==='Needs CRM'?'<br>needs CRM data':''}</td><td style="${td};text-align:right">${i.got} / ${i.w}</td></tr>`).concat(`<tr><td style="${td}"></td><td style="${td}" colspan="3"><b>Total</b></td><td style="${td};text-align:right"><b>${B.earned} / ${B.possible}</b></td></tr>`),[7,21,47,15,10])}`:''}
  ${list('Critical fails',cfs,failCols)}${list('Normal fails',nfs,failCols)}
  ${list('Needs human review',hr,[['#','Check','Auto outcome','Why review','Reasoning','Evidence'],r=>`<tr><td style="${td}"><b>${esc(r.id)}</b></td><td style="${td}">${esc(checkName(r.id))}</td><td style="${td}">${st(r.outcome)}</td><td style="${td}">${esc(flagsOf(r).join(', '))}</td><td style="${td}">${esc(r.reasoning||'')}</td><td style="${td}">${ev(r)}</td></tr>`,[7,17,11,15,22,28]])}
  ${list('Needs CRM information',crm,[['#','Check','What the transcript shows'],r=>`<tr><td style="${td}"><b>${esc(r.id)}</b></td><td style="${td}">${esc(checkName(r.id))}</td><td style="${td}">${esc(r.auditor_judges||r.reasoning||'')} ${ev(r)}</td></tr>`,[8,27,65]])}
  <h2>Filled rubric: every scored check</h2>${tbl(['#','Check','Outcome','Auditor judges','Evidence'],res.filter(r=>r.outcome!=='NA').map(r=>`<tr><td style="${td}"><b>${esc(r.id)}</b></td><td style="${td}">${esc(checkName(r.id))}</td><td style="${td};background:${BG[r.outcome]||'#ffffff'}">${st(r.outcome)}</td><td style="${td}">${esc(r.auditor_judges||'')}</td><td style="${td}">${ev(r)}</td></tr>`),[7,20,12,33,28])}
  <p style="color:#6b7280;font-size:9pt">NA on this visit: ${esc(res.filter(r=>r.outcome==='NA').map(r=>r.id).join(', ')||'none')}. Scored by Auto QA with prompt ${esc(ctx.ver||'')}. Evidence is quoted as transcribed, with an English gloss where it is not English.</p>
  </body></html>`}
const PDF_STEPS=[{sc:1.6,png:true,colors:48},{sc:1.4,png:true,colors:32},{sc:1.25,png:true,colors:24},{sc:1.1,png:true,colors:16},{sc:1,png:true,colors:12}],PDF_MAX=730000;
async function uploadPdf(R){const ctx={a:normAudit(JSON.parse(JSON.stringify(R.audit))),vars:R.vars||{},ver:R.ver,cmp:R.cmp,log:R.log||[],kind:R.kind,created:R.created};
  const name=`Auto-QA report – ${String(R.callId).replace(/[\\/:*?"<>|]/g,'-').slice(0,80)} – ${new Date(R.created).toISOString().slice(0,16).replace('T',' ')}`;
  for(const q of PDF_STEPS){const buf=await makePdf(ctx,q);if(buf.byteLength>PDF_MAX)continue;
    const r=await mcpNS.callTool('Google Drive','create_file',{title:name+'.pdf',parentId:PDF_FOLDER,contentMimeType:'application/pdf',disableConversionToGoogleType:true,base64Content:b64(buf)});
    const p=r?.payload||{};const id=p.id||p.file?.id;if(!id){const e=new Error('Drive did not return the PDF');e.code='tool_error';throw e}
    const url=`https://drive.google.com/file/d/${id}/view`;return{url,doc:url,id,bytes:buf.byteLength,kind:'pdf'}}
  return uploadDoc(R)}
async function uploadDoc(R){const html=reportDocHtml({a:normAudit(JSON.parse(JSON.stringify(R.audit))),vars:R.vars||{},ver:R.ver,kind:R.kind,created:R.created});
  const name=`Auto-QA report – ${String(R.callId).replace(/[\\/:*?"<>|]/g,'-').slice(0,80)} – ${new Date(R.created).toISOString().slice(0,16).replace('T',' ')}`;
  const r=await mcpNS.callTool('Google Drive','create_file',{title:name,parentId:PDF_FOLDER,contentMimeType:'text/html',textContent:html});
  const p=r?.payload||{};const id=p.id||p.file?.id;if(!id){const e=new Error('Drive did not return the report file');e.code='tool_error';throw e}
  return{url:`https://docs.google.com/document/d/${id}/export?format=pdf`,doc:p.viewUrl||`https://docs.google.com/document/d/${id}/edit`,id,kind:'doc'}}
const SHEET_ERR={server_not_connected:'Google Sheets is not connected for you: add it in claude.ai Settings → Connectors',needs_reauth:'Reconnect Google Sheets in claude.ai Settings → Connectors',not_in_manifest:'Google Sheets was not allowed for this page',approval_required:'Needs your approval to write to the sheet',blocked_by_policy:'Writing to Google Sheets is unavailable here',tool_error:'Google Sheets refused the write (check you can edit the sheet)',selection_required:'Choose which Google Sheets connection to use when claude.ai asks'};
async function appendTabs(spec,tabs){/* writes each tab once; a tab already written is never written again */const parts=spec.parts||(spec.parts={});
  for(const[tab,vals]of tabs){if(parts[tab]||!vals.length)continue;await mcpNS.callTool('Google Sheets','append_values',{spreadsheetId:SHEET_ID,range:tab+'!A1',values:vals.map(r=>r.map(safeCell))});parts[tab]=true}}
async function sendToSheet(R,manual){if(R.sheet?.status==='synced')return;R.sheet=R.sheet||{parts:{}};
  if(!mcpNS){R.sheet={...R.sheet,status:'pending',error:'Google Drive and Sheets are not available in this view: open the dashboard on claude.ai'};renderReports();return}
  R.sheet.status='sending';R.sheet.error='';renderReports();
  try{if(!R.pdf?.url){R.sheet.step='Saving the report to Drive…';renderReports();
      try{R.pdf=await uploadPdf(R)}catch(e){const msg=e?.code==='too_large'?e.message:SHEET_ERR[e?.code]?.replace('Google Sheets','Google Drive')||e?.message||String(e);R.pdf={error:msg,code:e?.code||''};
        /* a PDF that cannot be made or stored does not stop the row for long: on a manual retry, or when Drive is simply not available, the row goes in with the reason */
        if(!manual&&!PDF_HARD.has(e?.code))throw Object.assign(new Error('PDF not saved: '+msg),{code:e?.code})}}
    R.sheet.step='Adding the row to the sheet…';renderReports();
    await appendTabs(R.sheet,sheetRows(R));R.sheet={status:'synced',at:Date.now(),parts:R.sheet.parts};if(R.pdf?.url)trimCall(R.callKey,R)}
  catch(e){R.sheet={status:'failed',error:e?.message?.startsWith('PDF not saved')?e.message:(SHEET_ERR[e?.code]||e?.message||String(e)),code:e?.code||'',parts:R.sheet.parts}}
  if(db)try{await db.doc('reportidx/'+R.rid).set(repIndex(R));if(R.sheet.status==='synced')await db.doc('reports/'+R.rid).delete();else if(R.audit)await db.doc('reports/'+R.rid).set(JSON.parse(JSON.stringify(R)))}catch(_){}
  renderReports()}
async function trimCall(key,R){try{if(!key)return;const st=await loadCallState(key);if(!st||!st.transcript)return;
    if(st.manualRows?.length||String(st.manual||'').trim())return;/* kept: the feedback loop re-reads the transcript */
    if(running||batching&&BSTAT[key]?.state==='running')return;
    st.tlines=(st.transcript||'').split('\n').filter(Boolean).length;st.transcript='';st.spk=null;st.trimmed={at:Date.now(),rid:R.rid,pdf:R.pdf.url};
    await saveCall(st);if(S.id===key&&!running){S.transcript='';S.tlines=st.tlines;S.trimmed=st.trimmed;if($('#transcript'))$('#transcript').value='';tInfo()}}catch(_){}}
async function recordComparison(st,stage){const c=st.cmp;if(!c||!st.audit)return;const rk=rkOf(segOf(st.audit));const CR=c.rows.filter(r=>onForm(r.id,rk));if(!CR.length)return;
  const b=conf(CR,'base'),n=conf(CR,'cur'),ab=acc(CR,'base'),an=acc(CR,'cur');const R=REPORTS.find(x=>x.callKey===st.id);const t=Date.now();
  const row=[R?.rid||'',new Date(t).toLocaleString(),st.vars.CALL_ID||'',segOf(st.audit),(st.manualSrc||'pasted text')+' · '+stage,CR.length,ab.all/100,an.all/100,b.recall==null?'':b.recall/100,n.recall==null?'':n.recall/100,b.spec==null?'':b.spec/100,n.spec==null?'':n.spec/100,n.tp,n.fn,n.tn,n.fp,CR.filter(r=>r.cur!==r.manual).map(r=>`${r.id} (auto ${r.cur} / manual ${r.manual})`).join('; '),Object.values(RULES).filter(r=>r.callId===st.vars.CALL_ID).map(r=>`${r.id} ${r.status}`).join(', ')];
  const C={id:did(st.vars.CALL_ID||st.id)+'__cmp__'+t.toString(36),callKey:st.id,rid:R?.rid||'',created:t,stage,row,sheet:{status:'pending',parts:{}}};
  if(db)try{await db.doc('comparisons/'+C.id).set(C)}catch(_){}
  if(mcpNS){try{await appendTabs(C.sheet,[['Comparisons',[row]]]);C.sheet.status='synced'}catch(e){C.sheet={status:'failed',error:SHEET_ERR[e?.code]||e?.message,parts:C.sheet.parts}}if(db)try{await db.doc('comparisons/'+C.id).set(C)}catch(_){}}
  CMPS.unshift(C);renderReports()}
let CMPS=[];
async function loadReports(){if(!db){REP_LOADED=true;renderReports();return}
  try{const q=await db.collection('reportidx').orderBy('created','desc').limit(1000).get();const have=new Set(REPORTS.map(r=>r.rid));for(const d of q.docs){const x={...JSON.parse(JSON.stringify(d.data()))};if(!have.has(x.rid))REPORTS.push(x)}REPORTS.sort((a,b)=>b.created-a.created)}catch(e){$('#repErr')&&($('#repErr').textContent='Could not load saved reports: '+e.message)}
  try{const q=await db.collection('comparisons').orderBy('created','desc').limit(300).get();CMPS=q.docs.map(d=>JSON.parse(JSON.stringify(d.data())))}catch(_){}
  REP_LOADED=true;renderReports()}
async function openReport(rid){let R=REPORTS.find(x=>x.rid===rid);if(!R)return;if(!R.audit&&R.pdf?.doc&&/^https:\/\//.test(R.pdf.doc)){window.open(R.pdf.doc,'_blank','noopener');return}
  if(!R.audit&&db){REP_OPEN={rid,loading:true};renderReports();try{const d=await db.doc('reports/'+rid).get();if(d.exists){Object.assign(R,JSON.parse(JSON.stringify(d.data())))}}catch(e){REP_OPEN={rid,err:e.message};renderReports();return}}
  REP_OPEN={rid};renderReports();scrollTo({top:0})}
const sheetBadge=R=>{const s=R.sheet||{};return s.status==='synced'?`<span class="ok">✓ In the sheet</span>${R.pdf?.url?` · <a href="${esc(/^https:\/\//.test(R.pdf.url)?R.pdf.url:'#')}" target="_blank" rel="noopener">PDF</a> · <a href="${esc(/^https:\/\//.test(R.pdf.doc||'')?R.pdf.doc:'#')}" target="_blank" rel="noopener">Doc</a>`:R.pdf?.error?'<div class="note">no PDF</div>':''}`:s.status==='sending'?`<span class="note">${esc(s.step||'Sending…')}</span>`:`<span class="${s.status==='failed'?'bad':'note'}">${s.status==='failed'?'Not sent':'Waiting'}</span>${s.error?`<div class="note">${esc(s.error)}</div>`:''}<button class="btn sm ghost" data-sendrep="${esc(R.rid)}" style="margin-top:4px">Send to sheet</button>`};
function renderReports(){const el=$('#repOut');if(!el)return;
  if(REP_OPEN){const R=REPORTS.find(x=>x.rid===REP_OPEN.rid);
    if(REP_OPEN.loading||!R?.audit){el.innerHTML=REP_OPEN.err?`<div class="card"><p class="err">Could not open the report: ${esc(REP_OPEN.err)}</p><button class="btn ghost" data-repback>Back to all reports</button></div>`:loadingCard('Opening the report…');return}
    el.innerHTML=`<div class="row" style="margin-bottom:12px"><button class="btn ghost" data-repback>← All reports</button><span class="note">${esc(R.callId)} · ${esc(new Date(R.created).toLocaleString())} · ${esc(R.kind)}</span><span style="margin-inline-start:auto">${sheetBadge(R)}</span></div>
      <div class="card" style="overflow:auto"><div style="width:700px;margin:0 auto">${reportHtml({a:normAudit(JSON.parse(JSON.stringify(R.audit))),vars:R.vars||{},ver:R.ver,cmp:R.cmp,log:R.log||[],kind:R.kind,created:R.created})}</div></div>`;return}
  const pend=REPORTS.filter(r=>r.sheet?.status!=='synced').length;
  el.innerHTML=`<div class="card"><div class="cardh"><h2>Every report, as it was generated</h2><p class="note">Each time a rubric is filled (and after a calibration loop) the full report is kept here, it is saved as a Google Doc in the team's Drive folder, and one summary row with its PDF link is added to the Google Sheet (plus one row per manual comparison). Nothing is overwritten: re-filling a call adds a new report.</p></div>
    <div class="row"><a class="btn" href="${SHEET_URL}" target="_blank" rel="noopener">Open the Google Sheet</a><a class="btn ghost" href="${PDF_FOLDER_URL}" target="_blank" rel="noopener">PDF folder</a>${pend?`<button class="btn ghost" id="sendAll" type="button">Send ${pend} waiting report${pend>1?'s':''} to the sheet</button>`:'<span class="ok">All reports are in the sheet</span>'}<span class="note">${mcpNS?'PDFs and rows are saved with your Google account: you need edit access to the sheet and the folder.':'Open the dashboard on claude.ai with Google Drive and Sheets connected to save PDFs and rows.'}</span></div><p class="err" id="repErr"></p></div>
  ${!REP_LOADED?loadingCard('Loading saved reports…'):REPORTS.length?`<div class="card"><div class="scroll"><table class="stack"><thead><tr><th>Generated</th><th>Call</th><th>Route</th><th class="num">Audit score</th><th>Fails</th><th>Type</th><th>Prompt</th><th>Google Sheet</th><th></th></tr></thead><tbody>${REPORTS.map(R=>`<tr><td class="ts">${esc(new Date(R.created).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</td><td><b>${esc(R.callId)}</b><div class="note">${esc([R.folder&&'📁 '+R.folder,R.coach||R.vars?.COACH,R.store||R.vars?.STORE].filter(Boolean).join(' · '))}</div></td><td>${esc(R.route||'–')}</td><td class="num">${R.earned==null?'–':`<b>${R.earned} / ${R.possible}</b>`}</td><td><span class="${R.crit?'bad':''}">${R.crit} critical</span> · ${R.normal} normal</td><td class="note">${esc(R.kind)}</td><td class="note">${esc(R.ver||'')}</td><td>${sheetBadge(R)}</td><td><button class="btn sm" data-openrep="${esc(R.rid)}">Open report</button></td></tr>`).join('')}</tbody></table></div></div>`:emptyCard('No reports yet','Fill the rubric for a call: each report is saved here and added to the Google Sheet.','calls','Open the pipeline')}
  ${CMPS.length?`<div class="card"><div class="cardh"><h2>Manual comparisons</h2></div><div class="scroll"><table class="stack"><thead><tr><th>When</th><th>Call</th><th>Stage</th><th class="num">Agreement</th><th class="num">Recall</th><th class="num">Specificity</th><th>Google Sheet</th></tr></thead><tbody>${CMPS.map(C=>`<tr><td class="ts">${esc(C.row[1])}</td><td>${esc(C.row[2])}</td><td class="note">${esc(C.stage)}</td><td class="num">${Math.round(C.row[6]*100)}% → ${Math.round(C.row[7]*100)}%</td><td class="num">${C.row[9]===''?'–':Math.round(C.row[9]*100)+'%'}</td><td class="num">${C.row[11]===''?'–':Math.round(C.row[11]*100)+'%'}</td><td>${C.sheet?.status==='synced'?'<span class="ok">✓</span>':`<span class="bad">Not sent</span> <button class="btn sm ghost" data-sendcmp="${esc(C.id)}">Send</button>`}</td></tr>`).join('')}</tbody></table></div></div>`:''}`}

/* ---------- call index (one small summary per call) ---------- */
let IDX=[],LOCAL={},LOADING=true;
const STAGES=['Uploaded','Speakers to review','Speakers confirmed','Rubric filled','Compared','Calibrated'];
const did=s=>{const t=String(s||'').trim();let x=t.replace(/[^A-Za-z0-9_.~:@+-]+/g,'_').replace(/_+/g,'_').replace(/^[_.]+|[_.]+$/g,'').slice(0,110);
  if(!/[A-Za-z0-9]/.test(x)){let h=0;for(const c of t)h=(h*31+c.codePointAt(0))>>>0;x='call_'+h.toString(36)}return x};
const stageOf=st=>{if(st.audit&&st.fw===FW)return st.cmp?.done?'Calibrated':st.cmp?'Compared':'Rubric filled';return st.spk?.confirmed?'Speakers confirmed':st.spk?.codes?'Speakers to review':'Uploaded'};
function summaryOf(st){const cur=st.fw===FW,a=cur?(st.latest||st.audit):null;const rows=a&&RB?scored(a):[];const v=st.vars||{};const sc=scoreOf(rows,rkOf(segOf(a)||v.CONSULTATION_ROUTE));const codes={};
  for(const r of(st.fw===FW&&st.cmp?.rows)||[])if(r.base!==r.manual){const k=r.code||'?';codes[k]=(codes[k]||0)+1}
  return{key:st.id,id:v.CALL_ID||st.id,file:st.file||'',coach:v.COACH||'',store:v.STORE||'',seg:segOf(a)||(v.CONSULTATION_ROUTE&&v.CONSULTATION_ROUTE!=='UNKNOWN'?v.CONSULTATION_ROUTE:''),lang:v.TRANSCRIPT_LANGUAGE||'',fw:st.fw||'',old:!!st.audit&&!cur,dur:v.VISIT_DURATION||'',lines:st.tlines||(st.transcript||'').split('\n').filter(Boolean).length,trimmed:!!st.trimmed,pdf:st.trimmed?.pdf||'',
    stage:stageOf(st),spk:st.spk?.codes?{role:st.spk.role||'train',acc:st.spk.confirmed?st.spk.confirmed.acc:null,conf:st.spk.confirmed?.at||0}:null,folder:st.folder||'',man:!!(st.manualRows?.length||String(st.manual||'').trim()),pass:sc.pass_rate,score:sc.call_score,esc:sc.escalate,out:Object.fromEntries(rows.map(r=>[r.id,r.outcome])),cmB:cur&&st.cmp?conf(st.cmp.rows,'base'):null,cmN:cur&&st.cmp?conf(st.cmp.rows,'cur'):null,base:cur?st.cmp?.base?.all??null:null,now:cur&&st.cmp?acc(st.cmp.rows,'cur').all:null,codes,ver:st.ver||'',created:st.created||0,updated:Date.now()}}
function upsertIdx(sum){const i=IDX.findIndex(x=>x.key===sum.key);if(i>=0)IDX[i]=sum;else IDX.unshift(sum);fillCallsSelect();renderPipeline()}
function fillCallsSelect(){const el=$('#calls');el.innerHTML='<option value="">No call open</option>'+[...IDX].sort((a,b)=>(b.created||b.updated)-(a.created||a.updated)).map(c=>`<option value="${esc(c.key)}">${esc(c.id)} · ${esc(c.stage)}</option>`).join('');el.value=S.id&&IDX.some(c=>c.key===S.id)?S.id:''}
function allCalls(){const list=IDX.map(x=>({...x}));if(S.audit&&S.id&&RB){const cur=summaryOf(S);const i=list.findIndex(c=>c.key===cur.key);if(i>=0)list[i]=cur;else list.unshift(cur)}
  return list.filter(c=>c.out&&Object.keys(c.out).length).map(c=>{const res=Object.entries(c.out).map(([id,outcome])=>({id,outcome}));return{...c,res,sc:scoreOf(res,rkOf(c.seg))}}).sort((a,b)=>b.updated-a.updated)}
const loadingCard=t=>`<div class="card"><p class="prog pulse">${esc(t)}</p></div>`;
function stepper(s){const i=STAGES.indexOf(s);return `<span class="step" aria-hidden="true">${STAGES.map((x,k)=>`<i class="${k<=i?'on':''}"></i>`).join('')}</span> <span class="note">${esc(s||'')}</span>`}
function renderPipeline(){const el=$('#pipeOut');if(!el)return;
  if(LOADING){el.innerHTML=loadingCard('Loading saved calls…');return}
  const all=[...IDX].sort((a,b)=>(b.created||b.updated)-(a.created||a.updated));const cnt=s=>all.filter(c=>c.stage===s).length;
  const folders=[...new Set(all.map(c=>c.folder||''))].filter(Boolean).sort();if(PFOLD&&!folders.includes(PFOLD))PFOLD='';
  const list=all.filter(c=>(!PFOLD||c.folder===PFOLD)&&(!PSTAGE||c.stage===PSTAGE));for(const k of[...SEL])if(!IDX.some(c=>c.key===k))SEL.delete(k);
  const selUp=[...SEL].filter(k=>IDX.find(c=>c.key===k));
  $('#batch').textContent=SPK_TRAIN?`Label speakers for all uploaded (${cnt('Uploaded')})`:`Fill the rubric for all uploaded (${cnt('Uploaded')})`;$('#batch').disabled=!cnt('Uploaded');const bc=$('#batchConf');if(bc){bc.hidden=!SPK_TRAIN;bc.textContent=`Fill the rubric for all confirmed (${cnt('Speakers confirmed')})`;bc.disabled=!cnt('Speakers confirmed')}
  const act=c=>{const b=BSTAT[c.key];if(b&&['queued','running'].includes(b.state))return `<span class="note">${b.state==='queued'?'Waiting':'Filling…'}</span>`;
    if(c.stage==='Uploaded')return `<button class="btn sm" data-fill="${esc(c.key)}">${SPK_TRAIN?'Label speakers':'Fill rubric'}</button>`;
    if(c.stage==='Speakers to review')return `<button class="btn sm" data-reviewspk="${esc(c.key)}">Review speakers</button>`;
    if(c.stage==='Speakers confirmed')return `<button class="btn sm" data-fill="${esc(c.key)}">Fill rubric</button><button class="btn sm ghost" data-reviewspk="${esc(c.key)}">Speakers</button>`;
    return `<button class="btn sm" data-loop="${esc(c.key)}">${c.stage==='Rubric filled'?(c.man?'Compare & loop':'Add manual & loop'):'Re-loop'}</button><button class="btn sm ghost" data-fill="${esc(c.key)}" title="Fill the rubric again with the current prompt and rules">Re-fill</button>`};
  const bst=c=>{const b=BSTAT[c.key];return b&&b.state!=='done'?`<div class="note ${b.state==='failed'?'bad':''}" data-bst="${esc(c.key)}">${esc(b.msg||'')}</div>`:''};
  el.innerHTML=`<div class="card"><div class="cardh"><h2>Calls</h2><p class="note">${STAGES.map(s=>`<button class="linkb${PSTAGE===s?' on':''}" data-pstage="${esc(s)}">${s}: <b>${cnt(s)}</b></button>`).join(' · ')}${PSTAGE?` · <button class="linkb" data-pstage="">show all</button>`:''}${db?'':' · not saved: this view has no storage'}</p></div>
  ${folders.length?`<div class="chips" style="margin-bottom:10px"><button data-pfold="" aria-pressed="${!PFOLD}">All folders (${all.length})</button>${folders.map(f=>`<button data-pfold="${esc(f)}" aria-pressed="${PFOLD===f}">${esc(f)} (${all.filter(c=>c.folder===f).length})</button>`).join('')}</div>`:''}
  ${list.length?`<div class="row" style="margin-bottom:8px"><label class="note" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="selAll" ${list.every(c=>SEL.has(c.key))?'checked':''}> Select all shown (${list.length})</label>
    <button class="btn sm" id="fillSel" type="button" ${selUp.length?'':'disabled'}>Fill the rubric for selected (${selUp.length})</button>${selUp.length?'<button class="btn sm ghost" id="clearSel" type="button">Clear selection</button>':''}</div>
  <div class="scroll"><table class="stack"><thead><tr><th></th><th>Call</th><th>Added</th><th>Length</th><th>Stage</th><th class="num">Result</th><th class="num">Agreement</th><th></th></tr></thead><tbody>${list.map(c=>{const d=c.created?new Date(c.created):null;return `<tr${c.key===S.id?' class="cur"':''}><td><input type="checkbox" data-sel="${esc(c.key)}" aria-label="Select ${esc(c.id)}" ${SEL.has(c.key)?'checked':''}></td><td><b>${esc(c.id)}</b><div class="note">${esc([c.folder&&'📁 '+c.folder,c.coach,c.store,c.seg,c.lang&&c.lang!=='UNKNOWN'?c.lang:''].filter(Boolean).join(' · '))}</div>${c.man?'<div class="note ok">Manual audit attached</div>':''}${c.trimmed?`<div class="note">Transcript removed · report in Drive${/^https:\/\//.test(c.pdf||'')?` · <a href="${esc(c.pdf)}" target="_blank" rel="noopener">PDF</a>`:''}</div>`:''}${bst(c)}</td><td class="ts">${d?d.toLocaleDateString(undefined,{day:'numeric',month:'short'})+', '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}):'–'}</td><td class="ts">${c.dur?esc(c.dur)+' min · ':''}${c.lines||0} lines</td><td style="white-space:nowrap">${stepper(c.stage)}${c.old?'<div class="note">Filled with the old rubric: fill it again</div>':''}</td><td class="num">${c.stage==='Uploaded'?'–':(()=>{const v=c.out?scoreOf(Object.entries(c.out).map(([id,outcome])=>({id,outcome})),rkOf(c.seg)).call_score:null;return v==null?'–':`<span class="${c.esc?'bad':''}">${v}%</span>`})()}</td><td class="num">${c.base!=null?`${c.base}% → ${c.now}%`:'–'}${c.cmN?`<div class="note">Recall ${fmtP(c.cmN.recall)} · Spec ${fmtP(c.cmN.spec)}</div>`:''}</td><td><div class="row" style="flex-wrap:nowrap">${act(c)}<button class="btn sm ghost" data-open="${esc(c.key)}">Open</button><button class="btn sm ghost" data-del="${esc(c.key)}" aria-label="Delete ${esc(c.id)}">Delete</button></div></td></tr>`}).join('')}</tbody></table></div>`:`<p class="empty">${all.length?'No calls match this filter.':'No calls yet. Add transcripts or folders above: each file is saved here as its own call, and nothing is overwritten.'}</p>`}</div>`}

/* ---------- overview ---------- */
function renderOverview(){
  if(!RB||LOADING){$('#ovOut').innerHTML=loadingCard(!RB?'Loading the rubric and prompt…':'Loading saved calls…');return}
  const calls=allCalls();
  if(!calls.length){$('#ovOut').innerHTML=emptyCard(IDX.length?`${IDX.length} call${IDX.length>1?'s':''} waiting for an audit`:'No audits yet',IDX.length?'Open one in the pipeline and fill its rubric, or fill all of them in one go.':'Add a transcript in the pipeline, fill its rubric, then compare with the manual auditor and run the feedback loop until the answers match.','calls',IDX.length?'Open the pipeline':'Add the first transcript');return}
  const n=calls.length,withS=calls.filter(c=>c.sc.call_score!=null),avgS=withS.length?Math.round(withS.reduce((s,c)=>s+c.sc.call_score,0)/withS.length*10)/10:null,cfc=calls.filter(c=>c.sc.escalate).length;
  const cal=calls.filter(c=>c.base!=null).map(c=>({...c,b:c.base,f:c.now??c.base}));
  const accNow=cal.length?Math.round(cal.reduce((s,c)=>s+c.f,0)/cal.length):null,accBase=cal.length?Math.round(cal.reduce((s,c)=>s+c.b,0)/cal.length):null;
  const pool=k=>{const t={tp:0,fn:0,tn:0,fp:0};for(const c of cal)if(c[k])for(const x in t)t[x]+=c[k][x]||0;return{...t,recall:pc1(t.tp,t.tp+t.fn),spec:pc1(t.tn,t.tn+t.fp)}};const PB=pool('cmB'),PN=pool('cmN');
  const rs=Object.values(RULES),ad=rs.filter(r=>r.status==='Adopted').length,pv=rs.filter(r=>r.status==='Provisional').length,cfR=rs.filter(r=>r.status==='Conflict').length;
  const cfRows={};for(const c of calls)for(const r of c.res)if(r.outcome==='Critical Fail'&&onForm(r.id,rkOf(c.seg))){(cfRows[r.id]=cfRows[r.id]||[]).push(c.id)}
  const cfList=Object.entries(cfRows).sort((a,b)=>b[1].length-a[1].length||ORDER(a[0])-ORDER(b[0]));const cfMax=cfList.length?cfList[0][1].length:1;
  const cols=calls.slice(0,12);
  const onAny=id=>['1','2'].some(k=>formOf(k)?.items.some(i=>i.rows.includes(id)));const rowIds=RB.rows.map(r=>r.id).filter(id=>onAny(id)&&(!/^(OH|SOP)/.test(id)||cols.some(c=>c.res.some(r=>r.id===id&&r.outcome&&r.outcome!=='NA'))));
  const leaks={};for(const c of calls)for(const[k,v]of Object.entries(c.codes||{}))leaks[k]=(leaks[k]||0)+v;
  const lk=Object.entries(leaks).sort((a,b)=>b[1]-a[1]),lkMax=lk.length?lk[0][1]:1;
  $('#ovOut').innerHTML=`
  <div class="kpis">
    ${kpi('Calls audited',String(n),`${cal.length} compared with a manual audit · ${IDX.length-n>0?IDX.length-n+' waiting':'none waiting'}`)}
    ${kpi('Average audit score',avgS==null?'–':avgS+'%',withS.length<n?`${withS.length} of ${n} calls have a route`:'Out of 100 marks')}
    ${kpi('Calls with a critical fail',`${cfc} of ${n}`,Math.round(cfc/n*100)+'% of calls',cfc?'alarm':'')}
    ${kpi('Auto vs manual agreement',accNow==null?'–':accNow+'%',accNow==null?'Compare a manual audit to measure it':`Baseline ${accBase}% · target 90–95%`,accNow!=null&&accNow>=90?'hero':'')}
    ${kpi('Recall',fmtP(PN.recall),PN.recall==null?'Pass = positive · needs a compared call':`Baseline ${fmtP(PB.recall)} · ${PN.fn} false fail${PN.fn===1?'':'s'}, all compared calls`,PN.recall!=null&&PN.recall<90?'alarm':'')}
    ${kpi('Specificity',fmtP(PN.spec),PN.spec==null?'Fail caught · needs a compared call':`Baseline ${fmtP(PB.spec)} · ${PN.fp} false pass${PN.fp===1?'':'es'}, all compared calls`,PN.spec!=null&&PN.spec<90?'alarm':'')}
    ${kpi('Calibration rules',String(ad),`adopted · ${pv} provisional · ${cfR} conflict`)}
  </div>
  <div class="cols">
    <div class="card"><div class="cardh"><h2>Agreement with the manual auditor, per call</h2><div class="legend"><span><i class="sw" style="background:var(--base)"></i>Baseline audit</span><span><i class="sw" style="background:var(--fin)"></i>After the feedback loop</span><span>┆ 90% and 95% targets</span></div></div>
      ${cal.length?`<div class="db">${cal.slice(0,10).map(c=>`<div style="font:600 13px 'Space Grotesk',sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(c.id)}">${esc(c.id)}</div><div class="tk"><span class="tg" style="left:90%"></span><span class="tg" style="left:95%"></span><span class="ln" style="left:${Math.min(c.b,c.f)}%;width:${Math.abs(c.f-c.b)}%"></span><span class="dt b" style="left:${c.b}%" data-tip="${esc(c.id)} baseline: ${c.b}%"></span><span class="dt f" style="left:${c.f}%" data-tip="${esc(c.id)} after the loop: ${c.f}%"></span></div><div class="num note" style="text-align:end">${c.b}% → <b style="color:var(--ink)">${c.f}%</b></div>`).join('')}</div><p class="note" style="margin-top:8px">Share of checks where the auto outcome matches the manual auditor's.</p>`:'<p class="empty">No call has been compared with a manual audit yet.</p>'}
    </div>
    <div class="card"><div class="cardh"><h2>Where the auto audit leaks</h2><p class="note">Root cause of every baseline mismatch, across compared calls.</p></div>
      ${lk.length?`<div class="hb">${lk.map(([k,v])=>`<div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b style="font-family:'Space Grotesk'">${esc(k)}</b> <span class="note">${esc((DIAG[k]||'Not diagnosed yet').split(':')[0])}</span></div><div class="tr"><i style="width:${v/lkMax*100}%;background:var(--s-nf)" data-tip="${esc(DIAG[k]||'Not diagnosed yet')}: ${v}"></i></div><div class="num">${v}</div>`).join('')}</div>`:'<p class="empty">Appears after the first feedback loop.</p>'}
    </div>
  </div>
  <div class="cols">
    <div class="card"><div class="cardh"><h2>Critical fails by check</h2><p class="note">Calls where the check was a critical fail, across ${n} call${n>1?'s':''}.</p></div>
      ${cfList.length?`<div class="hb">${cfList.slice(0,10).map(([id,cs])=>`<div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b style="font-family:'Space Grotesk'">${esc(id)}</b> <span class="note">${esc(checkName(id))}</span></div><div class="tr"><i style="width:${cs.length/cfMax*100}%" data-tip="${esc(id)}: ${cs.length} call${cs.length>1?'s':''} (${esc(cs.join(', '))})"></i></div><div class="num">${cs.length}</div>`).join('')}</div>`:'<p class="empty">No critical fails so far.</p>'}
    </div>
    <div class="card"><div class="cardh"><h2>Recent calls</h2></div>
      <table class="stack"><thead><tr><th>Call</th><th>Route</th><th class="num">Result</th><th class="num">Agreement</th></tr></thead><tbody>
      ${calls.slice(0,25).map(c=>`<tr><td><button class="btn ghost sm" data-open="${esc(c.key)}">${esc(c.id)}</button></td><td>${esc(c.seg||'–')}</td><td class="num">${c.sc.call_score==null?'–':`<span class="${c.sc.escalate?'bad':''}">${c.sc.call_score}%</span>`}</td><td class="num">${c.base!=null?`${c.base}% → ${c.now}%`:'–'}</td></tr>`).join('')}
      </tbody></table>
    </div>
  </div>
  <div class="card"><div class="cardh"><h2>Outcome by check, most recent calls</h2>${legend()}<p class="note">Each column is one call, newest first. OH and SOP rows show only when one was scored.</p></div>
    <div class="scroll"><table class="heat"><thead><tr><th></th>${cols.map(c=>`<th title="${esc(c.id)}">${esc(c.id.length>7?c.id.slice(-7):c.id)}</th>`).join('')}</tr></thead><tbody>
    ${rowIds.map(id=>`<tr><td class="rl"><b>${esc(id)}</b> <span>${esc(checkName(id).slice(0,34))}</span></td>${cols.map(c=>{const r=onForm(id,rkOf(c.seg))?c.res.find(x=>x.id===id):null;const s=r?.outcome;return `<td><div class="cell ${r?stCls(s):'X'}" data-tip="${esc(id)} · ${esc(c.id)}: ${esc(s||'not scored')}">${r?esc({'Pass':'P','Normal Fail':'NF','Critical Fail':'CF','NA':'NA','Needs CRM':'CRM'}[s]||'?'):'·'}</div></td>`}).join('')}</tr>`).join('')}
    </tbody></table></div>
  </div>`;
}

/* ---------- step 2: manual auditor ---------- */
function manualText(st=S){if(st.manualRows)return st.manualRows.map(m=>`${m.id}\t${m.applies||''}\t${m.outcome}\t${m.comment||''}`).join('\n')+(st.manualFacts?'\nCALL FACTS\n'+st.manualFacts.map(f=>`${f.n}\t${f.answer}`).join('\n'):'');return st.manual||''}
const NORM_TASK=()=>`APP TASK (COMPARE MODE, STEP 1 only). Normalise the manual audit. Map every manual line to a row ID of <in_store_framework> (${RB.rows.map(r=>r.id).join(', ')}) by its number or its sub-parameter name. Map labels in any language: Fail / Markdown / NF / फेल → Normal Fail; Critical / CF / Fatal / क्रिटिकल / गंभीर → Critical Fail; N/A / NA / Not applicable / लागू नाही / लागू नहीं → NA; Yes / Met / ✓ / पास → Pass. Keep each comment verbatim, in its own language. Leave out rows the manual auditor did not score. If the manual audit answers call facts, map them to n = 1…${RB.facts.length}: ${RB.facts.map(f=>f.n+' '+f.fact).join('; ')}. Return exactly:
{"manual":[{"id":"7.4","applies":"","outcome":"Pass | Normal Fail | Critical Fail | NA | Needs CRM","comment":"verbatim"}],"facts":[{"n":1,"answer":""}],"unmapped":["manual lines you could not map"]}`;
async function readManualXlsx(file){
  if(!window.XLSX)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
  const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});
  const aoa=n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:false});
  let rows=[],facts=[];
  const OUTH=/^(outcome|status|result|score|manual( qa)?( status| outcome| result)?|audit( result| status)?|manual audit)$/i,MANH=/^manual/i;
  const hdrRow=t=>t.slice(0,20).findIndex(r=>r.some(c=>OUTH.test(String(c).trim()))&&r.some(c=>/^#$|sub-?\s?parameter|^check$|^id$/i.test(String(c).trim())));
  const rubName=wb.SheetNames.find(n=>/presale rubric/i.test(n)&&hdrRow(aoa(n))>=0)||wb.SheetNames.find(n=>hdrRow(aoa(n))>=0);
  const key=x=>String(x||'').toLowerCase().replace(/\(critical\)/g,'').replace(/[^a-z0-9]+/g,'');
  if(rubName){const t=aoa(rubName);const hi=hdrRow(t);
    const h=t[hi].map(c=>String(c).trim().toLowerCase());const ix=re=>h.findIndex(c=>re.test(c));const iId=ix(/^(#|id)$/),iSub=ix(/sub-?\s?parameter|^check$/),iA=ix(/^applies\?/);
    const outs=h.map((c,i)=>OUTH.test(c)?i:-1).filter(i=>i>=0);const iO=outs.find(i=>MANH.test(h[i]))??outs[0];
    const iC=h.map((c,i)=>/^(auditor judges|evidence|comment|comments|remarks?|observation|manual (audit |qa )?comment)/.test(c)?i:-1).filter(i=>i>=0);
    for(const r of t.slice(hi+1)){let id=iId>=0?normId(r[iId]):'';if(!ROWDEF(id)&&iSub>=0){const k=key(r[iSub]);const d=k&&RB.rows.find(x=>key(x.check)===k);id=d?d.id:''}
      if(!ROWDEF(id))continue;const o=normStatus(r[iO]);if(!o)continue;
      rows.push({id,applies:iA>=0?String(r[iA]).trim():'',outcome:o,comment:iC.map(i=>String(r[i]??'').trim()).filter(x=>x&&x!=='–'&&x!=='-'&&x!==String(ROWDEF(id).judges||'').trim()).join(' · ')})}}
  const cfName=wb.SheetNames.find(n=>/call facts/i.test(n));
  if(cfName){const key=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().slice(0,40);for(const r of aoa(cfName)){const f=RB.facts.find(x=>key(x.fact)===key(r[0]));if(f&&String(r[1]).trim()&&!facts.some(x=>x.n===f.n))facts.push({n:f.n,answer:String(r[1]).trim()})}}
  if(!rows.length)throw new Error('No filled Outcome or Status column found. Use the downloaded filled rubric (Presale rubric tab) or the framework sheet with the auditor’s Status column filled in.');
  return{rows,facts}}
async function takeManual(file){const info=$('#mInfo');info.textContent='Reading '+file.name+'…';
  try{if(/\.xlsx?$/i.test(file.name)){const{rows,facts}=await readManualXlsx(file);S.manualRows=rows;S.manualFacts=facts.length?facts:null;S.manualSrc=file.name;$('#manual').value='';S.manual='';
      info.textContent=`Read ${file.name}: ${rows.length} scored checks${facts.length?`, ${facts.length} call facts`:''}. Press “Compare”.`}
    else{$('#manual').value=(await file.text()).trim();S.manualRows=null;S.manualFacts=null;S.manualSrc='';readForm();info.textContent=`Loaded ${file.name} as text. Claude maps it to the rubric rows when you compare.`}
    renderCompare()}catch(e){info.textContent='Could not read '+file.name+': '+(e.message||e)}}
const factKey=s=>{const l=String(s||'').trim().toLowerCase();if(/^y(es)?\b/.test(l))return'yes';if(/^no\b/.test(l))return'no';if(/^n\/?a\b|not applicable/.test(l))return'na';return l.replace(/[^a-z0-9]+/g,' ').trim()};
function factCmp(a,mf){if(!mf)return null;return mf.map(m=>{const f=RB.facts.find(x=>x.n===m.n);const au=(a?.call_facts||[]).find(x=>x.n===m.n)?.answer||'';return{n:m.n,fact:f?.fact||'',auto:au,manual:m.answer,match:factKey(au)===factKey(m.answer)||factKey(au).startsWith(factKey(m.answer))}})}
async function runCompare(){
  readForm();if(!S.audit){$('#cmpErr').textContent='Fill the rubric first (step 1).';return}
  if(!S.manualRows&&!S.manual.trim()){$('#cmpErr').textContent='Load the manual auditor’s filled rubric, or paste their results.';return}
  $('#cmpErr').textContent='';busy(true);
  try{
    let man=S.manualRows,mf=S.manualFacts,unm=[];
    if(!man){const j=await ask(build('COMPARE',NORM_TASK()),t=>$('#cmpProg').textContent='Mapping the manual audit to rubric rows… '+t);
      man=(j.manual||[]).map(m=>({id:normId(m.id),applies:m.applies||'',outcome:normStatus(m.outcome||m.status),comment:m.comment||''})).filter(m=>ROWDEF(m.id)&&m.outcome);mf=(j.facts||[]).filter(f=>f.answer).map(f=>({n:+f.n,answer:f.answer}));if(!mf.length)mf=null;unm=j.unmapped||[];S.manualFacts=mf}
    const auto=Object.fromEntries(rowsOf(S.audit).map(r=>[r.id,r]));
    const rows=man.map(m=>{const a=auto[m.id];const base=a?.outcome||'Not audited (auto)';return{id:m.id,sub:checkName(m.id),base,cur:base,manual:m.outcome,manApplies:m.applies,comment:m.comment||'',evidence:a?.evidence||'',ts:a?.timestamp||'',reasoning:a?.reasoning||'',code:'',err:'',leak:'',cal:'',state:base===m.outcome?'match':'open',tries:[]}});
    S.cmp={rows,unmapped:unm,facts:factCmp(S.audit,mf),base:acc(rows,'base'),passes:0,done:false};S.latest=null;AV='base';
    const fm=S.cmp.facts?S.cmp.facts.filter(f=>!f.match).length:0;
    S.log.unshift({t:'base',text:`Matched against the manual auditor: ${S.cmp.base.all}% agreement (critical checks ${S.cmp.base.crit}%). ${rows.filter(r=>r.state==='open').length} checks disagree${S.cmp.facts?`; ${fm} of ${S.cmp.facts.length} call facts disagree`:''}.`});
    renderAll();await saveCall();recordComparison(S,'Compared');
  }catch(e){$('#cmpErr').textContent=e.message||String(e)}finally{busy(false)}
}
function acc(rows,k){const key=k==='base'?'base':'cur';const both=rows.filter(r=>!/^Not audited/.test(r[key]));const m=x=>x.filter(r=>r[key]===r.manual).length;const cr=both.filter(r=>isCrit(r.id));
  return{all:both.length?Math.round(m(both)/both.length*100):0,crit:cr.length?Math.round(m(cr)/cr.length*100):100,n:both.length}}
let running=false;
function syncBtns(){$('#runCompare').disabled=running;$('#runLoop').disabled=running||!S.cmp||!S.cmp.rows.some(r=>r.state!=='match');$('#stopLoop').disabled=!running;$('#loadM').disabled=running}
/* Accuracy as the QA team measures it: PASS is the positive class.
   Recall = true pass ÷ (true pass + false fail): low recall = Auto QA fails coaches who did the job.
   Specificity = true fail ÷ (true fail + false pass): low specificity = Auto QA passes real mistakes.
   Rows where either side is NA, Needs CRM or not audited are left out of both (they still count in agreement). */
const isF=x=>/Fail/.test(x||'');
const pc1=(x,y)=>y?Math.round(x/y*1000)/10:null;
const fmtP=v=>v==null?'–':v+'%';
function vclass(a,m){if(m==='Pass'&&a==='Pass')return'True pass';if(m==='Pass'&&isF(a))return'False fail';if(isF(m)&&isF(a))return'True fail';if(isF(m)&&a==='Pass')return'False pass';return''}
function conf(rows,k){const key=k==='base'?'base':'cur';const t={tp:0,fn:0,tn:0,fp:0,ex:0};
  for(const r of rows){const v=vclass(r[key],r.manual);if(v==='True pass')t.tp++;else if(v==='False fail')t.fn++;else if(v==='True fail')t.tn++;else if(v==='False pass')t.fp++;else t.ex++}
  return{...t,recall:pc1(t.tp,t.tp+t.fn),spec:pc1(t.tn,t.tn+t.fp)}}
function busy(b){running=b;syncBtns();$('#cmpProg').classList.toggle('pulse',b);if(b&&!$('#cmpProg').textContent)$('#cmpProg').textContent='Working…';if(!b)$('#cmpProg').textContent=''}
function nextCal(){const n=[...ALLCAL,...Object.keys(RULES)].map(k=>parseInt(k.replace(/\D/g,''),10)).filter(Number.isFinite);return 'CAL-'+String((n.length?Math.max(...n):0)+1).padStart(3,'0')}
const LOOP_TASK=(row,it,calId,broke)=>{const d=ROWDEF(row.id)||{seg:{}};const seg=segOf(S.latest||S.audit);const fx=(S.cmp.facts||[]).filter(f=>!f.match);return `APP TASK (COMPARE MODE, STEP 3: one iteration of the feedback loop for ONE mismatch).
Row: ${row.id} ${row.sub} (${d.crit?'CRITICAL row':'non-critical row'}) · allowed outcomes: ${d.allowed} · route: ${seg||'UNKNOWN'} · applies: ${d.applies||''}${d.na&&d.na!=='-'?' · NA: '+d.na:''}
Auto outcome now: ${row.cur} · auto evidence: "${row.evidence}" ${row.ts} · auto reasoning: ${row.reasoning}
Manual outcome: ${row.manual}${row.manApplies?` (manual Applies?: ${row.manApplies})`:''} · manual comment (verbatim): "${row.comment}"
${fx.length?`Call facts where the auto audit and the manual auditor disagree (often the leak behind applicability errors): ${fx.map(f=>`#${f.n} ${f.fact}: auto "${f.auto}" vs manual "${f.manual}"`).join('; ')}`:'Call facts: no disagreement recorded.'}
This mismatch is ${vclass(row.cur,row.manual)==='False fail'?'a FALSE FAIL: auto failed a check the manual auditor passed (it lowers recall, i.e. Auto QA fails coaches who did the job)':vclass(row.cur,row.manual)==='False pass'?'a FALSE PASS: auto passed a check the manual auditor failed (it lowers specificity, i.e. Auto QA passes real mistakes)':'an applicability or severity mismatch (NA, Needs CRM, or Normal vs Critical Fail)'}. Fix it without creating the opposite error on other rows.
Iteration ${it} for this row.
Failed hypotheses already tried for this row (never reuse one): ${row.tries.length?row.tries.map((t,i)=>`(${i+1}) ${t}`).join(' '):'none'}
${broke.length?`Your previous change broke these previously matched rows; REFINE it so they match again: ${broke.join(', ')}`:''}
The CALIBRATION_RULES above already include every adopted change. Use ID ${calId} for your change.
Current outcome of every row scored by both (id: auto → manual): ${S.cmp.rows.map(r=>`${r.id}: ${r.cur} → ${r.manual}`).join('; ')}
Do 3.1 to 3.5 for this row. "leak" says in plain words what made the auto audit disagree (the condition it applied wrongly or missed). "change" is the smallest GENERAL condition change that fixes it (no call IDs, names or store wording): "before" is the condition as the rubric or prompt reads now, "after" the fixed condition. Re-audit this row on the transcript with the amended rules, and regression-check every other row the change could touch. Never delete a critical safety rule. Add CONFLICT if the change contradicts a written source rule (quote both sides in flag_note); add DISPUTE if strong verbatim evidence says the manual outcome is a human slip.
Return exactly:
{"diagnosis_code":"A|B|C|D|E|F|G|H","leak":"one line: what was leaking","hypothesis":"short label for this attempt","feedback_taken":"one line","change":{"row":"${row.id}","type":"CLARIFY|EXAMPLE|EDGE|SUBPARAM|APPLICABILITY|SEVERITY|VARIABLE|TRANSCRIPT","before":"condition before","after":"condition after","rule_text":"one-line general rule for CALIBRATION_RULES","grounding":"manual comment + source"},
 "flags":[],"flag_note":"","new_edge_case":null,
 "re_audit":{"outcome":"Pass | Normal Fail | Critical Fail | NA | Needs CRM","evidence":"quote ≤25 words","timestamp":"mm:ss","reasoning":"one line"},
 "regression":[{"id":"","outcome":"","evidence":""}],
 "question_for_user":""}
"new_edge_case", when you create one, is {"id":"","applies_when":"","pass":"","fail":"","na":"","why":""}. "regression" lists only OTHER rows whose outcome would change under the amended rules.`};
const TRIES_PER_PASS=3;
async function runLoop(){
  if(!S.cmp)return;busy(true);
  const target=+$('#target').value,maxP=+$('#maxPass').value;
  try{
    while(true){
      const pass=++S.cmp.passes;
      for(const r of S.cmp.rows)if(r.state==='unresolved')r.state='open';
      S.log.unshift({t:'pass',text:`Pass ${pass}: fixing ${S.cmp.rows.filter(r=>r.state==='open').length} disagreements, critical checks first.`});renderAll();
      const queue=()=>S.cmp.rows.filter(r=>r.state==='open'&&!r.passDone).sort((a,b)=>(isCrit(b.id)-isCrit(a.id))||(ORDER(a.id)-ORDER(b.id)));
      for(const r of S.cmp.rows)r.passDone=false;
      let row;
      while((row=queue()[0])){
        let broke=[],prevCal=null,n=0;
        while(row.state==='open'&&n<TRIES_PER_PASS){
          n++;const it=row.tries.length+1;
          const calId=prevCal&&broke.length?prevCal+'a':nextCal();
          $('#cmpProg').textContent=`Pass ${pass} · row ${row.id}, attempt ${n}…`;
          const j=await ask(build('COMPARE',LOOP_TASK(row,it,calId,broke)),t=>$('#cmpProg').textContent=`Pass ${pass} · row ${row.id}, attempt ${n}: ${t}`);
          const prevStatus=row.cur;const before={};for(const r of S.cmp.rows)before[r.id]=r.cur===r.manual;
          const flags=(j.flags||[]).map(f=>String(f).toUpperCase());
          if(prevCal&&RULES[prevCal]&&broke.length){RULES[prevCal].status='Superseded';await saveRule(RULES[prevCal])}
          const rule={id:calId,fw:FW,row:row.id,type:j.change?.type||'',before:j.change?.before||'',after:j.change?.after||'',text:j.change?.rule_text||j.change?.after||'',leak:j.leak||j.diagnosis||'',grounding:j.change?.grounding||'',callId:S.vars.CALL_ID,date:today(),qa:S.vars.QA_NAME||'',flags,flagNote:j.flag_note||'',status:'Provisional'};
          RULES[calId]=rule;
          const ra=j.re_audit||{};row.cur=normStatus(ra.outcome||ra.status)||row.cur;row.evidence=ra.evidence||row.evidence;row.ts=ra.timestamp||row.ts;row.reasoning=ra.reasoning||row.reasoning;
          row.code=String(j.diagnosis_code||'').trim().charAt(0).toUpperCase();row.err=ERRTYPE[row.code]||'';row.leak=rule.leak;
          for(const g of j.regression||[]){const r=S.cmp.rows.find(x=>x.id===normId(g.id));const o=normStatus(g.outcome||g.status);if(r&&r!==row&&o){r.cur=o;if(g.evidence)r.evidence=g.evidence}}
          broke=S.cmp.rows.filter(r=>r!==row&&before[r.id]&&r.cur!==r.manual).map(r=>r.id);
          for(const r of S.cmp.rows){if(r===row)continue;if(r.state==='match'&&r.cur!==r.manual)r.state='open';else if(r.state!=='match'&&r.cur===r.manual)r.state='match'}
          if(j.new_edge_case&&j.new_edge_case.id)S.edges.push({...j.new_edge_case,cal:calId});
          const matched=row.cur===row.manual&&!broke.length;let result;
          if(matched){row.state='match';row.cal=calId;rule.status=flags.includes('CONFLICT')?'Conflict':flags.length?'Provisional':'Adopted';result='Fixed: matches the manual auditor'}
          else if(broke.length){prevCal=calId;row.tries.push(j.hypothesis||calId);result=`Broke ${broke.join(', ')}: refining to ${calId}a`}
          else{rule.status='Rejected';row.tries.push(j.hypothesis||rule.leak||calId);prevCal=null;result=n>=TRIES_PER_PASS?'Not fixed this pass':'Still disagrees: next hypothesis'}
          if(!matched&&n>=TRIES_PER_PASS){row.state='unresolved';row.question=j.question_for_user||'Which outcome is right for this check, and why?'}
          S.log.unshift({t:'it',pass,n:S.log.filter(x=>x.t==='it').length+1,row:row.id,sub:row.sub,auto:prevStatus,manual:row.manual,code:row.code,diag:rule.leak,fb:j.feedback_taken,comment:row.comment,cal:calId,type:rule.type,before:rule.before,after:rule.after,edge:j.new_edge_case?.id?`${j.new_edge_case.id}: ${j.new_edge_case.applies_when||''}`:'',re:row.cur,ev:row.evidence,evts:row.ts,reg:(j.regression||[]).length?`${(j.regression||[]).map(g=>g.id+' → '+(g.outcome||g.status)).join(', ')}${broke.length?' · broke '+broke.join(', '):''}`:'no other row changed',result,ok:matched,flags:flags.length?flags.join(', ')+(j.flag_note?': '+j.flag_note:''):'',q:row.state==='unresolved'?row.question:''});
          await saveRule(rule);renderAll();await saveCall();
        }
        row.passDone=true;
      }
      // verification: re-run the whole audit with the new rules
      $('#cmpProg').textContent=`Pass ${pass} · re-running the full audit with ${rulesBlock().split('\n').filter(Boolean).length} calibration rules…`;
      const j=await fullAudit(S,t=>$('#cmpProg').textContent=`Pass ${pass} · full re-audit: ${t}`);
      S.latest=j;const auto=Object.fromEntries(rowsOf(j).map(r=>[r.id,r]));const back=[];
      for(const r of S.cmp.rows){const a=auto[r.id];const o=a?.outcome||r.cur;if(r.state==='match'&&o!==r.manual)back.push(r.id);r.cur=o;if(a){r.evidence=a.evidence||r.evidence;r.ts=a.timestamp||r.ts;r.reasoning=a.reasoning||r.reasoning}r.state=o===r.manual?'match':'open'}
      S.cmp.facts=factCmp(j,S.manualFacts);
      const now=acc(S.cmp.rows,'cur');
      S.log.unshift({t:'verify',pass,acc:now.all,crit:now.crit,back,text:`Pass ${pass} check: the full re-audit with the new rules agrees on ${now.all}% (critical ${now.crit}%).${back.length?` Leaked back in the full run: ${back.join(', ')}.`:' Every fix held in the full run.'}`});
      renderAll();await saveCall();
      if(!S.cmp.rows.some(r=>r.state!=='match')||now.all>=target||pass>=maxP)break;
    }
    finish();
  }catch(e){if(e.name==='AbortError'||e.code==='aborted'){$('#cmpErr').textContent='Loop stopped. Run it again to carry on.'}else $('#cmpErr').textContent=(e.code==='rate_limited'?'Rate limited: wait a minute, then run the loop again. ':'')+(e.message||String(e))}
  finally{busy(false);renderAll();await saveCall()}
}
async function finish(){
  if(!S.cmp)return;S.cmp.done=true;S.cmp.final=acc(S.cmp.rows,'cur');setTimeout(()=>{if(S.latest)recordReport(S,S.latest,'After calibration');recordComparison(S,'After the feedback loop')},0);
  const n=parseInt((VERSION.match(/(\d+)$/)||[0,1])[1],10)+1;S.cmp.nextVer='P-v'+n;
  if(Object.values(RULES).some(r=>r.callId===S.vars.CALL_ID&&['Adopted','Provisional','Conflict'].includes(r.status))){VERSION=S.cmp.nextVer;await saveMeta()}
  const left=S.cmp.rows.filter(r=>r.state!=='match');
  S.log.unshift({t:'base',text:`Loop finished after ${S.cmp.passes} pass${S.cmp.passes>1?'es':''}: ${S.cmp.base.all}% → ${S.cmp.final.all}% agreement (critical ${S.cmp.base.crit}% → ${S.cmp.final.crit}%). ${left.length?`Still open: ${left.map(r=>r.id).join(', ')}, see the questions for you.`:'Every check matches the manual auditor.'} Next prompt version ${S.cmp.nextVer}.`});
}
function tsvRows(){const v=S.vars,c=S.cmp;const h=['Audit date','QA name','Call ID','Visit duration (min)','Consultation route','Parameter','Sub-Parameter','Auto QA status','Manual QA status','Match','Error type','Auto QA evidence','Auto QA reasoning','Manual audit comment','Delta (feed back to Auto QA)','Prompt version'];
  const auto=Object.fromEntries(rowsOf(S.audit).map(r=>[r.id,r]));
  return[h.join('\t'),...c.rows.map(r=>[v.AUDIT_DATE||today(),v.QA_NAME,v.CALL_ID,v.VISIT_DURATION,segOf(S.audit),'',checkName(r.id),r.base,r.manual,'',r.base===r.manual?'':(r.err||'Unresolved'),auto[r.id]?.evidence,auto[r.id]?.reasoning,r.comment,r.cal?`${r.cal}: ${RULES[r.cal]?.text||''}`:(r.state!=='match'?'UNRESOLVED: needs human':''),S.ver||VERSION].map(cl).join('\t'))].join('\n')}
function fwRows(){const rs=Object.values(RULES).filter(r=>r.callId===S.vars.CALL_ID&&!['Rejected','Superseded'].includes(r.status));
  return['Sr.No\tDate\tUpdate description\tQA\tStatus',...rs.map((r,i)=>[i+1,r.date,`${r.id} [${r.row}] ${r.type}: ${r.text}${r.flags?.includes('CONFLICT')?' (Conflict: needs QA lead sign-off)':''}${r.flags?.includes('DISPUTE')?' (Dispute)':''}`.replace(/[\t\n]+/g,' '),r.qa,r.flags?.length?'To confirm':r.status==='Adopted'?'Done':'Draft'].join('\t'))].join('\n')}
function renderCompare(){
  $('#mSrc').textContent=S.manualRows?`Using ${S.manualSrc||'the loaded workbook'}: ${S.manualRows.length} scored checks${S.manualFacts?`, ${S.manualFacts.length} call facts`:''}.`:'';
  $('#manualWrap').hidden=!!S.manualRows;
  const c=S.cmp;if(!c){$('#cmpOut').innerHTML='';$('#cmpKpi').innerHTML=S.audit?'':emptyCard('Fill the rubric first','Step 2 compares the auto audit with the manual auditor, so this call needs step 1 first.','setup','Start a new audit');syncBtns();return}
  const now=acc(c.rows,'cur');const cb=conf(c.rows,'base'),cn=conf(c.rows,'cur');const fm=c.facts?c.facts.filter(f=>f.match).length:null;
  const its=S.log.filter(l=>l.t==='it'||l.t==='verify'||l.t==='pass').slice().reverse();
  $('#cmpKpi').innerHTML=`<div class="kpis">${kpi('Agreement now',now.all+'%',`Baseline ${c.base.all}% · ${now.n} checks scored by both`,now.all>=90?'hero':'')}${kpi('Critical checks',now.crit+'%',`Baseline ${c.base.crit}%`)}${kpi('Call facts agree',fm==null?'–':`${fm} of ${c.facts.length}`,fm==null?'Manual audit had no call facts':'Latest audit')}${kpi('Recall',fmtP(cn.recall),`Baseline ${fmtP(cb.recall)} · ${cn.fn} false fail${cn.fn===1?'':'s'}`,cn.recall!=null&&cn.recall<90?'alarm':'')}${kpi('Specificity',fmtP(cn.spec),`Baseline ${fmtP(cb.spec)} · ${cn.fp} false pass${cn.fp===1?'':'es'}`,cn.spec!=null&&cn.spec<90?'alarm':'')}${kpi('Still disagree',String(c.rows.filter(r=>r.state!=='match').length),c.done?`Loop finished · ${c.passes} pass${c.passes>1?'es':''}`:'Run the feedback loop')}</div>`;
  const cell=(lab,b,n,bad)=>`<td><b class="${bad&&n?'bad':''}" style="font:600 20px 'Space Grotesk',sans-serif">${n}</b> <span class="note">${esc(lab)}${b!==n?` · baseline ${b}`:''}</span></td>`;
  const ids=v=>c.rows.filter(r=>vclass(r.cur,r.manual)===v).map(r=>r.id).join(', ')||'none';
  $('#cmpOut').innerHTML=`
  <div class="card"><div class="cardh"><h2>Recall and specificity</h2><p class="note">Pass is the positive class. <b>Recall</b> = true pass ÷ (true pass + false fail): low recall means Auto QA is failing coaches who did the job. <b>Specificity</b> = true fail ÷ (true fail + false pass): low specificity means Auto QA is passing real mistakes. Normal and Critical Fail both count as Fail.</p></div>
    <div class="scroll"><table class="stack"><thead><tr><th></th><th>Auto: Pass</th><th>Auto: Fail</th><th class="num">Rate now</th></tr></thead><tbody>
      <tr><th scope="row">Manual: Pass</th>${cell('true pass',cb.tp,cn.tp)}${cell('false fail',cb.fn,cn.fn,1)}<td class="num"><b>${fmtP(cn.recall)}</b><div class="note">recall · was ${fmtP(cb.recall)}</div></td></tr>
      <tr><th scope="row">Manual: Fail</th>${cell('false pass',cb.fp,cn.fp,1)}${cell('true fail',cb.tn,cn.tn)}<td class="num"><b>${fmtP(cn.spec)}</b><div class="note">specificity · was ${fmtP(cb.spec)}</div></td></tr>
    </tbody></table></div>
    <p class="note" style="margin-top:8px">False fails now: ${esc(ids('False fail'))} · False passes now: ${esc(ids('False pass'))} · Left out (NA or Needs CRM on either side): ${cn.ex}</p></div>
  <div class="card"><div class="cardh"><h2>What was leaking, and what was fixed</h2><p class="note">One line per attempt, oldest first. “Leaked back” means a fix held for its own check but not in the full re-audit, so the next pass works on it again.</p></div>
    ${its.length?`<div class="scroll"><table class="stack leak"><thead><tr><th>Check</th><th>Auto → Manual</th><th>What was leaking</th><th>Condition fixed</th><th>Result</th></tr></thead><tbody>${its.map(l=>l.t==='it'?`<tr><td class="id">${esc(l.row)}<div class="note" style="font-family:Inter">${esc(l.sub)}</div></td><td>${stamp(l.auto)} → ${stamp(l.manual)}</td><td>${l.code?`<span class="tag" data-tip="${esc(DIAG[l.code]||'')}">${esc(l.code)} · ${esc((DIAG[l.code]||'').split(':')[0])}</span><br>`:''}${esc(l.diag)}${l.comment?`<div class="note">Auditor: “${esc(l.comment)}”</div>`:''}</td><td><b>${esc(l.cal)}</b> ${esc(l.type)}${l.before?`<div class="note"><s>${esc(l.before)}</s></div>`:''}<div>${esc(l.after)}</div>${l.flags?`<div class="warn">⚠ ${esc(l.flags)}</div>`:''}</td><td>${l.ok?'<span class="ok">✓ Fixed</span>':'<span class="bad">✗</span>'} <span class="note">${esc(l.result)}</span>${l.q?`<div><b>Question for you:</b> ${esc(l.q)}</div>`:''}</td></tr>`:`<tr class="pv"><td colspan="5">${l.t==='verify'?'<b>Full re-audit</b> · ':''}${esc(l.text)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">Run the feedback loop. Each disagreement is diagnosed, the condition is fixed as a calibration rule, the check is re-audited, and then the whole call is re-run to confirm the fixes hold.</p>'}
  </div>
  <div class="card"><div class="cardh"><h2>Auto vs manual, check by check</h2><p class="note">Agreement over ${now.n} checks scored by both: baseline ${c.base.all}% → now <b>${now.all}%</b> · critical ${c.base.crit}% → ${now.crit}%</p></div><div class="scroll">
  <table class="stack"><thead><tr><th>#</th><th>Check</th><th>Auto (baseline)</th><th>Manual</th><th>Auto now</th><th>State</th><th>Manual comment</th></tr></thead><tbody>${c.rows.map(r=>`<tr><td class="id">${esc(r.id)}${isCrit(r.id)?'<div class="crit">CRITICAL</div>':''}</td><td>${esc(r.sub)}</td><td>${stamp(r.base)}</td><td>${stamp(r.manual)}</td><td>${stamp(r.cur)}</td><td>${vclass(r.cur,r.manual).startsWith('False')?`<span class="tag">${vclass(r.cur,r.manual)}</span> `:''}${r.state==='match'?`<span class="ok">Match</span>${r.cal?` <span class="tag">${esc(r.cal)}</span>`:''}`:r.state==='unresolved'?`<span class="bad">Unresolved</span><div class="note">${esc(r.question||'')}</div>`:'<span class="bad">Disagrees</span>'}</td><td>${esc(r.comment)}</td></tr>`).join('')}</tbody></table></div>
  ${c.unmapped?.length?`<p class="note">Manual lines not mapped: ${c.unmapped.map(esc).join(' · ')}</p>`:''}</div>
  ${c.facts?`<div class="card"><div class="cardh"><h2>Call facts, auto vs manual</h2><p class="note">A wrong call fact switches rows on or off, so it is a common leak.</p></div><table class="stack"><thead><tr><th class="num">#</th><th>Fact</th><th>Auto</th><th>Manual</th><th>Match</th></tr></thead><tbody>${c.facts.map(f=>`<tr><td class="num">${f.n}</td><td>${esc(f.fact)}</td><td>${esc(f.auto||'—')}</td><td>${esc(f.manual)}</td><td>${f.match?'<span class="ok">Yes</span>':'<span class="bad">No</span>'}</td></tr>`).join('')}</tbody></table></div>`:''}
  ${c.done?`<div class="card" style="display:grid;gap:12px"><h2>Ready to paste</h2>
  <details open><summary>Audit-comparison rows (tab-separated)</summary><p class="note">Parameter and Match are left empty for the sheet's header formula. Auto QA status is the baseline, so the sheet measures the prompt as it was.</p><pre id="tsv">${esc(tsvRows())}</pre><button class="btn sm ghost" data-copy="tsv">Copy rows</button></details>
  <details><summary>Framework-updates rows</summary><pre id="fw">${esc(fwRows())}</pre><button class="btn sm ghost" data-copy="fw">Copy rows</button></details>
  <p class="note">Next prompt version: <b>${esc(c.nextVer)}</b>. The calibration rules are in the side panel and go into every new audit automatically. The filled-rubric download now includes the comparison and the leaks &amp; fixes.</p></div>`:''}`;
  syncBtns();
}

/* ---------- side panel ---------- */
function renderPanel(){
  const c=S.cmp,now=c?acc(c.rows,'cur'):null;
  $('#spTitle').textContent='Calibration log: '+(S.vars.CALL_ID||'no call');
  const mine=Object.values(RULES).filter(r=>r.callId===S.vars.CALL_ID);
  $('#spStatus').innerHTML=`<div>Prompt ${esc(S.ver||verLabel())}${c?.nextVer?' → '+esc(c.nextVer):''} · ${S.log.filter(x=>x.t==='it').length} fixes tried${c?.passes?` · ${c.passes} pass${c.passes>1?'es':''}`:''}</div>
   <div class="acc">${c?`${c.base.all}% → ${now.all}%`:'—'}</div><div class="note">${c?`Agreement with the manual auditor · critical ${c.base.crit}% → ${now.crit}%`:'Agreement appears after step 2'}</div>
   <div style="margin-top:6px">Disagreeing: ${c?esc(c.rows.filter(r=>r.state!=='match').map(r=>r.id).join(', ')||'none'):'—'}<br>Disputes / conflicts: ${esc(mine.filter(r=>r.flags?.length&&r.status!=='Rejected').map(r=>r.id).join(', ')||'none')}</div>`;
  $('#spLog').innerHTML=S.log.length?S.log.map(l=>l.t!=='it'?`<div class="it${l.t==='verify'?' vf':''}">${esc(l.text)}</div>`:`<div class="it"><h4>${esc(l.row)} ${esc(l.sub)} <span class="note">#${l.n}</span></h4><ul>
   <li>Auto → Manual: ${esc(l.auto)} → ${esc(l.manual)}</li><li><b>What was leaking:</b> ${esc(l.code)} ${esc(l.diag)}</li>
   <li><b>Condition fixed:</b> ${esc(l.cal)} ${esc(l.type)}: “${esc(l.after)}”${l.before?` (was “${esc(l.before)}”)`:''}</li>${l.edge?`<li>New edge case: ${esc(l.edge)}</li>`:''}
   <li>Re-audit: ${esc(l.re)}${l.ev?` · <q>${esc(l.ev)}</q> ${esc(l.evts)}`:''}</li><li>Regression: ${esc(l.reg)}</li><li>Result: ${esc(l.result)}</li>${l.flags?`<li>⚠ ${esc(l.flags)}</li>`:''}${l.q?`<li><b>Question for you:</b> ${esc(l.q)}</li>`:''}</ul></div>`).join(''):'<p class="empty">Run an audit to open the log.</p>';
  const all=Object.values(RULES).sort((a,b)=>b.id.localeCompare(a.id,undefined,{numeric:true}));
  $('#spRules').innerHTML=all.length?all.map(r=>`<div class="rule"><b>${esc(r.id)}</b> · row ${esc(r.row)} · ${esc(r.type)} <select data-rule="${esc(r.id)}" aria-label="Status of ${esc(r.id)}">${['Adopted','Provisional','Conflict','Rejected','Superseded'].map(s=>`<option${s===r.status?' selected':''}>${s}</option>`).join('')}</select><div>${esc(r.text)}</div>${r.leak?`<div class="note">Leak: ${esc(r.leak)}</div>`:''}<div class="note">From ${esc(r.callId)}, ${esc(r.date)}${r.flags?.length?' · ⚠ '+esc(r.flags.join(', ')):''}${r.flagNote?': '+esc(r.flagNote):''}</div></div>`).join(''):'<p class="empty">No rules yet.</p>';
  $('#spEdges').innerHTML=S.edges.length?`<table><thead><tr><th>ID</th><th>Applies when · Pass · Fail · NA</th></tr></thead><tbody>${S.edges.map(e=>`<tr><td class="id">${esc(e.id)}</td><td>${esc(e.applies_when)} · Pass: ${esc(e.pass)} · Fail: ${esc(e.fail)} · NA: ${esc(e.na)}<div class="note">${esc(e.why||'')} (${esc(e.cal)})</div></td></tr>`).join('')}</tbody></table>`:'<p class="empty">None this call.</p>';
  $('#spBlock').textContent=rulesBlock()||'(none yet)';
}
let VIEW='overview';
function titles(){const id=S.vars.CALL_ID,m=[S.vars.COACH,S.vars.STORE,segOf(S.audit)].filter(Boolean).join(' · ');
  const t={reports:['Reports','Every report generated, newest first, as it was when it was made. Each one is also in the team Google Sheet.'],overview:['QA overview',`${allCalls().length} calls audited · ${IDX.length} in the pipeline · prompt ${verLabel()}`],calls:['Pipeline','Every transcript you add is saved here. Each call moves through: uploaded → rubric filled → compared with the manual auditor → calibrated.'],audit:[id?'Filled rubric: '+id:'Filled rubric',(m?m+' · ':'')+'step 1 of 2 · prompt '+(S.ver||verLabel())],compare:[id?'Manual auditor & feedback loop: '+id:'Manual auditor & feedback loop','Step 2 of 2: compare with the manual auditor and fix what leaks until the answers match'],setup:[id?'Audit setup: '+id:'Audit setup','Transcript + variables + prompt → the filled rubric']}[VIEW];
  $('#pgTitle').textContent=t[0];$('#pgSub').textContent=t[1]}
function renderAll(){renderReports();renderSpeakers();RK=rkOf(segOf(viewAudit())||S.vars.CONSULTATION_ROUTE);renderAudit();renderCompare();renderPanel();renderOverview();renderPipeline();titles();tInfo();$('#hdr').textContent=`Prompt ${verLabel()}`}

/* ---------- storage ---------- */
async function saveRule(r){if(!db)return;try{await db.doc('cal/'+r.id).set(r)}catch(e){$('#dbNote').textContent='Could not save rule '+r.id+': '+e.message}}
async function saveMeta(){if(!db)return;try{await db.doc('meta/state').set({version:VERSION,fw:FW})}catch(e){}}
async function saveCall(st=S){if(!st.vars.CALL_ID)st.vars.CALL_ID='CALL-'+Date.now().toString(36).toUpperCase();if(!st.id)st.id=did(st.vars.CALL_ID);if(!st.created)st.created=Date.now();
  const sum=summaryOf(st);LOCAL[st.id]=st;upsertIdx(sum);if(!db)return;
  try{await db.doc('calls/'+st.id).set(JSON.parse(JSON.stringify({...st,updated:Date.now()})));await db.doc('index/'+st.id).set(JSON.parse(JSON.stringify(sum)))}catch(e){$('#dbNote').textContent='Not saved: '+e.message}}
async function loadIndex(){
  if(!db){LOADING=false;renderAll();return}
  const tm=setTimeout(()=>{if(LOADING)$('#dbNote').textContent='Saved calls are slow to load. They appear as soon as they arrive.'},10000);
  try{const q=await db.collection('index').orderBy('updated','desc').limit(2000).get();IDX=q.docs.map(d=>({...JSON.parse(JSON.stringify(d.data())),key:d.id}));
    if(!IDX.length){const c=await db.collection('calls').limit(50).get();
      for(const d of c.docs){const st={...fresh(),...JSON.parse(JSON.stringify(d.data())),id:d.id};st.vars=migrate(st.vars);if(st.audit)st.audit=normAudit(st.audit);if(st.latest)st.latest=normAudit(st.latest);const sum=summaryOf(st);sum.updated=st.updated||Date.now();IDX.push(sum);try{await db.doc('index/'+d.id).set(sum)}catch(_){}}}}
  catch(e){$('#dbNote').textContent='Could not load saved calls: '+e.message}
  finally{for(const x of IDX)if(x.fw!==FW&&x.stage!=='Uploaded'){x.stage='Uploaded';x.old=true;x.out={};x.base=null;x.now=null;x.codes={}}
    clearTimeout(tm);LOADING=false;fillCallsSelect();renderAll()}}
function loadState(st){S={...fresh(),...st};S.vars=migrate(S.vars);delete S._id;delete S.updated;if(S.audit&&S.fw!==FW){S.audit=null;S.latest=null;S.cmp=null;S.log=[];S.old=true}if(S.audit&&RB)S.audit=normAudit(S.audit);if(S.latest&&RB)S.latest=normAudit(S.latest);AV=S.latest?'latest':'base';FILT='all';
  $('#mInfo').textContent='';fillForm();fillCallsSelect();renderAll()}
async function openCall(key,quiet){
  if(!key){S=fresh();fillForm();fillCallsSelect();renderAll();if(!quiet)show('calls');return}
  if(LOCAL[key]){loadState(JSON.parse(JSON.stringify(LOCAL[key])));if(!quiet)show(S.audit?'audit':'setup');return}
  if(!db)return;$('#openProg').hidden=false;$('#openProg').classList.add('pulse');$('#openProg').textContent='Opening the call…';
  try{const s=await db.doc('calls/'+key).get();if(s.exists){const st={...JSON.parse(JSON.stringify(s.data())),id:key};LOCAL[key]=st;loadState(JSON.parse(JSON.stringify(st)));if(!quiet)show(S.audit?'audit':'setup')}else $('#dbNote').textContent='That call is no longer saved.'}
  catch(e){$('#dbNote').textContent='Could not open the call: '+e.message}finally{$('#openProg').classList.remove('pulse');$('#openProg').hidden=true}}
async function deleteCall(key){delete LOCAL[key];IDX=IDX.filter(x=>x.key!==key);if(S.id===key){S=fresh();fillForm()}
  if(db){try{await db.doc('calls/'+key).delete();await db.doc('index/'+key).delete()}catch(e){$('#dbNote').textContent='Could not delete: '+e.message}}fillCallsSelect();renderAll()}

/* ---------- pipeline: add transcripts ---------- */
function varsFromFile(file,t){const stem=file.name.replace(/\.[^.]+$/,'').trim();const v={CALL_ID:stem.slice(0,60)||'CALL-'+Date.now().toString(36).toUpperCase()};
  const d=detectLang(t);if(d)v.TRANSCRIPT_LANGUAGE=d;
  if(META){if(META.dur)v.VISIT_DURATION=String(Math.round(META.dur/60));if(!v.TRANSCRIPT_LANGUAGE&&META.lang){const l=META.lang.toLowerCase();const o=[/marathi|^mr/.test(l)&&'Marathi',/hindi|hinglish|^hi/.test(l)&&'Hindi',/english|hinglish|^en/.test(l)&&'English'].filter(Boolean).join(' + ');if(LANGS.includes(o))v.TRANSCRIPT_LANGUAGE=o}
    const m=(META.file||file.name).replace(/\.[^.]+$/,'').split(/\s+-\s+/);if(m.length===2)v.STORE=m[1].trim()}return v}
const TEXT_EXT=/\.(txt|srt|vtt|json|csv|tsv|docx)$/i,MAN_EXT=/\.xlsx?$/i;
const folderOf=f=>{const p=String(f._path||f.webkitRelativePath||'').split('/').filter(Boolean);return p.length>1?p.slice(0,-1).join(' / '):''};
const stemKey=n=>String(n||'').replace(/\.[^.]+$/,'').toLowerCase().replace(/filled rubric|manual( audit| qa)?|qa audit|audit|\bqa\b|\(\d+\)/g,' ').replace(/[^a-z0-9ऀ-ॿ]+/g,'');
/* read a dropped folder tree (Chrome, Edge, Safari, Firefox) */
async function filesFromDrop(dt){const items=[...(dt.items||[])].map(i=>i.webkitGetAsEntry?.()).filter(Boolean);if(!items.some(e=>e.isDirectory))return[...dt.files];
  const out=[];const walk=async(e,path)=>{if(e.isFile){const f=await new Promise((ok,no)=>e.file(ok,no));f._path=path+f.name;out.push(f)}else if(e.isDirectory){const r=e.createReader();let batch;do{batch=await new Promise((ok,no)=>r.readEntries(ok,no));for(const c of batch)await walk(c,path+e.name+'/')}while(batch.length)}};
  for(const e of items)await walk(e,'');return out}
async function ingest(files){files=[...files].filter(f=>!/^\./.test(f.name)&&!/(^|\/)\./.test(f._path||f.webkitRelativePath||''));if(!files.length)return;const info=$('#upInfo'),made=[],bad=[],skipped=[];
  const tx=files.filter(f=>TEXT_EXT.test(f.name)),mx=files.filter(f=>MAN_EXT.test(f.name));for(const f of files)if(!TEXT_EXT.test(f.name)&&!MAN_EXT.test(f.name))skipped.push(f.name);
  const folders=new Set(files.map(folderOf).filter(Boolean));
  info.classList.add('pulse');
  for(const[n,file]of tx.entries()){info.textContent=`Reading ${file.name} (${n+1} of ${tx.length}${folders.size?` · ${folders.size} folder${folders.size>1?'s':''}`:''})…`;
    try{META=null;const t=await readTranscript(file);const v=varsFromFile(file,t);const base=v.CALL_ID;let k=2;const taken=()=>new Set([...IDX.map(x=>x.key),...made.map(m=>m.id)]);while(taken().has(did(v.CALL_ID)))v.CALL_ID=`${base} (${k++})`;
      const st={...fresh(),vars:v,transcript:t,file:file.name,folder:folderOf(file),created:Date.now(),id:did(v.CALL_ID),tmeta:META?{labels:META.labels,gaps:META.gaps}:null};
      await saveCall(st);made.push(st)}
    catch(e){bad.push(`${file.name}: ${e.message||e}`)}}
  /* manual audits (.xlsx): attach each to the call with the same name, preferring one in the same folder */
  let matched=0;const unmatched=[];
  for(const[n,file]of mx.entries()){info.textContent=`Reading manual audit ${file.name} (${n+1} of ${mx.length})…`;
    try{const k=stemKey(file.name),fo=folderOf(file);const cands=IDX.filter(c=>{const a=stemKey(c.id);return a&&k&&(a===k||(k.length>5&&a.includes(k))||(a.length>5&&k.includes(a)))});
      const hit=cands.find(c=>c.folder===fo&&stemKey(c.id)===k)||cands.find(c=>stemKey(c.id)===k)||cands.find(c=>c.folder===fo)||cands[0];
      if(!hit){unmatched.push(file.name);continue}
      const{rows,facts}=await readManualXlsx(file);const st=await loadCallState(hit.key);if(!st){unmatched.push(file.name);continue}
      st.manualRows=rows;st.manualFacts=facts.length?facts:null;st.manualSrc=file.name;st.manual='';await saveCall(st);if(S.id===st.id)loadState(JSON.parse(JSON.stringify(st)));matched++}
    catch(e){bad.push(`${file.name}: ${e.message||e}`)}}
  info.classList.remove('pulse');
  info.textContent=[made.length&&`Added ${made.length} call${made.length>1?'s':''}${folders.size?` from ${folders.size} folder${folders.size>1?'s':''}`:''}${db?', saved for your team':' (this view cannot save, so they last until you close it)'}.`,
    matched&&`Attached ${matched} manual audit${matched>1?'s':''} to their calls.`,unmatched.length&&`No call with the same name for ${unmatched.join(', ')}.`,
    skipped.length&&`Skipped ${skipped.length} other file${skipped.length>1?'s':''}.`,bad.length&&`Could not read ${bad.join('; ')}.`].filter(Boolean).join(' ')||'Nothing to add: no transcript or manual audit files found.';
  if(made.length===1&&!mx.length&&!folders.size){loadState(JSON.parse(JSON.stringify(made[0])));show('setup')}else renderAll()}
async function loadCallState(key){let st=LOCAL[key];if(!st&&db){const s=await db.doc('calls/'+key).get();if(s.exists){st={...JSON.parse(JSON.stringify(s.data())),id:key};LOCAL[key]=st}}
  if(!st)return null;st={...fresh(),...JSON.parse(JSON.stringify(st))};st.vars=migrate(st.vars);delete st._id;delete st.updated;if(st.audit&&st.fw!==FW){st.audit=null;st.latest=null;st.cmp=null;st.log=[];st.old=true}return st}
function tInfo(){const el=$('#tInfo');if(!el)return;const t=S.transcript||'';if(!t.trim()&&S.trimmed){el.textContent=`Transcript removed to save space after the report went to Drive (${S.tlines||0} lines). The report and its PDF are kept. Add the transcript again only to re-fill or re-run this call.`;return}
  if(!t.trim()){el.textContent='No call open. Add transcripts in the pipeline, open one from there, or paste a transcript here to start a new call.';return}
  const n=t.split('\n').filter(Boolean).length,stamped=(t.match(/^\[\d/gm)||[]).length,gaps=(t.match(/\(no speech transcribed/g)||[]).length,nolab=/\[No coach \/ customer labels/.test(t);
  const lg=LANGS.includes(S.vars.TRANSCRIPT_LANGUAGE)?S.vars.TRANSCRIPT_LANGUAGE:detectLang(t);
  el.textContent=`${S.old?'Filled earlier with the old 60-check rubric, so it needs filling again with the new framework. ':''}${S.file?S.file+': ':''}${n} lines${lg?` in ${lg}`:''}${stamped?`, ${stamped} with timestamps`:', no timestamps (the 3-minute disclaimer rule can only be judged roughly)'}${nolab?'. No coach / customer labels: the audit works out who is speaking':''}${gaps?`. ${gaps} silences of 45 s or more marked`:''}. ${S.audit?'Already audited: running again replaces the filled rubric.':'Not audited yet.'}`}
let batching=false,stopBatch=false,BATCH_CTL=null;const BSTAT={},SEL=new Set();let PFOLD='',PSTAGE='';
async function auditState(st,prog,ctl){if(!String(st.transcript||'').trim())throw Object.assign(new Error(st.trimmed?'Transcript removed after the report went to Drive: add it again to re-fill':'No transcript'),{code:'not_granted'});if(SPK_TRAIN&&!st.spk?.confirmed){if(!spkValid(st)){prog&&prog('Identifying the speakers…');await runSpeakers(st,t=>prog&&prog('Speakers: '+t),ctl);await saveCall(st)}st._spkOnly=true;return st}if(!spkValid(st)){prog&&prog('Identifying the speakers…');try{await runSpeakers(st,t=>prog&&prog('Speakers: '+t),ctl);await saveCall(st)}catch(e){if(e?.name==='AbortError'||e?.code==='aborted')throw e;st.spkErr=String(e.message||e)}}const j=await fullAudit(st,prog,ctl);st.auditAt=Date.now();
  st.audit=j;st.latest=null;st.fw=FW;st.old=false;st.ver=verLabel();st.cmp=null;st.edges=[];st.log=[{t:'base',text:`Baseline audit with ${verLabel()}: rubric filled${st.manualRows||st.manual?', manual audit attached and waiting for the comparison':', no manual audit yet'}.`}];
  await saveCall(st);recordReport(st,st.audit,REPORTS.some(r=>r.callKey===st.id)?'Re-filled':'Filled');return st}
/* fill the rubric for many calls, a few at a time; each call is audited on its own with its own fields */
async function runBatch(keys){if(!Array.isArray(keys))keys=IDX.filter(c=>c.stage==='Uploaded').sort((a,b)=>(a.created||0)-(b.created||0)).map(c=>c.key);
  keys=keys.filter(k=>!['queued','running'].includes(BSTAT[k]?.state));if(!keys.length)return;
  for(const k of keys)BSTAT[k]={state:'queued',msg:'Waiting'};
  if(batching){BQ.push(...keys);renderPipeline();return}
  BQ=[...keys];batching=true;stopBatch=false;BATCH_CTL=new AbortController();$('#batchStop').hidden=false;renderPipeline();const pr=$('#batchProg');pr.classList.add('pulse');let done=0,failed=0;
  const N=Math.max(1,Math.min(5,+($('#conc')?.value||3)));
  const tick=()=>{const run=Object.values(BSTAT).filter(x=>x.state==='running').length;pr.textContent=`${done} ${SPK_TRAIN?'processed':'filled'}${failed?`, ${failed} failed`:''} · ${run} running · ${BQ.length} waiting`};
  const worker=async()=>{while(BQ.length&&!stopBatch){const key=BQ.shift();BSTAT[key]={state:'running',msg:'Opening…'};renderPipeline();tick();
      for(let attempt=1;attempt<=2;attempt++){try{const st=await loadCallState(key);if(!st)throw new Error('This call is no longer saved.');
          await auditState(st,t=>{BSTAT[key].msg=t;const el=document.querySelector(`[data-bst="${CSS.escape(key)}"]`);if(el)el.textContent=t},BATCH_CTL);
          BSTAT[key]={state:'done',msg:st._spkOnly?'Speakers labelled: review and confirm them':'Filled'};done++;if(S.id===key&&!running)loadState(JSON.parse(JSON.stringify(st)));break}
        catch(e){if(stopBatch||e?.name==='AbortError'||e?.code==='aborted'){BSTAT[key]={state:'failed',msg:'Stopped'};break}
          if(attempt===2||e?.code==='not_granted'){BSTAT[key]={state:'failed',msg:e.message||String(e)};failed++}else BSTAT[key].msg='Retrying once…'}}
      renderPipeline();tick()}};
  try{await Promise.all(Array.from({length:N},worker))}
  finally{for(const k of BQ)BSTAT[k]={state:'failed',msg:'Stopped'};BQ=[];batching=false;pr.classList.remove('pulse');$('#batchStop').hidden=true;pr.textContent=`${done} ${SPK_TRAIN?'processed':'filled'}${failed?`, ${failed} failed (the reason is on each row)`:''}${stopBatch?', stopped':''}.`;renderAll()}}
let BQ=[];
/* open one call's manual comparison and feedback loop */
async function loopCall(key){await openCall(key,true);if(S.id!==key)return;show('compare');if(S.audit&&!S.cmp&&(S.manualRows||S.manual.trim()))await runCompare()}

/* ---------- ui ---------- */
function show(v){VIEW=v;for(const s of document.querySelectorAll('.view'))s.classList.toggle('on',s.id==='v-'+v);for(const b of document.querySelectorAll('#nav button'))b.setAttribute('aria-current',b.dataset.v===v);document.body.classList.toggle('withlog',v==='compare');readForm(true);if(v==='overview')renderOverview();if(v==='setup')varChips();titles();scrollTo({top:0})}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.v)show(b.dataset.v);else if(b.dataset.go)show(b.dataset.go);
  else if(b.dataset.f){FILT=b.dataset.f;for(const x of document.querySelectorAll('#filt button'))x.setAttribute('aria-pressed',x.dataset.f===FILT);renderAuditBody()}
  else if(b.dataset.av){AV=b.dataset.av;renderAudit()}
    else if(b.dataset.spkset){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;const[k,v]=b.dataset.spkset.split(':');spkSet(+k,v==='U'?'?':v)}
  else if(b.dataset.spkset2){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;const[k,v]=b.dataset.spkset2.split(':');spkSet2(+k,v==='U'?'?':v)}
  else if(b.dataset.spksplit){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;const[k,at,c]=b.dataset.spksplit.split(':');spkSplit(+k,+at,c||'')}
  else if(b.dataset.spkcut){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;const[k,at]=b.dataset.spkcut.split(':');spkSplit(+k,+at,'')}
  else if(b.dataset.spkpick!=null){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;SPK_PICK=+b.dataset.spkpick<0?null:+b.dataset.spkpick;renderSpeakers(true)}
  else if(b.dataset.spkunsplit){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;spkUnsplit(+b.dataset.spkunsplit)}
  else if(b.dataset.spkkeep){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;spkKeep(+b.dataset.spkkeep)}
  else if(b.id==='spkConfirm'){spkConfirm()}
  else if(b.dataset.spkrole){spkRole(b.dataset.spkrole)}
  else if(b.id==='spkRun'){spkRunHere()}
  else if(b.id==='spkLearn'){spkLearn()}
  else if(b.dataset.spkf){SPK_FILT=b.dataset.spkf;renderSpeakers()}
  else if(b.id==='spkPReset'){SPK_PROMPT=SPK_PROMPT_DEFAULT;try{localStorage.removeItem('aqa-spk-prompt')}catch(_){}renderSpeakers()}
  else if(b.dataset.openrep){openReport(b.dataset.openrep)}
  else if(b.dataset.repback!=null){REP_OPEN=null;renderReports()}
  else if(b.dataset.sendrep){const R=REPORTS.find(x=>x.rid===b.dataset.sendrep);if(R){if(!R.audit&&db){try{const d=await db.doc('reports/'+R.rid).get();if(d.exists)Object.assign(R,JSON.parse(JSON.stringify(d.data())))}catch(_){}}if(R.audit)sendToSheet(R,true)}}
  else if(b.id==='sendAll'){b.disabled=true;for(const R of REPORTS.filter(r=>r.sheet?.status!=='synced')){if(!R.audit&&db){try{const d=await db.doc('reports/'+R.rid).get();if(d.exists)Object.assign(R,JSON.parse(JSON.stringify(d.data())))}catch(_){}}if(R.audit)await sendToSheet(R,true)}}
  else if(b.dataset.sendcmp){const C=CMPS.find(x=>x.id===b.dataset.sendcmp);if(C&&mcpNS){try{await appendTabs(C.sheet,[['Comparisons',[C.row]]]);C.sheet.status='synced'}catch(e){C.sheet.status='failed';C.sheet.error=SHEET_ERR[e?.code]||e?.message}if(db)try{await db.doc('comparisons/'+C.id).set(C)}catch(_){}renderReports()}}
  else if(b.dataset.reviewspk){await openCall(b.dataset.reviewspk,true);show('setup');setTimeout(()=>$('#spkCard')?.scrollIntoView({behavior:'smooth'}),100)}
  else if(b.id==='batchConf'){runBatch(IDX.filter(c=>c.stage==='Speakers confirmed').sort((a,b)=>(a.created||0)-(b.created||0)).map(c=>c.key))}
  else if(b.dataset.fill){const c=IDX.find(x=>x.key===b.dataset.fill);if(c&&/Compared|Calibrated/.test(c.stage)&&!b.dataset.armed){b.dataset.armed='1';b.textContent='Confirm: replaces its loop';b.classList.add('danger');setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.textContent='Re-fill';b.classList.remove('danger')}},4000)}else runBatch([b.dataset.fill])}
  else if(b.dataset.loop){loopCall(b.dataset.loop)}
  else if(b.dataset.pfold!=null){PFOLD=b.dataset.pfold;renderPipeline()}
  else if(b.dataset.pstage!=null){PSTAGE=b.dataset.pstage;renderPipeline()}
  else if(b.id==='fillSel'){runBatch([...SEL].filter(k=>IDX.some(c=>c.key===k)).sort((x,y)=>(IDX.find(c=>c.key===x).created||0)-(IDX.find(c=>c.key===y).created||0)))}
  else if(b.id==='clearSel'){SEL.clear();renderPipeline()}
  else if(b.id==='dirBtn'){$('#dFile').click()}
  else if(b.dataset.open){if(b.dataset.open===S.id&&S.transcript)show(S.audit?'audit':'setup');else openCall(b.dataset.open)}
  else if(b.dataset.del){if(b.dataset.armed){deleteCall(b.dataset.del)}else{b.dataset.armed='1';b.textContent='Confirm delete';b.classList.add('danger');setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.textContent='Delete';b.classList.remove('danger')}},4000)}}
  else if(b.dataset.copy){const el=document.getElementById(b.dataset.copy),t=el.textContent,lab=b.textContent;try{await navigator.clipboard.writeText(t);b.textContent='Copied'}catch(_){el.hidden=false;const r=document.createRange();r.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(r);b.textContent='Selected: press Ctrl/⌘ C'}setTimeout(()=>b.textContent=lab,2200)}
});
$('#runAudit').onclick=()=>runAudit();$('#runCompare').onclick=runCompare;$('#runLoop').onclick=runLoop;$('#stopLoop').onclick=()=>abortCtl?.abort();
for(const el of document.querySelectorAll('.splitT')){el.checked=SPLIT;el.onchange=e=>{SPLIT=e.target.checked;for(const x of document.querySelectorAll('.splitT'))x.checked=SPLIT;try{localStorage.setItem('aqa-split',SPLIT?'1':'0')}catch(_){}}}
$('#batch').onclick=()=>runBatch();$('#batchStop').onclick=()=>{stopBatch=true;BATCH_CTL?.abort()};
$('#demo').onclick=()=>{S=fresh();S.vars={...DEMO,CALL_ID:'SAMPLE-'+Date.now().toString(36).toUpperCase(),AUDIT_DATE:today()};S.transcript=DEMO_T;S.file='Sample call';fillForm();fillCallsSelect();renderAll()};
$('#reset').onclick=()=>{const keep={CALL_ID:S.vars.CALL_ID};S.vars=keep;fillForm();renderAll()};
$('#loadM').onclick=()=>$('#mFile').click();$('#mFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)takeManual(f)};
$('#clearM').onclick=()=>{S.manualRows=null;S.manualFacts=null;S.manualSrc='';$('#mInfo').textContent='';renderCompare()};
$('#promptTa').addEventListener('input',e=>{PROMPT=e.target.value;try{edited()?localStorage.setItem('aqa-prompt-'+FW,PROMPT):localStorage.removeItem('aqa-prompt-'+FW)}catch(_){}varChips();$('#hdr').textContent=`Prompt ${verLabel()}`});
$('#pReset').onclick=()=>{PROMPT=PROMPT_DEFAULT;$('#promptTa').value=PROMPT;try{localStorage.removeItem('aqa-prompt-'+FW)}catch(_){}varChips();renderAll()};
$('#edgeTa').addEventListener('input',e=>{EDGES=e.target.value;$('#edgeSave').disabled=EDGES===EDGES_SAVED;edgeState()});
$('#edgeSave').onclick=async()=>{const b=$('#edgeSave');b.disabled=true;if(db){try{await db.doc('meta/edges_'+FW).set({text:EDGES,updated:Date.now()});EDGES_SAVED=EDGES;$('#edgeNote').textContent='Saved for the team. Every audit from now on uses this list.'}catch(e){$('#edgeNote').textContent='Could not save: '+e.message;b.disabled=false}}else{EDGES_SAVED=EDGES;$('#edgeNote').textContent='Used in this tab only (this view cannot save).'}edgeState()};
$('#edgeReset').onclick=()=>{EDGES=RB?.edgeText||'';$('#edgeTa').value=EDGES;$('#edgeSave').disabled=EDGES===EDGES_SAVED;edgeState()};
{const tip=$('#tip');document.addEventListener('mouseover',e=>{const t=e.target.closest('[data-tip]');if(!t||!t.dataset.tip){tip.style.opacity=0;return}tip.textContent=t.dataset.tip;tip.style.opacity=1});
 document.addEventListener('mousemove',e=>{if(tip.style.opacity==='1'){const w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.min(e.clientX+12,innerWidth-w-8)+'px';tip.style.top=(e.clientY+h+20>innerHeight?e.clientY-h-10:e.clientY+14)+'px'}});
 document.addEventListener('scroll',()=>tip.style.opacity=0,true);}
$('#calls').onchange=e=>openCall(e.target.value);
document.addEventListener('change',async e=>{if(e.target.dataset?.spkline!=null){const sc=$('#spkScroll');window.__spkTop=sc?sc.scrollTop:null;const v=e.target.value==='U'?'?':e.target.value;spkSet(+e.target.dataset.spkline,v);return}
  if(e.target.dataset?.spkrule){spkRuleSet(e.target.dataset.spkrule,e.target.value);return}
  if(e.target.id==='spkTrainT'){spkTrainSet(e.target.checked);return}
  if(e.target.dataset?.sel){e.target.checked?SEL.add(e.target.dataset.sel):SEL.delete(e.target.dataset.sel);renderPipeline();return}
  if(e.target.id==='selAll'){const shown=[...document.querySelectorAll('[data-sel]')].map(x=>x.dataset.sel);for(const k of shown)e.target.checked?SEL.add(k):SEL.delete(k);renderPipeline();return}const s=e.target.closest('[data-rule]');if(s){const r=RULES[s.dataset.rule];r.status=s.value;await saveRule(r);renderPanel()}else if(e.target.closest('[data-k],#transcript,#manual'))readForm()});
{let tmr;document.addEventListener('input',e=>{if(e.target.id==='spkPromptTa'){SPK_PROMPT=e.target.value;try{SPK_PROMPT!==SPK_PROMPT_DEFAULT?localStorage.setItem('aqa-spk-prompt',SPK_PROMPT):localStorage.removeItem('aqa-spk-prompt')}catch(_){}return}if(e.target.closest('[data-k],#transcript')){clearTimeout(tmr);tmr=setTimeout(()=>readForm(),350)}})}
/* elapsed timers on every running step */
setInterval(()=>{const ps=document.querySelectorAll('.prog.pulse');document.body.classList.toggle('working',ps.length>0);for(const p of ps){if(!p.dataset.t0)p.dataset.t0=Date.now();const s=Math.round((Date.now()-p.dataset.t0)/1000);p.dataset.el=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}for(const p of document.querySelectorAll('.prog:not(.pulse)[data-t0]')){delete p.dataset.t0;delete p.dataset.el}},500);

/* ---------- transcript loading ---------- */
/*TLOAD*/
$('#loadT').onclick=()=>$('#tFile').click();$('#upBtn').onclick=()=>$('#tFile').click();
$('#tFile').onchange=e=>{const f=e.target.files;ingest(f).finally(()=>e.target.value='')};$('#dFile').onchange=e=>{const f=e.target.files;ingest(f).finally(()=>e.target.value='')};
for(const z of[$('#drop'),$('#transcript')]){z.addEventListener('dragover',e=>{e.preventDefault();z.classList.add('drag')});z.addEventListener('dragleave',()=>z.classList.remove('drag'));
  z.addEventListener('drop',async e=>{e.preventDefault();z.classList.remove('drag');if(z.id==='drop'){const fs=await filesFromDrop(e.dataTransfer);if(fs.length)ingest(fs)}else if(e.dataTransfer.files.length)ingest(e.dataTransfer.files)})}

/* ---------- start ---------- */
try{localStorage.removeItem('aqa-draft');localStorage.removeItem('aqa-prompt')}catch(_){}
renderForm();fillForm();renderAll();show('overview');$('#dbNote').textContent='Connecting…';
fetch('speaker_prompt.txt').then(r=>r.ok?r.text():'').then(t=>{SPK_PROMPT_DEFAULT=t;let sv=null;try{sv=localStorage.getItem('aqa-spk-prompt')}catch(_){}SPK_PROMPT=sv||t;renderSpeakers()}).catch(()=>{});
const filesReady=Promise.all([fetch('prompt.txt').then(r=>{if(!r.ok)throw 0;return r.text()}),fetch('rubric.json').then(r=>{if(!r.ok)throw 0;return r.json()})]).then(([p,rb])=>{
  PROMPT_DEFAULT=p;let saved=null;try{saved=localStorage.getItem('aqa-prompt-'+FW)}catch(_){}PROMPT=saved||p;$('#promptTa').value=PROMPT;RB=rb;FIELDS=fieldsFromRB(rb);renderForm();fillForm();
  if(!EDGES){EDGES=EDGES_SAVED=rb.edgeText||'';$('#edgeTa').value=EDGES}edgeState();varChips();renderAll()}).catch(()=>{$('#auditErr').textContent='Could not load the QA prompt or rubric file. Reload the page.';LOADING=false;renderAll()});
if(typeof claude==='undefined'){$('#auditErr').textContent='Open this page on claude.ai to run audits.';$('#dbNote').textContent='Saving is off outside claude.ai.';filesReady.then(()=>{LOADING=false;renderAll()})}else{
claude.use('sample').then(s=>{sample=s;if(!s){$('#auditErr').textContent='Asking Claude is not available in this view: open the page on claude.ai while signed in.'}});
claude.use('downloads').then(d=>{downloads=d});
claude.use('mcp').then(m=>{mcpNS=m;renderReports()}).catch(()=>{});
claude.use('db').then(async d=>{db=d;if(!d){$('#dbNote').textContent='Saving is off in this view: calls and rules last until you close the tab.';await filesReady;LOADING=false;renderAll();return}
  $('#dbNote').textContent='Loading saved calls and rules…';
  try{const [rs,m,ed]=await Promise.all([db.collection('cal').get(),db.doc('meta/state').get(),db.doc('meta/edges_'+FW).get()]);
    for(const x of rs.docs){ALLCAL.add(x.id);const r={...x.data()};if(r.fw===FW)RULES[x.id]=r}if(m.exists&&m.data().fw===FW&&m.data().version)VERSION=m.data().version;
    if(ed.exists&&typeof ed.data().text==='string'){EDGES=EDGES_SAVED=ed.data().text;$('#edgeTa').value=EDGES;edgeState()}}
  catch(e){$('#dbNote').textContent='Could not load saved rules: '+e.message}
  await filesReady;await loadIndex();loadReports();try{const[a,b,m]=await Promise.all([db.doc('meta/spk_rules').get(),db.doc('meta/spk_examples').get(),db.doc('meta/spk_mode').get()]);if(m.exists)SPK_TRAIN=m.data().training!==false;if(a.exists)SPK_RULES=JSON.parse(JSON.stringify(a.data().rules||[]));if(b.exists)SPK_EX=JSON.parse(JSON.stringify(b.data().items||[]));renderSpeakers()}catch(_){}$('#dbNote').textContent=`Calls and rules are saved for your team · ${IDX.length} call${IDX.length===1?'':'s'} · ${Object.keys(RULES).length} CAL rules`});
}}
