"use client"
import { useState, useRef, useEffect, useCallback } from "react";

const DARK={bg:"#0D1117",sf:"#161B22",sfh:"#1C2129",bd:"rgba(48,54,61,0.8)",gold:"#D4A843",gm:"#A68B3C",blue:"#58A6FF",green:"#3FB950",gfg:"#3FB950",red:"#F85149",yel:"#D29922",tx:"#F0F6FC",tm:"#8B949E",td:"#484F58",dn:"#F85149"};
const LIGHT={bg:"#FFFFFF",sf:"#F6F8FA",sfh:"#ECEEF1",bd:"rgba(208,215,222,0.7)",gold:"#9A6700",gm:"#7D5600",blue:"#0969DA",green:"#1A7F37",gfg:"#1A7F37",red:"#CF222E",yel:"#9A6700",tx:"#1F2328",tm:"#656D76",td:"#8B949E",dn:"#CF222E"};
const FN="'Outfit',sans-serif",FB="'Inter',sans-serif";
const AGENTS={parser:{n:"Parser",a:"المحلل",i:"◇",c:"#58A6FF",d:"Extracting clauses & entities"},uae:{n:"UAE Context",a:"السياق",i:"◆",c:"#D4A843",d:"Regulatory mapping"},research:{n:"Researcher",a:"الباحث",i:"◈",c:"#3FB950",d:"Law & policy lookup"},risk:{n:"Risk Analyst",a:"المحقق",i:"◉",c:"#F85149",d:"Flagging risks"},advisor:{n:"Advisor",a:"المستشار",i:"✦",c:"#D29922",d:"Action plan"}};

const DEMO_DOC={name:"sample-tenancy-contract.txt",content:`TENANCY CONTRACT — EMIRATE OF DUBAI\nContract No: TC-2025-88421 | Date: 15 January 2025\nLandlord: Al Rashid Properties LLC, License No. 654321\nTenant: James Michael Carter, Passport UK-7829104\nProperty: Unit 1204, Tower B, Marina Vista, Dubai Marina | 2BR | 1,180 sqft\nTerm: 1 Feb 2025 – 31 Jan 2026 (12 months), auto-renewal unless 90 days notice.\nRent: AED 125,000/year — 2 cheques (AED 62,500 each: Feb 1 & Aug 1)\nDeposit: AED 12,500 | Commission: AED 6,250 by Tenant\nKEY CLAUSES:\n1. Late penalty: 5% per week\n2. Tenant pays ALL maintenance incl. AC, water heaters, appliances\n3. Landlord approval needed for guests over 48hrs\n4. Landlord can evict 7 days notice if sold/family use — no compensation\n5. Early termination: full remaining rent due immediately\n6. Deposit refund at landlord's sole discretion\n7. Disputes via private arbitration — waives RERA/Rental Disputes Centre\n8. Rent increase on renewal: landlord decides, no cap\n9. Landlord may enter anytime without notice\n10. "Processing fee" AED 2,000 on signing`};

const SAMPLES=[{q:"Review this contract for RERA compliance risks",i:"🏠"},{q:"What are my rights under this agreement?",i:"⚖️"},{q:"Flag unfavorable clauses and suggest fixes",i:"⚠️"},{q:"Summarize in Arabic & English",i:"🌐"}];
const QUICK=[{l:"Risk Scan",i:"🛡️",p:"Full risk analysis. Explain every risky clause in detail with UAE law references."},{l:"My Rights",i:"⚖️",p:"Explain all my rights under UAE law with specific law articles."},{l:"RERA Check",i:"🏛️",p:"Detailed RERA and MOHRE compliance check with explanations."},{l:"عربي",i:"🌐",p:"Complete Arabic summary with key terms, obligations, and concerns."}];

// ── AI Engine ──
let _key=null,_provider="gemini",_retryCallback=null;
function setKey(k){_key=k;}
function setProvider(p){_provider=p;}
function onRetryUpdate(cb){_retryCallback=cb;}
function isRateLimited(msg){const l=msg.toLowerCase();return l.includes("quota")||l.includes("rate_limit")||l.includes("retry in")||l.includes("resource has been exhausted")||l.includes("too many requests");}
function parseWaitTime(msg){const m=msg.match(/retry in (\d+\.?\d*)/i);return m?Math.ceil(parseFloat(m[1]))+3:25;}
async function waitCountdown(sec){for(let s=sec;s>0;s--){if(_retryCallback)_retryCallback(s);await new Promise(r=>setTimeout(r,1000));}if(_retryCallback)_retryCallback(0);}

async function callGemini(p,maxTok){
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${_key}`,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({contents:[{parts:[{text:p}]}],generationConfig:{maxOutputTokens:maxTok,temperature:0.3}})});
  if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e?.error?.message||`Gemini error ${r.status}`);}
  return (await r.json())?.candidates?.[0]?.content?.parts?.[0]?.text||"No response";
}

async function callOpenAI(p,maxTok){
  const r=await fetch("https://api.openai.com/v1/chat/completions",{
    method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${_key}`},
    body:JSON.stringify({model:"gpt-4o-mini",messages:[{role:"user",content:p}],max_tokens:maxTok,temperature:0.3})});
  if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e?.error?.message||`OpenAI error ${r.status}`);}
  return (await r.json())?.choices?.[0]?.message?.content||"No response";
}

async function callFallback(p,maxTok){
  const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:maxTok,messages:[{role:"user",content:p}]})});
  if(!r.ok)throw new Error("Fallback failed");
  return (await r.json())?.content?.map(b=>b.text||"").join("")||"";
}

async function callAI(p,maxTok=500){
  if(!_key){try{return await callFallback(p,maxTok)}catch{throw new Error("⚠️ Add your API key first. Click the 🔑 button in the header.");}}
  const caller=_provider==="openai"?callOpenAI:callGemini;
  for(let attempt=0;attempt<3;attempt++){
    try{const result=await caller(p,maxTok);if(_retryCallback)_retryCallback(0);return result;}
    catch(e){
      if(isRateLimited(e.message)&&attempt<2){await waitCountdown(parseWaitTime(e.message));continue;}
      if(!isRateLimited(e.message)){try{return await callFallback(p,maxTok)}catch{}}
      throw new Error(isRateLimited(e.message)?`⏳ API quota reached. Free tier allows limited requests per minute. Please wait 1-2 minutes and try again.`:e.message);
    }
  }
}

