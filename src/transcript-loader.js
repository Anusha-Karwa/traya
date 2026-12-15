/* ---------- transcript loading ---------- */
const tc=v=>{if(v==null||v==='')return'';if(typeof v==='string'&&/^\d{1,2}:\d{2}(:\d{2})?([.,]\d+)?$/.test(v.trim()))return v.trim().replace(/[.,]\d+$/,'');const n=+v;if(!isFinite(n))return String(v);const t=Math.floor(n),h=Math.floor(t/3600),m=Math.floor(t%3600/60),x=t%60;return(h?h+':'+String(m).padStart(2,'0'):String(m).padStart(2,'0'))+':'+String(x).padStart(2,'0')};
const line=(t,sp,tx)=>`${t!==''?'['+t+'] ':''}${sp?sp+': ':''}${String(tx).replace(/\s+/g,' ').trim()}`;
function fromCues(txt){const out=[];for(const b of txt.replace(/\r/g,'').split(/\n\s*\n/)){const ls=b.split('\n').filter(Boolean);const i=ls.findIndex(l=>l.includes('-->'));if(i<0)continue;
  const st=ls[i].split('-->')[0].trim().replace(',','.').split(':').map(Number);const sec=st.length===3?st[0]*3600+st[1]*60+st[2]:st[0]*60+st[1];
  let body=ls.slice(i+1).join(' '),sp='';const v=body.match(/^<v\s+([^>]+)>/);if(v){sp=v[1];body=body.replace(/^<v[^>]*>/,'')}body=body.replace(/<[^>]+>/g,'');if(body.trim())out.push(line(tc(sec),sp,body))}return out.join('\n')}
function pick(o,ks){for(const k of ks)if(o[k]!=null&&o[k]!=='')return o[k]}
let META=null;
const LISTK=['segments','utterances','turns','results','data','conversation','messages','items','monologues','transcript'];
function findTurns(o,d=0){if(Array.isArray(o))return o.length&&typeof o[0]==='object'?o:null;if(!o||typeof o!=='object'||d>3)return null;for(const k of LISTK)if(o[k]!=null){const r=findTurns(o[k],d+1);if(r)return r}return null}
function roleName(sp){if(sp==null||sp==='')return'';if(typeof sp==='number')return'Speaker '+sp;const l=String(sp).toLowerCase().trim();
  if(/^(agent|coach|hair ?coach|advisor|adviser|sales|executive|rep|staff|employee|host|कोच|सल्लागार|सलाहकार|एजंट|एजेंट|स्टाफ)/.test(l))return'Coach';if(/^(customer|client|caller|user|patient|visitor|lead|ग्राहक|कस्टमर|क्लायंट|क्लाइंट)/.test(l))return'Customer';return String(sp)}
function fromJSON(j){
  if(typeof j?.transcript==='string'&&!findTurns(j))return j.transcript;
  const a=findTurns(j);if(!a){if(typeof j?.transcript?.full_text==='string')return j.transcript.full_text;throw new Error('No list of turns found in this JSON.')}
  const md=j?.metadata||{};META={callId:j?.call_id||j?.id||'',dur:+j?.audio_duration_seconds||+j?.duration||0,lang:j?.language||md.language||'',file:md.file_name||'',source:[md.product,md.model].filter(Boolean).join(' '),usecase:md.usecase||''};
  const T=['start','start_time','startTime','begin','offset','timestamp','time','start_seconds'],E=['end','end_time','endTime','end_seconds'],SP=['speaker','speaker_label','speakerLabel','speaker_role','role','participant','channel','speaker_name','name'],TX=['text','transcript','utterance','content','sentence','message'];
  const raw=a.map(o=>pick(o,T)).filter(v=>typeof v==='number');const ms=/^ms|milli/i.test(md.timestamp_unit||'')||(!md.timestamp_unit&&raw.length&&Math.max(...raw)>36000);const sec=v=>typeof v==='number'?(ms?v/1000:v):v;
  const roles=new Set(a.map(o=>String(pick(o,SP)??'').toLowerCase()));const generic=roles.size<=1&&[...roles].every(r=>/^(speaker|unknown|spk|)$/.test(r));
  META.labels=!generic;const out=[];let prevEnd=null,gaps=0;
  for(const o of a){let tx=pick(o,TX);if(tx==null&&Array.isArray(o.elements))tx=o.elements.map(e=>e.value).join('');if(tx==null&&Array.isArray(o.words))tx=o.words.map(w=>w.word||w.text).join(' ');if(!tx||!String(tx).trim())continue;
    const st=sec(pick(o,T)),en=sec(pick(o,E));
    if(typeof st==='number'&&typeof prevEnd==='number'&&st-prevEnd>=45){out.push(`[${tc(prevEnd)}–${tc(st)}] (no speech transcribed for ${Math.round(st-prevEnd)} s)`);gaps++}
    if(typeof en==='number')prevEnd=en;else if(typeof st==='number')prevEnd=st;
    out.push(line(tc(st),generic?'':roleName(pick(o,SP)),tx))}
  META.gaps=gaps;
  const head=[];if(META.source||META.callId)head.push(`[Transcript: ${[META.source,META.callId,META.usecase,META.dur?`${Math.round(META.dur/60)} min audio`:'',META.lang].filter(Boolean).join(' · ')}]`);
  if(generic)head.push('[No coach / customer labels in this transcript: decide who is speaking from the content (G5). Gaps of 45 s or more are marked, e.g. while the tablet test or the scalp scan ran.]');
  return[...head,...out].join('\n')}