// ── Parsing (robust — handles markdown, asterisks, varied formatting) ──
function safeJSON(s,fb){
  if(!s)return fb;
  // Find JSON in the text — look for first { or [
  const jsonStart=s.search(/[\[{]/);
  if(jsonStart===-1)return fb;
  const sub=s.substring(jsonStart);
  // Try to find matching end
  try{
    const cleaned=sub.replace(/```json|```/g,"").trim();
    // Try parsing progressively longer substrings
    for(let i=cleaned.length;i>0;i--){
      try{return JSON.parse(cleaned.substring(0,i));}catch{}
    }
    return fb;
  }catch{return fb;}
}

function parseRisk(t){
  if(!t)return{overall:"MEDIUM",critical:0,high:1,medium:2,low:0};
  const u=t.toUpperCase();
  let c=(u.match(/\[CRITICAL\]/g)||[]).length||(u.match(/\*\*CRITICAL\*\*/g)||[]).length;
  let h=(u.match(/\[HIGH\]/g)||[]).length||(u.match(/\*\*HIGH\*\*/g)||[]).length;
  let m=(u.match(/\[MEDIUM\]/g)||[]).length||(u.match(/\*\*MEDIUM\*\*/g)||[]).length;
  let l=(u.match(/\[LOW\]/g)||[]).length||(u.match(/\*\*LOW\*\*/g)||[]).length;
  if(!c&&!h&&!m&&!l){c=(u.match(/CRITICAL/g)||[]).length;h=(u.match(/\bHIGH\b/g)||[]).length;m=(u.match(/\bMEDIUM\b/g)||[]).length;l=(u.match(/\bLOW\b/g)||[]).length;}
  if(!c&&!h&&!m&&!l)return{overall:"MEDIUM",critical:0,high:1,medium:2,low:0};
  const om=u.match(/OVERALL[_\s]*RISK[:\s]*(CRITICAL|HIGH|MEDIUM|LOW)/);
  return{overall:om?om[1]:c?"CRITICAL":h?"HIGH":m?"MEDIUM":"LOW",critical:c,high:h,medium:m,low:l};
}

function splitSections(text){
  if(!text)return{advisor:"No response received."};
  const sec={};
  // Flexible regex: handles SECTION_X: or **SECTION_X** or ## SECTION_X or SECTION_X\n
  const keys=["RISK","ENTITIES","HEALTH","ADVISOR"];
  keys.forEach(k=>{
    const patterns=[
      new RegExp(`\\*\\*\\s*SECTION[_\\s]*${k}\\s*\\*\\*[:\\s]*([\\s\\S]*?)(?=\\*\\*\\s*SECTION|$)`,"i"),
      new RegExp(`#{1,3}\\s*SECTION[_\\s]*${k}[:\\s]*([\\s\\S]*?)(?=#{1,3}\\s*SECTION|$)`,"i"),
      new RegExp(`SECTION[_\\s]*${k}[:\\s]*([\\s\\S]*?)(?=SECTION[_\\s]*[A-Z]|$)`,"i"),
    ];
    for(const rx of patterns){
      const m=text.match(rx);
      if(m&&m[1]?.trim()){sec[k.toLowerCase()]=m[1].trim();break;}
    }
  });

  // Clean advisor text: remove any leftover section markers and JSON blocks
  if(sec.advisor){
    sec.advisor=sec.advisor
      .replace(/SECTION_\w+[:\s]*/gi,"")
      .replace(/```json[\s\S]*?```/g,"")
      .replace(/\{[\s\S]*?"parties"[\s\S]*?\}/g,"")
      .replace(/\{[\s\S]*?"grade"[\s\S]*?\}/g,"")
      .trim();
  }

  // Fallback: if no advisor section found, use the full text cleaned up
  if(!sec.advisor||sec.advisor.length<50){
    sec.advisor=text
      .replace(/SECTION_\w+[:\s]*/gi,"")
      .replace(/\*\*SECTION_\w+\*\*[:\s]*/gi,"")
      .replace(/#{1,3}\s*SECTION_\w+[:\s]*/gi,"")
      .replace(/```json[\s\S]*?```/g,"")
      .replace(/\{[\s\S]*?"parties"[\s\S]*?\}/g,"")
      .replace(/\{[\s\S]*?"grade"[\s\S]*?\}/g,"")
      .replace(/\[CRITICAL\]|\[HIGH\]|\[MEDIUM\]|\[LOW\]/gi,"")
      .replace(/OVERALL_RISK:\s*\w+/gi,"")
      .replace(/\n{3,}/g,"\n\n")
      .trim();
  }

  return sec;
}

async function runPipeline(q,docs,onA){
  const ctx=docs.length?docs.map(d=>`[${d.name}]\n${d.content?.substring(0,2000)}`).join("\n---\n"):"(No documents uploaded — answer from general UAE knowledge)";
  onA("parser","active");

  const full=await callAI(`You are Murshid (مرشد), an expert UAE document advisor chatbot.

RULES:
1. You ONLY discuss the uploaded documents and UAE legal/regulatory topics.
2. If the user asks ANYTHING unrelated (general knowledge, coding, personal questions, "who is X", weather, jokes, etc.), respond with ONLY:
   SECTION_ADVISOR: I'm Murshid, your UAE document advisor 🏛️ I can only assist with questions about your uploaded documents and UAE regulations. Try asking me to review clauses, check compliance, explain your rights, or summarize key terms.
   Do NOT include SECTION_RISK, SECTION_ENTITIES, or SECTION_HEALTH for off-topic questions.

3. If the question IS about the documents or UAE law, you MUST:
   - Read the user's question carefully and answer THAT SPECIFIC question
   - Do NOT give a generic risk analysis if the user asked for a summary
   - Do NOT repeat the same response for different questions
   - Tailor your answer to exactly what was asked

For on-topic questions, respond with ALL 4 sections below:

SECTION_RISK:
Analyze risks SPECIFIC to what the user asked about. 4-6 items, each starting with [CRITICAL], [HIGH], [MEDIUM], or [LOW]. Each risk must be 1-2 sentences explaining the specific issue. End with: OVERALL_RISK: LEVEL

SECTION_ENTITIES:
Single-line JSON: {"parties":[{"name":"...","role":"..."}],"amounts":[{"label":"...","value":"AED ..."}],"dates":[{"label":"...","date":"..."}],"references":[{"code":"...","description":"..."}]}

SECTION_HEALTH:
Single-line JSON: {"grade":"A-F","score":0-100,"categories":[{"name":"Legal Compliance","score":0-100},{"name":"Clarity","score":0-100},{"name":"Risk Protection","score":0-100},{"name":"UAE Standards","score":0-100}],"summary":"one sentence"}

SECTION_ADVISOR:
THIS IS THE MAIN RESPONSE THE USER SEES. You must:
- Answer the user's EXACT question (if they ask for a summary, summarize; if they ask about rights, explain rights; if they ask about specific clauses, discuss those clauses)
- Write 200-350 words
- Start directly — NO "Murshid here", NO "I understand your request", NO "Let me analyze"
- Include specific details from the document (names, amounts, dates, clause numbers)
- Reference specific UAE laws when relevant (RERA, MOHRE, Law No. 26/2007, Federal Decree-Law No. 33/2021)
- Give 3-4 actionable steps
- End with 1-2 lines in Arabic summarizing key advice

Documents:\n${ctx}\n\nUser's Question: ${q}`,1200);

  const sec=splitSections(full);
  for(const k of ["parser","uae","research","risk","advisor"]){
    onA(k,"active");await new Promise(r=>setTimeout(r,180));onA(k,"done");
  }
  return{response:sec.advisor||"Analysis complete. Please try a more specific question.",riskData:parseRisk(sec.risk||full),entities:safeJSON(sec.entities,null),health:safeJSON(sec.health,null)};
}

async function getFollowUps(q,r){
  const res=await callAI(`Suggest 3 follow-up questions. Return ONLY a JSON array of strings, nothing else: ["question 1","question 2","question 3"]\n\nQuery:${q}\nResponse:${r.substring(0,200)}`,150);
  return safeJSON(res,null);
}

// ── File Extraction ──
let _pdfLib=null;
async function loadPdfJs(){if(_pdfLib)return _pdfLib;const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";document.head.appendChild(s);await new Promise((res,rej)=>{s.onload=res;s.onerror=rej});window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";_pdfLib=window.pdfjsLib;return _pdfLib;}
async function extractPdf(file){const lib=await loadPdfJs();const doc=await lib.getDocument({data:await file.arrayBuffer()}).promise;let t="";for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i);t+=(await p.getTextContent()).items.map(x=>x.str).join(" ")+"\n";}return t.trim();}
async function extractDocx(file){const zip=await import("https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm").then(m=>new m.default());const f=await zip.loadAsync(await file.arrayBuffer());const x=f.file("word/document.xml");if(!x)return"(Could not read DOCX)";return(await x.async("string")).replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();}
async function extractText(file){try{const n=file.name.toLowerCase();if(n.endsWith(".pdf"))return await extractPdf(file);if(n.endsWith(".docx"))return await extractDocx(file);return await file.text();}catch{return"(Could not read file)";}}

function useVoice(cb){const[on,setOn]=useState(false);const ref=useRef(null);
  const toggle=useCallback(()=>{try{if(on){ref.current?.stop();setOn(false);return;}const S=window.SpeechRecognition||window.webkitSpeechRecognition;if(!S)return;const r=new S();r.continuous=false;r.interimResults=false;r.lang="en-US";r.onresult=e=>{try{cb(e.results[0][0].transcript)}catch{}setOn(false)};r.onerror=()=>setOn(false);r.onend=()=>setOn(false);ref.current=r;r.start();setOn(true)}catch{setOn(false)}},[on,cb]);
  return{on,toggle};}
function useMobile(){const[m,setM]=useState(typeof window!=="undefined"&&window.innerWidth<768);useEffect(()=>{const h=()=>setM(window.innerWidth<768);window.addEventListener("resize",h);return()=>window.removeEventListener("resize",h)},[]);return m;}

// ── Components ──
function RiskGauge({data,t}){if(!data)return null;const lv={LOW:{c:t.green,a:36},MEDIUM:{c:t.yel,a:90},HIGH:{c:t.red,a:140},CRITICAL:{c:t.dn,a:170}};const l=lv[data.overall?.toUpperCase()]||lv.MEDIUM;
  return(<div style={{display:"flex",alignItems:"center",gap:18,padding:16,background:t.sf,border:`1px solid ${t.bd}`,borderRadius:14}}>
    <div style={{position:"relative",width:88,height:50,flexShrink:0}}><svg viewBox="0 0 100 56" width="88" height="50"><path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke={t.bd} strokeWidth="7" strokeLinecap="round"/><path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke={l.c} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${l.a*1.26} 252`} style={{transition:"stroke-dasharray 1s",filter:`drop-shadow(0 0 8px ${l.c}50)`}}/></svg>
      <div style={{position:"absolute",bottom:0,left:"50%",transform:"translateX(-50%)",fontSize:12,fontWeight:700,color:l.c,fontFamily:FN}}>{data.overall?.toUpperCase()}</div></div>
    <div style={{display:"flex",gap:12}}>{[{l:"Critical",n:data.critical||0,c:t.dn},{l:"High",n:data.high||0,c:t.red},{l:"Medium",n:data.medium||0,c:t.yel},{l:"Low",n:data.low||0,c:t.green}].map(x=>
      <div key={x.l} style={{textAlign:"center"}}><div style={{fontSize:16,fontWeight:700,color:x.n>0?x.c:t.td,fontFamily:FN}}>{x.n}</div><div style={{fontSize:10,color:t.tm,fontFamily:FB}}>{x.l}</div></div>)}</div>
  </div>);}

function HealthPanel({data,t}){if(!data?.grade)return null;const gc={A:t.green,B:"#3FB950",C:t.yel,D:t.red,F:t.dn};const col=gc[data.grade]||t.yel;
  return(<div style={{padding:16,background:t.sf,border:`1px solid ${t.bd}`,borderRadius:14}}>
    <div style={{display:"flex",alignItems:"center",gap:16}}>
      <div style={{width:60,height:60,borderRadius:14,background:`${col}18`,border:`2px solid ${col}50`,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",flexShrink:0}}>
        <div style={{fontSize:26,fontWeight:800,color:col,fontFamily:FN,lineHeight:1}}>{data.grade}</div><div style={{fontSize:11,color:col,fontFamily:FB}}>{data.score}/100</div></div>
      <div style={{flex:1,display:"flex",flexDirection:"column",gap:6}}>{(Array.isArray(data.categories)?data.categories:[]).map((c,i)=><div key={i}>
        <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}><span style={{fontSize:12,color:t.tm,fontFamily:FB}}>{c.name}</span><span style={{fontSize:12,fontWeight:600,color:c.score>=70?t.green:c.score>=40?t.yel:t.red,fontFamily:FN}}>{c.score}</span></div>
        <div style={{height:4,background:t.bg,borderRadius:2,overflow:"hidden"}}><div style={{height:"100%",width:`${c.score}%`,background:c.score>=70?t.green:c.score>=40?t.yel:t.red,borderRadius:2,transition:"width 1s"}}/></div></div>)}</div>
    </div>{data.summary&&<div style={{fontSize:12,color:t.tm,fontFamily:FB,marginTop:12,lineHeight:1.5,fontStyle:"italic"}}>{data.summary}</div>}</div>);}

function EntityPanel({data,t}){if(!data||typeof data!=="object")return null;
  const secs=[{k:"parties",i:"👤",l:"Parties",r:v=>`${v.name||""} — ${v.role||""}`},{k:"amounts",i:"💰",l:"Financial",r:v=>`${v.label||""}: ${v.value||""}`},{k:"dates",i:"📅",l:"Dates",r:v=>`${v.label||""}: ${v.date||""}`},{k:"references",i:"📜",l:"Regulations",r:v=>`${v.code||""} — ${v.description||""}`}];
  return(<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>{secs.map(s=>{const items=Array.isArray(data[s.k])?data[s.k]:[];if(!items.length)return null;
    return <div key={s.k} style={{padding:12,borderRadius:10,background:t.sf,border:`1px solid ${t.bd}`}}>
      <div style={{fontSize:11,fontWeight:600,color:t.blue,marginBottom:6,fontFamily:FN}}>{s.i} {s.l}</div>
      {items.slice(0,4).map((v,i)=><div key={i} style={{fontSize:12,color:t.tm,fontFamily:FB,lineHeight:1.6}}>{s.r(v)}</div>)}</div>})}</div>);}

function InsightTabs({risk,entities,health,followUps,followLoading,onLoadFollowUps,t,onAsk}){
  const tabs=["Risk","Entities","Health"];const[active,setActive]=useState("Risk");
  const has={Risk:!!risk,Entities:!!entities,Health:!!health};
  return(<div style={{marginBottom:14,animation:"fadeUp 0.4s"}}>
    <div style={{display:"flex",gap:4,marginBottom:12}}>{tabs.map(tab=><button key={tab} onClick={()=>setActive(tab)} style={{padding:"7px 16px",borderRadius:20,border:"none",background:active===tab?t.blue+"20":t.sf,color:active===tab?t.blue:t.tm,fontSize:12,fontWeight:active===tab?600:400,fontFamily:FB,cursor:"pointer",transition:"all 0.2s"}}>
      {tab}{has[tab]&&<span style={{width:6,height:6,borderRadius:"50%",background:t.green,display:"inline-block",marginLeft:6,verticalAlign:"middle"}}/>}</button>)}</div>
    <div>
      {active==="Risk"&&(risk?<RiskGauge data={risk} t={t}/>:<Placeholder t={t} text="Run a query to see risk analysis"/>)}
      {active==="Entities"&&(entities?<EntityPanel data={entities} t={t}/>:<Placeholder t={t} text="Run a query to see entities"/>)}
      {active==="Health"&&(health?<HealthPanel data={health} t={t}/>:<Placeholder t={t} text="Run a query to see health score"/>)}
    </div>
    {Array.isArray(followUps)&&followUps.length>0?<div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:12}}>
      {followUps.map((q,i)=><button key={i} onClick={()=>onAsk(q)} style={{padding:"7px 12px",borderRadius:20,border:`1px solid ${t.bd}`,background:t.sf,color:t.tx,fontSize:12,fontFamily:FB,cursor:"pointer",textAlign:"left",maxWidth:280,lineHeight:1.4}}>💡 {q}</button>)}</div>
      :<button onClick={onLoadFollowUps} disabled={followLoading||!risk} style={{marginTop:10,padding:"6px 14px",borderRadius:20,border:`1px solid ${t.bd}`,background:"transparent",color:t.tm,fontSize:11,fontFamily:FB,cursor:risk&&!followLoading?"pointer":"default",opacity:risk?.8:.3}}>
        {followLoading?"Generating...":"💡 Suggest follow-up questions"}</button>}
  </div>);}

function Placeholder({t,text}){return <div style={{padding:24,textAlign:"center",color:t.td,fontSize:12,fontFamily:FB}}>{text}</div>;}

function AiBubble({text,t,isTyping}){
  const[shown,setShown]=useState("");const[done,setDone]=useState(false);const ref=useRef(null);
  useEffect(()=>{if(!text){setShown("");setDone(false);return;}if(!isTyping){setShown(text);setDone(true);return;}
    let i=0;setShown("");setDone(false);ref.current=setInterval(()=>{i+=3;if(i>=text.length){setShown(text);setDone(true);clearInterval(ref.current);}else setShown(text.substring(0,i));},10);
    return()=>{if(ref.current)clearInterval(ref.current);};},[text,isTyping]);
  return(<div style={{display:"flex",justifyContent:"flex-start",marginBottom:16,animation:"fadeUp 0.3s"}}>
    <div style={{width:28,height:28,borderRadius:8,marginRight:10,marginTop:2,flexShrink:0,background:`linear-gradient(135deg,${t.gold}30,${t.blue}25)`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:t.gold,fontFamily:FN,fontWeight:700}}>✦</div>
    <div style={{maxWidth:"82%",padding:"12px 16px",borderRadius:"16px 16px 16px 4px",background:t.sf,border:`1px solid ${t.bd}`,color:t.tx,fontSize:14,lineHeight:1.75,fontFamily:FB,whiteSpace:"pre-wrap",wordBreak:"break-word"}}>
      {shown}{!done&&<span style={{color:t.blue,animation:"dotPulse 0.6s infinite"}}>▍</span>}</div></div>);}

function UserBubble({text,t}){return(<div style={{display:"flex",justifyContent:"flex-end",marginBottom:16,animation:"fadeUp 0.3s"}}>
  <div style={{maxWidth:"82%",padding:"12px 16px",borderRadius:"16px 16px 4px 16px",background:t.blue+"18",border:`1px solid ${t.blue}30`,color:t.tx,fontSize:14,lineHeight:1.75,fontFamily:FB,whiteSpace:"pre-wrap",wordBreak:"break-word"}}>{text}</div></div>);}

function AgentNode({id,status,t}){const a=AGENTS[id],ac=status==="active",dn=status==="done";
  return(<div style={{display:"flex",alignItems:"center",gap:8,padding:"6px 10px",borderRadius:8,background:ac?`${a.c}10`:"transparent",border:`1px solid ${ac?a.c+"35":dn?a.c+"18":t.bd}`,transition:"all 0.3s",marginBottom:3}}>
    <div style={{width:24,height:24,borderRadius:6,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontFamily:FN,background:ac?a.c+"22":dn?a.c+"12":t.sfh,color:ac?a.c:dn?a.c+"BB":t.td,position:"relative"}}>{a.i}{ac&&<span style={{position:"absolute",inset:-2,borderRadius:8,border:`1.5px solid ${a.c}50`,animation:"agentPulse 1.8s infinite"}}/>}</div>
    <div style={{flex:1}}><div style={{fontSize:12,fontWeight:600,fontFamily:FN,color:ac?a.c:dn?t.tm:t.td}}>{a.n}</div></div>
    {dn&&<span style={{fontSize:11,color:a.c}}>✓</span>}{ac&&<span style={{width:5,height:5,borderRadius:"50%",background:a.c,animation:"dotPulse 1s infinite"}}/>}
  </div>);}

// ── Key Screen with provider toggle ──
function ApiKeyScreen({onConnect,t,mob}){
  const[key,setKey]=useState("");const[err,setErr]=useState("");const[show,setShow]=useState(false);
  const[prov,setProv]=useState("gemini");
  const go=()=>{const k=key.trim();if(!k){setErr("Please paste your API key");return;}if(k.length<10){setErr("Key looks too short");return;}onConnect(k,prov);};
  return(<div style={{width:"100%",minHeight:"100vh",background:t.bg,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:FN,color:t.tx,padding:mob?16:24}}>
    <div style={{width:mob?350:480,maxWidth:"100%"}}>
      <div style={{textAlign:"center",marginBottom:32}}>
        <div style={{width:64,height:64,borderRadius:18,margin:"0 auto 18px",background:`linear-gradient(135deg,${t.gold}25,${t.blue}20)`,border:`1.5px solid ${t.gold}30`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,color:t.gold}}>✦</div>
        <h1 style={{fontSize:mob?28:32,fontWeight:700,marginBottom:4,color:t.tx}}>Murshid</h1>
        <div style={{fontSize:17,color:t.gm,fontWeight:300,marginBottom:8,fontFamily:"'Noto Sans Arabic',sans-serif"}}>مرشد</div>
        <p style={{fontSize:13,color:t.tm,lineHeight:1.6,fontFamily:FB}}>Connect your AI provider to start analyzing documents</p></div>

      {/* Provider Toggle */}
      <div style={{display:"flex",gap:4,marginBottom:16,background:t.sf,borderRadius:12,padding:4,border:`1px solid ${t.bd}`}}>
        {[{id:"gemini",label:"Google Gemini",colors:["#4285F4","#EA4335","#FBBC04","#34A853"]},{id:"openai",label:"OpenAI GPT",colors:["#10A37F"]}].map(p=>(
          <button key={p.id} onClick={()=>{setProv(p.id);setErr("")}} style={{flex:1,padding:"10px 14px",borderRadius:9,border:"none",background:prov===p.id?t.blue+"18":"transparent",color:prov===p.id?t.tx:t.tm,fontSize:13,fontWeight:prov===p.id?600:400,fontFamily:FB,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6,transition:"all 0.2s"}}>
            <span style={{display:"flex",gap:3}}>{p.colors.map((c,i)=><span key={i} style={{width:6,height:6,borderRadius:"50%",background:c}}/>)}</span>{p.label}
          </button>))}
      </div>

      <div style={{background:t.sf,border:`1px solid ${t.bd}`,borderRadius:16,padding:mob?16:22,marginBottom:16}}>
        <div style={{fontSize:11,fontWeight:700,letterSpacing:"0.08em",color:t.tm,textTransform:"uppercase",marginBottom:14,fontFamily:FB}}>
          {prov==="gemini"?"Get free Gemini key":"Get OpenAI key"}
        </div>
        {prov==="gemini"?
          [{n:"1",t:"Open Google AI Studio",d:"Sign in with Google"},{n:"2",t:'Click "Get API Key"',d:"Create key → select project"},{n:"3",t:"Paste below",d:"Copy your full API key"}].map(s=>
            <div key={s.n} style={{display:"flex",gap:12,alignItems:"flex-start",marginBottom:10}}>
              <div style={{width:28,height:28,borderRadius:8,background:t.blue+"15",border:`1px solid ${t.blue}25`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:t.blue,fontWeight:700,fontFamily:FN,flexShrink:0}}>{s.n}</div>
              <div><div style={{fontSize:13,fontWeight:600,color:t.tx,marginBottom:2}}>{s.t}</div><div style={{fontSize:12,color:t.tm,fontFamily:FB}}>{s.d}</div></div></div>)
          :[{n:"1",t:"Open platform.openai.com",d:"Sign in or create account"},{n:"2",t:"Go to API Keys",d:"Settings → API Keys → Create"},{n:"3",t:"Paste below",d:"Copy your sk-... key"}].map(s=>
            <div key={s.n} style={{display:"flex",gap:12,alignItems:"flex-start",marginBottom:10}}>
              <div style={{width:28,height:28,borderRadius:8,background:"#10A37F15",border:"1px solid #10A37F25",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:"#10A37F",fontWeight:700,fontFamily:FN,flexShrink:0}}>{s.n}</div>
              <div><div style={{fontSize:13,fontWeight:600,color:t.tx,marginBottom:2}}>{s.t}</div><div style={{fontSize:12,color:t.tm,fontFamily:FB}}>{s.d}</div></div></div>)
        }
        <a href={prov==="gemini"?"https://aistudio.google.com/app/apikey":"https://platform.openai.com/api-keys"} target="_blank" rel="noreferrer" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginTop:12,padding:"10px 16px",borderRadius:10,background:prov==="gemini"?t.blue+"12":"#10A37F12",border:`1px solid ${prov==="gemini"?t.blue+"25":"#10A37F25"}`,color:prov==="gemini"?t.blue:"#10A37F",fontSize:13,fontWeight:600,fontFamily:FB,textDecoration:"none"}}>
          {prov==="gemini"?"Open Google AI Studio →":"Open OpenAI Platform →"}</a>
      </div>

      <div style={{background:t.sf,border:`1px solid ${t.bd}`,borderRadius:16,padding:mob?16:22}}>
        <label style={{fontSize:11,fontWeight:700,letterSpacing:"0.06em",color:t.tm,textTransform:"uppercase",display:"block",marginBottom:10,fontFamily:FB}}>
          {prov==="gemini"?"Gemini":"OpenAI"} API Key
        </label>
        <div style={{position:"relative"}}><input type={show?"text":"password"} value={key} onChange={e=>setKey(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")go()}}
          placeholder={prov==="gemini"?"Paste your Gemini API key":"sk-..."}
          style={{width:"100%",padding:"12px 40px 12px 14px",borderRadius:10,border:`1.5px solid ${err?t.red+"60":t.bd}`,background:t.bg,color:t.tx,fontSize:14,fontFamily:"monospace",outline:"none"}}/>
          <button onClick={()=>setShow(p=>!p)} style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",color:t.td,cursor:"pointer",fontSize:14}}>{show?"🙈":"👁️"}</button></div>
        {err&&<div style={{fontSize:12,color:t.red,marginTop:8,fontFamily:FB}}>⚠️ {err}</div>}
        <button onClick={go} disabled={!key.trim()} style={{width:"100%",marginTop:14,padding:"12px 0",borderRadius:10,border:"none",background:key.trim()?`linear-gradient(135deg,${prov==="gemini"?t.blue:"#10A37F"},${prov==="gemini"?"#1a6ddb":"#0D8B6A"})`:t.sfh,color:key.trim()?"#fff":t.td,fontSize:14,fontWeight:600,fontFamily:FN,cursor:key.trim()?"pointer":"default"}}>
          Connect with {prov==="gemini"?"Gemini":"OpenAI"}</button>
        <div style={{display:"flex",alignItems:"center",gap:6,marginTop:10,justifyContent:"center"}}><div style={{width:6,height:6,borderRadius:"50%",background:t.green}}/><span style={{fontSize:11,color:t.tm,fontFamily:FB}}>Key stays in your browser only</span></div></div>
      <button onClick={()=>onConnect(null,"gemini")} style={{display:"block",margin:"14px auto 0",padding:"8px 18px",borderRadius:10,border:`1px solid ${t.bd}`,background:"transparent",color:t.td,fontSize:12,cursor:"pointer",fontFamily:FB}}>Skip (limited)</button>
      <div style={{marginTop:28,display:"flex",alignItems:"center",justifyContent:"center",gap:14,opacity:0.5}}>
        <div style={{display:"flex",alignItems:"center",gap:4,fontSize:11,color:t.tm,fontFamily:FB}}><span style={{color:t.blue}}>●</span><span style={{color:t.red}}>●</span><span style={{color:"#FBBC04"}}>●</span><span style={{color:t.green}}>●</span> Google AI</div>
        <div style={{width:1,height:12,background:t.bd}}/><div style={{fontSize:11,color:t.tm,fontFamily:FB}}>🟢 OpenAI</div>
        <div style={{width:1,height:12,background:t.bd}}/><div style={{fontSize:11,color:t.tm,fontFamily:FB}}><span style={{color:t.gfg}}>{"</>"}</span> GfG × UAE AI</div></div>
    </div></div>);}

// ── Welcome ──
function Welcome({onStart,onDemo,t,mob}){const[drag,setDrag]=useState(false);const fr=useRef(null);
  const hf=async files=>{const d=[];for(const f of files){try{d.push({name:f.name,content:await extractText(f)})}catch{d.push({name:f.name,content:""})}}onStart(d)};
  return(<div style={{width:"100%",minHeight:"100vh",background:t.bg,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",fontFamily:FN,color:t.tx,padding:mob?16:24}}>
    <div style={{marginBottom:32,textAlign:"center"}}>
      <div style={{width:mob?60:72,height:mob?60:72,borderRadius:20,margin:"0 auto 18px",background:`linear-gradient(135deg,${t.gold}25,${t.blue}20)`,border:`1.5px solid ${t.gold}30`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:mob?24:28,color:t.gold}}>✦</div>
      <h1 style={{fontSize:mob?30:36,fontWeight:700,marginBottom:4,color:t.tx}}>Murshid</h1>
      <div style={{fontSize:mob?16:19,color:t.gm,fontWeight:300,marginBottom:10,fontFamily:"'Noto Sans Arabic',sans-serif"}}>مرشد</div>
      <p style={{fontSize:mob?13:14,color:t.tm,maxWidth:420,lineHeight:1.7,fontFamily:FB,margin:"0 auto"}}>AI document advisor for the UAE. Upload contracts and get risk analysis, health scores, and entity extraction — all in one query.</p></div>
    <button onClick={onDemo} style={{padding:"14px 32px",borderRadius:14,border:"none",background:`linear-gradient(135deg,${t.blue},#1a6ddb)`,color:"#fff",fontSize:15,fontWeight:600,fontFamily:FN,cursor:"pointer",marginBottom:18,boxShadow:`0 4px 24px ${t.blue}35`,display:"flex",alignItems:"center",gap:8}}
      onMouseOver={e=>e.currentTarget.style.transform="translateY(-1px)"} onMouseOut={e=>e.currentTarget.style.transform="translateY(0)"}>▶️ Try Live Demo</button>
    <div style={{fontSize:12,color:t.td,fontFamily:FB,marginBottom:22}}>Auto-loads a sample UAE tenancy contract</div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"center",marginBottom:22,maxWidth:480}}>
      {["Gemini + OpenAI","Risk Gauge","Health Score","Entity Extraction","Voice Input","PDF & DOCX"].map(f=><span key={f} style={{fontSize:11,padding:"5px 10px",borderRadius:20,background:t.sf,border:`1px solid ${t.bd}`,color:t.tm,fontFamily:FB}}>{f}</span>)}</div>
    <div onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);hf(Array.from(e.dataTransfer.files))}} onClick={()=>fr.current?.click()}
      style={{width:mob?340:400,maxWidth:"100%",padding:"24px 18px",textAlign:"center",cursor:"pointer",borderRadius:16,border:`2px dashed ${drag?t.blue:t.bd}`,background:drag?t.blue+"08":t.sf+"80"}}>
      <div style={{fontSize:14,fontWeight:600,color:t.tx,marginBottom:4}}>Or drop your own document</div>
      <div style={{fontSize:12,color:t.tm,fontFamily:FB}}>PDF · DOCX · TXT · CSV · JSON</div>
      <input ref={fr} type="file" multiple accept=".pdf,.docx,.txt,.md,.csv,.json" style={{display:"none"}} onChange={e=>{if(e.target.files.length)hf(Array.from(e.target.files))}}/></div>
    <div style={{marginTop:40,display:"flex",alignItems:"center",gap:14,opacity:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:4,fontSize:11,color:t.tm,fontFamily:FB}}><span style={{color:t.blue}}>●</span><span style={{color:t.red}}>●</span><span style={{color:"#FBBC04"}}>●</span><span style={{color:t.green}}>●</span> Gemini</div>
      <div style={{width:1,height:12,background:t.bd}}/><div style={{fontSize:11,color:t.tm,fontFamily:FB}}>🟢 OpenAI</div>
      <div style={{width:1,height:12,background:t.bd}}/><div style={{fontSize:11,color:t.tm,fontFamily:FB}}><span style={{color:t.gfg}}>{"</>"}</span> GfG × UAE AI</div></div>
  </div>);}