function csvRows(t,d){const rows=[];let row=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'&&t[i+1]==='"'){f+='"';i++}else if(c==='"')q=false;else f+=c}else if(c==='"')q=true;else if(c===d){row.push(f);f=''}else if(c==='\n'){row.push(f.replace(/\r$/,''));rows.push(row);row=[];f=''}else f+=c}if(f||row.length){row.push(f);rows.push(row)}return rows.filter(r=>r.some(x=>x.trim()))}
function fromCSV(t,d){const rs=csvRows(t,d);if(!rs.length)return'';const h=rs[0].map(x=>x.toLowerCase().trim());const fi=re=>h.findIndex(x=>re.test(x));
  const ti=fi(/start|time|timestamp|offset/),si=fi(/speaker|role|participant|channel|name/),xi=fi(/text|transcript|utterance|content|message|sentence/);
  if(xi<0)return t;return rs.slice(1).map(r=>line(ti>=0?tc(r[ti]):'',si>=0?r[si]:'',r[xi]||'')).filter(l=>l.replace(/^\[[^\]]*\]\s*/,'').trim()).join('\n')}
async function readTranscript(file){
  const name=file.name.toLowerCase(),ext=name.split('.').pop();let out;
  if(ext==='docx'){if(!window.mammoth)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js');out=(await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value.replace(/\n\s*\n/g,'\n')}
  else{const t=(await decodeText(file)).replace(/^\uFEFF/,'');
    if(ext==='srt'||ext==='vtt'||/^WEBVTT/.test(t)||/\d\d:\d\d[:.,\d]*\s*-->/.test(t.slice(0,500)))out=fromCues(t);
    else if(ext==='json'||/^\s*[\[{]/.test(t)){try{out=fromJSON(JSON.parse(t))}catch(e){if(ext==='json')throw e;out=t}}
    else if(ext==='csv'||ext==='tsv')out=fromCSV(t,ext==='tsv'||(t.split('\n')[0].split('\t').length>2)?'\t':',');
    else out=t}
  out=out.normalize('NFC').replace(/\r/g,'').replace(/\n{3,}/g,'\n\n').trim();if(!out)throw new Error('The file has no transcript text.');return out}

/* text files from store systems can be UTF-8 or UTF-16 (Excel and Windows exports); Devanagari needs the right one */
async function decodeText(file){const b=new Uint8Array(await file.arrayBuffer());
  if(b[0]===0xFF&&b[1]===0xFE)return new TextDecoder('utf-16le').decode(b);if(b[0]===0xFE&&b[1]===0xFF)return new TextDecoder('utf-16be').decode(b);
  const n=Math.min(b.length,4000);let z=0;for(let i=0;i<n;i++)if(b[i]===0)z++;if(n&&z>n/4)return new TextDecoder(b[0]===0?'utf-16be':'utf-16le').decode(b);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch(_){return new TextDecoder('windows-1252').decode(b)}}
/* which of Hindi, Marathi and English the conversation uses, Devanagari or Roman letters */
const DV='\\u0900-\\u097F';
const dvWords=ws=>new RegExp(`(?<![${DV}])(${ws.join('|')})(?![${DV}])`,'g');
const LANG_RE={
  Marathi:[dvWords(['आहे','आहेत','नाही','तुम्ही','तुमचं','तुमचा','तुमची','तुमच्या','काय','म्हणजे','करा','झालं','झाला','मध्ये','साठी','आणि','बघा','सांगा','मला','आम्ही','होईल','घ्या','आता','खूप','थोडं','कसं']),/\b(aahe|ahe|aahet|tumhi|tumcha|tumchi|tumchya|kay|mhanje|kara|zala|jhala|madhe|madhye|sathi|aani|bagha|sanga|mala|amhi|aamhi|hoil|ghya|aata|khup|kasa|kasha)\b/gi],
  Hindi:[dvWords(['है','हैं','नहीं','आप','आपका','आपके','क्या','में','हम','करेंगे','कीजिए','रहा','रही','था','थी','बहुत','बाल','कैसे','कितना','लेकिन']),/\b(hai|hain|nahin|aap|aapka|aapke|aapko|kya|mein|hum|karenge|kijiye|raha|rahi|tha|thi|bahut|baal|kaise|kitna|lekin|hoga|dekhiye)\b/gi],
  English:[/\b(the|and|you|your|is|are|will|this|that|with|for|have|what|how|thank|please|because|okay)\b/gi]};
function detectLang(t){t=String(t||'').replace(/^\[[^\]]*\]\s*/gm,'').replace(/^[^:\n]{1,24}:\s*/gm,'');if(t.replace(/\s/g,'').length<20)return'';
  const cnt={};for(const[k,res]of Object.entries(LANG_RE))cnt[k]=res.reduce((s,re)=>s+(t.match(re)||[]).length,0);
  const tot=Object.values(cnt).reduce((a,b)=>a+b,0)||1;
  const out=['Marathi','Hindi','English'].filter(k=>cnt[k]>=3&&(cnt[k]/tot>=.12||cnt[k]>=12));
  return out.join(' + ')}