// ── Main ──
export default function Murshid(){
  const mob=useMobile();const[dark,setDark]=useState(true);const t=dark?DARK:LIGHT;
  const[hasKey,setHasKey]=useState(false);const[started,setStarted]=useState(false);const[docs,setDocs]=useState([]);
  const[msgs,setMsgs]=useState([]);const[input,setInput]=useState("");const[proc,setProc]=useState(false);
  const[agents,setAgents]=useState(Object.fromEntries(Object.keys(AGENTS).map(k=>[k,"idle"])));
  const[risk,setRisk]=useState(null);const[entities,setEntities]=useState(null);const[health,setHealth]=useState(null);
  const[followUps,setFollowUps]=useState(null);const[followL,setFollowL]=useState(false);
  const[typing,setTyping]=useState(false);const[sideOpen,setSideOpen]=useState(false);const[drag,setDrag]=useState(false);
  const[stats,setStats]=useState({queries:0,risks:0});const[elapsed,setElapsed]=useState(null);
  const[lastQ,setLastQ]=useState("");const[lastR,setLastR]=useState("");
  const fr=useRef(null),chatEnd=useRef(null),inpRef=useRef(null);
  const{on:voiceOn,toggle:toggleVoice}=useVoice(useCallback(txt=>setInput(txt),[]));
  useEffect(()=>{chatEnd.current?.scrollIntoView({behavior:"smooth"})},[msgs,typing]);
  useEffect(()=>{onRetryUpdate(()=>{})},[]);
  const addFiles=useCallback(async files=>{const nd=[];for(const f of files){try{nd.push({name:f.name,content:await extractText(f)})}catch{nd.push({name:f.name,content:""})}}setDocs(p=>[...p,...nd])},[]);
  const loadFollowUps=async()=>{if(followL||!lastQ)return;setFollowL(true);try{setFollowUps(await getFollowUps(lastQ,lastR))}catch{}setFollowL(false);};

  const send=async(oq)=>{
    const q=(oq||input).trim();if(!q||proc)return;if(!oq)setInput("");
    setMsgs(p=>[...p,{role:"user",content:q}]);setProc(true);setTyping(false);
    setAgents(Object.fromEntries(Object.keys(AGENTS).map(k=>[k,"idle"])));
    setRisk(null);setEntities(null);setHealth(null);setFollowUps(null);setElapsed(null);
    const t0=Date.now();
    try{
      const res=await runPipeline(q,docs,(a,s)=>setAgents(p=>({...p,[a]:s})));
      setElapsed(((Date.now()-t0)/1000).toFixed(1));
      setMsgs(p=>[...p,{role:"assistant",content:res.response}]);setTyping(true);
      setLastQ(q);setLastR(res.response);
      if(res.riskData)setRisk(res.riskData);
      if(res.entities)setEntities(res.entities);
      if(res.health)setHealth(res.health);
      setStats(p=>({queries:p.queries+1,risks:p.risks+(res.riskData?.critical||0)+(res.riskData?.high||0)+(res.riskData?.medium||0)+(res.riskData?.low||0)}));
    }catch(e){setMsgs(p=>[...p,{role:"assistant",content:e.message}]);}setProc(false);};

  const startDemo=()=>{setDocs([DEMO_DOC]);setStarted(true);setTimeout(()=>send("Review this tenancy contract for RERA compliance. Flag every risky clause and explain what to do."),300);};

  if(!hasKey) return (<ApiKeyScreen onConnect={(k,p)=>{if(k){setKey(k);setProvider(p);}setHasKey(true);}} t={t} mob={mob}/>);
  if(!started) return (<Welcome onStart={d=>{setDocs(d);setStarted(true)}} onDemo={startDemo} t={t} mob={mob}/>);

  const anyActive=Object.values(agents).some(s=>s==="active");
  const provLabel=_provider==="openai"?"OpenAI":"Gemini";

  return(<div style={{width:"100%",height:"100vh",background:t.bg,color:t.tx,fontFamily:FN,display:"flex",flexDirection:"column",overflow:"hidden"}}>
    <style>{`@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Inter:wght@400;500;600&family=Noto+Sans+Arabic:wght@300;400;600&display=swap');
      *{box-sizing:border-box;margin:0;padding:0}
      @keyframes agentPulse{0%,100%{opacity:.6;transform:scale(1)}50%{opacity:1;transform:scale(1.08)}}
      @keyframes dotPulse{0%,100%{opacity:1}50%{opacity:.2}}
      @keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
      @keyframes completePulse{0%{box-shadow:0 0 0 0 ${t.blue}40}100%{box-shadow:0 0 0 14px ${t.blue}00}}
      ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-thumb{background:${t.blue}20;border-radius:10px}textarea:focus{outline:none}`}</style>
    <header style={{padding:mob?"10px 14px":"10px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:`1px solid ${t.bd}`,background:t.bg,position:"sticky",top:0,zIndex:20}}>
      <div style={{display:"flex",alignItems:"center",gap:10}}>
        {mob&&<button onClick={()=>setSideOpen(p=>!p)} style={{background:"none",border:"none",color:t.tm,fontSize:18,cursor:"pointer",padding:0}}>☰</button>}
        <div style={{width:28,height:28,borderRadius:7,background:`linear-gradient(135deg,${t.gold}30,${t.blue}25)`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:t.gold,animation:elapsed&&!proc?"completePulse 1s ease":"none"}}>✦</div>
        <div><div style={{fontSize:mob?14:15,fontWeight:700,display:"flex",alignItems:"center",gap:5}}>Murshid<span style={{fontSize:12,fontWeight:300,color:t.gm,fontFamily:"'Noto Sans Arabic',sans-serif"}}>مرشد</span></div>
          {!mob&&<div style={{fontSize:11,color:t.tm,fontFamily:FB}}>UAE Document Advisor</div>}</div></div>
      <div style={{display:"flex",alignItems:"center",gap:mob?5:10}}>
        {stats.queries>0&&!mob&&<div style={{fontSize:11,color:t.tm,fontFamily:FB}}>{stats.queries} queries · {stats.risks} risks</div>}
        {elapsed&&!proc&&<div style={{fontSize:11,color:t.green,fontFamily:FB,padding:"3px 8px",borderRadius:6,background:t.green+"15"}}>{elapsed}s</div>}
        <button onClick={()=>{setHasKey(false);setStarted(false);}} title="Change API Key" style={{padding:"3px 8px",borderRadius:6,border:`1px solid ${t.bd}`,background:_key?t.green+"15":"transparent",color:_key?t.green:t.tm,fontSize:12,cursor:"pointer"}}>🔑</button>
        <button onClick={()=>setDark(p=>!p)} style={{padding:"3px 8px",borderRadius:6,border:`1px solid ${t.bd}`,background:"transparent",color:t.tm,fontSize:12,cursor:"pointer"}}>{dark?"☀️":"🌙"}</button>
        <div style={{display:"flex",alignItems:"center",gap:4,fontSize:11,color:t.tm,fontFamily:FB,padding:"3px 10px",borderRadius:8,background:t.sf,border:`1px solid ${t.bd}`}}>
          {_provider==="openai"?<span style={{width:6,height:6,borderRadius:"50%",background:"#10A37F"}}/>:<>{["#4285F4","#EA4335","#FBBC04","#34A853"].map((c,i)=><span key={i} style={{width:5,height:5,borderRadius:"50%",background:c}}/>)}</>}
          <span style={{marginLeft:2,fontWeight:500}}>{_key?provLabel:"Demo"}</span></div></div>
    </header>
    <div style={{display:"flex",flex:1,overflow:"hidden",position:"relative"}}>
      {mob&&sideOpen&&<div onClick={()=>setSideOpen(false)} style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.5)",zIndex:14}}/>}
      <aside style={{width:mob?280:260,position:mob?"absolute":"relative",left:mob?(sideOpen?0:-290):0,top:0,bottom:0,zIndex:15,borderRight:`1px solid ${t.bd}`,display:"flex",flexDirection:"column",background:t.bg,transition:mob?"left 0.3s ease":"none"}}>
        <div style={{padding:"12px 12px 8px",borderBottom:`1px solid ${t.bd}`}}>
          <div style={{fontSize:11,fontWeight:700,letterSpacing:"0.08em",color:t.tm,textTransform:"uppercase",marginBottom:8,fontFamily:FB}}>Documents · {docs.length}</div>
          <div onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);addFiles(Array.from(e.dataTransfer.files))}} onClick={()=>fr.current?.click()}
            style={{border:`1.5px dashed ${drag?t.blue:t.bd}`,borderRadius:10,padding:10,textAlign:"center",cursor:"pointer",background:drag?t.blue+"08":"transparent"}}>
            <div style={{fontSize:12,color:t.tm,fontFamily:FB}}>+ Add documents</div>
            <input ref={fr} type="file" multiple accept=".pdf,.docx,.txt,.md,.csv,.json" style={{display:"none"}} onChange={e=>{if(e.target.files.length)addFiles(Array.from(e.target.files))}}/></div></div>
        <div style={{maxHeight:90,overflow:"auto",padding:"6px 12px"}}>{docs.map((d,i)=><div key={i} style={{display:"flex",alignItems:"center",gap:6,padding:"6px 10px",borderRadius:7,background:t.sf,border:`1px solid ${t.bd}`,marginBottom:3,fontSize:12,color:t.tx,fontFamily:FB}}>
          <span style={{fontSize:9,fontWeight:700,padding:"2px 6px",borderRadius:4,background:t.blue+"15",color:t.blue,fontFamily:FN}}>{d.name.split(".").pop().toUpperCase()}</span>
          <span style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{d.name}</span>
          <button onClick={()=>setDocs(p=>p.filter((_,j)=>j!==i))} style={{background:"none",border:"none",color:t.td,cursor:"pointer",fontSize:12,padding:0}}>×</button></div>)}</div>
        <div style={{padding:"10px 12px",borderTop:`1px solid ${t.bd}`}}>
          <div style={{fontSize:11,fontWeight:700,letterSpacing:"0.08em",color:t.tm,textTransform:"uppercase",marginBottom:6,fontFamily:FB}}>Quick Actions</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}>{QUICK.map((a,i)=><button key={i} onClick={()=>{send(a.p);if(mob)setSideOpen(false);}} disabled={proc} style={{padding:"8px 6px",borderRadius:8,border:`1px solid ${t.bd}`,background:t.sf,color:t.tx,fontSize:11,cursor:proc?"default":"pointer",fontFamily:FB,opacity:proc?.4:1,display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
            <span style={{fontSize:14}}>{a.i}</span>{a.l}</button>)}</div></div>
        <div style={{flex:1,padding:"10px 12px",borderTop:`1px solid ${t.bd}`,overflow:"auto"}}>
          <div style={{fontSize:11,fontWeight:700,letterSpacing:"0.08em",color:t.tm,textTransform:"uppercase",marginBottom:6,fontFamily:FB,display:"flex",alignItems:"center",gap:5}}>
            Pipeline{anyActive&&<span style={{width:5,height:5,borderRadius:"50%",background:t.blue,animation:"dotPulse 1s infinite"}}/>}</div>
          {Object.keys(AGENTS).map(id=><AgentNode key={id} id={id} status={agents[id]} t={t}/>)}</div>
        <div style={{padding:"8px 12px",borderTop:`1px solid ${t.bd}`,textAlign:"center"}}><span style={{fontSize:10,color:t.td,fontFamily:FB}}><span style={{color:t.gfg}}>{"</>"}</span> GfG × Google · UAE AI</span></div>
      </aside>
      <main style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
        <div style={{flex:1,overflow:"auto",padding:mob?"14px 16px 0":"16px 24px 0"}}>
          {msgs.length===0?(<div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"100%",gap:16,animation:"fadeUp 0.5s"}}>
            <div style={{fontSize:32,color:t.blue,opacity:.2}}>✦</div>
            <div style={{textAlign:"center"}}><div style={{fontSize:17,fontWeight:600,marginBottom:6}}>What would you like reviewed?</div>
              <div style={{fontSize:13,color:t.tm,maxWidth:340,lineHeight:1.7,fontFamily:FB}}>Ask about any UAE document, or use Quick Actions from the {mob?"menu":"sidebar"}.</div></div>
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr",gap:6,maxWidth:420,width:"100%"}}>
              {SAMPLES.map((s,i)=><button key={i} onClick={()=>{setInput(s.q);inpRef.current?.focus()}} style={{padding:"10px 12px",borderRadius:10,textAlign:"left",cursor:"pointer",border:`1px solid ${t.bd}`,background:t.sf,color:t.tx,fontSize:12,lineHeight:1.5,fontFamily:FB,display:"flex",gap:8,alignItems:"flex-start"}}><span style={{fontSize:13}}>{s.i}</span>{s.q}</button>)}</div>
          </div>):(<div>
            {msgs.map((m,i)=><div key={i}>
              {m.role==="user"?<UserBubble text={m.content} t={t}/>:
                <AiBubble text={m.content} t={t} isTyping={typing&&i===msgs.length-1}/>}
              {m.role==="assistant"&&i===msgs.length-1&&!proc&&!m.content.startsWith("⏳")&&!m.content.startsWith("⚠️")&&
                <InsightTabs risk={risk} entities={entities} health={health} followUps={followUps} followLoading={followL} onLoadFollowUps={loadFollowUps} t={t} onAsk={q=>send(q)}/>}
            </div>)}
            {proc&&<div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 0",marginBottom:12,animation:"fadeUp 0.3s"}}><div style={{display:"flex",gap:4}}>{[0,1,2].map(i=><div key={i} style={{width:5,height:5,borderRadius:"50%",background:t.blue,animation:`dotPulse 1s infinite ${i*.15}s`}}/>)}</div>
              <span style={{fontSize:12,color:t.tm,fontFamily:FB}}>{Object.entries(agents).find(([,s])=>s==="active")?.[0]?`${AGENTS[Object.entries(agents).find(([,s])=>s==="active")[0]].n} working...`:"Starting..."}</span></div>}
            <div ref={chatEnd}/></div>)}
        </div>
        <div style={{padding:mob?"8px 14px 12px":"8px 24px 14px"}}>
          <div style={{display:"flex",gap:5,alignItems:"flex-end",background:t.sf,border:`1.5px solid ${t.bd}`,borderRadius:14,padding:"5px 5px 5px 14px"}}>
            <textarea ref={inpRef} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}} placeholder="Ask about a UAE document..." disabled={proc} rows={1}
              style={{flex:1,background:"none",border:"none",color:t.tx,fontSize:mob?15:14,resize:"none",lineHeight:1.5,padding:"5px 0",fontFamily:FB}}/>
            <button onClick={toggleVoice} style={{width:34,height:34,borderRadius:8,border:"none",flexShrink:0,background:voiceOn?t.red+"20":t.sfh,color:voiceOn?t.red:t.tm,fontSize:13,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>{voiceOn?"⏹":"🎤"}</button>
            <button onClick={()=>send()} disabled={proc||!input.trim()} style={{width:34,height:34,borderRadius:8,border:"none",flexShrink:0,background:input.trim()&&!proc?t.blue:t.sfh,color:input.trim()&&!proc?"#fff":t.td,fontSize:13,cursor:input.trim()&&!proc?"pointer":"default",display:"flex",alignItems:"center",justifyContent:"center"}}>↑</button>
          </div>
          <div style={{textAlign:"center",marginTop:5,fontSize:10,color:t.td,fontFamily:FB,opacity:.3}}>General guidance only — consult a professional for legal decisions</div>
        </div>
      </main>
    </div>
  </div>);
}