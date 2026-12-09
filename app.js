/* =====================================================================
   App patients — Centre Médical Prince de Liège
   Une seule app pour les patients et pour l'équipe : l'écran affiché
   dépend du rôle du compte (patient, secrétariat, prestataire, admin).
   Toute la sécurité est appliquée par la base (règles d'accès Supabase) :
   l'app ne fait qu'afficher ce que la base autorise.
   ===================================================================== */
/* App iPhone : la page garde toujours exactement la largeur de l'écran
   (WKWebView garde parfois un mauvais zoom au démarrage, après le clavier ou au retour dans l'app) */
if(/CMPLApp/.test(navigator.userAgent)){
  const VP="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, viewport-fit=cover";
  const fitScreen=()=>{ const m=document.querySelector('meta[name=viewport]'); if(!m) return;
    m.setAttribute("content",VP+", user-scalable=no"); requestAnimationFrame(()=>m.setAttribute("content",VP));
    if(window.scrollX) window.scrollTo(0,window.scrollY); };
  fitScreen(); addEventListener("load",fitScreen); addEventListener("pageshow",fitScreen);
  addEventListener("orientationchange",()=>setTimeout(fitScreen,300));
  document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(fitScreen,150); });
  document.addEventListener("focusout",()=>setTimeout(fitScreen,300));
}

(() => {
"use strict";
const CFG = window.CMPL_CONFIG;
const sb = window.supabase.createClient(CFG.url, CFG.key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

/* ---------- langues (écrans des patients) ----------
   Les textes sont écrits en français dans le code. Pour un patient qui a choisi une
   autre langue, chaque texte affiché est remplacé par sa traduction (fichier i18n.js),
   automatiquement, au moment où il apparaît à l'écran. Les réponses enregistrées
   restent en français : l'équipe lit toujours tout en français.
   Les messages écrits par les personnes ne sont jamais traduits. */
const LANGS={fr:"Français",nl:"Nederlands",en:"English",ar:"العربية",tr:"Türkçe",es:"Español",it:"Italiano",ro:"Română",pt:"Português",pl:"Polski"};
const LOCALES={fr:"fr-BE",nl:"nl-BE",en:"en-GB",ar:"ar-MA",tr:"tr-TR",es:"es-ES",it:"it-IT",ro:"ro-RO",pt:"pt-PT",pl:"pl-PL"};
const I18N=window.CMPL_I18N||{};
const savedLang=()=>{ try{ const v=localStorage.getItem("cmpl_lang"); return LANGS[v]?v:null; }catch(e){ return null; } };
let L=savedLang()||(()=>{ const n=(navigator.language||"fr").slice(0,2).toLowerCase(); return LANGS[n]&&I18N[n]?n:"fr"; })();
if(!I18N[L]) L="fr";
let LOC=LOCALES[L];
const PATS={};
function tr(s){
  if(L==="fr"||s==null) return s; const D=I18N[L]; if(!D) return s;
  const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(s), core=m[2]; if(!core) return s;
  let r=D.t[core];
  if(r==null&&core.includes(" · ")){ const parts=core.split(" · "), t=parts.map(x=>tr(x)); if(t.some((x,i)=>x!==parts[i])) r=t.join(" · "); }
  if(r==null&&D.p){ const P=PATS[L]||(PATS[L]=D.p.map(([a,b])=>[new RegExp("^"+a+"$","u"),b]));
    for(const [re,b] of P){ const x=re.exec(core); if(x){ r=b.replace(/\$(\d)/g,(_,i)=>{ const g=x[+i]||""; return g&&g!==core?tr(g):g; }); break; } } }
  if(r==null&&core.includes(", ")){ const parts=core.split(", "), t=parts.map(x=>D.t[x]); if(t.every(Boolean)) r=t.join(L==="ar"?"، ":", "); }
  return r==null?s:m[1]+r+m[3];
}
const TR_ATTRS=["placeholder","aria-label","title","alt"];
function trTree(root){
  if(L==="fr"||!root) return;
  const skip=el=>!el||el.closest('[translate="no"],script,style,code');
  const skipT=el=>skip(el)||el.closest("textarea");
  if(root.nodeType===3){ if(!skipT(root.parentElement)){ const v=root.nodeValue,t=tr(v); if(t!==v) root.nodeValue=t; } return; }
  if(root.nodeType!==1||skip(root)) return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
  for(let n=root;n;n=w.nextNode()){
    if(n.nodeType===3){ if(!skipT(n.parentElement)){ const v=n.nodeValue,t=tr(v); if(t!==v) n.nodeValue=t; } }
    else if(!skip(n)) for(const a of TR_ATTRS){ if(n.hasAttribute(a)){ const v=n.getAttribute(a),t=tr(v); if(t!==v) n.setAttribute(a,t); } }
  }
}
/* ----- Dates et heures toujours au format JJ/MM/AAAA et 24 h -----
   Les champs natifs suivent la langue du navigateur ou du téléphone (souvent MM/JJ/AA en anglais US).
   Chaque <input type="date|time"> reste en place (le code lit toujours .value au format ISO), mais il est
   caché derrière un champ texte saisissable + un bouton calendrier qui ouvre le sélecteur natif. */
const DT_VAL=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");
const p2=n=>String(n).padStart(2,"0");
function dtShow(kind,v){ if(!v) return ""; if(kind==="time") return v.slice(0,5); const [y,m,d]=v.split("-"); return d&&m&&y?`${d}/${m}/${y}`:""; }
function dtParse(kind,t){
  t=t.trim(); if(!t) return "";
  if(kind==="time"){ const m=t.match(/^(\d{1,2})[:hH.]?(\d{2})?$/); if(!m) return null; const h=+m[1], mi=+(m[2]||0); return h<24&&mi<60?`${p2(h)}:${p2(mi)}`:null; }
  const m=t.match(/^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{2}|\d{4})$/)||t.match(/^(\d{2})(\d{2})(\d{4})$/); if(!m) return null;
  let d=+m[1], mo=+m[2], y=+m[3]; if(y<100) y+= y>(new Date().getFullYear()%100)+1?1900:2000;
  const dt=new Date(y,mo-1,d); if(dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d) return null;
  return `${y}-${p2(mo)}-${p2(d)}`;
}
function dtEnhance(inp){
  if(inp.dataset.dtx||inp.closest(".dtimeedit")) return; inp.dataset.dtx="1";
  const kind=inp.type, wrap=document.createElement("span"), txt=document.createElement("input"), btn=document.createElement("span");
  wrap.className="dtwrap"; txt.type="text"; txt.className="dttxt"; txt.inputMode="numeric"; txt.autocomplete="off";
  txt.placeholder=kind==="time"?"hh:mm":"jj/mm/aaaa"; txt.maxLength=kind==="time"?5:10;
  if(inp.required) txt.required=true; if(inp.disabled) txt.disabled=true;
  const lab=inp.getAttribute("aria-label"); if(lab) txt.setAttribute("aria-label",lab);
  if(inp.id){ txt.id=inp.id+"-txt"; const L2=inp.closest("label"); if(L2&&L2.htmlFor===inp.id) L2.htmlFor=txt.id; }
  btn.className="dtbtn"; btn.setAttribute("aria-hidden","true"); btn.textContent=kind==="time"?"🕑":"📅";
  inp.parentNode.insertBefore(wrap,inp); wrap.append(txt,btn); btn.appendChild(inp); inp.tabIndex=-1; inp.classList.add("dtnative");
  const sync=()=>{ if(document.activeElement!==txt) txt.value=dtShow(kind,DT_VAL.get.call(inp)); txt.setCustomValidity(""); };
  Object.defineProperty(inp,"value",{configurable:true,get(){return DT_VAL.get.call(this);},set(v){DT_VAL.set.call(this,v); sync();}});
  inp.addEventListener("change",sync); inp.addEventListener("input",sync);
  inp.addEventListener("click",()=>{ try{ inp.showPicker&&inp.showPicker(); }catch(e){} });
  txt.addEventListener("input",()=>{
    if(kind==="date"){ let v=txt.value.replace(/[^\d\/]/g,""); if(/^\d{3}$/.test(v)) v=v.slice(0,2)+"/"+v.slice(2); if(/^\d{2}\/\d{3}$/.test(v)) v=v.slice(0,5)+"/"+v.slice(5); if(v!==txt.value) txt.value=v; }
    else { let v=txt.value.replace(/[^\d:]/g,""); if(/^\d{3}$/.test(v)) v=+v.slice(0,2)>23?v[0]+":"+v.slice(1):v.slice(0,2)+":"+v.slice(2); if(v!==txt.value) txt.value=v; }
    const iso=dtParse(kind,txt.value);
    if(iso!==null&&iso!==DT_VAL.get.call(inp)&&(iso===""||txt.value.length>=(kind==="time"?4:8))){ DT_VAL.set.call(inp,iso); inp.dispatchEvent(new Event("input",{bubbles:true})); inp.dispatchEvent(new Event("change",{bubbles:true})); }
  });
  txt.addEventListener("blur",()=>{ const iso=dtParse(kind,txt.value);
    if(iso===null){ txt.setCustomValidity(kind==="time"?"Heure au format hh:mm":"Date au format jj/mm/aaaa"); txt.reportValidity(); return; }
    if(iso&&((inp.min&&iso<inp.min)||(inp.max&&iso>inp.max))){ txt.setCustomValidity(`Choisissez une date entre ${dtShow(kind,inp.min)||"…"} et ${dtShow(kind,inp.max)||"…"}`); txt.reportValidity(); return; }
    if(iso!==DT_VAL.get.call(inp)){ DT_VAL.set.call(inp,iso); inp.dispatchEvent(new Event("input",{bubbles:true})); inp.dispatchEvent(new Event("change",{bubbles:true})); }
    txt.value=dtShow(kind,iso); txt.setCustomValidity(""); });
  sync();
}
function dtScan(root){ if(root.nodeType!==1) return; if(root.matches?.('input[type="date"],input[type="time"]')) dtEnhance(root); root.querySelectorAll?.('input[type="date"],input[type="time"]').forEach(dtEnhance); }
new MutationObserver(ms=>{ for(const m of ms) m.addedNodes.forEach(dtScan); }).observe(document.documentElement,{subtree:true,childList:true});
let trObs=null;
function applyLang(l){
  L=I18N[l]||l==="fr"?l:"fr"; LOC=LOCALES[L];
  document.documentElement.lang=L; document.documentElement.dir=L==="ar"?"rtl":"ltr";
  if(trObs){ trObs.disconnect(); trObs=null; }
  if(L!=="fr"){
    trObs=new MutationObserver(ms=>{ for(const m of ms){ if(m.type==="childList") m.addedNodes.forEach(trTree); else trTree(m.target); } });
    trObs.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:TR_ATTRS});
    trTree(document.body);
  }
}
const langPickerHTML = () => `<label class="langpick" translate="no"><span aria-hidden="true">🌐</span><select id="langsel" aria-label="Langue / Language">${Object.entries(LANGS).filter(([k])=>k==="fr"||I18N[k]).map(([k,v])=>`<option value="${k}" ${k===L?"selected":""}>${v}</option>`).join("")}</select></label>`;
function bindLangPicker(){ const s=document.getElementById("langsel"); if(!s) return;
  s.onchange=async()=>{ const l=s.value; try{ localStorage.setItem("cmpl_lang",l); }catch(e){}
    applyLang(l); if(S.me&&S.me.role==="patient"&&S.me.lang!==l){ S.me.lang=l; sb.from("profiles").update({lang:l}).eq("id",S.me.id).then(()=>{}); } render(); }; }

/* ---------- utilitaires ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const app = () => $("#app");
function toast(t){ const el=$("#toast"); el.textContent=tr(t); el.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>el.hidden=true,2600); }
function fmt(d){ d=new Date(d); const h=(Date.now()-d)/3600e3;
  if(h<1/60) return "à l'instant"; if(h<1) return `il y a ${Math.round(h*60)} min`; if(h<24) return `il y a ${Math.round(h)} h`;
  return d.toLocaleDateString(LOC,{day:"numeric",month:"short"}); }
function fmtWhen(d){ d=new Date(d); const c=new Date(), hm=d.toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"});
  const day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime(); const diff=Math.round((day(d)-day(c))/864e5);
  if(diff===0) return hm; if(diff===1) return "demain "+hm;
  return d.toLocaleDateString(LOC,{weekday:"short",day:"numeric",month:"short"})+" "+hm; }
const fmtDate = d => d ? new Date(d).toLocaleDateString(LOC) : "—";
function frError(e){
  let m = (e && (e.message || e.error_description || e.msg)) || String(e);
  // Réponse vide du serveur (panne, ou e-mail de confirmation impossible à envoyer)
  if(m==="{}"||m==="[object Object]") return `Le serveur n'a pas pu traiter la demande${e&&e.status?` (erreur ${e.status})`:""}. Réessayez dans quelques minutes ; si cela continue, contactez le centre au 02 781 18 75.`;
  const map = [
    [/CMPL_TROP_INSCRIPTIONS|Database error saving new user/i, "Les inscriptions sont momentanément très nombreuses. Réessayez dans une heure, ou appelez le centre au 02 781 18 75."],
    [/Invalid login credentials/i, "Adresse e-mail ou mot de passe incorrect."],
    [/already registered|already been registered/i, "Un compte existe déjà avec cette adresse."],
    [/Email not confirmed/i, "Confirmez d'abord votre adresse e-mail (lien reçu par e-mail)."],
    [/Password should be at least/i, "Le mot de passe est trop court (8 caractères minimum)."],
    [/sending confirmation|confirmation email|sending recovery|sending magic/i, "L'e-mail n'a pas pu être envoyé. Réessayez dans quelques minutes ou contactez le centre au 02 781 18 75."],
    [/email rate limit/i, "Trop d'e-mails envoyés en peu de temps. Réessayez dans une heure."],
    [/rate limit|too many/i, "Trop de tentatives. Réessayez dans quelques minutes."],
    [/Failed to fetch|NetworkError/i, "Pas de connexion internet. Réessayez."],
    [/JWT|token/i, "Votre session a expiré. Reconnectez-vous."]
  ];
  for (const [re, fr] of map) if (re.test(m)) return fr;
  return m;
}
async function run(fn, okMsg){ try{ const r=await fn(); if(r&&r.error) throw r.error; if(okMsg) toast(okMsg); return r; }
  catch(e){ toast(frError(e)); console.error(e); return null; } }

const IC={
 rdv:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
 question:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
 prescription:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/></svg>',
 resultats:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/></svg>',
 bell:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>',
 user:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
 back:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
 check:'<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
 alert:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="flex:none;color:var(--danger)"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.01"/></svg>',
 news:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11v3a1 1 0 0 0 1 1h2l5 4V6L7 10H5a1 1 0 0 0-1 1z"/><path d="M16 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
 document:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 17v-6M9.5 13.5L12 11l2.5 2.5"/></svg>',
 rapport:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/></svg>',
 centre:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
 scan:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/></svg>',
 search:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
 clip:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg>',
 help:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4"/><path d="M12 17.4h.01"/></svg>',
 mic:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
 send:'<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4l17.5-7.5a1 1 0 0 0 0-1.8L3.4 3.6a.9.9 0 0 0-1.3 1l1.8 6.4 9 1-9 1-1.8 6.4a.9.9 0 0 0 1.3 1z"/></svg>',
 trash:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
 doc:'<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>'
};
const BRAND = `<div class="brand" lang="fr"><img class="logo" src="logo.png?v=1" alt="" width="46" height="46"><div><b>Centre Médical</b><span>Prince de Liège</span></div></div>`;
const AUTHLOGO = `<div class="authlogo" lang="fr"><img src="logo.png?v=1" alt="Logo du Centre Médical Prince de Liège" width="104" height="104"><b>Centre Médical</b><span>Prince de Liège</span></div>`;
const BANNER112 = `<div class="urgent">${IC.alert}<div><strong>Urgence vitale : appelez le 112.</strong><br>Les demandes envoyées ici sont lues pendant les heures d'ouverture, pas en urgence.</div></div>`;

/* ---------- état ---------- */
const S = {
  session:null, me:null, providers:[], hours:{}, news:[], reqs:[], meds:[], notifs:[], profiles:{}, children:{}, tasks:[], pendingKids:[],
  screen:"home", flow:null, answers:{}, drug:null, openReq:null, openNews:null, lastSent:null,
  // équipe
  tab:"secretariat", provFilter:"tous", archive:false, sel:null, cscreen:"dash", drafts:{}, pending:[], team:[], allNews:[], settings:null,
  authMode:"login", recovery:false, loading:true
};

/* ---------- prestataires (depuis la base) ---------- */
const P = {
  list:   () => S.providers,
  specs:  () => [...new Set(S.providers.map(p=>p.specialty))],
  of:     spec => S.providers.filter(p=>p.specialty===spec),
  phys:   () => S.providers.filter(p=>p.is_physician),
  byId:   id => S.providers.find(p=>p.id===id),
  label:  p => p.specialty!=="Médecine générale" ? `${p.display_name} (${p.job.toLowerCase()})` : p.display_name,
  fromLabel: l => S.providers.find(p=>P.label(p)===l || p.display_name===l)
};
const provName = id => P.byId(id)?.display_name || "";
// À qui s'adresse la conversation : prestataire, Administration ou Secrétariat
const reqWho = r => provName(r.provider_id) || (r.queue==="administration"?"Administration":"Secrétariat");

/* ---------- horaires ---------- */
function isOpen(d){ const h=S.hours[d.getDay()]; if(!h) return false; const x=d.getHours()*60+d.getMinutes(); return x>=h[0] && x<h[1]; }
function nextOpen(d){ if(isOpen(d)) return d;
  for(let i=0;i<15;i++){ const day=new Date(d.getFullYear(),d.getMonth(),d.getDate()+i), h=S.hours[day.getDay()];
    if(!h) continue; const t=new Date(day); t.setHours(0,h[0],0,0); if(t>d) return t; } return d; }

/* ---------- formulaires guidés ---------- */
const TYPES={
 rdv:{label:"Rendez-vous",title:"Demander un rendez-vous",desc:"Avec le motif, pour bien préparer la consultation"},
 question:{label:"Question",title:"Poser une question",desc:"À un prestataire du centre"},
 prescription:{label:"Prescription",title:"Renouveler un médicament",desc:"Pour un traitement habituel"},
 resultats:{label:"Résultats",title:"Mes résultats",desc:"Signaler un examen dont vous attendez le résultat"},
 rapport:{label:"Rapport",title:"Demander un rapport médical",desc:"Pour la mutuelle, l'employeur, une assurance…"},
 document:{label:"Document",title:"Envoyer un document",desc:"Résultats, courrier d'un spécialiste, attestation…"},
 centre:{label:"Message du centre",title:"Message du centre",desc:""}
};
const PATIENT_TYPES=["rdv","question","prescription","rapport","resultats","document"];
// Motifs de médecine générale (la durée estimée de chacun n'est visible que par l'équipe : table motif_durations)
const GP="Médecine générale";
const GP_MOTIFS=["Vaccin ou injection","Prise de sang","Certificat (maladie, sport, école…)","Renouvellement de traitement","Maladie aiguë (fièvre, toux, douleur…)","Suivi d'une maladie chronique (diabète, tension…)","Frottis, petit soin ou petite chirurgie","Bilan ou check-up","Stress, moral, sommeil","Plusieurs problèmes à aborder","Autre"];
const isGP = a => a.specialite===GP;
/* ---------- Ma famille : enfants de moins de 16 ans ---------- */
const CHILD_MAX_AGE=16;
const famKids = () => (S.family?.children||[]);
const kids = () => famKids().filter(c=>c.status==="active"&&c.age<CHILD_MAX_AGE);
const kidLabel = c => { const same=kids().filter(x=>x.first_name===c.first_name).length>1; return `Pour ${c.first_name}${same?` (${new Date(c.birth_date).getFullYear()})`:""}`; };
const pourOptions = () => ["Pour moi", ...kids().map(kidLabel)];
const kidFromPour = v => kids().find(c=>kidLabel(c)===v)||null;
const childInfo = id => id ? (famKids().find(c=>c.id===id) || S.children?.[id] || null) : null;
const childFirst = id => childInfo(id)?.first_name || "votre enfant";

/* ---------- congés et absences ---------- */
const addDays = (iso,n) => { const d=new Date(iso+"T12:00"); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
async function loadLeaves(){
  try{ const [a,b]=await Promise.all([sb.from("staff_leaves").select("*").eq("user_id",S.me.id).gte("ends",todayISO()).order("starts"), sb.rpc("team_absences")]);
    S.leaves=a.error?[]:(a.data||[]); S.teamAbs=b.error?[]:(b.data||[]); }catch(e){ S.leaves=[]; S.teamAbs=[]; } }
// absences d'un prestataire (vues par les patients), la plus proche d'abord
function provAbs(pid){ const t=todayISO(); return (S.absences||[]).filter(x=>x.provider_id===pid&&(!x.ends||x.ends>=t)).sort((x,y)=>(x.starts||"").localeCompare(y.starts||"")); }
function absSentence(name,x){ const t=todayISO();
  if(!x.ends) return `${name} est actuellement absent(e).`;
  if(x.starts<=t) return `${name} est absent(e) jusqu'au ${fmtDate(x.ends+"T12:00")} inclus.`;
  return `${name} sera absent(e) du ${fmtDate(x.starts+"T12:00")} au ${fmtDate(x.ends+"T12:00")} inclus.`; }
// absent maintenant ou dans les 14 jours ?
function soonAbs(pid){ const lim=addDays(todayISO(),14); return provAbs(pid).find(x=>x.starts<=lim)||null; }
// Prestataire choisi dans le formulaire (ou seul prestataire de la spécialité)
const chosenProv = a => { let p=a.medecin?P.fromLabel(a.medecin):null; if(!p&&a.specialite&&P.of(a.specialite).length===1) p=P.of(a.specialite)[0]; return p||null; };
const DEJA_VU = {id:"deja_vu",kind:"choice",q:()=>`Avez-vous déjà consulté ${chosenProv(S.answers)?.display_name||"ce prestataire"} ?`,options:["Oui","Non, jamais"],
  when:a=>!!chosenProv(a)};
const VIA_SECR = {kind:"note",q:"Votre demande sera d'abord lue par le secrétariat, qui la transmettra au bon prestataire.",
  when:a=>{ const p=chosenProv(a); return !!p&&(p.direct_contact===false||a.deja_vu==="Non, jamais"); }};
const ABS_NOTE = {kind:"note",q:a=>{ const p=chosenProv(a||S.answers); const x=p&&soonAbs(p.id); return x?absSentence(p.display_name,x):""; },when:a=>{ const p=chosenProv(a); return !!(p&&soonAbs(p.id)); }};
const ABS_NOTE2 = {kind:"note",q:"Pour une demande qui ne peut pas attendre, le secrétariat peut vous aider : 02 781 18 75.",when:a=>{ const p=chosenProv(a); return !!(p&&soonAbs(p.id)); }};
// Délai souhaité : demandé pour toutes les demandes ; l'équipe décide ensuite du délai réel
const URG_OPTS=["Le plus tôt possible","Dans les prochains jours","Pas pressé"];
const URG_STEP = {id:"urgence",kind:"choice",q:"Pour quand souhaitez-vous une réponse ?",options:URG_OPTS};
const URG_NOTE = {kind:"note",q:"Cette app n'est pas faite pour les urgences vitales. Si votre demande ne peut pas attendre aujourd'hui, appelez le centre au 02 781 18 75.",when:a=>a.urgence==="Le plus tôt possible"};
const URG_NOTE2 = {kind:"note",q:"L'équipe décidera du délai en fonction de votre demande.",when:a=>!!a.urgence};
const POUR_STEP = {id:"pour",kind:"choice",q:"C'est pour qui ?",options:()=>pourOptions(),when:()=>kids().length>0};
const KID_NOTE = {kind:"note",q:"Pour un enfant de moins de 16 ans : ajoutez-le d'abord dans Mon compte → Ma famille.",when:()=>!kids().length};
const FLOWS={
 rdv:[
  {id:"pour",kind:"choice",q:()=>`Bonjour ${S.me?.first_name||""}. Le rendez-vous est pour qui ?`,options:()=>pourOptions(),when:()=>kids().length>0},
  {id:"specialite",kind:"choice",q:"Pour quel type de consultation ?",options:()=>P.specs()},
  {id:"medecin",kind:"choice",q:"Avec qui ?",options:a=>[...P.of(a.specialite).map(P.label),"Peu importe, le premier disponible"],when:a=>P.of(a.specialite).length>1},
  {id:"equipe",kind:"choice",q:"Si ce médecin n'a pas de place rapidement, acceptez-vous de voir le premier disponible de l'équipe ? Il a accès à votre dossier.",options:["Oui, le premier disponible de l'équipe","Non, je préfère attendre ce médecin"],when:a=>isGP(a)&&P.of(a.specialite).length>1&&!!a.medecin&&a.medecin!=="Peu importe, le premier disponible"},
  // Médecine générale : motif, détails, lieu (le délai souhaité est demandé à la fin, comme pour toutes les demandes)
  {id:"motif",kind:"choice",q:"Quel est le motif principal ?",options:GP_MOTIFS,when:isGP},
  {id:"details",kind:"text",q:"Décrivez en quelques mots la raison de votre demande de rendez-vous.",placeholder:"Ex. toux depuis 5 jours, un peu de fièvre le soir",minLen:5,max:500,when:isGP},
  // Autres prestataires (spécialiste, dentiste, psychologue…) : première fois ou non, et la raison
  {id:"premiere",kind:"choice",q:"Est-ce la première fois que vous consultez ce prestataire ?",options:["Oui, c'est la première fois","Non, je l'ai déjà consulté"],when:a=>!isGP(a)&&!chosenProv(a)},
  {id:"raison",kind:"text",q:"Pour quelle raison souhaitez-vous ce rendez-vous ?",placeholder:"Ex. contrôle annuel, douleur au genou depuis 2 semaines",minLen:5,max:500,when:a=>!isGP(a)},
  {id:"moment",kind:"multi",q:"Quels moments vous conviennent ? Vous pouvez en choisir plusieurs.",options:["Matin","Midi","Après-midi","Fin de journée","Peu importe"],exclusive:"Peu importe"},
  {id:"lieu",kind:"choice",q:"Vous préférez :",options:["Consultation au centre","Visite à domicile","Téléconsultation"],when:isGP}
 ],
 question:[
  {id:"specialite",kind:"choice",q:"Votre question concerne :",options:()=>P.specs()},
  {id:"medecin",kind:"choice",q:"Pour qui est votre question ?",options:a=>[...P.of(a.specialite).map(P.label),"Je ne sais pas"],when:a=>P.of(a.specialite).length>1},
  {id:"sujet",kind:"choice",q:"Elle concerne :",options:["Un symptôme","Un traitement en cours","Un document administratif","Autre chose"]},
  {id:"depuis",kind:"choice",q:"Depuis quand ?",options:["Aujourd'hui","2 à 3 jours","Une semaine","Plus longtemps"],when:a=>a.sujet==="Un symptôme"},
  {id:"texte",kind:"text",q:"Écrivez votre question.",placeholder:"Votre question en quelques phrases"},
  {kind:"note",q:"Si votre question demande un examen, le prestataire vous proposera plutôt un rendez-vous."}
 ],
 prescription:[
  {id:"medecin",kind:"choice",q:"Quel médecin vous suit pour ce traitement ?",options:()=>P.phys().map(P.label)},
  {id:"medicament",kind:"drug",q:"Quel médicament ? Tapez les premières lettres du nom (ou de la marque), puis choisissez la boîte. Vous pouvez en ajouter plusieurs."},
  {id:"historique",kind:"choice",q:"Ces médicaments vous ont-ils déjà été prescrits au centre ?",options:["Oui, c'est mon traitement habituel","Oui, mais il y a plus d'un an","Non, c'est une nouvelle demande"]},
  {id:"nouveau",kind:"choice",q:"Une première prescription demande en principe une consultation. Que souhaitez-vous faire ?",options:["Demander un rendez-vous","Envoyer quand même la demande"],when:a=>a.historique==="Non, c'est une nouvelle demande",jump:{"Demander un rendez-vous":"rdv"}},
  {id:"remarque",kind:"text",q:"Une remarque pour le médecin ?",placeholder:"Ex. effets secondaires, changement de dose",optional:true},
  {kind:"note",q:"Si le médecin accepte, la prescription est électronique : votre pharmacien la retrouve avec votre carte d'identité."}
 ],
 resultats:[
  {id:"examen",kind:"choice",q:"Quel examen avez-vous fait ?",options:["Prise de sang","Analyse d'urine ou de selles","Radio, échographie ou scanner","Autre"]},
  {id:"quand",kind:"choice",q:"Quand l'avez-vous fait ?",options:["Cette semaine","Il y a 1 à 2 semaines","Il y a plus d'un mois"]},
  {id:"demandeur",kind:"choice",q:"Qui l'a demandé ?",options:()=>[...P.phys().map(P.label),"Un médecin hors du centre (spécialiste, hôpital)"]},
  {id:"medecin",kind:"choice",q:"Quel médecin du centre doit vous contacter pour ce résultat ?",options:()=>[...P.phys().map(P.label),"Je ne sais pas, le secrétariat s'en occupe"],when:a=>/^Un médecin hors du centre/.test(a.demandeur||"")&&P.phys().length>0},
  {id:"contact",kind:"choice",q:"Comment préférez-vous qu'on vous informe ?",options:["Message dans l'application","Appel téléphonique","Rendez-vous pour en parler"]},
  {kind:"note",q:"Vous avez déjà le résultat en main ? Utilisez plutôt « Envoyer un document ». Le centre vous contacte dès qu'ils sont analysés."}
 ]
};
FLOWS.rapport=[
  {id:"medecin",kind:"choice",q:"Quel médecin doit rédiger le rapport ?",options:()=>P.phys().map(P.label)},
  {id:"destinataire",kind:"text",q:"Pour qui est ce rapport ?",placeholder:"Ex. mutuelle, médecin conseil, employeur, assurance, école…"},
  {id:"echeance",kind:"text",q:"Pour quand en avez-vous besoin ?",placeholder:"Ex. avant le 30 octobre"},
  {id:"details",kind:"text",q:"Précisez votre demande si nécessaire.",placeholder:"Ex. rapport sur mon incapacité de travail depuis septembre",optional:true},
  {kind:"note",q:"S'il y a un formulaire à compléter, ajoutez-le ensuite dans la conversation (trombone ou scanner). Le médecin vous répond ici ; il peut vous proposer un rendez-vous si un examen est nécessaire."}
];
FLOWS.document=[
  {id:"doc",kind:"choice",q:"Quel document souhaitez-vous envoyer ?",options:["Résultats d'examen (prise de sang, radio…)","Courrier ou rapport d'un spécialiste ou de l'hôpital","Attestation ou formulaire à compléter","Autre document"]},
  {id:"medecin",kind:"choice",q:"Pour qui ?",options:()=>[...P.list().map(P.label),"Le secrétariat"]},
  {id:"fichiers",kind:"files",q:"Ajoutez votre document : prenez-le en photo, scannez-le (plusieurs pages possibles) ou choisissez un PDF."},
  {id:"note",kind:"text",q:"Un mot pour accompagner le document ?",placeholder:"Ex. résultats de la prise de sang du 10 octobre",optional:true},
  {kind:"note",q:"Le prestataire vous répond ici ou vous propose un rendez-vous."}
];
// Délai souhaité : après la dernière question de chaque demande, avant les remarques finales
Object.keys(FLOWS).forEach(k=>{ const f=FLOWS[k]; let i=f.length; while(i>0&&f[i-1].kind==="note") i--; f.splice(i,0,URG_STEP,URG_NOTE,URG_NOTE2); });
// Après le choix du prestataire : « Avez-vous déjà consulté… ? » (sauf rendez-vous et secrétariat)
["question","prescription","rapport","document"].forEach(k=>{ const i=FLOWS[k].findIndex(s=>s.id==="medecin"); FLOWS[k].splice(i+1,0,DEJA_VU); FLOWS[k].push(VIA_SECR); });
{ const i=FLOWS.rdv.findIndex(s=>s.id==="medecin"); FLOWS.rdv.splice(i+1,0,DEJA_VU); }
["rdv","question","prescription","rapport","document"].forEach(k=>FLOWS[k].push(ABS_NOTE,ABS_NOTE2));
["question","prescription","rapport","resultats","document"].forEach(k=>FLOWS[k].unshift(POUR_STEP));
FLOWS.rdv.push(KID_NOTE); FLOWS.question.push(KID_NOTE);
/* ----- Réponses guidées (réglage du centre) : pas de texte libre côté patient ----- */
const guidedOn = () => !!S.guided;
const guidedReq = r => !!(r&&r.guided&&S.guided);
const G_SYMPT=["Fièvre","Toux, rhume ou mal de gorge","Douleur","Ventre ou digestion","Peau","Fatigue","Moral, stress ou sommeil","Autre symptôme"];
const G_TRAIT=["Un effet secondaire","Une question sur la dose","J'ai oublié ou arrêté le traitement","Un autre médicament en même temps","Autre"];
const G_ADMIN=["Certificat médical","Attestation","Formulaire à compléter","Autre document"];
const gAlt=(flow,id,alt)=>{ const s=FLOWS[flow].find(x=>x.id===id); if(s) s.g=alt; };
// rendez-vous : la raison reste écrite (obligatoire), même en réponses guidées
gAlt("question","texte",[
  {id:"precision",kind:"multi",q:"Quel type de symptôme ? Vous pouvez en choisir plusieurs.",options:G_SYMPT,when:a=>a.sujet==="Un symptôme"},
  {id:"precision",kind:"choice",q:"À propos de votre traitement :",options:G_TRAIT,when:a=>a.sujet==="Un traitement en cours"},
  {id:"precision",kind:"choice",q:"De quel document avez-vous besoin ?",options:G_ADMIN,when:a=>a.sujet==="Un document administratif"},
  {id:"texte",kind:"text",q:"Écrivez votre question en quelques mots.",placeholder:"Ex. puis-je prendre mon traitement le matin plutôt que le soir ?",minLen:5,max:500},
  {id:"attente",kind:"choice",q:"Qu'attendez-vous du centre ?",options:["Une réponse par message","Être rappelé(e) par téléphone","Un rendez-vous","Je ne sais pas, le centre me conseille"]}]);
gAlt("prescription","remarque",{id:"remarque",kind:"choice",q:"Une précision pour le médecin ?",options:["Rien de particulier","Je suis presque à court","J'ai des effets secondaires","Ma dose a été changée"]});
gAlt("rapport","destinataire",{id:"destinataire",kind:"choice",q:"Pour qui est ce rapport ?",options:["Mutuelle ou médecin-conseil","Employeur ou médecine du travail","Assurance","École ou crèche","Autre"]});
gAlt("rapport","echeance",{id:"echeance",kind:"choice",q:"Pour quand en avez-vous besoin ?",options:["Cette semaine","Dans les 2 semaines","Dans le mois","Pas pressé"]});
gAlt("rapport","details",[
  {id:"type_rapport",kind:"choice",q:"De quel type de rapport s'agit-il ?",options:["Incapacité de travail","Reprise du travail","Aptitude (sport, école…)","Formulaire d'assurance","Autre"]},
  {id:"fichiers",kind:"files",optional:true,q:"Un formulaire à compléter ? Ajoutez-le maintenant (photo, scan ou PDF). Sinon, continuez."}]);
gAlt("document","note",null);
{ const n=FLOWS.rapport.find(x=>x.kind==="note"&&/formulaire à compléter/.test(x.q)); if(n) n.g={kind:"note",q:"Le médecin vous répond ici. Il peut vous proposer un rendez-vous si un examen est nécessaire."}; }
const LABELS={doc:"Document",fichiers:"Fichiers",note:"Message",de:"De",pour:"Pour",specialite:"Consultation",medecin:"Prestataire",equipe:"Autre médecin de l'équipe",motif:"Motif",delai:"Pour quand",urgence:"Délai souhaité",details:"Détails",moment:"Disponibilités",lieu:"Lieu",
 sujet:"Sujet",depuis:"Depuis",texte:"Question",medicament:"Médicaments",historique:"Déjà prescrit",nouveau:"Choix",remarque:"Remarque",
 examen:"Examen",quand:"Date",demandeur:"Demandé par",contact:"Contact souhaité",
 premiere:"Première consultation",deja_vu:"Déjà consulté",raison:"Raison",destinataire:"Rapport pour",echeance:"Pour quand",
 precision:"Précision",attente:"Souhait",type_rapport:"Type de rapport"};
const HIDDEN_KEYS=new Set(["provider_id","medicaments"]);
const answersDL = a => Object.entries(a||{}).filter(([k,v])=>!HIDDEN_KEYS.has(k)&&!(k==="fichiers"&&!v)).map(([k,v])=>`<dt>${esc(LABELS[k]||k)}</dt><dd>${esc(v||"—")}</dd>`).join("");
const summaryLine = a => a.motif||a.raison||(a.destinataire?"Pour "+a.destinataire:"")||a.texte||a.precision||a.medicament||a.examen||a.doc||a.sujet||"";
const qText = s => typeof s.q==="function" ? s.q() : s.q;
const optsOf = s => typeof s.options==="function" ? s.options(S.answers) : s.options;

/* ---------- médicaments : liste officielle CBIP (table medicine_packs) ---------- */
const norm=s=>s.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
let drugSeq=0;
async function searchDrugs(q){
  const words=norm(q).replace(/[%_,()*\\]/g," ").split(/\s+/).filter(Boolean);
  if(!words.join("").length||words.join("").length<2) return [];
  const {data,error}=await sb.from("medicine_packs").select("id,brand,label,generic").ilike("search",`%${words.join("%")}%`).order("brand").limit(60);
  if(error){ console.error(error); return null; }
  const w0=words[0];
  const score=r=>(norm(r.brand).startsWith(w0)?0:norm(r.generic).startsWith(w0)?1:2)*10+(/^[^(]*\(/.test(r.label.slice(r.brand.length,r.brand.length+3))?1:0);
  return (data||[]).sort((a,b)=>score(a)-score(b)||a.brand.localeCompare(b.brand)||a.label.length-b.label.length||a.label.localeCompare(b.label)).slice(0,15);
}
function hlite(text,q){const n=norm(text),i=n.indexOf(norm(q.trim()));if(i<0)return esc(text);const L=q.trim().length;return esc(text.slice(0,i))+"<b>"+esc(text.slice(i,i+L))+"</b>"+esc(text.slice(i+L))}

/* ---------- statut d'une demande ---------- */
const lastFrom = r => r.last_from;
const msgsOf = r => (r.messages||[]).slice().sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
const awaitingStaff = r => r.status!=="traite" && r.last_from==="patient";
const newPatientMsg = r => awaitingStaff(r) && msgsOf(r).some(m=>!m.from_patient);
const closedLabel = r => r.purged_at ? "Effacée" : r.type==="centre" ? "Classée" : (r.request_items||[]).some(i=>i.decision==="accorde") ? "Prescription faite" : "Classée";
function stLabel(r){ if(r.status==="traite") return closedLabel(r); if(newPatientMsg(r)) return "Nouveau message"; if(!awaitingStaff(r)) return "En attente du patient"; return r.status==="nouveau"?"Nouveau":"En cours"; }
function stClass(r){ if(r.status==="traite") return "traite"; if(newPatientMsg(r)) return "nouveau"; if(!awaitingStaff(r)) return "wait"; return r.status; }
/* ----- suivi « demande vue / transmise » (le patient est prévenu) ----- */
const updsOf = r => (r.request_updates||[]).slice().sort((a,b)=>a.created_at<b.created_at?-1:1);
const lastPatientAt = r => { const ms=msgsOf(r).filter(m=>m.from_patient); return ms.length?ms[ms.length-1].created_at:r.created_at; };
const seenSinceLast = r => updsOf(r).filter(u=>u.kind==="vu"&&u.created_at>lastPatientAt(r)).pop()||null;
const canMarkSeen = r => r.status!=="traite"&&r.type!=="centre"&&r.last_from!=="staff"&&!seenSinceLast(r);
const GENERIC_LBL=new Set(["le secrétariat","l'administration du centre","l'équipe du centre"]);
function updTextP(u){ return u.kind==="vu"?`✓ Votre demande a été vue par ${u.label}. Elle est en cours de traitement.`:`↪ Votre demande a été transmise à ${u.label}, qui va la traiter.`; }
function updTextC(u){ return u.kind==="vu"?`✓ Patient prévenu : demande vue (${u.label})`:`↪ Patient prévenu du transfert vers ${u.label}`; }
function stLabelP(r){ if(r.status==="traite") return closedLabel(r); if(r.last_from==="staff") return r.type==="centre"?"Message reçu":"Réponse reçue"; if(seenSinceLast(r)) return "Vue · en cours"; return r.status==="encours"?"En cours":"Envoyée"; }
function stClassP(r){ if(r.status==="traite") return "traite"; if(r.last_from==="staff") return "reply"; return "encours"; }
const PRIO_LABEL={haute:"Haute priorité",normale:"Normale",basse:"Pas pressé"};
function dueHTML(r){ if(r.status==="traite") return ""; if(!awaitingStaff(r)) return `<span class="due wait">En attente de la réponse du patient</span>`;
  const late = r.due_at && new Date(r.due_at) < new Date();
  return late ? `<span class="due late">En retard · prévu ${fmtWhen(r.due_at)}</span>` : `<span class="due ${r.priority}">${PRIO_LABEL[r.priority]} · à voir avant ${r.due_at?fmtWhen(r.due_at):"—"}</span>`; }
/* =====================================================================
   CONVERSATIONS (façon messagerie) : bulles, photos, PDF, messages vocaux
   ===================================================================== */
const PURGE_DAYS=7;
const purgeDate = r => r.closed_at ? new Date(new Date(r.closed_at).getTime()+PURGE_DAYS*864e5) : null;
const longDate = d => new Date(d).toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long"});
const hm = d => new Date(d).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"});
const dur = s => `${Math.floor((s||0)/60)}:${String((s||0)%60).padStart(2,"0")}`;
const kb = n => n>=1048576 ? (n/1048576).toFixed(1).replace(".",L==="fr"?",":".")+(L==="fr"?" Mo":" MB") : Math.max(1,Math.round(n/1024))+(L==="fr"?" ko":" KB");
const AUTO_BODY = /^(📷 Photo|📄 .*|🎤 Message vocal)$/u;
function dayLabel(d){ d=new Date(d); const k=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime(), diff=Math.round((k(new Date())-k(d))/864e5);
  return diff===0?"Aujourd'hui":diff===1?"Hier":longDate(d); }
function msgPreview(m){ if(!m) return ""; const a=(m.attachments||[])[0]; return a&&AUTO_BODY.test(m.body)?m.body:(a?(a.kind==="image"?"📷 ":a.kind==="pdf"?"📄 ":"🎤 ")+m.body:m.body); }
function attHTML(a){
  if(a.kind==="image") return `<button type="button" class="att img loading" data-att="${a.id}" data-kind="image" aria-label="Agrandir la photo"><img alt="Photo envoyée"></button>`;
  if(a.kind==="audio") return `<div class="att aud loading" data-att="${a.id}" data-kind="audio" data-dur="${a.duration_s||0}"><audio controls preload="metadata"></audio>${a.duration_s?`<small>${dur(a.duration_s)}</small>`:""}</div>`;
  return `<a class="att pdf loading" data-att="${a.id}" data-kind="pdf" href="#" download="${esc(a.name)}">${IC.doc}<span><b>${esc(a.name)}</b><small>PDF · ${kb(a.size)} · toucher pour ouvrir</small></span></a>`;
}
/* ----- ligne « nouveaux messages » dans une conversation (comme WhatsApp) -----
   À l'ouverture, on fige le moment de la dernière lecture : la ligne reste au même endroit
   tant que la conversation est affichée. Le moment de lecture est retenu sur cet appareil. */
const UNREAD={};
const seenKey = k => "cmpl_seen_"+(S.me?.id||"")+"_"+k;
function seenGet(k){ try{ return localStorage.getItem(seenKey(k)); }catch(e){ return null; } }
function seenSet(k,t){ try{ if(t) localStorage.setItem(seenKey(k),t); }catch(e){} }
function unreadLine(n){ return `<div class="unreadline" role="separator"><span>${n>1?n+" nouveaux messages":"1 nouveau message"}</span></div>`; }
function reqUnreadFrom(r, viewer, mine){
  const k="r"+r.id, ms=msgsOf(r);
  if(!(k in UNREAD)){
    let at=seenGet(k);
    if(!at){   // première ouverture sur cet appareil
      if(viewer==="patient"){ const un=S.notifs.filter(n=>n.request_id===r.id&&!n.read_at&&n.title!=="Demande bien reçue");
        at=un.length?new Date(Math.min(...un.map(n=>+new Date(n.created_at)))-60000).toISOString():"9999"; }
      else if(r.status!=="traite"&&r.last_from==="patient"){ const ls=[...ms].reverse().find(m=>!m.from_patient); at=ls?ls.created_at:"9999"; }
      else at="9999";
    }
    UNREAD[k]=at;
  }
  if(ms.length) seenSet(k,ms[ms.length-1].created_at);
  return UNREAD[k];
}
function chatName(m, r, viewer){
  return viewer==="patient" ? (m.from_patient?"":m.author_label)
    : m.from_patient ? `${patientName(r.patient_id)} · ${r.child_id?"parent":"patient"}`
    : (m.author_id&&(S.team||[]).some(t=>t.id===m.author_id) ? staffName(m.author_id) : (m.author_label||"Le centre")); }
function chatHTML(r, viewer){
  // équipe : seuls MES messages sont à droite ; ceux des collègues et du patient sont à gauche, avec le nom
  const mine = m => viewer==="patient" ? m.from_patient : (!m.from_patient && (m.author_id ? m.author_id===S.me.id : false));
  const dest = reqWho(r);
  let h=`<div class="chat" id="chat">`, day="", who="";
  const sep = d => { const l=dayLabel(d); if(l!==day){ day=l; who=""; h+=`<div class="day"><span>${esc(l)}</span></div>`; } };
  if(viewer==="patient" && !r.purged_at && r.type!=="centre"){
    sep(r.created_at);
    const dl=answersDL(r.answers);
    h+=`<div class="msg me"><div class="bub me reqcard"><b>${TYPES[r.type].title}</b>${dl?`<dl>${dl}</dl>`:""}<span class="t">${hm(r.created_at)}</span></div></div>`;
    if(r.status!=="traite") h+=`<div class="sys"><span>Envoyée à :</span> <b translate="no">${esc(dest)}</b><br><span>${r.priority==="haute"?"Elle sera vue dans les 24 heures (heures d'ouverture).":r.priority==="basse"?"Elle sera vue dès que possible (heures d'ouverture).":"Elle sera vue dans les 72 heures (heures d'ouverture)."}</span> <span>${r.provider_id?"Le délai de réponse est ensuite décidé par le prestataire.":"Le délai de réponse est ensuite décidé par le centre."}</span><br>Urgence vitale : 112.</div>`;
  }
  const ufrom=reqUnreadFrom(r, viewer, mine), allM=msgsOf(r), nNew=allM.filter(m=>!mine(m)&&m.created_at>ufrom).length;
  let uDone=false; const upds=updsOf(r); let ui=0;
  const putUpd=u=>{ sep(u.created_at); who=""; h+=`<div class="sys upd ${u.kind}"><span>${esc(viewer==="patient"?updTextP(u):updTextC(u))}</span> <small class="t">${hm(u.created_at)}</small></div>`; };
  for(const m of allM){
    while(ui<upds.length&&upds[ui].created_at<=m.created_at) putUpd(upds[ui++]);
    sep(m.created_at);
    if(!uDone&&nNew&&!mine(m)&&m.created_at>ufrom&&(viewer==="patient"||m!==allM[0])){ uDone=true; who=""; h+=unreadLine(nNew); }
    const me=mine(m), atts=m.attachments||[];
    const name = chatName(m, r, viewer);
    const showName = !me && name && name!==who; who = me ? "" : name;
    const col = viewer!=="patient" && !me && !m.from_patient;
    const showBody = !(atts.length && AUTO_BODY.test(m.body));
    const q = m.reply_to ? allM.find(x=>x.id===m.reply_to) : null;
    h+=`<div class="msg ${me?"me":"them"}" data-mk="r:${m.id}">${showName?`<small class="who${col?" colwho":""}">${viewer==="patient"&&!m.from_patient&&AV.get(m.author_id)?avatarHTML(AV.get(m.author_id),name,22):""}${esc(name)}</small>`:""}<div class="bubw"><div class="bub ${me?"me":"bot"}${col?" col":""}${atts.length?" hasatt":""}">${m.reply_to?quoteHTML("r",q,q?(mine(q)?"Vous":chatName(q,r,viewer)||"Le centre"):""):""}${atts.map(attHTML).join("")}${showBody?`<div class="txt" dir="auto" translate="${AUTO_BODY.test(m.body)?"yes":"no"}">${esc(m.body)}</div>`:""}<span class="t">${m.edited_at?(viewer==="patient"?`<span class="medit" title="Corrigé ${esc(fmt(m.edited_at))}">modifié · </span>`:`<button type="button" class="medit" data-mhist="patient:${m.id}" title="Voir l'historique des modifications">modifié</button> · `):""}${hm(m.created_at)}</span></div>${RX_OK?`<button type="button" class="mact" data-mact="r:${m.id}" aria-label="Répondre ou réagir" title="Répondre ou réagir">${SI.react}</button>`:""}</div>${reactsHTML("r",m.id,m.message_reactions,r)}</div>`;
  }
  while(ui<upds.length) putUpd(upds[ui++]);
  if(r.purged_at) h+=`<div class="sys">Le contenu de cette conversation a été effacé le ${fmtDate(r.purged_at)} pour protéger les données${viewer==="patient"?" de santé":" du patient"}.</div>`;
  else if(r.status==="traite"&&r.closed_at) h+=`<div class="sys">Conversation classée le ${fmtDate(r.closed_at)}. Elle sera effacée le ${fmtDate(purgeDate(r))}.</div>`;
  return h+`</div>`;
}

/* ----- photos de profil (facultatives) ----- */
const AV=new Map(), PAV=new Map(); let pavLoaded=false;
function b64url(d){ const bin=atob(d), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([u],{type:d.startsWith("iVBOR")?"image/png":"image/jpeg"})); }
async function loadAvatars(ids){
  const need=[...new Set(ids.filter(Boolean))].filter(id=>!AV.has(id)); if(!need.length) return;
  need.forEach(id=>AV.set(id,null));
  const {data,error}=await sb.rpc("get_avatars",{p_ids:need}); if(error){ need.forEach(id=>AV.delete(id)); return; }
  (data||[]).forEach(a=>AV.set(a.user_id,b64url(a.data)));
}
async function loadProviderAvatars(){ if(pavLoaded) return; pavLoaded=true;
  const {data,error}=await sb.rpc("get_provider_avatars"); if(error){ pavLoaded=false; return; }
  (data||[]).forEach(a=>PAV.set(a.provider_id,b64url(a.data))); }
const initials = n => (n||"").split(/\s+/).filter(w=>w&&!/^dr\.?$/i.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join("")||"?";
function avatarHTML(url,name,size=40,fallback){
  return `<span class="av" style="width:${size}px;height:${size}px;font-size:${Math.round(size*.38)}px" aria-hidden="true">${url?`<img src="${url}" alt="">`:(fallback||esc(initials(name)))}</span>`; }
// Photo carrée 256 px, réenregistrée en JPEG (sans données cachées)
async function squarePhoto(file){
  const url=URL.createObjectURL(file);
  try{ const img=await new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=url; });
    const s=Math.min(img.naturalWidth,img.naturalHeight), c=document.createElement("canvas"); c.width=c.height=256;
    c.getContext("2d").drawImage(img,(img.naturalWidth-s)/2,(img.naturalHeight-s)/2,s,s,0,0,256,256);
    return await new Promise(ok=>c.toBlob(ok,"image/jpeg",0.85));
  } finally { URL.revokeObjectURL(url); }
}
function photoCardHTML(hint){
  const url=AV.get(S.me.id), name=`${S.me.first_name||""} ${S.me.last_name||""}`;
  return `<section class="card photocard"><div class="photorow">${avatarHTML(url,name,84)}<div><h3>Photo de profil</h3><p class="hint">${hint}</p>
   <div class="btnrow"><button type="button" class="btn ghost" id="ph-pick">${url?"Changer la photo":"Ajouter une photo"}</button><button type="button" class="btn ghost" id="ph-draw">Choisir un dessin</button>${url?`<button type="button" class="linkbtn" id="ph-del">Retirer</button>`:""}</div></div></div>
   <input type="file" id="ph-file" accept="image/*" hidden></section>`;
}
function bindPhotoCard(){
  const inp=$("#ph-file"); if(!inp) return;
  $("#ph-pick").onclick=()=>inp.click(); $("#ph-draw").onclick=openAvatarPicker;
  inp.onchange=async()=>{ const f=inp.files[0]; inp.value=""; if(!f) return;
    try{ const blob=await squarePhoto(f); const data=await blobToB64(blob);
      if(await run(()=>sb.rpc("set_my_avatar",{p_data:data}),"Photo enregistrée")){ const old=AV.get(S.me.id); if(old) URL.revokeObjectURL(old); AV.set(S.me.id,URL.createObjectURL(blob)); render(); } }
    catch(e){ toast("Cette photo n'a pas pu être lue. Essayez une autre photo."); } };
  const d=$("#ph-del"); if(d) d.onclick=async()=>{ if(await run(()=>sb.rpc("delete_my_avatar"),"Photo retirée")){ AV.set(S.me.id,null); render(); } };
}

/* ----- pièces jointes : chargement à la demande (jamais stockées sur l'appareil) ----- */
const ATT=new Map();
function attLoad(id){
  if(ATT.has(id)) return ATT.get(id);
  const p=(async()=>{ const {data,error}=await sb.rpc("get_attachment",{p_id:id}); if(error) throw error;
    const bin=atob(data.data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    const blob=new Blob([u8],{type:data.mime}); return {url:URL.createObjectURL(blob), blob, mime:data.mime, name:data.name}; })();
  ATT.set(id,p); p.catch(()=>ATT.delete(id)); return p;
}
/* ---------- messages vocaux : lecture fiable ----------
   Les enregistrements faits sur téléphone n'indiquent pas toujours leur durée dans le fichier :
   certains navigateurs s'arrêtent alors trop tôt (« terminé » alors que ce n'est pas fini).
   On mesure la vraie durée, et si la lecture s'arrête avant la fin, elle reprend là où elle s'est arrêtée. */
const audioPlaying = () => [...document.querySelectorAll("audio")].some(a=>!a.paused&&!a.ended);
async function realDuration(blob){ try{ const AC=window.AudioContext||window.webkitAudioContext; if(!AC||!blob) return 0;
  const ac=new AC(); const buf=await ac.decodeAudioData(await blob.arrayBuffer()); const d=buf.duration; ac.close&&ac.close(); return d||0; }catch(e){ return 0; } }
function fixAudio(au, blob, known){
  let want=known||0;
  if(!want&&blob) realDuration(blob).then(d=>{ if(d) want=d; });
  au.addEventListener("loadedmetadata",()=>{ if(!isFinite(au.duration)){ const back=()=>{ au.removeEventListener("timeupdate",back); au.currentTime=0; }; au.addEventListener("timeupdate",back); au.currentTime=1e7; } });
  let tries=0;
  au.addEventListener("play",()=>{ if(au.currentTime<0.5) tries=0; });
  au.addEventListener("ended",()=>{ const t=au.currentTime;
    if(want&&t>0.3&&t<want-0.8&&tries<5){ tries++; au.currentTime=t; au.play().catch(()=>{}); } });
}
function hydrateAtt(){
  $$("[data-att]:not([data-ready])").forEach(async el=>{
    el.dataset.ready="1";
    try{ const a=await attLoad(+el.dataset.att); el.classList.remove("loading");
      if(el.dataset.kind==="image"){ const img=el.querySelector("img"); img.onload=scrollChat; img.src=a.url; el.onclick=()=>openViewer(a.url); }
      else if(el.dataset.kind==="audio"){ const au=el.querySelector("audio"); au.onerror=()=>{ if(!el.querySelector(".attfail")) el.insertAdjacentHTML("beforeend",`<a class="attfail" href="${a.url}" download="message-vocal.${a.mime.includes("webm")?"webm":a.mime.includes("ogg")?"ogg":"m4a"}">Lecture impossible ici : télécharger le message vocal</a>`); }; au.src=a.url; fixAudio(au, a.blob, +el.dataset.dur||0); }
      else if(IS_NATIVE&&SEC()){ el.href="#"; el.removeAttribute("download"); el.onclick=async e=>{ e.preventDefault(); try{ await nativePreview(a.blob, a.name); }catch(err){ console.error(err); toast("Ce document n'a pas pu être ouvert."); } }; }
      else { el.href=a.url; el.target="_blank"; el.rel="noopener"; }
    }catch(e){ console.error(e); el.classList.remove("loading"); el.classList.add("failed"); el.insertAdjacentHTML("beforeend",`<small class="attfail">Pièce jointe indisponible</small>`); }
  });
}
function openViewer(url){
  // plein écran, avec zoom au doigt (pincer / double-toucher) et déplacement : marche aussi dans l'app iPhone
  const v=document.createElement("div"); v.className="viewer"; v.setAttribute("role","dialog"); v.setAttribute("aria-label","Photo");
  v.innerHTML=`<img alt="Photo agrandie" draggable="false"><button class="cbtn" aria-label="Fermer">✕</button><p class="vhint">Pincez ou touchez deux fois pour zoomer</p>`;
  const img=v.querySelector("img"); img.src=url;
  let sc=1, tx=0, ty=0, pts=new Map(), start=null, moved=false, lastTap=0;
  const apply=()=>{ img.style.transform=`translate(${tx}px,${ty}px) scale(${sc})`; v.classList.toggle("zoomed",sc>1.01); };
  const clamp=()=>{ if(sc<=1){sc=1;tx=0;ty=0;return;} sc=Math.min(sc,6);
    const r=img.getBoundingClientRect(), w=r.width/sc, h=r.height/sc, mx=Math.max(0,(w*sc-innerWidth)/2), my=Math.max(0,(h*sc-innerHeight)/2);
    tx=Math.max(-mx,Math.min(mx,tx)); ty=Math.max(-my,Math.min(my,ty)); };
  const zoomAt=(nsc,cx,cy)=>{ const r=v.getBoundingClientRect(), ox=cx-r.width/2, oy=cy-r.height/2;
    tx=ox-(ox-tx)*nsc/sc; ty=oy-(oy-ty)*nsc/sc; sc=nsc; };
  const close=()=>{ v.remove(); removeEventListener("keydown",esc_); }; const esc_=e=>{ if(e.key==="Escape") close(); };
  v.addEventListener("pointerdown",e=>{ if(e.target.closest(".cbtn")) return; v.setPointerCapture?.(e.pointerId); pts.set(e.pointerId,{x:e.clientX,y:e.clientY}); moved=false;
    const a=[...pts.values()];
    start=a.length===2?{d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),sc,tx,ty,cx:(a[0].x+a[1].x)/2,cy:(a[0].y+a[1].y)/2}:{x:e.clientX,y:e.clientY,tx,ty}; });
  v.addEventListener("pointermove",e=>{ if(!pts.has(e.pointerId)) return; pts.set(e.pointerId,{x:e.clientX,y:e.clientY}); const a=[...pts.values()];
    if(a.length===2&&start&&start.d){ const d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y); sc=start.sc; tx=start.tx; ty=start.ty;
      zoomAt(Math.max(1,Math.min(6,start.sc*d/start.d)),start.cx,start.cy); moved=true; apply(); }
    else if(a.length===1&&start&&start.x!=null){ const dx=e.clientX-start.x, dy=e.clientY-start.y; if(Math.abs(dx)+Math.abs(dy)>6) moved=true;
      if(sc>1){ tx=start.tx+dx; ty=start.ty+dy; apply(); } } });
  const up=e=>{ if(!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
    if(pts.size===0){ clamp(); apply();
      if(!moved&&!e.target.closest(".cbtn")){ const now=Date.now();
        if(now-lastTap<320){ lastTap=0; if(sc>1){sc=1;tx=0;ty=0;} else zoomAt(2.5,e.clientX,e.clientY); clamp(); apply(); }
        else { lastTap=now; const onImg=e.target===img; setTimeout(()=>{ if(lastTap===now&&sc<=1&&!onImg) close(); },330); } } }
    else { const a=[...pts.values()]; start={x:a[0].x,y:a[0].y,tx,ty}; } };
  v.addEventListener("pointerup",up); v.addEventListener("pointercancel",up);
  v.addEventListener("wheel",e=>{ e.preventDefault(); zoomAt(Math.max(1,Math.min(6,sc*(e.deltaY<0?1.15:0.87))),e.clientX,e.clientY); clamp(); apply(); },{passive:false});
  v.querySelector("button").onclick=e=>{ e.stopPropagation(); close(); };
  addEventListener("keydown",esc_); document.body.appendChild(v); v.querySelector("button").focus();
}
function scrollToUnread(box){   // une seule fois par ouverture : la ligne « nouveaux messages » en vue
  const u=box&&box.querySelector(".unreadline"); if(!u) return false;
  const k=box.id+":"+(box.id==="tmsgs"?S.tthread:S.me?.role==="patient"?S.openReq:S.sel), t=UNREAD["s:"+k];
  if(t) return Date.now()-t<2500;   // juste après l'ouverture (photos qui se chargent) : on ne saute pas en bas
  UNREAD["s:"+k]=Date.now();
  if(box.scrollHeight>box.clientHeight+4) box.scrollTop=Math.max(0,u.offsetTop-box.offsetTop-40); else u.scrollIntoView({block:"center"});
  return true; }
function scrollChat(){
  const c=$("#chat"); if(!c) return;
  if(scrollToUnread(c)) return;
  if(c.closest(".detail")) c.scrollTop=c.scrollHeight; else scrollTo(0,document.body.scrollHeight);
}

/* ----- barre d'écriture : texte, pièce jointe, message vocal ----- */
function composerHTML(key){
  if(S.shareFile&&!(S.pend&&S.pend.key===key)&&/^[stk]\d/.test(key)){ clearPend(); S.pend={...S.shareFile,key}; S.shareFile=null; }
  const draft=S.drafts[key]||"", pf=S.pend&&S.pend.key===key?S.pend:null, tpl=/^s\d/.test(key);
  return `<div class="chatbar" id="chatbar">${replyBarHTML(key)}
   ${pf?`<div class="attprev">${pf.kind==="image"?`<img src="${pf.url}" alt="">`:IC.doc}<span><b>${esc(pf.name)}</b><small>${kb(pf.blob.size)} · prêt à envoyer</small></span><button type="button" class="btn ghost small attpeek" id="c-peek" aria-label="Voir la pièce jointe avant l'envoi">👁 Voir</button><button type="button" class="cbtn sm" id="c-unatt" aria-label="Retirer la pièce jointe">✕</button></div>`:""}
   <div class="cbrow" id="cbrow">
    <button type="button" class="cbtn" id="c-att" aria-label="Joindre une photo ou un PDF" title="Photo ou PDF">${IC.clip}</button>
    <button type="button" class="cbtn" id="c-scan" aria-label="Scanner un document" title="Scanner un document">${IC.scan}</button>
    <button type="button" class="cbtn emob" id="c-emo" aria-label="Emojis" title="Emojis" aria-haspopup="true">🙂</button>
    ${tpl?`<button type="button" class="cbtn tplb" id="c-tpl" aria-label="Réponses types" title="Réponses types" aria-haspopup="true">${SI.tpl}</button><button type="button" class="cbtn" id="c-fiche" aria-label="Joindre une fiche conseil" title="Fiche conseil (PDF)">📋</button>`:""}
    <input type="file" id="c-file" accept="image/*,application/pdf" hidden>
    <textarea id="c-text" rows="1" maxlength="4000" placeholder="${pf?"Ajouter un message (facultatif)":"Écrire un message"}" aria-label="Message">${esc(draft)}</textarea>
    <button type="button" class="cbtn go" id="c-go"></button>
   </div>
   <div class="recbar" id="recbar" hidden>
    <button type="button" class="cbtn" id="r-cancel" aria-label="Annuler le message vocal">${IC.trash}</button>
    <span class="recdot" aria-hidden="true"></span><span id="r-time" class="rtime">0:00</span><span class="lvl" aria-hidden="true"><i id="r-lvl"></i></span><span class="rech">Parlez, puis touchez ➤ pour envoyer</span>
    <button type="button" class="cbtn go" id="r-send" aria-label="Envoyer le message vocal">${IC.send}</button>
   </div>
  </div>`;
}
const canRecord = () => !!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&window.MediaRecorder);
const EMOJIS=["😊","🙂","😀","😄","😉","😅","😂","🙃","🤔","😮","😢","😴","😷","🤒","🤧","🙏","👍","👌","👏","👋","🤝","💪","❤️","💙","🌞","☀️","🌧️","❄️","🎉","🎂","💐","🍀","✅","❌","⚠️","❗","❓","📅","⏰","📞","📄","📎","💊","🩺","🏥","🚗","👶","👨‍⚕️","👩‍⚕️"];
function bindComposer(key, send, onInput){
  const ta=$("#c-text"), go=$("#c-go"), file=$("#c-file"); if(!ta) return; bindReplyBar();
  const upd=()=>{ const has=!!(ta.value.trim()||(S.pend&&S.pend.key===key)), mic=!has&&canRecord();
    go.innerHTML=mic?IC.mic:IC.send; go.dataset.mode=mic?"mic":"send"; go.disabled=!has&&!mic;
    go.setAttribute("aria-label",mic?"Enregistrer un message vocal":"Envoyer"); go.title=mic?"Message vocal":"Envoyer"; };
  const grow=()=>{ ta.style.height="auto"; ta.style.height=Math.min(ta.scrollHeight,150)+"px"; };
  ta.oninput=()=>{ S.drafts[key]=ta.value; grow(); upd(); if(onInput) onInput(ta.value); };
  grow(); upd();
  const emo=$("#c-emo"); if(emo) emo.onclick=e=>{ e.stopPropagation(); const old=$("#emopop"); if(old){ old.remove(); return; }
    const pop=document.createElement("div"); pop.id="emopop"; pop.className="emopop"; pop.setAttribute("role","dialog"); pop.setAttribute("aria-label","Emojis");
    pop.innerHTML=EMOJIS.map(x=>`<button type="button" data-emo="${x}" aria-label="${x}">${x}</button>`).join("");
    $("#cbrow").appendChild(pop);
    pop.querySelectorAll("[data-emo]").forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); const v=b.dataset.emo, a=ta.selectionStart??ta.value.length, z=ta.selectionEnd??a;
      ta.value=ta.value.slice(0,a)+v+ta.value.slice(z); ta.focus(); ta.setSelectionRange(a+v.length,a+v.length); ta.dispatchEvent(new Event("input")); });
    const off=ev=>{ if(!pop.contains(ev.target)&&ev.target!==emo){ pop.remove(); document.removeEventListener("click",off); } }; setTimeout(()=>document.addEventListener("click",off),0);
    const esc_=ev=>{ if(ev.key==="Escape"){ pop.remove(); document.removeEventListener("keydown",esc_); } }; document.addEventListener("keydown",esc_); };
  $("#c-att").onclick=()=>file.click();
  $("#c-scan").onclick=()=>openScanner(pend=>{ clearPend(); S.pend={...pend,key}; render(); $("#c-text")?.focus({preventScroll:true}); });
  file.onchange=async()=>{ const f=file.files[0]; file.value=""; if(!f) return;
    try{ clearPend(); S.pend=await prepFile(f,key); render(); $("#c-text")?.focus({preventScroll:true}); }catch(e){ toast(e.message); } };
  const un=$("#c-unatt"); if(un) un.onclick=()=>{ clearPend(); render(); };
  const pk=$("#c-peek"); if(pk) pk.onclick=()=>previewPend(S.pend);
  const fi=$("#c-fiche"); if(fi) fi.onclick=()=>pickFiche(async p=>{ clearPend(); S.pend={...p,key}; render(); $("#c-text")?.focus({preventScroll:true}); });
  go.onclick=async()=>{
    if(go.dataset.mode==="mic") return startRec(key, send);
    go.disabled=true; const pend=S.pend&&S.pend.key===key?S.pend:null;
    const ok=await send(ta.value.trim(), pend); if(!ok&&document.body.contains(go)) go.disabled=false;
    else if(ok&&S.replyTo&&S.replyTo.key===key){ S.replyTo=null; $("#replybar")?.remove(); } };
  ta.onkeydown=e=>{ if(e.key==="Enter"&&!e.shiftKey&&matchMedia("(pointer:fine)").matches){ e.preventDefault(); if(go.dataset.mode==="send"&&!go.disabled) go.click(); } };
}
// Aperçu d'une pièce jointe avant l'envoi (photo : visionneuse ; PDF : lecteur du téléphone ou nouvel onglet)
async function previewPend(p){
  if(!p||!p.blob) return;
  if(p.kind==="image") return openViewer(p.url||(p.url=URL.createObjectURL(p.blob)));
  try{
    if(IS_NATIVE&&SEC()) return await nativePreview(p.blob, p.name||"document.pdf");
    const u=p.url||(p.url=URL.createObjectURL(p.blob));
    const w=window.open(u,"_blank"); if(!w){ const a=document.createElement("a"); a.href=u; a.target="_blank"; a.rel="noopener"; document.body.appendChild(a); a.click(); a.remove(); }
  }catch(e){ console.error(e); toast("Ce document n'a pas pu être ouvert."); }
}

/* ----- Partager un document depuis une autre app (menu Partager d'iOS ou d'Android → CMPL) ----- */
async function shareTake(){
  try{
    if(!(IS_NATIVE&&SEC()&&S.me&&S.me.status==="active"&&!S.mfa)) return;
    if(S.me.role==="patient"){ const r=await SEC().takeShared(); if(r&&r.data) toast("Pour envoyer un document au centre, faites une demande « Envoyer un document » et ajoutez-le."); return; }
    const r=await SEC().takeShared(); if(!r||!r.data) return;
    const bin=atob(r.data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    const f=new File([u8], r.name||"document.pdf", {type:r.mime||"application/pdf"});
    const p=await prepFile(f,null); S.shareFile=p; shareSheet();
  }catch(e){ if(e&&e.message&&!/not implemented|UNIMPLEMENTED|not available/i.test(e.message)) toast(e.message); }
}
function shareSheet(){
  const f=S.shareFile; if(!f) return; document.querySelector(".sharedlg")?.remove();
  const v=document.createElement("div"); v.className="modal tmdlg sharedlg"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-label","Envoyer ce document");
  v.innerHTML=`<div class="mbox"><h2>Envoyer ce document à…</h2>
    <div class="attprev" style="margin:0 0 10px">${f.kind==="image"?`<img src="${f.url}" alt="">`:IC.doc}<span><b>${esc(f.name)}</b><small>${kb(f.blob.size)}</small></span><button type="button" class="btn ghost small attpeek" data-shpeek>👁 Voir</button></div>
    <div class="shopts"><button type="button" class="btn" data-shgo="patient">👤 Un patient (nouveau message)</button>
    <button type="button" class="btn ghost" data-shgo="inbox">📥 Une demande en cours</button>
    <button type="button" class="btn ghost" data-shgo="messages">💬 Un collègue ou un groupe</button>
    ${S.casesOk?`<button type="button" class="btn ghost" data-shgo="cases">🩺 Une discussion de cas</button>`:""}</div>
    <p class="hint small" style="margin:8px 0 0">Le document sera joint à la conversation que vous ouvrirez. Rien n'est envoyé avant que vous appuyiez sur Envoyer.</p>
    <div class="btnrow"><button type="button" class="btn ghost" data-shno>Annuler</button></div></div>`;
  document.body.appendChild(v);
  const close=()=>v.remove();
  v.querySelector("[data-shno]").onclick=()=>{ close(); S.shareFile=null; render(); };
  v.querySelector("[data-shpeek]").onclick=()=>previewPend(f);
  v.querySelectorAll("[data-shgo]").forEach(b=>b.onclick=()=>{ const k=b.dataset.shgo; close();
    if(k==="patient"){ const C=S.compose||(S.compose={patient:null,subject:SUBJECTS[0],body:"",files:[],reply:true,q:""}); C.files.push({...S.shareFile,key:"compose"}); S.shareFile=null; S.cscreen="compose"; }
    else S.cscreen=k;
    render(); scrollTo(0,0); });
}
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(shareTake,400); });
function clearPend(){ if(S.pend&&S.pend.url) URL.revokeObjectURL(S.pend.url); S.pend=null; }
async function prepFile(f,key){
  const isPdf=f.type==="application/pdf"||/\.pdf$/i.test(f.name);
  if(isPdf){ if(f.size>5*1048576) throw new Error("Ce PDF est trop lourd (5 Mo maximum).");
    return {key,kind:"pdf",mime:"application/pdf",name:(f.name||"document.pdf").slice(0,80),blob:f}; }
  if(!(f.type||"").startsWith("image/")&&!/\.(jpe?g|png|heic|heif|webp)$/i.test(f.name)) throw new Error("Vous pouvez joindre une photo ou un PDF.");
  let blob; try{ blob=await shrinkImage(f); }catch(e){ throw new Error("Cette photo n'a pas pu être lue. Essayez une autre photo (format JPEG)."); }
  if(blob.size>5*1048576) throw new Error("Cette photo est trop lourde.");
  return {key,kind:"image",mime:"image/jpeg",name:"photo.jpg",blob,url:URL.createObjectURL(blob)};
}
// Photo réduite (1600 px) et réenregistrée : plus légère, et sans les données cachées (position GPS…)
async function shrinkImage(file){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=url; });
    const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)), c=document.createElement("canvas");
    c.width=Math.max(1,Math.round(img.naturalWidth*k)); c.height=Math.max(1,Math.round(img.naturalHeight*k));
    const g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height);
    const blob=await new Promise(ok=>c.toBlob(ok,"image/jpeg",0.82)); if(!blob) throw new Error("conversion"); return blob;
  } finally { URL.revokeObjectURL(url); }
}
/* ----- scanner : pages photographiées → un seul PDF (fait dans le téléphone, rien n'est envoyé avant) ----- */
async function scanPage(file, enhance){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=url; });
    const k=Math.min(1,1754/Math.max(img.naturalWidth,img.naturalHeight)), c=document.createElement("canvas");
    c.width=Math.max(1,Math.round(img.naturalWidth*k)); c.height=Math.max(1,Math.round(img.naturalHeight*k));
    const g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height);
    if(enhance){ // gris + contraste automatique : fond blanc, texte net
      const d=g.getImageData(0,0,c.width,c.height), px=d.data, hist=new Uint32Array(256), n=px.length/4;
      for(let i=0;i<px.length;i+=4){ const y=(px[i]*299+px[i+1]*587+px[i+2]*114)/1000|0; px[i]=y; hist[y]++; }
      let lo=0,hi=255,acc=0; for(let v=0;v<256;v++){ acc+=hist[v]; if(acc>n*0.02){ lo=v; break; } }
      acc=0; for(let v=255;v>=0;v--){ acc+=hist[v]; if(acc>n*0.25){ hi=v; break; } }
      if(hi-lo<40){ lo=Math.max(0,hi-40); }
      for(let i=0;i<px.length;i+=4){ let y=(px[i]-lo)*255/(hi-lo); y=y<0?0:y>255?255:y; y=255*Math.pow(y/255,1.4); px[i]=px[i+1]=px[i+2]=y; }
      g.putImageData(d,0,0);
    }
    const blob=await new Promise(ok=>c.toBlob(ok,"image/jpeg",enhance?0.72:0.8));
    return {blob, w:c.width, h:c.height, thumb:URL.createObjectURL(blob)};
  } finally { URL.revokeObjectURL(url); }
}
async function makePdf(pages){
  const enc=new TextEncoder(), parts=[], offs=[]; let len=0;
  const push=x=>{ const b=typeof x==="string"?enc.encode(x):x; parts.push(b); len+=b.length; };
  const obj=(n,body)=>{ offs[n]=len; push(`${n} 0 obj\n`); body(); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const N=pages.length, kids=pages.map((_,i)=>`${3+i*3} 0 R`).join(" ");
  obj(1,()=>push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2,()=>push(`<< /Type /Pages /Kids [${kids}] /Count ${N} >>`));
  for(let i=0;i<N;i++){
    const pg=pages[i], W=595.28, H=+(W*pg.h/pg.w).toFixed(2), jpg=new Uint8Array(await pg.blob.arrayBuffer()), id=3+i*3;
    obj(id,()=>push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`));
    const cs=`q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
    obj(id+1,()=>push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(id+2,()=>{ push(`<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push("\nendstream"); });
  }
  const total=3+N*3, xref=len;
  let x=`xref\n0 ${total}\n0000000000 65535 f \n`; for(let n=1;n<total;n++) x+=String(offs[n]).padStart(10,"0")+" 00000 n \n";
  push(x+`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts,{type:"application/pdf"});
}
/* ----- Enregistrer une conversation en PDF (créé sur l'appareil, rien n'est envoyé) ----- */
const HELV=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const WIN={"€":128,"‚":130,"„":132,"…":133,"‰":137,"Š":138,"‹":139,"Œ":140,"Ž":142,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"™":153,"š":154,"›":155,"œ":156,"ž":158,"Ÿ":159};
// texte → caractères de l'encodage WinAnsi (les émojis sont retirés)
function winText(t){ let o="";
  for(const ch of String(t||"").replace(/[   ]/g," ").replace(/\r/g,"")){ const c=ch.codePointAt(0);
    if(c===10||(c>=32&&c<127)||(c>=160&&c<256)) o+=ch; else if(WIN[ch]) o+=String.fromCharCode(WIN[ch]); else if(c>=0x1F000||(c>=0x2600&&c<0x2800)||c===0xFE0F) continue; else o+="?"; }
  return o.replace(/ {2,}/g," "); }
function chW(c,bold){ const k=c.charCodeAt(0); let w=k>=32&&k<127?HELV[k-32]:k>=192?HELV[c.normalize("NFD").charCodeAt(0)-32]||556:556; return bold?w*1.06:w; }
const textW=(t,size,bold)=>[...t].reduce((s,c)=>s+chW(c,bold),0)*size/1000;
function wrapText(t,size,width,bold){ const out=[];
  for(const para of winText(t).split("\n")){ let line="";
    for(const word of para.split(" ")){ const cand=line?line+" "+word:word;
      if(textW(cand,size,bold)<=width){ line=cand; continue; }
      if(line) out.push(line);
      let w=word; while(textW(w,size,bold)>width){ let i=w.length; while(i>1&&textW(w.slice(0,i),size,bold)>width) i--; out.push(w.slice(0,i)); w=w.slice(i); }
      line=w; }
    out.push(line); }
  return out; }
const pdfStr = t => "("+t.replace(/[\\()]/g,m=>"\\"+m)+")";
async function imageForPdf(url){
  const img=await new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=url; });
  const k=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight)), c=document.createElement("canvas");
  c.width=Math.round(img.naturalWidth*k); c.height=Math.round(img.naturalHeight*k);
  const g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height);
  const blob=await new Promise(ok=>c.toBlob(ok,"image/jpeg",0.82));
  return {w:c.width,h:c.height,data:new Uint8Array(await blob.arrayBuffer())};
}
async function conversationPdf(r, who, staff=false){
  const W=595.28, H=841.89, M=50, CW=W-2*M, pages=[], imgs=[];
  let ops=[], y=0;
  const RED="0.439 0.149 0.161", GOLD="0.624 0.510 0.282", GREY="0.43 0.37 0.36", INK="0.17 0.11 0.11";
  const newPage=()=>{ ops=[]; pages.push(ops); y=H-M; };
  const need=h=>{ if(y-h<M+24) newPage(); };
  const text=(t,x,size,{bold=false,color=INK}={})=>ops.push(`BT /${bold?"F2":"F1"} ${size} Tf ${color} rg ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(t)} Tj ET`);
  const para=(t,{size=10.5,bold=false,color=INK,indent=0,gap=3}={})=>{ for(const l of wrapText(t,size,CW-indent,bold)){ need(size+gap); y-=size+gap; text(l,M+indent,size,{bold,color}); } };
  const rule=()=>{ need(14); y-=8; ops.push(`0.85 0.80 0.76 RG 0.6 w ${M} ${y.toFixed(2)} m ${W-M} ${y.toFixed(2)} l S`); y-=6; };
  newPage();
  y-=12; text("CENTRE MÉDICAL",M,12,{bold:true,color:RED}); y-=15; text("PRINCE DE LIÈGE",M,12,{bold:true,color:GOLD});
  y-=13; text(winText("21-23 rue du Potaerdenberg, 1070 Anderlecht · 02 781 18 75"),M,8.5,{color:GREY});
  y-=10; rule(); y-=6;
  para(TYPES[r.type]?.title||"Conversation",{size:15,bold:true,gap:6});
  para(`Patient : ${who.name}${who.birth?` · né(e) le ${who.birth}`:""}`,{size:10,color:GREY});
  para(`Avec : ${reqWho(r)} · Commencée le ${fmtDate(r.created_at)}${r.closed_at?` · Clôturée le ${fmtDate(r.closed_at)}`:""}`,{size:10,color:GREY});
  para(`Document enregistré le ${new Date().toLocaleString("fr-BE")}`,{size:10,color:GREY});
  if(staff) para("Document interne à l'équipe — à classer dans le dossier du patient (CareConnect).",{size:9.5,color:GREY});
  const ans=Object.entries(r.answers||{}).filter(([k,v])=>!HIDDEN_KEYS.has(k)&&v);
  if(ans.length&&r.type!=="centre"){ rule(); para(staff?"Demande du patient":"Votre demande",{size:11.5,bold:true,gap:5});
    for(const [k,v] of ans) para(`${LABELS[k]||k} : ${v}`,{indent:8}); }
  if(r.type==="prescription"&&(r.request_items||[]).some(i=>i.decision)){ para("Décision",{size:11.5,bold:true,gap:8});
    for(const i of r.request_items) para(`${i.label} (${qtyText(i.quantity||1).replace(/^ · /,"")}) : ${i.decision==="accorde"?"prescrit":i.decision?"non renouvelé":"en attente"}`,{indent:8}); }
  rule(); para("Messages",{size:11.5,bold:true,gap:5});
  for(const m of msgsOf(r)){
    const atts=m.attachments||[], from=m.from_patient?(staff?(r.child_id?`${patientName(r.patient_id)} (parent)`:patientName(r.patient_id)):"Vous"):(m.author_label||"Le centre");
    need(40); y-=8; para(`${from} · ${new Date(m.created_at).toLocaleDateString("fr-BE")} ${new Date(m.created_at).toLocaleTimeString("fr-BE",{hour:"2-digit",minute:"2-digit"})}`,{size:9.5,bold:true,color:m.from_patient?GOLD:RED});
    if(!(atts.length&&AUTO_BODY.test(m.body))) para(m.body,{indent:8});
    for(const a of atts){
      if(a.kind==="image"){ try{ const src=await attLoad(a.id), im=await imageForPdf(src.url), n=imgs.length;
          let w=Math.min(CW-8,300), h=w*im.h/im.w; if(h>380){ h=380; w=h*im.w/im.h; }
          need(h+8); y-=h+6; ops.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${M+8} ${y.toFixed(2)} cm /Im${n} Do Q`); imgs.push(im); }
        catch(e){ para("[Photo : impossible de l'ajouter]",{indent:8,color:GREY}); } }
      else if(a.kind==="pdf") para(`[Document PDF joint : ${a.name} — ouvrez-le dans l'application pour l'enregistrer séparément]`,{indent:8,color:GREY,size:9.5});
      else para(`[Message vocal${a.duration_s?` (${dur(a.duration_s)})`:""} — à écouter dans l'application]`,{indent:8,color:GREY,size:9.5});
    }
  }
  if(!msgsOf(r).length) para("Aucun message.",{color:GREY});
  // assemblage du fichier
  const N=pages.length, parts=[], offs=[]; let len=0;
  const bytes=s=>{ const u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i)&255; return u; };
  const push=x=>{ const b=typeof x==="string"?bytes(x):x; parts.push(b); len+=b.length; };
  const obj=(n,body)=>{ offs[n]=len; push(`${n} 0 obj\n`); body(); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const P0=5, I0=P0+N*2, total=I0+imgs.length;
  obj(1,()=>push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2,()=>push(`<< /Type /Pages /Kids [${pages.map((_,i)=>`${P0+i*2} 0 R`).join(" ")}] /Count ${N} >>`));
  obj(3,()=>push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  obj(4,()=>push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
  const xo=imgs.map((_,i)=>`/Im${i} ${I0+i} 0 R`).join(" ");
  pages.forEach((o,i)=>{
    y=M-4; const foot=[...o]; ops=foot;
    text(winText(`Document confidentiel (données de santé) · Page ${i+1}/${N}`),M,8,{color:GREY});
    const cs=foot.join("\n");
    obj(P0+i*2,()=>push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xo?` /XObject << ${xo} >>`:""} >> /Contents ${P0+i*2+1} 0 R >>`));
    obj(P0+i*2+1,()=>push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
  });
  imgs.forEach((im,i)=>obj(I0+i,()=>{ push(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`); push(im.data); push("\nendstream"); }));
  const xref=len; let x=`xref\n0 ${total}\n0000000000 65535 f \n`; for(let n=1;n<total;n++) x+=String(offs[n]).padStart(10,"0")+" 00000 n \n";
  push(x+`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts,{type:"application/pdf"});
}
// Sur téléphone : feuille de partage (Enregistrer dans Fichiers, etc.) ; sur ordinateur : téléchargement
async function nativePreview(blob,name){ const data=await blobToB64(blob); await SEC().preview({data,name:name||"document.pdf"}); }
async function saveFile(blob,name){
  if(IS_NATIVE&&SEC()){ try{ await nativePreview(blob,name); return; }catch(e){ console.error(e); } }
  const file=new File([blob],name,{type:blob.type});
  if(matchMedia("(pointer:coarse)").matches&&navigator.canShare&&navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file],title:name}); return; } catch(e){ if(e.name==="AbortError") return; } }
  const url=URL.createObjectURL(blob), a=document.createElement("a"); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function staffConvPdf(r,b){
  if(b.disabled) return; const label=b.innerHTML; b.disabled=true; b.textContent="Préparation du PDF…";
  try{ const c=r.child_id?S.children?.[r.child_id]:null, p=S.profiles[r.patient_id]||{};
    const who=c?{name:`${c.first_name} ${c.last_name}`,birth:fmtDate(c.birth_date)}:{name:patientName(r.patient_id),birth:p.birth_date?fmtDate(p.birth_date):""};
    const blob=await conversationPdf(r,who,true);
    const nm=who.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9]+/g,"-").replace(/^-|-$/g,"");
    await saveFile(blob,`conversation-${nm||"patient"}-${new Date(r.created_at).toISOString().slice(0,10)}.pdf`); }
  catch(e){ console.error(e); toast("Le PDF n'a pas pu être créé. Réessayez."); }
  b.disabled=false; b.innerHTML=label; }
function bindSavePdf(r){
  const b=$("#savepdf"); if(!b) return; let ready=null;
  b.onclick=async()=>{
    if(ready){ await saveFile(ready.blob,ready.name); return; }
    b.disabled=true; b.textContent="Préparation du PDF…";
    try{ const c=childInfo(r.child_id);
      const who=c?{name:`${c.first_name} ${c.last_name}`,birth:fmtDate(c.birth_date)}:{name:`${S.me.first_name||""} ${S.me.last_name||""}`.trim(),birth:S.me.birth_date?fmtDate(S.me.birth_date):""};
      const blob=await conversationPdf(r,who);
      ready={blob,name:`conversation-cmpl-${new Date(r.created_at).toISOString().slice(0,10)}-${r.id}.pdf`};
      b.textContent="Enregistrer le PDF"; b.classList.remove("ghost"); }
    catch(e){ console.error(e); toast("Le PDF n'a pas pu être créé. Réessayez."); b.textContent="Enregistrer la conversation (PDF)"; }
    b.disabled=false;
  };
}
function openScanner(done){
  const pages=[]; let enhance=true;
  const v=document.createElement("div"); v.className="scanner"; v.setAttribute("role","dialog"); v.setAttribute("aria-label","Scanner un document");
  const close=()=>{ pages.forEach(p=>URL.revokeObjectURL(p.thumb)); v.remove(); };
  const paint=()=>{
    v.innerHTML=`<div class="scanbox"><div class="scanhead"><h2>Scanner un document</h2><button type="button" class="cbtn" id="sc-x" aria-label="Fermer">✕</button></div>
     <p class="hint" style="margin:0">Posez le document à plat, bien éclairé, et photographiez chaque page. Elles seront réunies en un seul PDF.</p>
     <div class="scanpages">${pages.map((p,i)=>`<div class="scanpage"><img src="${p.thumb}" alt="Page ${i+1}"><span>${i+1}</span><button type="button" data-sdel="${i}" aria-label="Retirer la page ${i+1}">✕</button></div>`).join("")}
      ${pages.length<10?`<button type="button" class="scanadd" id="sc-add">${IC.scan}<b>${pages.length?"Ajouter une page":"Photographier la 1re page"}</b></button>`:""}</div>
     <input type="file" id="sc-file" accept="image/*" capture="environment" hidden>
     <label class="chk2"><input type="checkbox" id="sc-enh" ${enhance?"checked":""}> Améliorer la lisibilité (noir et blanc)</label>
     <div class="btnrow"><button type="button" class="btn" id="sc-ok" ${pages.length?"":"disabled"}>Créer le PDF${pages.length?` (${pages.length} page${pages.length>1?"s":""})`:""}</button><button type="button" class="btn ghost" id="sc-no">Annuler</button></div></div>`;
    v.querySelector("#sc-x").onclick=close; v.querySelector("#sc-no").onclick=close;
    v.querySelector("#sc-enh").onchange=e=>{ enhance=e.target.checked; };
    const add=v.querySelector("#sc-add"), inp=v.querySelector("#sc-file"); if(add) add.onclick=()=>inp.click();
    inp.onchange=async()=>{ const f=inp.files[0]; inp.value=""; if(!f) return; add&&(add.disabled=true);
      try{ pages.push(await scanPage(f,enhance)); }catch(e){ toast("Cette photo n'a pas pu être lue. Réessayez."); } paint(); };
    v.querySelectorAll("[data-sdel]").forEach(b=>b.onclick=()=>{ const p=pages.splice(+b.dataset.sdel,1)[0]; URL.revokeObjectURL(p.thumb); paint(); });
    v.querySelector("#sc-ok").onclick=async e=>{ e.target.disabled=true; e.target.textContent="Création du PDF…";
      try{ const blob=await makePdf(pages);
        if(blob.size>5*1048576) throw new Error("Le PDF dépasse 5 Mo : retirez une page ou décochez l'amélioration.");
        const name=`scan-${new Date().toISOString().slice(0,10)}.pdf`, n=pages.length; close();
        done({kind:"pdf",mime:"application/pdf",name,blob,pages:n}); }
      catch(err){ toast(err.message||"Le PDF n'a pas pu être créé."); paint(); } };
  };
  paint(); document.body.appendChild(v); v.querySelector("#sc-add")?.focus();
}
const blobToB64 = b => new Promise((ok,ko)=>{ const fr=new FileReader(); fr.onload=()=>ok(String(fr.result).split(",")[1]||""); fr.onerror=ko; fr.readAsDataURL(b); });
async function uploadAtt(reqId, pend, caption){
  toast(pend.kind==="audio"?"Envoi du message vocal…":"Envoi en cours…");
  const data=await blobToB64(pend.blob);
  return run(()=>sb.rpc("send_attachment",{p_request:reqId,p_mime:pend.mime,p_name:pend.name,p_data:data,p_caption:caption||null,p_duration:pend.duration||null}),"Envoyé");
}
// Message vocal : un appui pour commencer, un appui pour envoyer (ou la corbeille pour annuler)
let REC=null;
// Format choisi pour être lisible partout : AAC (mp4) d'abord, sinon Opus (webm/ogg)
function recType(){
  const ok=t=>{ try{ return MediaRecorder.isTypeSupported(t); }catch(e){ return false; } };
  const safari=/^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
  const list=["audio/mp4;codecs=mp4a.40.2", ...(safari?["audio/mp4"]:[]), "audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/webm","audio/mp4"];
  for(const t of list) if(ok(t)) return t; return "";
}
function stopRec(){ if(!REC) return; try{ REC.mr.onstop=null; if(REC.mr.state!=="inactive") REC.mr.stop(); }catch(e){} REC.stream.getTracks().forEach(t=>t.stop()); clearInterval(REC.tick); try{ REC.ac&&REC.ac.close(); }catch(e){} REC=null; S.rec=false; }
async function startRec(key, send){
  let stream; try{ stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}); }
  catch(e){ return toast("Le micro n'est pas autorisé. Autorisez-le dans les réglages du navigateur."); }
  const type=recType(); let mr;
  try{ mr=new MediaRecorder(stream, type?{mimeType:type,audioBitsPerSecond:32000}:{audioBitsPerSecond:32000}); }
  catch(e){ try{ mr=new MediaRecorder(stream); }catch(e2){ stream.getTracks().forEach(t=>t.stop()); return toast("L'enregistrement vocal n'est pas disponible sur cet appareil."); } }
  // Niveau du micro : montre que le son est bien capté, et évite d'envoyer un message muet
  let ac=null, an=null, buf=null, peak=0;
  try{ ac=new (window.AudioContext||window.webkitAudioContext)(); if(ac.state==="suspended") await ac.resume();
    an=ac.createAnalyser(); an.fftSize=512; ac.createMediaStreamSource(stream).connect(an); buf=new Uint8Array(an.fftSize); }catch(e){ ac=null; }
  const chunks=[], t0=Date.now(); mr.ondataavailable=e=>{ if(e.data&&e.data.size) chunks.push(e.data); };
  REC={mr,stream,tick:null,ac}; S.rec=true;
  $("#cbrow").hidden=true; $("#recbar").hidden=false; const at=$("#chatbar .attprev"); if(at) at.hidden=true;
  let ms=0, secs=0;
  const finish=doSend=>{ if(!REC||REC.mr!==mr) return; clearInterval(REC.tick); ms=Date.now()-t0; secs=Math.max(1,Math.round(ms/1000));
    mr.onstop=async()=>{ stream.getTracks().forEach(t=>t.stop()); const measured=!!(ac&&ac.state==="running"); try{ ac&&ac.close(); }catch(e){} REC=null; S.rec=false;
      if(!doSend) return render();
      if(!chunks.length) await new Promise(r=>setTimeout(r,400));   // Safari : le dernier morceau arrive parfois après « stop »
      if(!chunks.length){ toast("L'enregistrement n'a pas fonctionné sur cet appareil. Réessayez, ou écrivez votre message."); return render(); }
      if(ms<800){ toast("Message vocal trop court : touchez le micro une fois, parlez, puis touchez ➤ pour envoyer."); return render(); }
      if(measured&&peak<0.02){ toast("Aucun son n'a été capté. Vérifiez que le micro est autorisé et non coupé, puis réessayez."); return render(); }
      const mime=((mr.mimeType||type||"audio/webm").split(";")[0]).replace("audio/x-m4a","audio/mp4").replace("audio/aac","audio/mp4");
      const ok=await send($("#c-text")?.value.trim()||"", {key,kind:"audio",mime,name:"Message vocal",blob:new Blob(chunks,{type:mime}),duration:secs});
      if(!ok) render(); };
    mr.stop(); };
  REC.tick=setInterval(()=>{ const s=Math.floor((Date.now()-t0)/1000), el=$("#r-time"); if(el) el.textContent=dur(s);
    if(an){ an.getByteTimeDomainData(buf); let m=0; for(const v of buf){ const d=Math.abs(v-128)/128; if(d>m) m=d; } peak=Math.max(peak,m);
      const lv=$("#r-lvl"); if(lv) lv.style.transform=`scaleX(${Math.min(1,0.08+m*2.5)})`; }
    if(s>=180) finish(true); },100);
  $("#r-cancel").onclick=()=>finish(false);
  $("#r-send").onclick=()=>finish(true);
  mr.start(1000);   // un morceau chaque seconde : rien n'est perdu, même sur iPhone
}
const patientName = id => { const p=S.profiles[id]; return p ? `${p.first_name||""} ${p.last_name||""}`.trim() || "Patient" : "Patient"; };
function extraContactsHTML(p){ const L=(p&&p.extra_contacts)||[]; if(!L.length&&!(p&&p.contact_note)) return "";
  return `<div class="xcontacts">${L.map(c=>`<span>${c.type==="personne"?`${esc(c.lien||"Contact")} : <b>${esc(c.nom||"")}</b>`:"Autre n°"} · <b>${esc(c.tel||"")}</b></span>`).join("")}${p.contact_note?`<span class="xnote">ℹ︎ ${esc(p.contact_note)}</span>`:""}</div>`; }
const kidName = id => { const c=S.children?.[id]; return c ? `${c.first_name} ${c.last_name}` : "Enfant"; };
// équipe : parents qui gèrent le compte d'un enfant (migration 101), chargés à la demande
S.guardians={};
async function loadGuardians(ids){
  const need=[...new Set(ids.filter(Boolean))].filter(id=>!S.guardians[id]); if(!need.length) return false;
  need.forEach(id=>S.guardians[id]=[]);
  try{ const {data,error}=await sb.rpc("child_guardians",{p_ids:need}); if(error) throw error;
    for(const g of data||[]) (S.guardians[g.child_id]=S.guardians[g.child_id]||[]).push(`${g.first_name||""} ${g.last_name||""}`.trim()); }
  catch(e){ console.warn("parents des enfants", e); }
  return true; }
const guardianNames = (cid,fallbackId) => { const g=(S.guardians[cid]||[]).filter(Boolean);
  if(!g.length&&fallbackId) g.push(patientName(fallbackId));
  return g.length>1 ? g.slice(0,-1).join(", ")+" et "+g[g.length-1] : (g[0]||"ses parents"); };
const guardianPlural = cid => (S.guardians[cid]||[]).length>1;
const reqName = r => r.child_id ? kidName(r.child_id) : patientName(r.patient_id);

/* ---------- actualités ---------- */
function newsCard(n, full, inline){
  // inline : affichée telle quelle dans une page (écran de connexion…) : l'affiche reste dans un cadre, agrandie au toucher
  if(n.image_path&&!(n.body||"").trim()&&inline)
    return `<article class="news poster ${n.pinned?"pinned":""}"><div class="pimg" data-zoom="${esc(n.image_path)}" role="button" tabindex="0" aria-label="Agrandir l'affiche"><img src="${esc(n.image_path)}" alt="${esc(n.title)}"></div><button type="button" class="linkbtn zoomhint" data-zoom="${esc(n.image_path)}"><span aria-hidden="true">🔍 </span>Agrandir l'affiche</button><div class="nbody"><div class="nmeta"><span class="ncat">${esc(n.category)}</span>${n.pinned?'<span class="ncat pin">Épinglé</span>':""}<span>${fmt(n.published_at)}</span></div><h3 translate="no" dir="auto">${esc(n.title)}</h3></div></article>`;
  if(n.image_path&&!(n.body||"").trim())   // annonce « affiche » : l'image seule, affichée en entier
    return `<article class="news poster ${full?"full":""} ${n.pinned?"pinned":""}"><div class="pimg" ${full?`data-zoom="${esc(n.image_path)}" role="button" tabindex="0" aria-label="Agrandir l'affiche"`:""}><img src="${esc(n.image_path)}" alt="${esc(n.title)}"></div>${full?`<button type="button" class="linkbtn zoomhint" data-zoom="${esc(n.image_path)}"><span aria-hidden="true">🔍 </span>Agrandir l'affiche</button>`:""}<div class="nbody"><div class="nmeta"><span class="ncat">${esc(n.category)}</span>${n.pinned?'<span class="ncat pin">Épinglé</span>':""}<span>${fmt(n.published_at)}</span></div><h3 translate="no" dir="auto">${esc(n.title)}</h3></div></article>`;
  return `<article class="news ${n.pinned?"pinned":""}">${n.image_path?`<img src="${esc(n.image_path)}" alt="" ${full?`data-zoom="${esc(n.image_path)}" style="cursor:zoom-in"`:""}>`:""}<div class="nbody"><div class="nmeta"><span class="ncat">${esc(n.category)}</span>${n.pinned?'<span class="ncat pin">Épinglé</span>':""}<span>${fmt(n.published_at)}</span></div><h3 translate="no" dir="auto">${esc(n.title)}</h3><p translate="no" dir="auto" class="${full?"":"clamp"}">${esc(n.body)}</p></div></article>`;
}

/* =====================================================================
   CHARGEMENT DES DONNÉES
   ===================================================================== */
async function loadPublic(){
  const [pr, oh, nw] = await Promise.all([
    sb.from("providers").select("*").order("sort_order"),
    sb.from("opening_hours").select("dow,opens,closes"),
    sb.from("announcements").select("*").order("published_at",{ascending:false}).limit(30)
  ]);
  S.providers = pr.data || [];
  S.hours = {};
  for (const h of (oh.data||[])) { const m=t=>{const [a,b]=t.split(":");return +a*60+ +b}; S.hours[h.dow%7]=[m(h.opens),m(h.closes)]; }
  const now = new Date();
  S.news = (nw.data||[]).filter(n => !n.expires_at || new Date(n.expires_at) > now);
}
async function loadMe(){
  if(!S.session){ S.me=null; return; }
  const { data } = await sb.from("profiles").select("*").eq("id", S.session.user.id).maybeSingle();
  S.me = data;
}
const REQ_ATT = "attachments(id,kind,mime,name,size,duration_s)";
const REQ_BASE = "*, messages(id,from_patient,author_id,author_label,body,created_at,"+REQ_ATT+"), request_items(id,label,decision,quantity)";
// réponses citées et réactions emoji (migration 055)
const REQ_RX = "*, messages(id,from_patient,author_id,author_label,body,created_at,edited_at,reply_to,"+REQ_ATT+",message_reactions(user_id,emoji)), request_items(id,label,decision,quantity)";
const REQ_UPD = ", request_updates(id,kind,label,created_at)";
let REQ_SELECT = REQ_RX+REQ_UPD, RX_OK = true, ED_OK = true;
// (si une migration n'est pas encore passée, on charge sans la partie manquante)
async function reqQuery(build){ let r=await build(REQ_SELECT);
  if(r.error&&ED_OK&&/edited_at/i.test(JSON.stringify(r.error))){ ED_OK=false; REQ_SELECT=REQ_SELECT.replace(",edited_at,",","); r=await build(REQ_SELECT); }
  if(r.error&&RX_OK&&/reply_to|message_reactions/i.test(JSON.stringify(r.error))){ RX_OK=false; REQ_SELECT=REQ_SELECT.replace(REQ_RX,REQ_BASE); r=await build(REQ_SELECT); }
  if(r.error&&REQ_SELECT.includes(REQ_UPD)&&/request_updates/i.test(JSON.stringify(r.error))){ REQ_SELECT=REQ_SELECT.replace(REQ_UPD,""); r=await build(REQ_SELECT); } return r; }
// Réglage du centre « réponses guidées » (migration 087 ; absent = désactivé)
async function loadGuided(){ try{ const r=await sb.from("app_settings").select("value").eq("key","guided_patient").maybeSingle(); S.guided=!r.error&&r.data?.value===true; S.guidedOk=!r.error; }catch(e){ S.guided=false; S.guidedOk=false; } }
async function loadPatient(){
  const uid=S.session.user.id;
  const [rq, md, nt] = await Promise.all([
    reqQuery(sel=>sb.from("requests").select(sel).order("created_at",{ascending:false}).limit(150)),
    sb.from("patient_meds").select("*").order("last_granted_at",{ascending:false}),
    sb.from("notifications").select("*").eq("user_id", uid).order("created_at",{ascending:false}).limit(50)
  ]);
  S.reqs = rq.data||[]; S.meds = md.data||[]; S.notifs = nt.data||[];
  await loadGuided();
  try{ const ab=await sb.rpc("provider_absences"); S.absences=ab.error?[]:(ab.data||[]); }catch(e){ S.absences=[]; }
  loadPhotos();
  if(S.me.status==="active"){ const f=await sb.rpc("my_family"); S.family=f.error?null:f.data; }
  await Promise.all([loadProviderAvatars(), loadAvatars([uid, ...S.reqs.flatMap(r=>(r.messages||[]).filter(m=>!m.from_patient).map(m=>m.author_id))])]);
}
async function loadStaff(){
  const role=S.me.role;
  const rq = await reqQuery(sel=>sb.from("requests").select(sel).order("created_at",{ascending:false}).limit(500));
  S.reqs = rq.data||[];
  const ids=[...new Set(S.reqs.map(r=>r.patient_id))];
  const tasks=[];
  if(ids.length) tasks.push(sb.from("profiles").select("id,first_name,last_name,birth_date,phone,extra_contacts,contact_note,lang").in("id",ids).then(r=>{ for(const p of r.data||[]) S.profiles[p.id]=p; }));
  if(isAdminP(S.me)) tasks.push(sb.from("profiles").select("id,first_name,last_name,birth_date,phone,created_at").eq("role","patient").eq("status","pending").order("created_at").then(r=>S.pending=r.data||[]));
  tasks.push(sb.from("profiles").select("id,first_name,last_name,role,provider_id,status,created_at,is_admin").neq("role","patient").then(r=>S.team=r.data||[]));
  tasks.push(sb.from("motif_durations").select("motif,minutes").then(r=>{ S.durations=Object.fromEntries((r.data||[]).map(d=>[d.motif,d.minutes])); }));
  tasks.push(sb.from("staff_settings").select("*").eq("user_id",S.me.id).maybeSingle().then(r=>S.settings=r.data));
  if(role==="secretariat"||role==="admin"||role==="gestion") tasks.push(sb.from("announcements").select("*").order("published_at",{ascending:false}).limit(100).then(r=>S.allNews=r.data||[]));
  if(role==="secretariat"||role==="admin"||role==="gestion") tasks.push(sb.rpc("news_audience").then(r=>S.audience=r.data));
  if(isAdminP(S.me)) tasks.push(sb.from("children").select("id,first_name,last_name,birth_date,status,created_by,created_at").eq("status","pending").is("removed_at",null).order("created_at").then(r=>S.pendingKids=r.data||[]));
  tasks.push(loadGuided());
  tasks.push(loadTasks());
  if(isAdminP(S.me)) tasks.push(loadPhotos());
  tasks.push(loadInventory());
  tasks.push(sb.from("patient_records").select("*").order("last_name").then(r=>S.records=r.error?[]:(r.data||[])));
  tasks.push(sb.from("request_notes").select("*").order("created_at").then(r=>S.notes=r.error?[]:(r.data||[])));
  tasks.push(loadLeaves());
  tasks.push(loadTeam()); tasks.push(loadCases().catch(e=>console.error(e)));
  if(S.waitlist!==undefined||S.cscreen==="waitlist") tasks.push(loadWaitlist());
  await Promise.all(tasks);
  // enfants (demandes, tâches) et parents à afficher
  const kidIds=[...new Set([...S.reqs.map(r=>r.child_id),...(S.tasks||[]).map(t=>t.child_id)].filter(Boolean))].filter(id=>!S.children[id]);
  if(kidIds.length){ const {data}=await sb.from("children").select("id,first_name,last_name,birth_date,status,created_by").in("id",kidIds); for(const c of data||[]) S.children[c.id]=c; }
  await loadGuardians(Object.keys(S.children||{}));
  await loadLab(); labPrev=S.lab.answers.map(x=>({...x})); setTimeout(labPopCheck,500);
  const more=[...new Set([...(S.pendingKids||[]).map(c=>c.created_by),...(S.tasks||[]).map(t=>t.patient_id)].filter(Boolean))].filter(id=>!S.profiles[id]);
  if(more.length){ const {data}=await sb.from("profiles").select("id,first_name,last_name,birth_date,phone").in("id",more); for(const p of data||[]) S.profiles[p.id]=p; }
  await Promise.all([loadProviderAvatars(), loadAvatars([S.me.id, ...ids, ...S.team.map(t=>t.id)])]);
  // Le premier onglet utile selon le rôle
  if(role==="provider") S.tab="prestataires";
  if(role==="gestion") S.tab="administration";
}
async function refresh(){
  await loadPublic();
  if(!S.session){ S.me=null; render(); return; }
  await loadMe();
  if(!S.me){ render(); return; }
  // App Android (Play Store) : ouverte à l'équipe depuis la version 20261118f. Avec l'empreinte digitale si le
  // module natif CMPLSecure est présent dans l'app (nouvelle version Play Store), sinon avec le code à 6 chiffres.
  syncLang(); syncTextSize();
  S.mfa=null;
  if(S.me.status==="active"&&S.me.role!=="patient"){
    if(idleTooLong()){ await logout(idleMsg()); return; }
    const {data:aal}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if(!aal||aal.currentLevel!=="aal2"){ lockDone=true; S.mfa={hasFactor:aal&&aal.nextLevel==="aal2"}; render(); return; }
    markActive();
    if(!lockDone){ lockDone=true; setTimeout(lockApp,0); }   // app rouverte avec une session encore valide : Face ID d'abord
  }
  if(S.me.status==="active"){ await Promise.all([S.me.role==="patient"?loadPatient():loadStaff(), loadAnns().catch(e=>console.error(e)), S.me.role!=="patient"?loadOrg().catch(e=>{ console.error(e); S.orgOk=false; S.orgLoaded=true; }):null]); }
  render();
  if(S.me.status==="active") startRealtime();
  if(IS_NATIVE&&S.me.status==="active"&&S.me.role==="patient"&&!S._shareChecked){ S._shareChecked=true; setTimeout(shareTake,800); }
  if(IS_NATIVE&&S.me.status==="active"&&!pushSynced){ pushSynced=true; nativePushInit().then(()=>{ if(nativePush!=="unsupported") render(); }); }
  else if(S.me.status==="active"&&!pushSynced&&pushState()==="granted"){ pushSynced=true; pushSubscribe().catch(()=>{ pushSynced=false; }); }
}

// L'équipe travaille toujours en français ; le patient retrouve sa langue sur tous ses appareils
/* ---------- taille du texte (Normal / Grand / Très grand) ---------- */
const TEXT_SIZES={normal:["Normal",1],grand:["Grand",1.15],tres_grand:["Très grand",1.3]};
function applyTextSize(v){ const z=(TEXT_SIZES[v]||TEXT_SIZES.normal)[1]; document.body.style.zoom=z===1?"":String(z);
  try{ localStorage.setItem("cmpl_ts",TEXT_SIZES[v]?v:"normal"); }catch(e){} }
try{ const t=localStorage.getItem("cmpl_ts"); if(t&&TEXT_SIZES[t]) applyTextSize(t); }catch(e){}
/* ---------- apparence : automatique (comme l'appareil), clair ou sombre — propre à chaque appareil ---------- */
const THEMES={auto:["Automatique","🌗"],light:["Clair","☀️"],dark:["Sombre","🌙"]};
function applyTheme(v){ const t=THEMES[v]?v:"auto"; if(t==="auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme=t;
  try{ localStorage.setItem("cmpl_theme",t); }catch(e){} }
const curTheme = () => { try{ const t=localStorage.getItem("cmpl_theme"); return THEMES[t]?t:"auto"; }catch(e){ return "auto"; } };
applyTheme(curTheme());
const themeHTML = () => `<section class="card tscard"><h3>Apparence</h3><p class="hint">Automatique : comme le réglage de votre appareil. Ce choix ne vaut que pour cet appareil.</p>
  <div class="seg tsseg" role="group" aria-label="Apparence">${Object.entries(THEMES).map(([k,[l,ic]])=>`<button type="button" data-theme-pick="${k}" aria-pressed="${curTheme()===k}"><span aria-hidden="true">${ic}</span> <span>${l}</span></button>`).join("")}</div></section>`;
function bindTheme(){ $$("[data-theme-pick]").forEach(b=>b.onclick=()=>{ applyTheme(b.dataset.themePick); render(); }); }
function syncTextSize(){ if(S.me&&S.me.text_size&&TEXT_SIZES[S.me.text_size]) applyTextSize(S.me.text_size); }
const textSizeHTML = () => `<section class="card tscard"><h3>Taille du texte</h3><p class="hint">Pour lire plus facilement. Le choix suit votre compte sur tous vos appareils.</p>
  <div class="seg tsseg" role="group" aria-label="Taille du texte">${Object.entries(TEXT_SIZES).map(([k,[l]],i)=>`<button type="button" data-ts="${k}" aria-pressed="${(S.me.text_size||"normal")===k}"><span style="font-size:${14+i*3}px">A</span> ${l}</button>`).join("")}</div></section>`;
function bindTextSize(){ $$("[data-ts]").forEach(b=>b.onclick=async()=>{ const v=b.dataset.ts; const old=S.me.text_size||"normal"; if(v===old) return;
  S.me.text_size=v; applyTextSize(v); render();
  const {error}=await sb.from("profiles").update({text_size:v}).eq("id",S.me.id); if(error){ console.error(error); } }); }
function syncLang(){
  if(S.me.role!=="patient"){ if(L!=="fr") applyLang("fr"); return; }
  const saved=savedLang();
  if(!saved&&S.me.lang&&LANGS[S.me.lang]&&S.me.lang!==L){ try{ localStorage.setItem("cmpl_lang",S.me.lang); }catch(e){} applyLang(S.me.lang); }
  else if(S.me.lang!==L&&(saved||!S.me.lang)){ const l=L; S.me.lang=l; sb.from("profiles").update({lang:l}).eq("id",S.me.id).then(()=>{}); }
}
/* ---------- équipe : déconnexion après une période d'inactivité ----------
   Ordinateur (souvent partagé, à l'accueil) : 30 minutes.
   Téléphone ou tablette (personnel, protégé par son propre verrouillage) : 8 heures. */
const ON_PHONE=matchMedia("(pointer:coarse)").matches;
// Ordinateur de confiance (poste du centre) : 2 heures
// App iPhone avec Face ID : pas de déconnexion (Face ID est demandé à chaque retour après 5 minutes)
const bioKeep = () => IS_NATIVE&&faceIdOn();
const idleMs = () => bioKeep()?30*24*3600*1000:(ON_PHONE?8*60:trustGet()?120:30)*60*1000;
const idleMsg = () => `Vous avez été déconnecté après ${bioKeep()?"30 jours":ON_PHONE?"8 heures":trustGet()?"2 heures":"30 minutes"} d'inactivité.`;
function markActive(){ try{ localStorage.setItem("cmpl_last_active", String(Date.now())); }catch(e){} }
function idleTooLong(){ try{ const t=+localStorage.getItem("cmpl_last_active"); return t>0 && Date.now()-t>idleMs(); }catch(e){ return false; } }
let lastAct=Date.now(), lastSaved=0;
["pointerdown","keydown","touchstart","scroll"].forEach(ev=>addEventListener(ev,()=>{ lastAct=Date.now(); if(lastAct-lastSaved>60000){ lastSaved=lastAct; markActive(); } },{passive:true}));
setInterval(()=>{ if(S.me&&S.me.role!=="patient"&&S.session&&Date.now()-lastAct>idleMs()) logout(idleMsg()); },60000);

/* ---------- équipe : double authentification ---------- */
/* ---------- Face ID (app iPhone) : remplace l'application d'authentification ----------
   Le secret de double authentification est rangé dans le trousseau de l'iPhone, protégé par Face ID.
   Après Face ID, l'app calcule elle-même le code à 6 chiffres. */
const SEC = () => IS_NATIVE ? CAP().CMPLSecure : null;
let BIO=null;
async function bioInfo(){ if(BIO) return BIO; const sec=SEC(); if(!sec) return BIO={available:false,type:"none"};
  try{ BIO=await sec.available(); }catch(e){ BIO={available:false,type:"none"}; } return BIO; }
const bioName = () => BIO&&BIO.type==="touchid"?"Touch ID":BIO&&BIO.type==="biometric"?"l'empreinte digitale":IS_ANDROID?"l'empreinte digitale":"Face ID";
const BioName = () => { const n=bioName(); return n.charAt(0).toUpperCase()+n.slice(1); };   // en début de phrase
const bioE = () => /empreinte/.test(bioName())?"e":"";   // « activée » (l'empreinte) / « activé » (Face ID)
const fidKey = () => "cmpl_faceid_"+(S.session?.user?.id||"");
const faceIdOn = () => { try{ return !!localStorage.getItem(fidKey()); }catch(e){ return false; } };
function b32decode(str){ const A="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits="", out=[];
  for(const ch of str.replace(/=+$/,"").replace(/\s/g,"").toUpperCase()){ const v=A.indexOf(ch); if(v<0) continue; bits+=v.toString(2).padStart(5,"0"); }
  for(let i=0;i+8<=bits.length;i+=8) out.push(parseInt(bits.slice(i,i+8),2)); return new Uint8Array(out); }
async function totpCode(secret, t=Date.now()){
  const ctr=Math.floor(t/1000/30), msg=new Uint8Array(8); let c=ctr; for(let i=7;i>=0;i--){ msg[i]=c&255; c=Math.floor(c/256); }
  const key=await crypto.subtle.importKey("raw",b32decode(secret),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
  const h=new Uint8Array(await crypto.subtle.sign("HMAC",key,msg)), o=h[h.length-1]&15;
  const n=((h[o]&127)<<24)|(h[o+1]<<16)|(h[o+2]<<8)|h[o+3]; return String(n%1000000).padStart(6,"0"); }
async function faceIdSetup(){
  const {data:lf}=await sb.auth.mfa.listFactors();
  for(const f of (lf?.all||[])) if(f.status!=="verified") await sb.auth.mfa.unenroll({factorId:f.id}).catch(()=>{});
  const {data,error}=await sb.auth.mfa.enroll({factorType:"totp",issuer:"Centre Médical Prince de Liège",friendlyName:(IS_ANDROID?"Empreinte Android ":bioName()+" iPhone ")+new Date().toISOString().slice(0,19)+" "+Math.random().toString(36).slice(2,6)});
  if(error) throw error;
  const v=await sb.auth.mfa.challengeAndVerify({factorId:data.id,code:await totpCode(data.totp.secret)});
  if(v.error){ await sb.auth.mfa.unenroll({factorId:data.id}).catch(()=>{}); throw v.error; }
  await SEC().save({key:fidKey(),value:JSON.stringify({f:data.id,s:data.totp.secret})});
  try{ localStorage.setItem(fidKey(),data.id); }catch(e){}
  await quickSave(data.id,data.totp.secret);
}
async function faceIdSecret(){ const r=await SEC().load({key:fidKey(),reason:"Connexion au Centre Médical Prince de Liège"}); return JSON.parse(r.value); }
async function faceIdLogin(){ const {f,s:sec}=await faceIdSecret(); const v=await sb.auth.mfa.challengeAndVerify({factorId:f,code:await totpCode(sec)}); if(v.error) throw v.error; await quickSave(f,sec); }
/* ---------- connexion directe par Face ID (app iPhone) ----------
   Après une connexion e-mail + mot de passe + Face ID, l'identifiant, le mot de passe et le secret de double
   authentification sont rangés dans le trousseau de l'iPhone, protégés par Face ID (comme les mots de passe
   enregistrés d'iOS). Ensuite, l'écran de connexion propose « Se connecter avec Face ID » : un seul Face ID suffit. */
const QUICK_KEY="cmpl_quick_login"; let LAST_LOGIN=null, QUICK_BUSY=false;
const quickEmail = () => { try{ return localStorage.getItem("cmpl_quick")||""; }catch(e){ return ""; } };
async function quickSave(f,sec){ if(!LAST_LOGIN||!SEC()) return; const {email,pass}=LAST_LOGIN; LAST_LOGIN=null;
  try{ await SEC().save({key:QUICK_KEY,value:JSON.stringify({e:email,p:pass,f,s:sec})}); localStorage.setItem("cmpl_quick",email); }catch(e){ console.error(e); } }
async function quickForget(){ try{ await SEC()?.remove({key:QUICK_KEY}); }catch(e){} try{ localStorage.removeItem("cmpl_quick"); }catch(e){} }
async function quickLogin(show){
  if(QUICK_BUSY) return; QUICK_BUSY=true; lockDone=true;
  try{
    const r=await SEC().load({key:QUICK_KEY,reason:"Connexion au Centre Médical Prince de Liège"}); const c=JSON.parse(r.value);
    const {error}=await sb.auth.signInWithPassword({email:c.e,password:c.p});
    if(error){ if(/invalid|credentials/i.test(error.message||"")){ await quickForget(); render(); show("Votre mot de passe a changé : connectez-vous une fois avec votre e-mail et votre mot de passe, puis "+bioName()+". La connexion rapide sera mise à jour."); } else show(frError(error)); return; }
    const v=await sb.auth.mfa.challengeAndVerify({factorId:c.f,code:await totpCode(c.s)});
    if(!v.error){ markActive(); lastAct=Date.now(); toast("Connecté"); }
    await refresh();
  }catch(e){ if(!(e&&e.code==="CANCELED")){ console.error(e); show(BioName()+" n'a pas fonctionné. Réessayez ou connectez-vous avec votre e-mail."); } }
  finally{ QUICK_BUSY=false; } }
async function faceIdForget(unenroll){ const f=(()=>{ try{ return localStorage.getItem(fidKey()); }catch(e){ return null; } })();
  if(unenroll&&f) await sb.auth.mfa.unenroll({factorId:f}).catch(()=>{});
  try{ await SEC().remove({key:fidKey()}); }catch(e){} try{ localStorage.removeItem(fidKey()); }catch(e){} await quickForget(); }
/* ---------- diagnostic temporaire de mise en page (app iPhone) ----------
   Si la page devient plus large que l'écran ou zoomée, un bouton rouge « Diag » apparaît ;
   une capture de son contenu permet de trouver l'élément en cause. */
function layoutDiag(){
  const W=document.documentElement.clientWidth, vv=window.visualViewport, out=[];
  document.querySelectorAll("#app *").forEach(e=>{ const r=e.getBoundingClientRect(); if(r.width&&(r.right>W+1||r.left<-1)) out.push(`${e.tagName.toLowerCase()}${e.id?"#"+e.id:""}${e.className&&typeof e.className==="string"?"."+e.className.split(" ").slice(0,2).join("."):""}  L${Math.round(r.left)} R${Math.round(r.right)} W${Math.round(r.width)}`); });
  return {bad:out.length>0||document.documentElement.scrollWidth>W+1||(vv&&Math.abs(vv.scale-1)>0.02)||window.scrollX>0,
    text:`Version ${APP_VERSION}\nécran ${screen.width}×${screen.height} · dpr ${devicePixelRatio}\ninnerWidth ${innerWidth} · clientWidth ${W} · scrollWidth ${document.documentElement.scrollWidth} · scrollX ${Math.round(scrollX)}\nvisualViewport ${vv?`${Math.round(vv.width)} · zoom ${vv.scale.toFixed(2)} · décalage ${Math.round(vv.offsetLeft)}`:"—"}\nviewport: ${document.querySelector("meta[name=viewport]")?.content}\nécran affiché: ${S.cscreen||S.screen} · zoom texte ${document.body.style.zoom||"1"}\n\nÉléments qui dépassent (${out.length}) :\n${out.slice(0,20).join("\n")||"aucun"}`};
}
setTimeout(()=>{ if(IS_NATIVE) setInterval(()=>{ if(!S.me) return; const d=layoutDiag(); let b=$("#diagbtn");
  if(d.bad&&!b){ document.body.insertAdjacentHTML("beforeend",`<button id="diagbtn" type="button">Diag</button>`); b=$("#diagbtn");
    b.onclick=()=>{ const t=layoutDiag().text; document.body.insertAdjacentHTML("beforeend",`<div id="diagbox" role="dialog"><button type="button" class="btn" id="diagx">Fermer</button>\n${esc(t)}</div>`); $("#diagx").onclick=()=>$("#diagbox").remove(); }; }
  else if(!d.bad&&b&&!$("#diagbox")) b.remove(); },2000); },0);

/* ---------- app iPhone de l'équipe : verrouillage par Face ID ----------
   À l'ouverture de l'app et au retour après 5 minutes en arrière-plan, l'écran est masqué
   jusqu'à Face ID (seulement si Face ID est activé pour la connexion). */
const LOCK_MS=5*60*1000; let lockDone=false, hiddenAt=0;
const canLock = () => IS_NATIVE&&!!SEC()&&!!S.me&&S.me.role!=="patient"&&S.me.status==="active"&&faceIdOn();
async function lockApp(){
  if(!canLock()||$("#lock")) return;
  document.body.insertAdjacentHTML("beforeend",`<div id="lock" class="lock" role="dialog" aria-modal="true" aria-labelledby="lock-t"><div class="lockbox">
    <img src="logo.png" alt="" width="64" height="64"><h2 id="lock-t">App verrouillée</h2><p>Déverrouillez avec ${bioName()} pour voir les données des patients.</p>
    <button class="btn full" id="lock-go">Déverrouiller avec ${bioName()}</button><button class="btn ghost full" id="lock-out">Se déconnecter</button></div></div>`);
  app().inert=true;
  const unlock=()=>{ const l=$("#lock"); if(l) l.remove(); app().inert=false; markActive(); };
  const go=async()=>{ const b=$("#lock-go"); if(!b||b.disabled) return; b.disabled=true;
    try{ await faceIdSecret(); unlock(); }catch(e){ if(b) b.disabled=false; } };
  $("#lock-go").onclick=go;
  $("#lock-out").onclick=()=>{ unlock(); logout("Vous êtes déconnecté."); };
  go();
}
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){ hiddenAt=Date.now(); return; }
  if(hiddenAt&&Date.now()-hiddenAt>LOCK_MS) lockApp();
  hiddenAt=0;
});
function faceIdCardHTML(){
  if(!IS_NATIVE||!SEC()) return "";
  if(!BIO){ bioInfo().then(()=>{ if(S.cscreen==="settings") render(); }); return ""; }
  if(!BIO.available) return "";
  const n=bioName();
  return `<section class="card"><h3>${IS_ANDROID?"Empreinte digitale":n}</h3>${faceIdOn()?`<p class="hint">${BioName()} est activé${bioE()} sur ce téléphone : il remplace l'application d'authentification pour vous connecter.</p>
    <div class="btnrow"><button class="btn ghost" id="fid-code">Afficher un code pour l'ordinateur</button><button class="linkbtn" id="fid-off">Désactiver ${n}</button></div><div id="fid-out"></div>`
   :`<p class="hint">Connectez-vous avec ${n} au lieu de taper le code de l'application d'authentification. Ce téléphone pourra aussi vous afficher le code pour vous connecter sur un ordinateur.</p>
    <div class="btnrow"><button class="btn" id="fid-on">Activer ${n} sur ce téléphone</button></div>`}</section>`;
}
function bindFaceIdCard(){
  const on=$("#fid-on"), off=$("#fid-off"), cd=$("#fid-code");
  if(on) on.onclick=async()=>{ on.disabled=true; try{ await faceIdSetup(); toast(BioName()+" activé"+bioE()); }catch(e){ console.error(e); toast("Activation impossible : "+frError(e)); } render(); };
  if(off) off.onclick=async()=>{ off.disabled=true; await faceIdForget(true); toast(BioName()+" désactivé"+bioE()); render(); };
  if(cd) cd.onclick=async()=>{ try{ const {s:sec}=await faceIdSecret(); const show=async()=>{ const el=$("#fid-out"); if(!el) return clearInterval(tm);
      const left=30-Math.floor(Date.now()/1000)%30; el.innerHTML=`<p class="fidcode" translate="no">${(await totpCode(sec)).replace(/(\d{3})/,"$1 ")}</p><p class="hint">Valable encore ${left} s. Tapez-le sur l'ordinateur.</p>`; };
      await show(); const tm=setInterval(show,1000); setTimeout(()=>{ clearInterval(tm); const el=$("#fid-out"); if(el) el.innerHTML=""; },90000);
    }catch(e){ if(e&&e.code!=="CANCELED") toast(BioName()+" : lecture impossible. Désactivez puis réactivez "+bioName()+"."); } };
}

/* ---------- ordinateur de confiance (poste du centre) ----------
   Sur un ordinateur du centre coché « de confiance », un appareil de double authentification
   propre à cet ordinateur est créé : pendant 90 jours, e-mail + mot de passe suffisent.
   Chaque ordinateur de confiance est listé dans Mon profil et peut être retiré à tout moment
   (il est aussi effacé automatiquement par la base après 90 jours). */
const TRUST_DAYS=90, TRUST_NAME="Ordinateur de confiance";
const trustKey = () => "cmpl_trust_"+(S.session?.user?.id||"");
function trustRaw(){ try{ return JSON.parse(localStorage.getItem(trustKey())||"null"); }catch(e){ return null; } }
function trustGet(){ if(IS_NATIVE) return null; const t=trustRaw(); return t&&t.f&&t.s&&t.exp>Date.now()?t:null; }
function trustDrop(){ try{ localStorage.removeItem(trustKey()); }catch(e){} }
const isTrustFactor = f => (f.friendly_name||"").startsWith(TRUST_NAME);
async function trustSetup(){
  const d=new Date(), nm=`${TRUST_NAME} ${d.toLocaleDateString("fr-BE")} ${Math.random().toString(36).slice(2,6)}`;
  const {data,error}=await sb.auth.mfa.enroll({factorType:"totp",issuer:"Centre Médical Prince de Liège",friendlyName:nm});
  if(error) throw error;
  const v=await sb.auth.mfa.challengeAndVerify({factorId:data.id,code:await totpCode(data.totp.secret)});
  if(v.error){ await sb.auth.mfa.unenroll({factorId:data.id}).catch(()=>{}); throw v.error; }
  try{ localStorage.setItem(trustKey(),JSON.stringify({f:data.id,s:data.totp.secret,exp:Date.now()+TRUST_DAYS*864e5,name:nm})); }catch(e){}
}
// après une double authentification réussie : ancien appareil expiré à retirer, nouvelle confiance à créer
async function afterMfa(wantTrust){
  const old=trustRaw();
  if(old&&old.f&&!(old.exp>Date.now())){ await sb.auth.mfa.unenroll({factorId:old.f}).catch(()=>{}); trustDrop(); }
  if(wantTrust&&!trustGet()){ try{ await trustSetup(); toast("Cet ordinateur est maintenant de confiance pour 90 jours"); }
    catch(e){ console.error(e); toast("Ordinateur de confiance : activation impossible ("+frError(e)+")"); } }
}
async function trustedFactors(){ const {data}=await sb.auth.mfa.listFactors(); return (data?.totp||[]).filter(f=>f.status==="verified"&&isTrustFactor(f)); }
function trustCardHTML(){
  if(IS_NATIVE) return "";
  const L2=S.trustList; if(!L2&&!S.trustLoading){ S.trustLoading=true; trustedFactors().then(l=>{ S.trustList=l; }).catch(()=>{ S.trustList=[]; }).finally(()=>{ S.trustLoading=false; if(S.cscreen==="settings") render(); }); }
  const mine=trustGet(), list=L2||[];
  return `<section class="card"><h3>Ordinateurs de confiance</h3>
   <p class="hint">Sur un ordinateur de confiance (poste du centre), l'e-mail et le mot de passe suffisent pendant 90 jours, sans code de sécurité. Déconnexion après 2 heures d'inactivité. Retirez un ordinateur dès qu'il quitte le centre ou en cas de doute.</p>
   ${!L2?`<p class="hint">Chargement…</p>`:list.length?`<div class="list">${list.map(f=>`<div class="medrow"><div class="ic">${SI.out||IC.user}</div><div><b>${esc(f.friendly_name.replace(/ [a-z0-9]{4}$/,""))}</b><small>${mine&&mine.f===f.id?"Cet ordinateur · ":""}ajouté le ${fmt(f.created_at)} · ${(()=>{ const left=Math.ceil((new Date(f.created_at).getTime()+TRUST_DAYS*864e5-Date.now())/864e5); return left>0?`encore ${left} jour${left>1?"s":""}`:"expiré"; })()}</small></div><div class="acts"><button class="linkbtn" style="font-size:12px;color:var(--danger)" data-trdel="${f.id}">Retirer</button></div></div>`).join("")}</div>`
   :`<p class="hint">Aucun ordinateur de confiance.${ON_PHONE?"":" Pour en ajouter un, cochez « Faire confiance à cet ordinateur » au moment du code de sécurité."}</p>`}
   ${!mine&&!ON_PHONE&&L2?`<div class="btnrow"><button class="btn ghost" id="tr-add">Faire confiance à cet ordinateur</button></div>`:""}</section>`;
}
function bindTrustCard(){
  $$("[data-trdel]").forEach(b=>b.onclick=async()=>{ if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent="Confirmer ?"; return; }
    b.disabled=true; const {error}=await sb.auth.mfa.unenroll({factorId:b.dataset.trdel});
    if(error){ b.disabled=false; toast("Retrait impossible : "+frError(error)); return; }
    const m=trustRaw(); if(m&&m.f===b.dataset.trdel) trustDrop();
    S.trustList=null; toast("Ordinateur retiré"); render(); });
  const add=$("#tr-add"); if(add) add.onclick=async()=>{ add.disabled=true; await afterMfa(true); S.trustList=null; render(); };
}

function renderMfa(a){
  const enroll=!S.mfa.hasFactor;
  // déjà affiché : ne pas recréer (sinon le code QR déjà scanné serait remplacé par un nouveau)
  if(a.dataset.view===(enroll?"mfa-enroll":"mfa-code")&&$("#mfa-go")) return;
  a.dataset.view=enroll?"mfa-enroll":"mfa-code";
  a.className="wrap";
  a.innerHTML=`<div class="top">${BRAND}<button class="iconbtn" id="logout" aria-label="Se déconnecter">${IC.user}</button></div>
  <div class="auth"><h1>${enroll?"Activer la double authentification":"Code de sécurité"}</h1>
  <p class="sub" style="margin:0">${enroll?"Les comptes de l'équipe donnent accès à des données de santé. Une étape de sécurité supplémentaire est obligatoire, une seule fois par appareil et par connexion.":"Ouvrez votre application d'authentification et entrez le code à 6 chiffres affiché pour « Centre Médical Prince de Liège »."}</p>
  <div class="form">
   <div id="fid-zone"></div>
   ${enroll?`<ol class="legal" style="margin:0;padding-left:18px"><li>Installez sur votre téléphone une application d'authentification : <b>Google Authenticator</b> ou <b>Microsoft Authenticator</b> (gratuites).</li><li>Dans l'application, choisissez « Ajouter un compte », puis « Scanner un code QR ».</li><li>Scannez le code ci-dessous, puis entrez le code à 6 chiffres affiché.</li></ol>
   <div id="qr" style="display:grid;place-items:center;min-height:200px"><span class="hint">Préparation du code…</span></div>`:""}
   <label class="fld" for="mfa-code">Code à 6 chiffres<input id="mfa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"></label>
   ${IS_NATIVE?"":`<label class="chk2" style="align-items:flex-start"><input type="checkbox" id="mfa-trust"> <span>Faire confiance à cet ordinateur (poste du centre)<small class="hint" style="display:block;margin-top:2px">Pendant 90 jours, l'e-mail et le mot de passe suffiront ici. Déconnexion après 2 heures d'inactivité. Jamais sur un ordinateur personnel ou public.</small></span></label>`}
   <div id="mfa-msg"></div>
   <button class="btn full" id="mfa-go">${enroll?"Activer":"Valider"}</button>
  </div>
  <p class="hint">Téléphone perdu ou changé ? L'administrateur peut réinitialiser votre double authentification.</p></div>`;
  $("#logout").onclick=()=>logout();
  const msg=t=>$("#mfa-msg").innerHTML=`<div class="err">${esc(t)}</div>`;
  let factorId=null, factorIds=[];
  // App iPhone : Face ID à la place de l'application d'authentification
  if(IS_NATIVE&&SEC()) bioInfo().then(b=>{ const z=$("#fid-zone"); if(!z||!b.available) return; const n=bioName();
    if(!enroll&&faceIdOn()){
      z.innerHTML=`<button class="btn full" id="fid-go">Se connecter avec ${n}</button><p class="hint" style="text-align:center;margin:6px 0 0">ou entrez le code de votre application d'authentification</p>`;
      const go=async()=>{ const bt=$("#fid-go"); if(bt) bt.disabled=true;
        try{ await faceIdLogin(); markActive(); lastAct=Date.now(); toast("Connecté"); await refresh(); }
        catch(e){ if(bt) bt.disabled=false; if(e&&e.code==="CANCELED") return;
          if(e&&e.code!=="ERROR"){ await faceIdForget(false); z.innerHTML=""; msg(BioName()+" n'est plus configuré"+bioE()+" sur ce téléphone : entrez le code de votre application, puis réactivez "+n+" dans Mon profil."); }
          else msg(BioName()+" n'a pas fonctionné. Réessayez ou entrez le code."); } };
      $("#fid-go").onclick=go; if(!QUICK_BUSY) go();
    } else if(enroll){
      z.innerHTML=`<button class="btn full" id="fid-new">Activer avec ${n} (recommandé)</button><p class="hint" style="text-align:center;margin:6px 0 0">Rien à installer : ${n} remplace l'application d'authentification sur ce téléphone. Ou utilisez le code QR ci-dessous.</p>`;
      $("#fid-new").onclick=async e=>{ e.target.disabled=true;
        try{ await faceIdSetup(); markActive(); lastAct=Date.now(); toast(BioName()+" activé"+bioE()); await refresh(); }
        catch(err){ e.target.disabled=false; console.error(err); msg("Activation impossible : "+frError(err)); } };
    } });
  (async()=>{
    const {data:lf}=await sb.auth.mfa.listFactors();
    if(enroll){
      for(const f of (lf?.all||[])) if(f.status!=="verified") await sb.auth.mfa.unenroll({factorId:f.id});
      const {data,error}=await sb.auth.mfa.enroll({factorType:"totp",issuer:"Centre Médical Prince de Liège",friendlyName:"CMPL "+new Date().toISOString().slice(0,19)+" "+Math.random().toString(36).slice(2,6)});
      if(error){ console.error("MFA enroll",error); msg("La préparation du code a échoué (erreur "+(error.status||"?")+(error.code?" "+error.code:"")+"). "+(error.message&&error.message!=="{}"?frError(error):"")+" Réessayez dans un instant ; si cela persiste, prévenez l'administrateur."); return; }
      factorId=data.id;
      const raw=String(data.totp.qr_code||""), svg=raw.replace(/^data:image\/svg\+xml;[^,]*,/,""), qrSrc=svg.trim().startsWith("<")?"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg):raw;
      $("#qr").innerHTML=`<img src="${esc(qrSrc)}" alt="Code QR à scanner" style="width:200px;height:200px;background:#fff;padding:8px;border-radius:12px"><p class="hint" style="text-align:center;word-break:break-all">Impossible de scanner ? Entrez cette clé : <b>${esc(data.totp.secret)}</b></p>`;
    } else {
      // plusieurs appareils possibles (application d'authentification, Face ID sur iPhone…) :
      // le code est essayé sur chacun, l'application d'authentification d'abord
      const vf=(lf?.totp||[]).filter(f=>f.status==="verified");
      const isBio=f=>/^(Face ID|Touch ID|Empreinte)/.test(f.friendly_name||"");
      factorIds=[...vf.filter(f=>!isBio(f)&&!isTrustFactor(f)),...vf.filter(isBio),...vf.filter(isTrustFactor)].map(f=>f.id); factorId=factorIds[0];
      // ordinateur de confiance : connexion sans code
      const tr=trustGet();
      if(tr){ if(vf.some(f=>f.id===tr.f)){ const z=$("#mfa-msg"); if(z) z.innerHTML=`<p class="hint">Ordinateur de confiance : connexion…</p>`;
          const v=await sb.auth.mfa.challengeAndVerify({factorId:tr.f,code:await totpCode(tr.s)});
          if(!v.error){ markActive(); lastAct=Date.now(); await refresh(); return; }
          if(z) z.innerHTML=""; }
        trustDrop(); }   // retiré entre-temps (depuis Mon profil ou après 90 jours) : code normal
    }
  })();
  $("#mfa-code").focus();
  $("#mfa-go").onclick=async e=>{
    const code=$("#mfa-code").value.replace(/\D/g,"");
    if(code.length!==6) return msg("Entrez les 6 chiffres du code.");
    if(!factorId) return msg("Un instant, la préparation n'est pas terminée. Réessayez dans quelques secondes.");
    e.target.disabled=true;
    let error=null;
    for(const fid of (factorIds.length?factorIds:[factorId])){ ({error}=await sb.auth.mfa.challengeAndVerify({factorId:fid,code})); if(!error) break; if(!/invalid|expired/i.test(error.message||"")) break; }
    if(error){ e.target.disabled=false; return msg(/invalid|expired/i.test(error.message)?"Code incorrect ou expiré. Entrez le code actuellement affiché.":frError(error)); }
    markActive(); lastAct=Date.now(); toast("Accès sécurisé activé");
    await afterMfa(!!$("#mfa-trust")?.checked); await refresh();
  };
}

/* =====================================================================
   RENDU
   ===================================================================== */
function render(){
  if(REC) stopRec();
  draw(); hydrateAtt();
  { const rid=$("#chat")?(S.me?.role==="patient"?S.openReq:S.sel):null, tid=$("#tmsgs")?S.tthread:null;   // conversations plus affichées : on oublie
    for(const k in UNREAD){ if((k[0]==="r"&&k!=="r"+rid)||(k.startsWith("s:chat:")&&k!=="s:chat:"+rid)||(k[0]==="t"&&k!=="t"+tid)||(k.startsWith("s:tmsgs:")&&k!=="s:tmsgs:"+tid)) delete UNREAD[k]; } }
  if($("#chat")) requestAnimationFrame(scrollChat);
  updateBadges();
  if(S.me&&S.me.role!=="patient"&&$("[data-pfpeek]")) fillPfPeeks().catch(e=>console.error(e));
  clearTimeout(render.ann); render.ann=setTimeout(annCheck,250);
  try{ joyWatch(); }catch(e){ console.error(e); }
}

/* ---------- pastille « nouveau » : titre de l'onglet, icône de l'onglet, icône de l'app ---------- */
const BASE_TITLE=document.title;
const badgeCount = () => !S.me||S.me.status!=="active" ? 0
  : S.me.role==="patient" ? S.notifs.filter(n=>!n.read_at).length
  : S.reqs.filter(awaitingStaff).length + (S.team2&&S.team2.threads?teamUnread():0) + casesUnread();
let lastBadge=-1, lastHot=-1, favImg=null;
document.addEventListener("visibilitychange",()=>{ if(!document.hidden&&S.me) updateBadges(); });
addEventListener("focus",()=>{ if(S.me) updateBadges(); });
function setFavicon(n){
  const link=document.querySelector('link[rel="icon"]'); if(!link) return;
  if(!link.dataset.base) link.dataset.base=link.href;
  if(!n){ link.href=link.dataset.base; return; }
  const draw=()=>{ const c=document.createElement("canvas"); c.width=c.height=64; const g=c.getContext("2d");
    g.drawImage(favImg,0,0,64,64); g.fillStyle="#d92d20"; g.beginPath(); g.arc(46,18,17,0,Math.PI*2); g.fill();
    g.fillStyle="#fff"; g.font="bold 24px sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(n>9?"9+":String(n),46,19);
    link.href=c.toDataURL("image/png"); };
  if(favImg&&favImg.complete) draw(); else { favImg=new Image(); favImg.onload=draw; favImg.src=link.dataset.base; }
}
function updateBadges(n=badgeCount()){
  // le chiffre sur l'icône peut avoir été posé par une notification reçue : on le remet toujours d'aplomb
  const hot=S.me&&S.me.role!=="patient"?myUrgent().length:0;
  if(n!==lastBadge||hot!==lastHot){ lastBadge=n; lastHot=hot;
    document.title = (hot?"🔴 ":"")+(n ? `(${n}) ${BASE_TITLE}` : BASE_TITLE);
    setFavicon(n); }
  try{ if(navigator.setAppBadge){ (n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{}); } }catch(e){}
  try{ const sec=CAP().CMPLSecure; if(IS_NATIVE&&sec) sec.setBadge({count:n}).catch(()=>{}); }catch(e){}
  stripSync();
}
/* ---------- Prélèvements : passage du laboratoire (migration 103) ----------
   L'accueil lance un passage ; chaque médecin généraliste répond « Oui, j'arrive » ou « Non » dans une fenêtre ;
   les réponses s'affichent en direct chez l'accueil. Aucune donnée de patient. */
S.lab={ok:null,round:null,answers:[]};
const canLab = () => ["secretariat","gestion","admin"].includes(S.me?.role);
async function loadLab(){
  if(!S.me||S.me.role==="patient") return;
  try{
    const since=new Date(Date.now()-3*36e5).toISOString();
    const {data:r,error}=await sb.from("lab_rounds").select("*").gte("started_at",since).order("started_at",{ascending:false}).limit(1);
    if(error) throw error; S.lab.ok=true;
    const round=(r||[])[0]||null; S.lab.round=round;
    if(round){ const {data:a}=await sb.from("lab_round_answers").select("*").eq("round_id",round.id); S.lab.answers=a||[]; } else S.lab.answers=[];
  }catch(e){ S.lab.ok=false; }
}
const labOpen = () => !!(S.lab.round&&!S.lab.round.closed_at);
const labMine = () => labOpen()?S.lab.answers.find(a=>a.user_id===S.me.id&&!a.away):null;
const labPending = () => { const m=labMine(); return !!(m&&!m.answer); };
let labTimer=0, labPrev=null;
function labRt(){ clearTimeout(labTimer); labTimer=setTimeout(async()=>{
  const before=labPrev; await loadLab(); const now=S.lab.answers;
  // accueil : annonce de chaque nouvelle réponse
  if(before&&S.lab.round&&(S.me.role!=="admin"||S.lab.round.started_by===S.me.id)&&canLab()){
    for(const a of now){ const b=before.find(x=>x.user_id===a.user_id&&x.round_id===a.round_id);
      if(a.answer&&(!b||!b.answer)) toast(`🧪 ${staffName(a.user_id)} : ${a.answer==="oui"?"j'arrive avec des prélèvements":"pas de prélèvement"}`); } }
  labPrev=now.map(x=>({...x}));
  render(); labPopCheck(); stripSync(); },300); }
function labSummary(){ const A=S.lab.answers, n=k=>A.filter(k).length;
  return {oui:n(a=>a.answer==="oui"),non:n(a=>a.answer==="non"),wait:n(a=>!a.answer&&!a.away),away:n(a=>a.away)}; }
async function labAnswer(ans,btn){
  if(btn) btn.disabled=true;
  const {error}=await sb.rpc("lab_round_answer",{p_round:S.lab.round.id,p_answer:ans});
  if(error){ toast(error.message||"La réponse n'a pas pu être envoyée."); if(btn) btn.disabled=false; await loadLab(); labPopCheck(); return; }
  toast(ans==="oui"?"🧪 L'accueil sait que vous arrivez.":"🧪 Réponse envoyée : pas de prélèvement.");
  await loadLab(); labPopClose(); render(); stripSync();
}
// fenêtre pour le médecin
const labHidden=new Set();
function labPopClose(){ const d=document.getElementById("labpop"); if(d) d.remove(); }
function labPopCheck(){
  if(!labPending()||labHidden.has(S.lab.round.id)){ labPopClose(); return; }
  if(document.getElementById("labpop")) return;
  const d=document.createElement("div"); d.id="labpop"; d.className="labpop"; d.setAttribute("role","alertdialog"); d.setAttribute("aria-modal","true"); d.setAttribute("aria-labelledby","labpop-t");
  d.innerHTML=`<div class="labbox"><div class="labic">🧪</div><h2 id="labpop-t">Le laboratoire est là</h2><p>Avez-vous des prélèvements à déposer à l'accueil ?</p>
    <div class="labbtns"><button type="button" class="btn labyes" data-lab="oui">Oui, j'arrive</button><button type="button" class="btn ghost labno" data-lab="non">Non, pas de prélèvement</button></div>
    <button type="button" class="linkbtn labhide">Répondre plus tard</button></div>`;
  document.body.appendChild(d);
  d.querySelectorAll("[data-lab]").forEach(b=>b.onclick=()=>labAnswer(b.dataset.lab,b));
  d.querySelector(".labhide").onclick=()=>{ labHidden.add(S.lab.round.id); labPopClose(); render(); };
  try{ navigator.vibrate&&navigator.vibrate([200,100,200]); }catch(e){}
  try{ const C=window.AudioContext||window.webkitAudioContext; if(C){ const c=new C(), o=c.createOscillator(), g=c.createGain(); o.frequency.value=880; g.gain.value=0.08; o.connect(g); g.connect(c.destination); o.start(); setTimeout(()=>{ o.frequency.value=660; },180); setTimeout(()=>{ o.stop(); c.close(); },400); } }catch(e){}
  setTimeout(()=>{ const b=d.querySelector(".labyes"); if(b) b.focus(); },50);
}
// bandeau (médecin qui a choisi « plus tard »)
function labBarHTML(){ if(!labPending()) return "";
  return `<div class="labbar">🧪 <b>Le laboratoire est là</b> : avez-vous des prélèvements ?<span class="labbtns"><button type="button" class="btn labyes" data-labbar="oui">Oui, j'arrive</button><button type="button" class="btn ghost" data-labbar="non">Non</button></span></div>`; }
// écran de l'accueil
function laboHTML(){
  const head=`<div class="chead"><div><h1>🧪 Prélèvements</h1><p>Quand le laboratoire passe, prévenez les médecins généralistes en un clic. Chacun répond « J'arrive » ou « Pas de prélèvement » ; les réponses s'affichent ici en direct.</p></div></div>`;
  if(S.lab.ok===null) return head+`<p class="hint">Chargement…</p>`;
  if(S.lab.ok===false) return head+`<div class="empty">Cette fonction nécessite la migration 103 dans Supabase.</div>`;
  const R=S.lab.round;
  if(!labOpen()) return head+laboPickHTML()+`${R?`<p class="hint">Dernier passage : ${fmt(R.started_at)}${R.closed_at?` · terminé ${fmt(R.closed_at)}`:""}</p>`:""}${R?laboListHTML(false):""}`;
  const s=labSummary();
  return head+`<div class="labsum"><span class="lchip yes">✅ ${s.oui} arrive${s.oui>1?"nt":""}</span><span class="lchip no">❌ ${s.non} sans prélèvement</span><span class="lchip wait">⏳ ${s.wait} en attente</span>${s.away?`<span class="lchip">🌴 ${s.away} absent${s.away>1?"s":""}</span>`:""}</div>
    <p class="hint">Passage lancé ${fmt(R.started_at)}${R.started_by?` par ${esc(staffName(R.started_by))}`:""}.</p>
    ${laboListHTML(true)}
    <div class="btnrow"><button type="button" class="btn" id="lab-end">Terminer le passage</button><button type="button" class="btn ghost" id="lab-again">Relancer la notification</button></div>`;
}
// choix des médecins à prévenir (généralistes cochés d'office, absents décochés)
S.labPick=null;
async function loadLabCandidates(){
  const {data,error}=await sb.rpc("lab_candidates");
  if(error){ S.labCand=null; S.labCandErr=true; return; }
  S.labCandErr=false; S.labCand=data||[];
  S.labPick=new Set(S.labCand.filter(c=>c.gp&&!c.away).map(c=>c.user_id));
}
function laboPickHTML(){
  if(S.labCandErr) return `<div class="labstart"><button type="button" class="btn big" id="lab-go">🧪 Le laboratoire est là — prévenir les médecins généralistes</button><p class="hint">Le choix des médecins nécessite la migration 104 dans Supabase.</p></div>`;
  if(!S.labCand) return `<p class="hint">Chargement des médecins…</p>`;
  const P=S.labPick||new Set(), gp=S.labCand.filter(c=>c.gp), oth=S.labCand.filter(c=>!c.gp);
  const row=c=>`<label class="labpick${c.away?" away":""}"><input type="checkbox" data-lpick="${c.user_id}"${P.has(c.user_id)?" checked":""}><b>${esc(c.name)}</b>${c.away?`<small>🌴 absent aujourd'hui</small>`:""}</label>`;
  return `<div class="labstart"><h2 class="labh">Médecins à prévenir</h2>
    <div class="labpicks">${gp.map(row).join("")||`<p class="hint">Aucun médecin généraliste actif.</p>`}</div>
    ${oth.length?`<details class="laboth"${oth.some(c=>P.has(c.user_id))?" open":""}><summary>Autres médecins du centre (${oth.length})</summary><div class="labpicks">${oth.map(row).join("")}</div></details>`:""}
    <button type="button" class="btn big" id="lab-go"${P.size?"":" disabled"}>🧪 Le laboratoire est là — prévenir ${P.size} médecin${P.size>1?"s":""}</button></div>`;
}
function laboListHTML(live){
  const order=a=>a.answer==="oui"?0:!a.answer&&!a.away?1:a.answer==="non"?2:3;
  const rows=[...S.lab.answers].sort((a,b)=>order(a)-order(b)||staffName(a.user_id).localeCompare(staffName(b.user_id)));
  if(!rows.length) return `<div class="empty">Aucun médecin généraliste actif trouvé.</div>`;
  return `<div class="lablist">${rows.map(a=>{ const st=a.away?["away","🌴 Absent aujourd'hui"]:a.answer==="oui"?["yes","✅ J'arrive avec des prélèvements"]:a.answer==="non"?["no","❌ Pas de prélèvement"]:[live?"wait":"none",live?"⏳ En attente de réponse…":"— Pas de réponse"];
    return `<div class="labrow ${st[0]}"><b>${esc(staffName(a.user_id))}</b><span>${st[1]}</span><small>${a.answered_at?new Date(a.answered_at).toLocaleTimeString("fr-BE",{hour:"2-digit",minute:"2-digit"}):""}</small></div>`; }).join("")}</div>`;
}
function bindLabo(){
  if(!labOpen()&&!S.labCand&&!S.labCandErr&&!S.labCandLoading){ S.labCandLoading=true; loadLabCandidates().then(()=>{ S.labCandLoading=false; if(S.cscreen==="labo") render(); }); }
  document.querySelectorAll("[data-lpick]").forEach(c=>c.onchange=()=>{ const P=S.labPick||(S.labPick=new Set()); c.checked?P.add(c.dataset.lpick):P.delete(c.dataset.lpick); const d=document.querySelector("details.laboth"); const keep=d&&d.open; render(); const d2=document.querySelector("details.laboth"); if(d2&&keep) d2.open=true; });
  const go=$("#lab-go"); if(go) go.onclick=async()=>{ go.disabled=true; const args=S.labCandErr||!S.labPick?{}:{p_users:[...S.labPick]}; const {error}=await sb.rpc("lab_round_start",args); if(error){ toast(error.message||"Échec"); go.disabled=false; return; } toast("🧪 Les médecins sont prévenus."); labPrev=[]; await loadLab(); labPrev=S.lab.answers.map(x=>({...x})); render(); };
  const end=$("#lab-end"); if(end) end.onclick=async()=>{ end.disabled=true; await sb.rpc("lab_round_close",{p_round:S.lab.round.id}); S.labCand=null; S.labCandErr=false; await loadLab(); render(); };
  const ag=$("#lab-again"); if(ag) ag.onclick=()=>tMsgDialog("Relancer la notification ?","<p>Les médecins qui n'ont pas encore répondu sont prévenus à nouveau. Les réponses déjà reçues repartent à zéro.</p>","Relancer","",async()=>{ const ids=S.lab.answers.filter(a=>!a.away).map(a=>a.user_id); const {error}=await sb.rpc("lab_round_start",ids.length&&!S.labCandErr?{p_users:ids}:{}); if(error) toast(error.message||"Échec"); else toast("🧪 Notification renvoyée."); labPrev=[]; await loadLab(); labPrev=S.lab.answers.map(x=>({...x})); render(); });
}

/* ---------- Bande flottante (ordinateur, Chrome / Edge) : ce qui est à traiter, par-dessus les autres programmes ----------
   Utilise la fenêtre « Picture-in-Picture » de document : toujours au premier plan, déplaçable et redimensionnable.
   Elle se ferme avec l'app (la fenêtre de l'app peut rester réduite). Rien n'est stocké : elle lit les données déjà chargées. */
const STRIP={win:null,timer:0,hide:false};
try{ STRIP.hide=localStorage.getItem("cmpl_strip_hide")==="1"; }catch(e){}
const stripOK = () => "documentPictureInPicture" in window && !IS_NATIVE && !ON_PHONE;
const STRIP_COL={rdvu:"#c62828",rdv:"#e07b00",prescription:"#1e63c6",rapport:"#2e7d32",question:"#7b3fb5",resultats:"#00838f",document:"#6d4c41",centre:"#a58953"};
const STRIP_CSS=`*{box-sizing:border-box}html,body{margin:0;height:100%}body{font:13px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;background:#fbf8f2;color:#2a2620;display:flex;flex-direction:column;overflow:hidden}
.sh{display:flex;align-items:center;gap:6px;padding:6px 8px;background:#2b3a4a;color:#fff;flex:none}.sh img{width:20px;height:20px;border-radius:4px}.sh b{flex:1;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sh button{background:rgba(255,255,255,.14);border:0;color:#fff;border-radius:6px;padding:3px 7px;font:inherit;font-size:12px;cursor:pointer}.sh button:hover{background:rgba(255,255,255,.26)}
.cnt{display:flex;gap:4px;flex-wrap:wrap;padding:6px 8px 4px;flex:none}.cnt span{background:#efe8da;border-radius:99px;padding:2px 8px;font-size:12px;white-space:nowrap}.cnt span.hot{background:#c62828;color:#fff}.cnt span.ok{background:#e3f1e4;color:#2e7d32}
.ls{overflow:auto;flex:1;padding:0 6px 6px}.gh{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#8a7f6e;margin:8px 4px 3px}
.it{display:flex;align-items:center;gap:7px;width:100%;text-align:left;background:#fff;border:1px solid #e8e0d0;border-left:4px solid var(--c,#a58953);border-radius:7px;padding:5px 7px;margin:0 0 4px;font:inherit;color:inherit;cursor:pointer}
.it:hover{background:#f6f1e7}.it .n{flex:1;min-width:0}.it .n b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}.it .n small{display:block;color:#7a705f;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.it .w{font-size:11.5px;color:#7a705f;white-space:nowrap}.it .w.late{color:#c62828;font-weight:700}
.hide .it .n b{filter:blur(5px)}.empty{padding:14px 8px;text-align:center;color:#6b6252}.empty b{display:block;font-size:15px;margin-bottom:4px;color:#2e7d32}
.more{display:block;width:100%;background:none;border:0;color:#1e63c6;font:inherit;font-size:12px;padding:4px;cursor:pointer}
.slab{flex:none;background:#c62828;color:#fff;padding:7px 8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12.5px}.slab b{flex:1;min-width:140px}.slab span{display:flex;gap:5px}.slab button{border:0;border-radius:6px;padding:4px 9px;font:inherit;font-size:12px;cursor:pointer;background:#fff;color:#c62828;font-weight:700}.slab button+button{background:rgba(255,255,255,.2);color:#fff}
@media (max-height:110px){.ls{display:none}.cnt{padding:5px 8px}}
.hc{display:none;gap:4px}.hc span{background:rgba(255,255,255,.16);border-radius:99px;padding:1px 7px;font-size:12px;white-space:nowrap}.hc span.hot{background:#c62828}
@media (max-height:70px){.cnt{display:none}.hc{display:flex}.sh{height:100%}}`;
function stripData(){
  if(!S.me||S.me.role==="patient"||S.me.status!=="active"||S.mfa) return null;
  const now=Date.now();
  const reqs=(S.reqs||[]).filter(r=>r.status!=="traite"&&awaitingStaff(r))
    .sort((a,b)=>((isLate(b)||b.priority==="haute")-(isLate(a)||a.priority==="haute"))||(lastAt(a)-lastAt(b)));
  const threads=(S.team2&&S.team2.threads||[]).map(t=>({t,n:tUnread(t)})).filter(x=>x.n>0);
  const cases=S.casesOk?(S.cases||[]).filter(c=>!c.closed_at&&caseUnreadOne(c)):[];
  return {now,reqs,threads,cases,late:reqs.filter(r=>isLate(r)||r.priority==="haute").length};
}
function stripHTML(){
  const D=stripData();
  if(!D) return `<div class="sh"><img src="logo.png" alt=""><b>CMPL</b><button data-go="app">Ouvrir</button></div><div class="empty">Vous n'êtes plus connecté.<br>Ouvrez l'app pour vous reconnecter.</div>`;
  const nT=D.threads.reduce((a,x)=>a+x.n,0), total=D.reqs.length+nT+D.cases.length;
  const MAX=12;
  const req=r=>{ const [k,label]=reasonKind(r), late=isLate(r), w=D.now-lastAt(r);
    return `<button class="it" style="--c:${STRIP_COL[k]||"#a58953"}" data-req="${r.id}"><span class="n"><b>${esc(reqName(r))}</b><small>${esc(label)}</small></span><span class="w${late?" late":""}">${late?"En retard":fmtWait(w)}</span></button>`; };
  let ls="";
  if(D.reqs.length) ls+=`<p class="gh">Demandes</p>${D.reqs.slice(0,MAX).map(req).join("")}${D.reqs.length>MAX?`<button class="more" data-go="inbox">+ ${D.reqs.length-MAX} autres demandes ›</button>`:""}`;
  if(D.threads.length) ls+=`<p class="gh">Messages</p>${D.threads.map(x=>`<button class="it" style="--c:#2b3a4a" data-thread="${x.t.id}"><span class="n"><b>${esc(tTitle(x.t))}</b><small>${x.n} nouveau${x.n>1?"x":""} message${x.n>1?"s":""}</small></span></button>`).join("")}`;
  if(D.cases.length) ls+=`<p class="gh">Discussions de cas</p>${D.cases.map(c=>`<button class="it" style="--c:#7b3fb5" data-case="${c.id}"><span class="n"><b>${esc(c.title||"Discussion")}</b><small>Nouveau message</small></span></button>`).join("")}`;
  const chips=total?[D.reqs.length?`<span${D.late?' class="hot"':""}>📥 ${D.reqs.length}${D.late?` · ${D.late} 🔴`:""}</span>`:"",nT?`<span>💬 ${nT}</span>`:"",D.cases.length?`<span>🩺 ${D.cases.length}</span>`:""].join(""):`<span class="ok">✓ Rien à traiter</span>`;
  const lab=labPending()?`<div class="slab">🧪 <b>Laboratoire : prélèvements ?</b><span><button data-striplab="oui">Oui, j'arrive</button><button data-striplab="non">Non</button></span></div>`:"";
  return `<div class="sh"><img src="logo.png" alt=""><b>${total?total+" à traiter":"CMPL"}</b><span class="hc">${total?chips.replace(/ class="ok"/,""):""}</span><button data-hide title="Flouter les noms (patient devant l'écran)">${STRIP.hide?"👁 Afficher":"🙈 Masquer"}</button><button data-go="app" title="Ouvrir l'app">↗</button></div>
    ${lab}<div class="cnt">${chips}</div><div class="ls">${ls||`<div class="empty"><b>Tout est traité 🎉</b>Les nouvelles demandes apparaîtront ici.</div>`}</div>`;
}
function stripGo(fn){
  lastAct=Date.now(); markActive();
  try{ fn(); }catch(e){ console.error(e); }
  try{ window.focus(); }catch(e){}
}
function stripRender(){
  const w=STRIP.win; if(!w||w.closed) return;
  const d=w.document; d.body.className=STRIP.hide?"hide":""; d.body.innerHTML=stripHTML();
  const q=s=>d.querySelectorAll(s);
  q("[data-hide]").forEach(b=>b.onclick=()=>{ STRIP.hide=!STRIP.hide; try{ localStorage.setItem("cmpl_strip_hide",STRIP.hide?"1":"0"); }catch(e){} stripRender(); });
  q("[data-striplab]").forEach(b=>b.onclick=()=>{ lastAct=Date.now(); labAnswer(b.dataset.striplab,b); });
  q("[data-go]").forEach(b=>b.onclick=()=>stripGo(()=>{ if(b.dataset.go==="inbox"&&S.me){ S.cscreen="inbox"; S.archive=false; S.scope="all"; S.iq=""; S.itype="all"; render(); } }));
  q("[data-req]").forEach(b=>b.onclick=()=>stripGo(()=>{ const id=+b.dataset.req; clearPend(); S.cscreen="inbox"; S.archive=false; S.scope="all"; S.iq=""; S.itype="all"; S.short=false; S.sel=id; render(); scrollTo(0,0); }));
  q("[data-thread]").forEach(b=>b.onclick=()=>stripGo(()=>{ const id=+b.dataset.thread; S.cscreen="messages"; render(); const x=document.querySelector(`[data-thread="${id}"]`); if(x) x.click(); }));
  q("[data-case]").forEach(b=>b.onclick=()=>stripGo(()=>{ const id=b.dataset.case; S.cscreen="cases"; render(); const x=document.querySelector(`[data-caseopen="${id}"]`); if(x) x.click(); }));
}
function stripSync(){ if(!STRIP.win) return; clearTimeout(STRIP.timer); STRIP.timer=setTimeout(stripRender,150); }
async function stripOpen(){
  if(!stripOK()){ toast("La bande flottante fonctionne dans Google Chrome ou Microsoft Edge sur ordinateur."); return; }
  if(STRIP.win&&!STRIP.win.closed){ try{ STRIP.win.focus(); }catch(e){} return; }
  try{
    const w=await documentPictureInPicture.requestWindow({width:300,height:340});
    STRIP.win=w; const d=w.document;
    d.title="CMPL – à traiter"; d.documentElement.lang="fr";
    const st=d.createElement("style"); st.textContent=STRIP_CSS; d.head.appendChild(st);
    const base=d.createElement("base"); base.href=location.href; d.head.prepend(base);
    w.addEventListener("pagehide",()=>{ STRIP.win=null; if(S.me) render(); });
    ["pointerdown","keydown"].forEach(ev=>w.addEventListener(ev,()=>{ lastAct=Date.now(); },{passive:true}));
    stripRender(); render();
  }catch(e){ console.error(e); toast("La bande flottante n'a pas pu s'ouvrir."); }
}
function stripClose(){ try{ if(STRIP.win) STRIP.win.close(); }catch(e){} STRIP.win=null; }
setInterval(()=>{ if(STRIP.win) stripRender(); },60000);   // temps d'attente à jour

// ---------- Notifications push (téléphone et ordinateur, même app fermée) ----------
const IS_IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
// Dans l'app iPhone / Android (App Store, Google Play) : notifications natives et Face ID
// Accès aux modules natifs de l'app (la page vient d'app.cmpl.be : on passe directement par le pont Capacitor)
function capPlugin(name, methods){
  const C=window.Capacitor; if(!C||typeof C.nativePromise!=="function") return null;
  const p={};
  for(const m of methods) p[m]=(opts)=>C.nativePromise(name,m,opts||{});
  p.addListener=(eventName,cb)=>{ const id=C.nativeCallback(name,"addListener",{eventName},cb);
    return Promise.resolve({remove:()=>C.nativeCallback(name,"removeListener",{callbackId:id,eventName})}); };
  return p;
}
const CAP = () => { if(CAP.c) return CAP.c; const c={};
  const pn=capPlugin("PushNotifications",["checkPermissions","requestPermissions","register","unregister","removeAllDeliveredNotifications"]);
  const sec=capPlugin("CMPLSecure",["available","save","load","remove","setBadge","preview","takeShared"]);
  const ap=capPlugin("App",["minimizeApp","exitApp"]);
  if(pn) c.PushNotifications=pn; if(sec) c.CMPLSecure=sec; if(ap) c.App=ap; return CAP.c=c; };
const IS_ANDROID=/android/i.test(navigator.userAgent);
const IS_ANDROID_APP=/Android/i.test(navigator.userAgent)&&(/CMPLApp/.test(navigator.userAgent)||!!(window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==="android"));
const IS_NATIVE=/CMPLApp/.test(navigator.userAgent)||!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
const IS_STANDALONE=IS_NATIVE||matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
let pushSynced=false;
// --- app Android : bouton « retour » du téléphone ---
function androidBack(){
  const v=$(".viewer"); if(v){ v.querySelector(".cbtn")?.click(); return; }
  const tops=[...document.querySelectorAll(".modal,.sent,#diagbox,.tour,.scanner")];
  if(tops.length){ const t=tops[tops.length-1]; const x=t.querySelector('[id$="-x"],#diagx,.cbtn,#sent-home,#t-skip,[data-close]');
    if(x) x.click(); else t.remove(); return; }
  if($(".dd:not([hidden])")){ closeDD(); return; }
  const b=$("#back"); if(b){ b.click(); return; }
  if(S.me&&S.me.role==="patient"&&S.screen&&S.screen!=="home"){ S.screen="home"; render(); scrollTo(0,0); return; }
  const ap=CAP().App; if(ap) ap.minimizeApp().catch(()=>{});
}
if(IS_NATIVE&&IS_ANDROID) setTimeout(()=>{ try{ const ap=CAP().App; if(ap) ap.addListener("backButton",androidBack); }catch(e){ console.error(e); } },0);
// --- notifications natives (app iPhone) ---
let nativePush=null;   // granted | denied | prompt | unsupported
const NPUSH = () => IS_NATIVE ? CAP().PushNotifications : null;
const ntokKey = "cmpl_ntoken";
async function nativePushInit(){
  const P=NPUSH(); if(!P){ nativePush="unsupported"; return; }
  if(!nativePushInit.done){ nativePushInit.done=true;
    try{
      P.addListener("registration", async t=>{ if(!S.me) return;
        const {error}=await sb.rpc("register_native_push",{p_token:t.value,p_platform:IS_ANDROID?"android":"ios"}); if(error) console.error(error);
        try{ localStorage.setItem(ntokKey,t.value); }catch(e){} });
      P.addListener("registrationError", e=>console.error("notifications",e));
      P.addListener("pushNotificationActionPerformed", ()=>{ setTimeout(autoRefresh,300); });
      P.addListener("pushNotificationReceived", ()=>{ setTimeout(autoRefresh,300); });
    }catch(e){ console.error(e); }
  }
  try{ const r=await P.checkPermissions(); nativePush=r.receive==="granted"?"granted":r.receive==="denied"?"denied":"prompt"; }catch(e){ nativePush="unsupported"; }
  if(nativePush==="granted"&&S.me&&S.me.status==="active") P.register().catch(()=>{});
}
function pushState(){
  if(IS_NATIVE) return nativePush==="granted"?"granted":nativePush==="denied"?"denied":nativePush==="prompt"?"default":"unsupported";
  if(IS_IOS&&!IS_STANDALONE&&!("PushManager" in window)) return "ios-browser";
  if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)) return "unsupported";
  return Notification.permission;   // default | granted | denied
}
const b64uToBytes=s=>{ s=s.replace(/-/g,"+").replace(/_/g,"/"); while(s.length%4) s+="="; return Uint8Array.from(atob(s),c=>c.charCodeAt(0)); };
const bytesToB64u=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
async function pushSubscribe(){
  const {data:key,error}=await sb.rpc("push_public_key"); if(error||!key) return "nokey";
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  const old=sub&&sub.options&&sub.options.applicationServerKey;
  if(sub&&old&&bytesToB64u(old)!==key){ await sub.unsubscribe(); sub=null; }
  if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uToBytes(key)});
  const j=sub.toJSON();
  const {error:e2}=await sb.rpc("push_register",{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});
  return e2?"error":"ok";
}
async function pushForget(){
  pushSynced=false;
  if(IS_NATIVE){ try{ const t=localStorage.getItem(ntokKey); if(t) await sb.rpc("unregister_native_push",{p_token:t}); localStorage.removeItem(ntokKey); }catch(e){} return; }
  try{ if(!("serviceWorker" in navigator)) return; const reg=await navigator.serviceWorker.getRegistration(); const sub=reg&&await reg.pushManager.getSubscription();
    if(sub){ await sb.rpc("push_unregister",{p_endpoint:sub.endpoint}); await sub.unsubscribe(); } }catch(e){}
}
function pushBlockHTML(staff){
  const st=pushState();
  if(st==="unsupported") return "";
  if(st==="ios-browser") return `<div class="pref"><span><b>Notifications sur l'iPhone</b><small>Pour recevoir les notifications, ajoutez d'abord l'app à l'écran d'accueil : bouton Partager, puis « Sur l'écran d'accueil ». Ouvrez ensuite l'app depuis cette icône.</small></span></div>`;
  if(st==="granted") return `<div class="pref"><span><b>Notifications sur cet appareil ✓</b><small>${staff?"Vous êtes prévenu ici, au rythme choisi ci-dessus, même app fermée. Sans nom de patient ni information médicale.":"Vous êtes prévenu ici, même app fermée, avec le nombre de nouveautés sur l'icône. Sans aucune information médicale."}</small></span></div>`;
  if(st==="denied") return `<div class="pref"><span><b>Notifications bloquées sur cet appareil</b><small>Vous pouvez les autoriser dans les réglages du téléphone ou du navigateur.</small></span></div>`;
  return `<div class="pref"><span><b>Notifications sur cet appareil</b><small>${staff?"Recevez une alerte sur ce téléphone ou cet ordinateur pour les nouvelles demandes et les messages de patients, au rythme choisi ci-dessus, même app fermée. Sans nom de patient ni information médicale.":"Soyez prévenu ici dès que le centre vous écrit, même app fermée, avec le nombre de nouveautés sur l'icône de l'app, comme WhatsApp. Sans aucune information médicale. Votre appareil va vous demander l'autorisation."}</small><button class="btn ghost" id="pushon" style="margin-top:8px">Activer</button></span></div>`;
}
function bindPush(){
  const b=$("#pushon"); if(!b) return;
  b.onclick=async()=>{ b.disabled=true;
    if(IS_NATIVE){ const P=NPUSH();
      try{ const r=await P.requestPermissions();
        if(r.receive!=="granted"){ nativePush="denied"; toast("Notifications refusées : vous pouvez les autoriser dans les réglages du téléphone."); render(); return; }
        nativePush="granted"; await P.register(); pushSynced=true; lastBadge=-1; updateBadges(); toast("Notifications activées");
      }catch(e){ toast("Activation impossible sur cet appareil."); }
      render(); return; }
    try{
      const p=await Notification.requestPermission();
      if(p!=="granted"){ toast("Notifications refusées : vous pouvez les autoriser dans les réglages du téléphone."); render(); return; }
      const r=await pushSubscribe(); pushSynced=true; lastBadge=-1; updateBadges();
      toast(r==="ok"?"Notifications activées":"Notifications pas encore disponibles. Réessayez plus tard.");
    }catch(e){ toast("Activation impossible sur cet appareil."); }
    render(); };
}
// Onglet en arrière-plan : le compteur se met à jour toutes les 2 minutes, sans recharger l'écran
setInterval(async()=>{ if(!document.hidden||!S.me||S.me.status!=="active") return;
  try{
    if(S.me.role==="patient"){ const r=await sb.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",S.me.id).is("read_at",null); if(!r.error) updateBadges(r.count||0); }
    else { const r=await sb.from("requests").select("id",{count:"exact",head:true}).neq("status","traite").eq("last_from","patient"); if(!r.error) updateBadges(r.count||0); }
  }catch(e){}
},120000);
function draw(){
  const a=app(); document.body.classList.remove("hasbar","ddopen","sidenav");
  if(S.loading){ a.className="wrap"; a.innerHTML=`<div class="loading">Chargement…</div>`; return; }
  if(S.recovery) return renderRecovery(a);
  if(!S.session) return renderAuth(a);
  if(!S.me) { a.className="wrap"; a.innerHTML=`<div class="loading">Préparation de votre compte…</div>`; setTimeout(refresh,1500); return; }
  if(S.me.status==="pending") return renderPending(a);
  if(S.me.status==="blocked") return renderBlocked(a);
  if(S.mfa) return renderMfa(a);
  if(S.me.role==="patient") return renderPatient(a);
  return renderStaff(a);
}

/* ---------- connexion / inscription ---------- */
const PRIVACY = `<details class="legal"><summary>Protection de vos données</summary>
<p><b>Qui est responsable ?</b> La société qui exploite le Centre Médical Prince de Liège, 21-23 rue du Potaerdenberg, 1070 Anderlecht. Contact pour vos données : <b>admin@cmpl.be</b>.</p>
<p><b>Quelles données ?</b> Votre identité (nom, prénom, date de naissance, photo de profil si vous en ajoutez une), vos coordonnées (e-mail, téléphone), vos demandes et messages, les photos, documents et messages vocaux que vous envoyez, les médicaments renouvelés, et un journal technique de sécurité.</p>
<p><b>Ma famille.</b> Si vous ajoutez vos enfants de moins de 16 ans, nous enregistrons leur prénom, nom et date de naissance, et les demandes faites en leur nom. Ces informations sont visibles par vous, par l'autre parent que vous invitez, et par l'équipe du centre. À 16 ans, l'enfant crée son propre compte ; plus aucune demande ne peut être faite en son nom.</p>
<p><b>Autres contacts.</b> Si vous indiquez un autre numéro ou une personne à contacter, seule l'équipe du centre le voit. Prévenez cette personne que vous avez donné son numéro.</p>
<p><b>Pourquoi ?</b> Uniquement pour communiquer avec le centre : rendez-vous, questions, renouvellements de prescription, résultats. Base légale : la relation de soins (RGPD, art. 6.1.b et 9.2.h). Les notifications d'annonces du centre reposent sur votre accord, que vous pouvez retirer à tout moment (art. 6.1.a).</p>
<p><b>Qui les voit ?</b> Vous, et seulement les membres de l'équipe concernés par votre demande, tenus au secret professionnel. Chaque ouverture d'une conversation ou d'une pièce jointe par l'équipe est enregistrée. Aucune publicité, aucun traceur, aucune revente.</p>
<p><b>Où ?</b> Les données sont hébergées par Supabase dans l'Union européenne (Irlande), sous contrat de protection des données. Les pages de l'app sont fournies par GitHub, qui enregistre l'adresse IP des visiteurs à des fins de sécurité. Les e-mails de notification sont envoyés par Brevo (France, UE) et ne contiennent aucune information médicale.</p>
<p><b>Combien de temps ?</b> Une conversation est effacée 7 jours après sa clôture ; ce qui est utile à votre suivi est reporté par le prestataire dans votre dossier médical au centre, conservé selon la loi. Notifications : 90 jours. Compte non validé : 60 jours. Compte sans connexion pendant 3 ans : supprimé. Journal de sécurité : 5 ans.</p>
<p><b>Vos droits.</b> Accès, rectification, effacement, limitation, opposition, portabilité, retrait de votre accord. Dans « Mon compte », vous pouvez télécharger vos données et supprimer votre compte. Pour toute autre demande : admin@cmpl.be (réponse dans un délai d'un mois). Vous pouvez aussi introduire une plainte auprès de l'Autorité de protection des données (autoriteprotectiondonnees.be, rue de la Presse 35, 1000 Bruxelles).</p>
<p><a href="confidentialite.html" target="_blank" rel="noopener">Politique de confidentialité complète</a></p>
<p><small>Version du 16 octobre 2026.</small></p></details>`;
function renderAuth(a){
  a.className="wrap";
  const m=S.authMode;
  const pinned=S.news.filter(n=>n.pinned);
  a.innerHTML=`<div class="langbar">${langPickerHTML()}</div>${AUTHLOGO}
  ${pinned.map(n=>`<div style="margin-bottom:12px">${newsCard(n,true,true)}</div>`).join("")}
  <div class="auth">
   <h1>${m==="signup"?"Créer mon compte":m==="forgot"?"Mot de passe oublié":"Connexion"}</h1>
   ${S.androidStaff?`<div class="famnote" translate="no"><b>Membres de l'équipe :</b> sur Android, l'app du Play Store est réservée aux patients. Ouvrez <b>app.cmpl.be</b> dans Chrome et connectez-vous là (menu ⋮ → « Ajouter à l'écran d'accueil » pour l'avoir comme une app, avec les notifications).</div>`:""}
   <div class="seg" role="group" aria-label="Connexion ou inscription">
    <button id="m-login" aria-pressed="${m==="login"}">J'ai un compte</button>
    <button id="m-signup" aria-pressed="${m==="signup"}">Créer un compte</button>
   </div>
   ${m==="login"&&IS_NATIVE&&SEC()&&quickEmail()?`<div class="quickfid"><button type="button" class="btn full" id="q-fid">Se connecter avec ${bioName()}</button><small>${esc(quickEmail())}</small><p class="hint">ou avec votre e-mail et votre mot de passe :</p></div>`:""}
   <form class="form" id="authform" novalidate>
    ${m==="signup"?`
     <div class="row2"><label class="fld" for="f-first">Prénom<input id="f-first" autocomplete="given-name" required></label>
     <label class="fld" for="f-last">Nom<input id="f-last" autocomplete="family-name" required></label></div>
     <div class="row2"><label class="fld" for="f-birth">Date de naissance<input id="f-birth" type="date" required></label>
     <label class="fld" for="f-phone">Téléphone<input id="f-phone" type="tel" autocomplete="tel" placeholder="04xx xx xx xx" required></label></div>`:""}
    <label class="fld" for="f-email">Adresse e-mail<input id="f-email" type="email" autocomplete="${m==="signup"?"email":"username"}" autocapitalize="none" spellcheck="false" required></label>
    ${m!=="forgot"?`<label class="fld" for="f-pass">Mot de passe${m==="signup"?" (8 caractères minimum)":""}<input id="f-pass" type="password" autocomplete="${m==="signup"?"new-password":"current-password"}" required></label>`:""}
    ${m==="signup"?`<label class="chkline"><input type="checkbox" id="f-ok"> <span>J'ai lu les informations sur la protection de mes données et j'accepte qu'elles soient utilisées pour communiquer avec le centre.</span></label>${PRIVACY}`:""}
    <div id="f-msg"></div>
    <button class="btn full" type="submit">${m==="signup"?"Créer mon compte":m==="forgot"?"Recevoir un lien par e-mail":"Me connecter"}</button>
    ${m==="login"?`<button type="button" class="linkbtn" id="m-forgot">Mot de passe oublié ?</button>`:""}
    ${m==="forgot"?`<p class="hint small">Pas reçu l'e-mail après quelques minutes ? Vérifiez vos courriers indésirables (spam).</p>`:""}
    ${m==="forgot"?`<button type="button" class="linkbtn" id="m-back">Retour à la connexion</button>`:""}
   </form>
   ${m!=="signup"?PRIVACY:""}
   ${BANNER112}
  </div>`;
  bindLangPicker(); addEyes(a);
  $("#m-login").onclick=()=>{S.authMode="login";render()};
  $("#m-signup").onclick=()=>{S.authMode="signup";render()};
  const fg=$("#m-forgot"); if(fg) fg.onclick=()=>{S.authMode="forgot";render()};
  const bk=$("#m-back"); if(bk) bk.onclick=()=>{S.authMode="login";render()};
  const qf=$("#q-fid"); if(qf){ const qshow=t=>{ const mm=$("#f-msg"); if(mm) mm.innerHTML=`<div class="err">${esc(t)}</div>`; };
    bioInfo().then(()=>{ const b=$("#q-fid"); if(b) b.textContent="Se connecter avec "+bioName(); });
    qf.onclick=async()=>{ qf.disabled=true; await quickLogin(qshow); const b=$("#q-fid"); if(b) b.disabled=false; }; }
  $("#authform").onsubmit=async e=>{
    e.preventDefault();
    const msg=$("#f-msg"), btn=e.target.querySelector('button[type="submit"]');
    const show=(t,ok)=>msg.innerHTML=`<div class="${ok?"okmsg":"err"}">${esc(t)}</div>`;
    const email=$("#f-email").value.trim(), pass=$("#f-pass")?.value||"";
    if(!/^\S+@\S+\.\S+$/.test(email)) return show("Vérifiez l'adresse e-mail.");
    btn.disabled=true;
    try{
      if(m==="login"){
        const {error}=await sb.auth.signInWithPassword({email,password:pass}); if(error) throw error;
        if(IS_NATIVE&&SEC()){ LAST_LOGIN={email,pass}; setTimeout(()=>{ LAST_LOGIN=null; },10*60*1000); }   // pour la connexion rapide par Face ID (gardé en mémoire 10 minutes au plus)
      } else if(m==="forgot"){
        const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname}); if(error) throw error;
        show("Si un compte existe avec cette adresse, un lien vient de vous être envoyé.",true);
      } else {
        const first=$("#f-first").value.trim(), last=$("#f-last").value.trim(), birth=$("#f-birth").value, phone=$("#f-phone").value.trim();
        if(!first||!last||!birth||!phone) throw new Error("Remplissez tous les champs.");
        if(pass.length<8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
        if(!$("#f-ok").checked) throw new Error("Cochez la case sur la protection des données pour continuer.");
        const {data,error}=await sb.auth.signUp({email,password:pass,options:{data:{first_name:first,last_name:last,birth_date:birth,phone},emailRedirectTo:location.origin+location.pathname}});
        if(error) throw error;
        if(!data.session) show("Compte créé. Ouvrez l'e-mail que vous venez de recevoir pour confirmer votre adresse, puis connectez-vous.",true);
      }
    }catch(err){ show(frError(err)); }
    btn.disabled=false;
  };
}
// Bouton « œil » pour voir le mot de passe tapé
const EYE='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.1 6.1C3.6 7.8 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4-.9"/></svg>';
function addEyes(root){
  (root||document).querySelectorAll('input[type="password"]:not([data-eye])').forEach(inp=>{
    inp.dataset.eye="1"; const w=document.createElement("span"); w.className="pwwrap"; inp.parentNode.insertBefore(w,inp); w.appendChild(inp);
    const b=document.createElement("button"); b.type="button"; b.className="pweye"; b.innerHTML=EYE; b.setAttribute("aria-label","Afficher le mot de passe"); w.appendChild(b);
    b.onclick=()=>{ const show=inp.type==="password"; inp.type=show?"text":"password"; b.innerHTML=show?EYE_OFF:EYE;
      b.setAttribute("aria-label",show?"Masquer le mot de passe":"Afficher le mot de passe"); inp.focus({preventScroll:true}); };
  });
}
function renderRecovery(a){
  a.className="wrap";
  a.innerHTML=`<div class="top">${BRAND}</div><div class="auth"><h1>Nouveau mot de passe</h1>
  <form class="form" id="recform"><label class="fld" for="r-pass">Nouveau mot de passe (8 caractères minimum)<input id="r-pass" type="password" autocomplete="new-password"></label>
   <div id="r-mfa" hidden><label class="fld" for="r-code">Code de sécurité (6 chiffres)<input id="r-code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456"></label>
    <p class="hint">Votre compte de l'équipe est protégé par la double authentification : entrez le code affiché dans votre application d'authentification (Google Authenticator, Microsoft Authenticator…). Plus d'accès à cette application ? Demandez à l'administrateur de réinitialiser votre double authentification.</p></div>
   <div id="r-msg"></div><button class="btn full" type="submit">Enregistrer</button></form></div>`;
  addEyes(a);
  // compte de l'équipe avec double authentification : le code est demandé avant de changer le mot de passe
  let needMfa=false, fids=[];
  (async()=>{ try{ const {data:aal}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if(aal&&aal.nextLevel==="aal2"&&aal.currentLevel!=="aal2"){
      const {data:lf}=await sb.auth.mfa.listFactors(); const vf=(lf?.totp||[]).filter(f=>f.status==="verified");
      fids=[...vf.filter(f=>!isTrustFactor(f)),...vf.filter(isTrustFactor)].map(f=>f.id);
      const tr=trustGet();   // ordinateur de confiance : pas besoin de code
      if(tr&&vf.some(f=>f.id===tr.f)){ const v=await sb.auth.mfa.challengeAndVerify({factorId:tr.f,code:await totpCode(tr.s)}); if(!v.error) return; }
      needMfa=true; $("#r-mfa").hidden=false; } }catch(e){ console.error(e); } })();
  $("#recform").onsubmit=async e=>{ e.preventDefault(); const p=$("#r-pass").value, m=$("#r-msg");
    if(p.length<8){ m.innerHTML=`<div class="err">Le mot de passe doit contenir au moins 8 caractères.</div>`; return; }
    if(needMfa){ const code=$("#r-code").value.replace(/\D/g,"");
      if(code.length!==6){ m.innerHTML=`<div class="err">Entrez les 6 chiffres du code de sécurité.</div>`; $("#r-code").focus(); return; }
      let err=null; for(const fid of fids){ ({error:err}=await sb.auth.mfa.challengeAndVerify({factorId:fid,code})); if(!err) break; if(!/invalid|expired/i.test(err.message||"")) break; }
      if(err){ m.innerHTML=`<div class="err">${/invalid|expired/i.test(err.message||"")?"Code incorrect ou expiré. Entrez le code actuellement affiché.":esc(frError(err))}</div>`; return; }
      needMfa=false; $("#r-mfa").hidden=true; }
    const {error}=await sb.auth.updateUser({password:p});
    if(error){ m.innerHTML=`<div class="err">${/AAL2/i.test(error.message||"")?"Entrez d'abord votre code de sécurité (double authentification).":esc(frError(error))}</div>`; if(/AAL2/i.test(error.message||"")){ needMfa=true; $("#r-mfa").hidden=false; } return; }
    markActive(); S.recovery=false; toast("Mot de passe enregistré"); refresh(); };
}
function renderPending(a){
  a.className="wrap";
  a.innerHTML=`<div class="top">${BRAND}<button class="iconbtn" id="logout" aria-label="Se déconnecter" title="Se déconnecter">${IC.user}</button></div>
  <div class="langbar">${langPickerHTML()}</div>
  <h1 class="hello">Bonjour ${esc(S.me.first_name||"")}</h1>
  <div class="promise" style="margin:12px 0 18px;max-width:none"><b>Votre compte est en attente de validation</b><span>Le secrétariat vérifie que vous êtes bien patient du centre. Vous pourrez ensuite envoyer vos demandes. Revenez dans l'app après la validation. Une question ? Appelez le secrétariat au 02 781 18 75.</span></div>
  ${BANNER112}
  ${S.news.length?`<div class="sechead"><h2>Actualités</h2></div><div class="newslist">${S.news.map(n=>newsCard(n,true,true)).join("")}</div>`:""}`;
  $("#logout").onclick=logout; bindLangPicker();
}
function renderBlocked(a){
  a.className="wrap";
  a.innerHTML=`<div class="top">${BRAND}<button class="iconbtn" id="logout" aria-label="Se déconnecter">${IC.user}</button></div>
  <div class="closed"><b>Compte non validé</b><span>Ce compte n'a pas pu être validé. Contactez le secrétariat au 02 781 18 75.</span></div>`;
  $("#logout").onclick=logout;
}
async function logout(reason){ if(typeof reason!=="string") await pushForget(); if(typeof reason!=="string") stripClose(); stopRealtime(); await sb.auth.signOut(); updateBadges(0); const keep=savedLang(); if(keep&&keep!==L) applyLang(keep); S.session=null; S.me=null; S.mfa=null; S.trustList=null; S.scope=null; S.iq=""; S.itype="all"; S.screen="home"; S.cscreen=matchMedia("(min-width:900px)").matches?"dash":"inbox"; try{ localStorage.removeItem("cmpl_last_active"); }catch(e){} render(); if(typeof reason==="string") toast(reason); }

/* =====================================================================
   PATIENT
   ===================================================================== */
const PBAR_SCREENS=["home","reqs","news","account","notifs","absences","help"];
function patientBarHTML(){ const sc=S.screen, nU=S.notifs.filter(n=>n.request_id&&!n.read_at&&n.title!=="Demande bien reçue").length;
  const it=(k,ic,t,n)=>`<button data-pb="${k}" aria-current="${sc===k||(k==="news"&&sc==="news")?"page":"false"}">${ic}<span>${t}</span>${n?`<em class="pbn">${n}</em>`:""}</button>`;
  return `<nav class="pbar" aria-label="Navigation">${it("home",PI.home,"Accueil")}${it("reqs",IC.question,"Demandes",nU)}<button class="pbmid" id="pb-new" aria-label="Nouvelle demande"><b aria-hidden="true">＋</b><span>Nouvelle</span></button>${it("news",IC.news,"Actualités")}${it("account",IC.user,"Moi")}</nav>`; }
function bindPatientBar(){ $$("[data-pb]").forEach(b=>b.onclick=()=>{ S.screen=b.dataset.pb; if(S.screen==="news") S.openNews=null; render(); scrollTo(0,0); }); const nb=$("#pb-new"); if(nb) nb.onclick=openNewSheet; }
function renderPatient(a){
  a.className="wrap";
  const sc=S.screen, bar=PBAR_SCREENS.includes(sc)&&S.me.status==="active";
  document.body.classList.toggle("pbaron",bar);
  _renderPatient(a); bindAnnBanner();
  if(bar){ a.insertAdjacentHTML("beforeend",patientBarHTML()); bindPatientBar(); }
}
function _renderPatient(a){
  const sc=S.screen;
  if(sc==="reqs") return patientReqs(a);
  if(sc==="flow") return patientFlow(a);
  if(sc==="req") return patientReq(a);
  if(sc==="notifs") return patientNotifs(a);
  if(sc==="news") return patientNews(a);
  if(sc==="account") return patientAccount(a);
  if(sc==="help") return patientHelp(a);
  if(sc==="absences") return patientAbsences(a);
  patientHome(a);
  if(!tourDone()) setTimeout(()=>{ if(S.me&&S.me.role==="patient"&&S.screen==="home"&&!tourDone()) openTour(); },400);
}
function topBar(){
  const unread=S.notifs.filter(n=>!n.read_at).length;
  return `<div class="top">${BRAND}<div class="menu"><button class="iconbtn" data-search aria-label="Rechercher">${SI.search}</button><button class="iconbtn" id="help" aria-label="Aide">${IC.help}</button><button class="iconbtn bell" id="bell" aria-label="Notifications">${IC.bell}${unread?`<span class="badge">${unread}</span>`:""}</button><button class="iconbtn" id="acct" aria-label="Mon compte">${AV.get(S.me.id)?avatarHTML(AV.get(S.me.id),"",42):IC.user}</button></div></div>`;
}
function bindTop(){ $("#help").onclick=()=>{S.screen="help";render();scrollTo(0,0)}; $("#bell").onclick=()=>{S.screen="notifs";render()}; $("#acct").onclick=()=>{S.screen="account";render()}; }
function patientAbsences(a){
  const t=todayISO(), list=P.list();
  const specs=[...new Set(list.map(p=>p.specialty))];
  const item=p=>{ const ab=provAbs(p.id), now=ab.find(x=>x.starts<=t);
    return `<details class="faq absprov"><summary><span translate="no">${esc(p.display_name)}</span>${now?`<span class="pill st-encours">Absent(e) en ce moment</span>`:ab.length?`<span class="pill st-wait">Absence prévue</span>`:""}</summary>
      ${ab.length?`<ul>${ab.map(x=>`<li>${esc(absSentence(p.display_name,x))}</li>`).join("")}</ul>`:`<p>Aucune absence prévue dans les 3 prochains mois.</p>`}</details>`; };
  a.innerHTML=`<div class="convhead"><button class="back" id="back" aria-label="Retour">${IC.back}</button><div><h2>Absences des prestataires</h2><small>Cliquez sur un prestataire pour voir ses dates d'absence.</small></div></div>
  <p class="hint absnote">Certains congés peuvent être prévus mais pas encore encodés dans l'application.</p>
  ${specs.map(sp=>`<h3 class="abspec">${esc(sp)}</h3><div class="faqlist">${list.filter(p=>p.specialty===sp).map(item).join("")}</div>`).join("")}
  <section class="card helpcontact"><p>Pour une demande qui ne peut pas attendre, le secrétariat peut vous aider : 02 781 18 75.</p><p class="hint">Urgence vitale : appelez le 112.</p></section>
  <section class="card helpcontact"><h3>Une idée ou un problème avec l'app ?</h3><p>Dites-nous ce qui pourrait être amélioré, ou ce qui ne marche pas.</p><div class="btnrow"><button type="button" class="btn ghost" id="fbopen">💡 Suggestion</button><button type="button" class="btn ghost" id="fbopen2">⚠️ Signaler un problème</button></div></section>`;
  $("#fbopen").onclick=()=>openFeedback("suggestion"); $("#fbopen2").onclick=()=>openFeedback("probleme");
  $("#back").onclick=()=>{S.screen="home";render()};
}
// Annonce en une ligne (accueil) : le détail s'ouvre au toucher
function newsBanner(n){ const poster=n.image_path;
  return `<button class="nban ${n.pinned?"pinned":""}" data-news="${n.id}">${poster?`<img src="${esc(n.image_path)}" alt="">`:`<span class="nbi" aria-hidden="true">📢</span>`}<span class="nbt"><b translate="no" dir="auto">${esc(n.title)}</b><small><span>${esc(n.category)}</span> · <span>${fmt(n.published_at)}</span></small></span><span class="chev" aria-hidden="true">›</span></button>`; }
// « Nouvelle demande » : les 6 choix dans un panneau qui monte du bas
function openNewSheet(){
  const v=document.createElement("div"); v.className="modal sheetmodal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-labelledby","ns-t");
  v.innerHTML=`<div class="sheet"><div class="grab" aria-hidden="true"></div><div class="sheethead"><h2 id="ns-t">Que souhaitez-vous faire ?</h2><button type="button" class="cbtn sm" id="ns-x" aria-label="Fermer">✕</button></div>
    <div class="actions sheetacts">${PATIENT_TYPES.map(k=>[k,TYPES[k]]).map(([k,t])=>{ const off=false; return `<button class="act t-${k}${off?" soon":""}" data-nstart="${k}" ${off?'aria-disabled="true"':""}><div class="ic">${IC[k]}</div><b>${t.title}</b><span>${off?"Bientôt disponible":t.desc}</span></button>`; }).join("")}</div></div>`;
  document.body.appendChild(v); document.body.classList.add("sheeton");
  const close=()=>{ v.classList.add("closing"); document.body.classList.remove("sheeton"); removeEventListener("keydown",esc_); setTimeout(()=>v.remove(),180); };
  const esc_=e=>{ if(e.key==="Escape") close(); }; addEventListener("keydown",esc_);
  v.onclick=e=>{ if(e.target===v) close(); }; v.querySelector("#ns-x").onclick=close;
  v.querySelectorAll("[data-nstart]").forEach(b=>b.onclick=()=>{ if(b.classList.contains("soon")){ toast("Cette fonctionnalité n\'est pas encore disponible."); return; } v.remove(); document.body.classList.remove("sheeton"); removeEventListener("keydown",esc_); startFlow(b.dataset.nstart); });
  v.querySelector("[data-nstart]").focus();
}
function patientHome(a){
  const pinned=S.news.filter(n=>n.pinned), others=S.news.filter(n=>!n.pinned);
  const fk=famKids(), who=S.who&&(S.who==="me"||fk.some(c=>c.id===S.who))?S.who:"all";
  const forWho = x => who==="all" || (who==="me" ? !x.child_id : x.child_id===who);
  const mine=S.reqs.filter(forWho).sort((x,y)=>(x.status==="traite")-(y.status==="traite")||new Date(y.created_at)-new Date(x.created_at));
  const meds=S.meds.filter(forWho);
  const grown=fk.filter(c=>c.status==="active"&&c.age>=CHILD_MAX_AGE), waiting=fk.filter(c=>c.status==="pending");
  const chips=fk.length?`<div class="tabs whochips" role="group" aria-label="Afficher pour">${[["all","Tous"],["me","Moi"],...fk.map(c=>[c.id,c.first_name])].map(([id,l])=>`<button class="tab" data-who="${id}" aria-pressed="${who===id}">${esc(l)}</button>`).join("")}</div>`:"";
  const forTag = x => x.child_id ? ` · pour ${esc(childFirst(x.child_id))}` : "";
  const medsSec=`  <div class="sechead"><h2>${fk.length?"Médicaments":"Mes médicaments"}</h2><small class="hint">Accordés par votre médecin</small></div>
  <div class="list" style="margin-bottom:26px">${meds.length?meds.map(m=>`<div class="medrow"><div class="ic">${IC.prescription}</div><div><b>${esc(m.label)}</b><small>${m.child_id?`Pour ${esc(childFirst(m.child_id))} · `:fk.length?"Pour moi · ":""}Dernière prescription ${fmt(m.last_granted_at)} · ${m.times_granted} fois</small></div><div class="acts"><button class="mini" data-renew="${esc(m.label)}" data-renewkid="${m.child_id||""}">Renouveler</button><button class="linkbtn" style="font-size:12px;color:var(--muted)" data-forget="${m.id}">Retirer</button></div></div>`).join(""):`<div class="empty">Vos médicaments apparaîtront ici après votre première prescription accordée.</div>`}</div>`;
  const eve=new Date().getHours()>=18||new Date().getHours()<5;
  a.innerHTML=`<div class="phero">${topBar()}
  <div class="phello"><div><h1 class="hello">${eve?"Bonsoir":"Bonjour"} ${esc(S.me.first_name||"")}</h1>
  <p class="sub openst ${isOpen(new Date())?"on":""}"><span class="odot" aria-hidden="true"></span>${esc(openStatusText())}</p></div>${eve?MOON_SVG:SUN_SVG}</div></div>
  ${annBannerHTML()}
  ${photosCarouselHTML()}
  ${S.me.news_choice_at?"":`<section class="consent" aria-labelledby="cq"><h2 id="cq">Annonces du centre</h2><p>Souhaitez-vous recevoir une notification pour les annonces importantes du centre (fermetures exceptionnelles, campagnes de vaccination) ?</p><p class="hint">Les réponses à vos demandes vous sont toujours notifiées. Vous pourrez changer d'avis à tout moment dans Notifications.</p><div class="btnrow"><button class="btn" data-consent="1">Oui, me prévenir</button><button class="btn ghost" data-consent="0">Non merci</button></div></section>`}
  <div class="urgent compact">${IC.alert}<div><strong>Urgence vitale : appelez le 112.</strong><br>Les demandes envoyées ici sont lues pendant les heures d'ouverture, pas en urgence.</div></div>
  ${grown.map(c=>`<div class="famnote"><b>${esc(c.first_name)} a ${c.age} ans.</b> Il ou elle doit maintenant créer son propre compte dans l'app pour ses demandes (Créer un compte, avec sa propre adresse e-mail).</div>`).join("")}
  ${waiting.length?`<div class="famnote soft">En attente de validation par le centre : ${waiting.map(c=>esc(c.first_name)).join(", ")}. Vous pourrez ensuite faire des demandes en son nom.</div>`:""}
  ${chips}
  <div class="sechead"><h2>${fk.length?"Demandes":"Mes demandes"}</h2>${mine.length>4?`<button class="linkbtn" id="allreqs">Tout voir (${mine.length})</button>`:""}</div>
  <div class="list">${reqRowsHTML(mine.slice(0,4))}</div>
  <div style="height:22px"></div>
  ${S.news.length?`<div class="sechead"><h2>Actualités</h2>${S.news.length>3?`<button class="linkbtn" id="allnews">Tout voir</button>`:""}</div>
  <div class="nbans" style="margin-bottom:22px">${[...pinned,...others].slice(0,3).map(newsBanner).join("")}</div>`:""}
  ${meds.length?medsSec:""}
  <button class="absrow" id="absbtn">${IC.rdv}<span>Absences des prestataires</span><span aria-hidden="true">›</span></button>
`;
  bindTop(); bindCarousel();
  const ar=$("#allreqs"); if(ar) ar.onclick=()=>{ S.screen="reqs"; render(); scrollTo(0,0); };
  $$("[data-start]").forEach(b=>b.onclick=()=>startFlow(b.dataset.start));
  bindHomeRest();
}
function reqRowsHTML(mine){ const forTag = x => x.child_id ? ` · pour ${esc(childFirst(x.child_id))}` : "";
  return mine.length?mine.map(r=>{const ms=msgsOf(r),last=ms[ms.length-1],unread=S.notifs.some(n=>n.request_id===r.id&&!n.read_at&&n.title!=="Demande bien reçue");
    const prev=r.purged_at?"Contenu effacé":last?(last.from_patient?"Vous : ":"")+msgPreview(last):summaryLine(r.answers);
    return `<button class="row chatrow ${unread?"unread":""}" data-req="${r.id}"><div class="ic t-${r.type}">${IC[r.type]}</div><div><b>${esc(reqWho(r))} · ${TYPES[r.type].label}${forTag(r)}</b><small>${esc(prev)}</small></div><div class="rside"><small>${fmt(last?last.created_at:r.created_at)}</small>${unread?`<span class="dot" aria-label="Nouveau message"></span>`:`<span class="pill st-${stClassP(r)}">${stLabelP(r)}</span>`}</div></button>`}).join(""):`<div class="empty">Aucune demande pour l'instant.<br><small>Touchez ＋ en bas de l'écran pour en faire une.</small></div>`; }
// demandes classées du patient : rangées par mois (le plus récent ouvert)
function pMonthsHTML(done){
  const when=r=>r.closed_at||r.created_at, keys=[...new Set(done.map(r=>String(when(r)).slice(0,7)))].sort().reverse();
  return keys.map((k,i)=>{ const its=done.filter(r=>String(when(r)).slice(0,7)===k), open=(S.pMonth||{})[k]??(i===0);
    const l=new Date(k+"-15").toLocaleDateString(LOC,{month:"long",year:"numeric"});
    return `<button type="button" class="pmonth" data-pmonth="${k}" aria-expanded="${open}"><span>${esc(l.charAt(0).toUpperCase()+l.slice(1))}</span><span><b>${its.length}</b> ${open?"▾":"▸"}</span></button>${open?`<div class="list" style="margin-bottom:10px">${reqRowsHTML(its)}</div>`:""}`; }).join("");
}
function patientReqs(a){
  const fk=famKids(), who=S.who&&(S.who==="me"||fk.some(c=>c.id===S.who))?S.who:"all";
  const forWho = x => who==="all" || (who==="me" ? !x.child_id : x.child_id===who);
  const mine=S.reqs.filter(forWho).sort((x,y)=>(x.status==="traite")-(y.status==="traite")||new Date(y.created_at)-new Date(x.created_at));
  const open=mine.filter(r=>r.status!=="traite"), done=mine.filter(r=>r.status==="traite");
  const chips=fk.length?`<div class="tabs whochips" role="group" aria-label="Afficher pour">${[["all","Tous"],["me","Moi"],...fk.map(c=>[c.id,c.first_name])].map(([id,l])=>`<button class="tab" data-who="${id}" aria-pressed="${who===id}">${esc(l)}</button>`).join("")}</div>`:"";
  a.innerHTML=`<div class="convhead"><div><h2>Mes demandes</h2><small>Vos conversations avec le centre</small></div></div>
  ${chips}
  <div class="list" style="margin-bottom:22px">${reqRowsHTML(open)}</div>
  ${done.length?`<div class="sechead"><h2>Classées</h2></div>${done.length>6?pMonthsHTML(done):`<div class="list">${reqRowsHTML(done)}</div>`}`:""}`;
  $$("[data-who]").forEach(b=>b.onclick=()=>{ S.who=b.dataset.who; render(); });
  $$("[data-pmonth]").forEach(b=>b.onclick=()=>{ (S.pMonth||(S.pMonth={}))[b.dataset.pmonth]=b.getAttribute("aria-expanded")!=="true"; render(); });
  $$("[data-req]").forEach(b=>b.onclick=()=>openRequest(+b.dataset.req));
}
function bindHomeRest(){
  $$("[data-consent]").forEach(b=>b.onclick=async()=>{ const ok=b.dataset.consent==="1";
    if(await run(()=>sb.rpc("set_news_consent",{p_ok:ok}),ok?"Vous serez prévenu des annonces importantes":"C'est noté : pas de notification pour les annonces")){ S.me.news_push=ok; S.me.news_choice_at=new Date().toISOString(); render(); } });
  $$("[data-news]").forEach(b=>b.onclick=()=>{S.openNews=+b.dataset.news;S.screen="news";render();scrollTo(0,0)});
  $("#absbtn").onclick=()=>{S.screen="absences";render();scrollTo(0,0)};
  const an=$("#allnews"); if(an) an.onclick=()=>{S.openNews=null;S.screen="news";render();scrollTo(0,0)};
  $$("[data-renew]").forEach(b=>b.onclick=()=>{ const c=kids().find(k=>k.id===b.dataset.renewkid); startFlow("prescription",[b.dataset.renew], c?kidLabel(c):(kids().length?"Pour moi":null)); });
  $$("[data-who]").forEach(b=>b.onclick=()=>{ S.who=b.dataset.who; render(); });
  $$("[data-forget]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.from("patient_meds").delete().eq("id",+b.dataset.forget),"Retiré de vos médicaments")){ S.meds=S.meds.filter(m=>m.id!==+b.dataset.forget); render(); } });
  $$("[data-req]").forEach(b=>b.onclick=()=>openRequest(+b.dataset.req));
}
async function openRequest(id){
  S.openReq=id; S.screen="req"; render();
  const unread=S.notifs.filter(n=>n.request_id===id&&!n.read_at);
  if(unread.length){ await sb.from("notifications").update({read_at:new Date().toISOString()}).in("id",unread.map(n=>n.id)); unread.forEach(n=>n.read_at=new Date().toISOString()); }
}
function patientNews(a){
  const one=S.openNews?S.news.find(n=>n.id===S.openNews):null;
  a.innerHTML=`<div class="convhead"><button class="back" id="back" aria-label="Retour">${IC.back}</button><div><h2>Actualités</h2><small>Les nouvelles du centre</small></div></div>
  <div class="newslist">${one?newsCard(one,true):S.news.length?S.news.map(n=>`<button class="newsbtn" data-news="${n.id}">${newsCard(n,false)}</button>`).join(""):`<div class="empty">Pas d'actualité en ce moment.</div>`}</div>`;
  $("#back").onclick=()=>{ if(S.openNews){S.openNews=null;render()} else {S.screen="home";render()} };
  $$("[data-news]").forEach(b=>b.onclick=()=>{S.openNews=+b.dataset.news;render();scrollTo(0,0)});
}
function patientNotifs(a){
  a.innerHTML=`<div class="convhead"><button class="back" id="back" aria-label="Retour">${IC.back}</button><div><h2>Notifications</h2></div></div>
  <label class="pref"><input type="checkbox" id="emailnotif" ${S.me.email_notify!==false?"checked":""}><span><b>Me prévenir par e-mail</b><small>Un e-mail court quand le centre vous écrit, sans aucune information médicale : il vous invite simplement à ouvrir l'application.</small></span></label>
  <label class="pref"><input type="checkbox" id="newspush" ${S.me.news_push?"checked":""}><span><b>Annonces importantes du centre</b><small>Fermetures exceptionnelles, campagnes de vaccination. Uniquement si vous cochez cette case. Les réponses à vos demandes restent toujours notifiées.</small></span></label>
  ${pushBlockHTML(false)}
  ${S.notifs.some(n=>!n.read_at)?`<div class="btnrow readall"><button class="btn ghost" id="readall">✓ Tout marquer comme lu</button></div>`:""}
  <div class="list">${S.notifs.length?S.notifs.map(n=>`<button class="row nrow ${n.read_at?"":"unread"}" data-n="${n.id}"><div class="ic">${n.announcement_id?IC.news:IC.bell}</div><div><b>${esc(n.title)}</b><small style="white-space:normal">${esc(n.body)}</small><small>${fmt(n.created_at)}</small></div><span></span></button>`).join(""):`<div class="empty">Aucune notification.</div>`}</div>`;
  $("#back").onclick=()=>{S.screen="home";render()};
  bindPush();
  const ra=$("#readall"); if(ra) ra.onclick=async()=>{ ra.disabled=true; const now=new Date().toISOString();
    if(await run(()=>sb.from("notifications").update({read_at:now}).eq("user_id",S.me.id).is("read_at",null),"Toutes les notifications sont marquées comme lues")){ S.notifs.forEach(n=>{ if(!n.read_at) n.read_at=now; }); render(); } else ra.disabled=false; };
  $("#emailnotif").onchange=async e=>{ const v=e.target.checked; if(await run(()=>sb.from("profiles").update({email_notify:v}).eq("id",S.me.id),v?"Vous serez prévenu par e-mail":"Plus d'e-mail de notification")) S.me.email_notify=v; else e.target.checked=!v; };
  $("#newspush").onchange=async e=>{ const v=e.target.checked; if(await run(()=>sb.rpc("set_news_consent",{p_ok:v}),v?"Annonces activées":"Annonces désactivées")){ S.me.news_push=v; S.me.news_choice_at=new Date().toISOString(); } else e.target.checked=!v; };
  $$("[data-n]").forEach(b=>b.onclick=async()=>{ const n=S.notifs.find(x=>x.id===+b.dataset.n);
    if(!n.read_at){ await sb.from("notifications").update({read_at:new Date().toISOString()}).eq("id",n.id); n.read_at=new Date().toISOString(); }
    if(n.request_id) openRequest(n.request_id); else if(n.announcement_id){ S.openNews=n.announcement_id; S.screen="news"; render(); } else render(); });
}
/* ---------- visite guidée et aide (patients) ---------- */
const TOUR_ALL=[
 {ic:"bell",t:"Bienvenue dans l'app du Centre Médical Prince de Liège",x:"Découvrez en une minute tout ce que vous pouvez faire avec l'app. Touchez « Suivant »."},
 {ic:"rdv",t:"Demander un rendez-vous",x:"Choisissez le type de consultation et le motif. Le secrétariat vous propose ensuite un moment, directement dans la conversation."},
 {ic:"question",t:"Poser une question",x:"Écrivez à un prestataire du centre : par message, photo ou message vocal. Réponse dans les 24 à 72 heures, pendant les heures d'ouverture."},
 {ic:"prescription",t:"Renouveler un médicament",x:"Choisissez votre traitement habituel. Si le médecin accepte, la prescription est électronique : votre pharmacien la retrouve avec votre carte d'identité."},
 {ic:"document",t:"Documents, résultats et rapports",x:"Envoyez un résultat ou un courrier, signalez un examen dont vous attendez le résultat, ou demandez un rapport médical."},
 {ic:"bell",t:"Vos réponses",x:"Les réponses arrivent dans « Mes demandes ». La cloche en haut vous prévient des nouveautés. Activez les notifications pour être prévenu même quand l'app est fermée."},
 {ic:"user",t:"Ma famille et mon compte",x:"Dans Mon compte (en haut à droite) : ajoutez vos enfants de moins de 16 ans pour faire des demandes en leur nom, et choisissez la langue de l'app."},
 {ic:"alert",t:"Important : pas pour les urgences",x:"L'app n'est pas faite pour les urgences. Urgence vitale : appelez le 112. Pour une question urgente pendant les heures d'ouverture, appelez le centre au 02 781 18 75."}
];
const tourKey = () => "cmpl_tour_"+(S.me?.id||"");
function tourDone(){ if(!S.me||S.me.status!=="active"||S.me.tour_done_at) return true; try{ return localStorage.getItem(tourKey())==="1"; }catch(e){ return false; } }
function markTourDone(){ if(!S.me) return; const now=new Date().toISOString(); S.me.tour_done_at=S.me.tour_done_at||now;
  try{ localStorage.setItem(tourKey(),"1"); }catch(e){}
  sb.from("profiles").update({tour_done_at:now}).eq("id",S.me.id).then(()=>{},()=>{}); }
function openTour(){
  if(document.querySelector(".tour")) return;
  const TOUR=TOUR_ALL;
  let i=0; const v=document.createElement("div"); v.className="tour"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-label","Visite guidée");
  const close=()=>{ markTourDone(); v.remove(); removeEventListener("keydown",key); };
  const key=e=>{ if(e.key==="Escape") close(); else if(e.key==="ArrowRight"&&i<TOUR.length-1){ i++; paint(); } else if(e.key==="ArrowLeft"&&i>0){ i--; paint(); } };
  const paint=()=>{ const st=TOUR[i], last=i===TOUR.length-1;
    v.innerHTML=`<div class="tourbox"><button type="button" class="linkbtn tourskip" id="t-skip">${last?"Fermer":"Passer"}</button>
     <div class="touric ${st.ic==="alert"?"warn":""}">${IC[st.ic]||IC.bell}</div>
     <h2>${esc(st.t)}</h2><p>${esc(st.x)}</p>
     <div class="tourdots" aria-hidden="true">${TOUR.map((_,k)=>`<span class="${k===i?"on":""}"></span>`).join("")}</div>
     <p class="hint tourstep">Étape ${i+1} sur ${TOUR.length}</p>
     <div class="btnrow">${i?`<button type="button" class="btn ghost" id="t-prev">Précédent</button>`:""}<button type="button" class="btn" id="t-next">${last?"C'est parti":"Suivant"}</button></div>
     ${last?`<p class="hint">Vous pouvez revoir cette visite à tout moment : bouton Aide (?) en haut de l'écran.</p>`:""}</div>`;
    v.querySelector("#t-skip").onclick=close;
    const pv=v.querySelector("#t-prev"); if(pv) pv.onclick=()=>{ i--; paint(); };
    v.querySelector("#t-next").onclick=()=>{ if(last) close(); else { i++; paint(); } };
    v.querySelector("#t-next").focus(); };
  paint(); document.body.appendChild(v); addEventListener("keydown",key);
}
// Aide patient : questions fréquentes par thème, avec recherche et boutons d'action
const HELP_THEMES=[
 ["Rendez-vous",[
  ["Comment prendre un rendez-vous ?","Pour une consultation habituelle, réservez en ligne sur Rosa. Vous pouvez aussi faire une demande « Rendez-vous » dans l'app : le centre vous propose un créneau. Pour une urgence du jour, appelez le centre au 02 781 18 75.",[["Demander un rendez-vous","rdv"],["Réserver sur Rosa","rosa"]],"rdv rendez vous consultation rosa medecin docteur creneau dispo"],
  ["Comment annuler ou déplacer un rendez-vous ?","Un rendez-vous pris sur Rosa s'annule ou se déplace dans Rosa, avec le lien de l'e-mail de confirmation. Sinon, appelez le centre au moins 24 heures à l'avance pour libérer la place.",[["Réserver sur Rosa","rosa"],["Appeler le centre","tel"]],"annuler annulation deplacer decaler reporter empeche venir"],
  ["J'ai besoin d'un rendez-vous aujourd'hui","Les rendez-vous d'urgence du jour ne se réservent pas en ligne : appelez le centre dès 9 h au 02 781 18 75.",[["Appeler le centre","tel"]],"urgent aujourd hui vite urgence jour meme"]]],
 ["Médicaments",[
  ["Comment renouveler mes médicaments ?","Faites une demande « Prescription » et choisissez vos médicaments. Le médecin accepte ou refuse chaque médicament. L'ordonnance électronique est ensuite disponible en pharmacie avec votre carte d'identité.",[["Demander une prescription","prescription"]],"renouveler renouvellement ordonnance prescription medicament medoc traitement pilule pharmacie"],
  ["La pharmacie ne trouve pas mon ordonnance","Vérifiez dans « Mes demandes » que votre demande est traitée et que le médicament a été accepté. La pharmacie lit l'ordonnance électronique avec votre carte d'identité. Si le problème continue, appelez le centre.",[["Voir mes demandes","reqs"],["Appeler le centre","tel"]],"pharmacie pharmacien trouve ordonnance recipe"]]],
 ["Résultats et documents",[
  ["Comment recevoir mes résultats ?","Faites une demande « Résultats » : indiquez l'examen et qui l'a demandé. Si c'est un médecin hors du centre, choisissez le médecin du centre qui vous recontactera. Il vous répond dans l'app ou vous propose un rendez-vous si nécessaire.",[["Demander mes résultats","resultats"]],"resultat analyse prise sang labo radio echographie scanner irm examen"],
  ["Rapport pour la mutuelle, l'employeur, une assurance","Faites une demande « Rapport » : indiquez pour qui et pour quand, et joignez le formulaire s'il y en a un.",[["Demander un rapport","rapport"]],"rapport mutuelle medecin conseil employeur travail incapacite assurance formulaire"],
  ["Certificat, attestation ou autre document","Faites une demande « Document ». L'équipe vous dira si une consultation est nécessaire.",[["Faire une demande de document","document"]],"certificat attestation papier document ecole sport justificatif"]]],
 ["Mon compte et l'app",[
  ["Mon compte n'est pas encore validé","Après l'inscription, le secrétariat vérifie que vous êtes bien patient du centre, pendant les heures d'ouverture. Vous pourrez ensuite envoyer vos demandes.",[["Appeler le centre","tel"]],"compte valide validation inscription inscrit attente active"],
  ["J'ai oublié mon mot de passe","Sur l'écran de connexion, touchez « Mot de passe oublié ? » et suivez le lien reçu par e-mail.",[],"mot passe oublie password connexion connecter identifiant login"],
  ["Comment faire une demande pour mon enfant ?","Dans Mon compte, rubrique « Ma famille », ajoutez votre enfant. Après validation par le centre, vous pourrez faire des demandes en son nom.",[["Ouvrir Mon compte","account"]],"enfant fils fille bebe famille ajouter parent"],
  ["Pourquoi je ne peux pas écrire dans la conversation ?","Le centre vous répond dans la conversation. Vous pourrez y écrire si l'équipe vous pose une question. Pour autre chose, faites une nouvelle demande.",[],"ecrire repondre message envoyer conversation bloque"],
  ["Je ne reçois pas les notifications","Sur l'écran d'accueil, touchez « Notifications sur cet appareil » et acceptez. Si c'est bloqué : Réglages du téléphone, puis CMPL, puis Notifications.",[["Retour à l'accueil","home"]],"notification notif alerte prevenu"],
  ["Dans combien de temps aurai-je une réponse ?","À la fin de chaque demande, vous indiquez pour quand vous souhaitez une réponse. L'équipe décide ensuite du délai en fonction du contenu de votre demande : en général dans les 24 heures pour « Le plus tôt possible » et dans les 72 heures pour « Dans les prochains jours ». Ces délais comptent uniquement les heures d'ouverture du centre.",[],"delai temps reponse attendre quand combien"],
  ["Qui lit mes messages ?","Uniquement l'équipe du centre : le prestataire concerné et le secrétariat. Vos données restent en Europe, sont protégées et ne sont jamais vendues.",[],"qui lit confidentiel donnees prive securite"],
  ["Une conversation a disparu, pourquoi ?","Pour protéger vos données, les conversations sont effacées 7 jours après leur clôture. Vous recevez un rappel 2 jours avant : ouvrez-la et touchez « Enregistrer la conversation (PDF) » si vous souhaitez la garder.",[],"disparu efface supprime conversation historique pdf"],
  ["Comment changer la langue de l'app ?","Dans Mon compte, rubrique « Langue de l'application ». Les messages du centre restent écrits en français.",[["Ouvrir Mon compte","account"]],"langue language taal anglais neerlandais turc arabe traduction"],
  ["Comment supprimer mon compte ?","Dans Mon compte, rubrique « Mes données ». Vous pouvez aussi y télécharger une copie de vos données.",[["Ouvrir Mon compte","account"]],"supprimer effacer compte donnees copie"]]],
 ["Infos pratiques",[
  ["Puis-je utiliser l'app en cas d'urgence ?","Non. Urgence vitale : appelez le 112. Pour une question urgente pendant les heures d'ouverture, appelez le centre au 02 781 18 75.",[["Appeler le centre","tel"]],"urgence urgent grave"],
  ["Quels sont les horaires du centre ?","Du lundi au vendredi, de 9 h à 19 h.",[["Appeler le centre","tel"]],"horaire heure ouvert ouverture ferme samedi dimanche weekend"],
  ["Où se trouve le centre ?","Centre Médical Prince de Liège, 21-23 rue du Potaerdenberg, 1070 Anderlecht.",[["Voir l'itinéraire","map"]],"adresse ou situe trouver acces itineraire venir plan"]]]
];
const helpVisible=it=>S.guided||!/^Pourquoi je ne peux pas écrire/.test(it[0]);
const FAQ=HELP_THEMES.flatMap(([,items])=>items.map(([q,r])=>[q,r]));
const helpNorm=x=>String(x||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9 ]/g," ");
const HELP_STOP=new Set("je j me mon ma mes le la les un une des de du d pour comment est ce que qui quoi faire peux puis il elle on a au aux et ou en y pas plus avec sur dans".split(" "));
const helpLev=(a,b)=>{ if(Math.abs(a.length-b.length)>1) return 9; let p=[...Array(b.length+1).keys()]; for(let i=1;i<=a.length;i++){ const c=[i]; for(let j=1;j<=b.length;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c; } return p[b.length]; };
function helpSearch(q){
  const words=helpNorm(tr(q)).split(/\s+/).filter(w=>w.length>1&&!HELP_STOP.has(w)), qn=helpNorm(q).split(/\s+/).filter(w=>w.length>1&&!HELP_STOP.has(w));
  const all=[...new Set([...words,...qn])]; if(!all.length) return null;
  const out=[];
  HELP_THEMES.forEach(([,items])=>items.filter(helpVisible).forEach(it=>{ const hay=helpNorm(`${it[0]} ${it[1]} ${it[3]||""} ${tr(it[0])} ${tr(it[1])}`).split(/\s+/);
    let sc=0; all.forEach(w=>{ if(hay.includes(w)) sc+=2; else if(w.length>3&&hay.some(h=>h.length>3&&(h.startsWith(w)||w.startsWith(h)||(w.length>4&&helpLev(w,h)<=1)))) sc+=1; });
    if(sc) out.push([sc,it]); }));
  return out.sort((x,y)=>y[0]-x[0]).slice(0,5).map(x=>x[1]);
}
function helpItemHTML(it,open){ const [q,r,acts]=it;
  return `<details class="faq"${open?" open":""}><summary>${esc(q)}</summary><p>${esc(r)}</p>${acts&&acts.length?`<div class="btnrow faqacts">${acts.map(([l,k])=>`<button type="button" class="btn ghost small" data-helpact="${k}">${esc(l)}</button>`).join("")}</div>`:""}</details>`; }
function helpAct(k){
  if(["rdv","prescription","resultats","rapport","document"].includes(k)) return startFlow(k);
  if(k==="rosa") return window.open("https://rosa.be/fr/org/org-el-mourad/","_blank","noopener");
  if(k==="tel") { location.href="tel:+3227811875"; return; }
  if(k==="map") return window.open("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent("21-23 rue du Potaerdenberg, 1070 Anderlecht"),"_blank","noopener");
  if(["reqs","account","home"].includes(k)){ S.screen=k; render(); scrollTo(0,0); }
}
function patientHelp(a){
  const q=S.helpQ||"", res=q.trim()?helpSearch(q):null;
  a.innerHTML=`<div class="convhead"><button class="back" id="back" aria-label="Retour">${IC.back}</button><div><h2>Aide</h2><small>Questions fréquentes</small></div></div>
  <input id="helpq" class="helpq" type="search" placeholder="Rechercher : ordonnance, mot de passe, horaires…" aria-label="Rechercher dans l'aide" value="${esc(q)}">
  <div id="helpres">${res?(res.length?`<div class="faqlist">${res.map((it,i)=>helpItemHTML(it,i===0)).join("")}</div>`:`<div class="empty">Aucune réponse trouvée. Choisissez un thème ci-dessous ou appelez le secrétariat.</div>`):""}</div>
  ${HELP_THEMES.map(([th,items])=>`<h3 class="helpth">${esc(th)}</h3><div class="faqlist">${items.filter(helpVisible).map(it=>helpItemHTML(it,false)).join("")}</div>`).join("")}
  <section class="card helptour"><h3>Visite guidée</h3><p class="hint">Revoyez en une minute ce que l'app peut faire pour vous.</p><button class="btn" id="tourgo">Revoir la visite guidée</button></section>
  <section class="card helpcontact"><h3>Une autre question ?</h3><p>Appelez le secrétariat pendant les heures d'ouverture du centre : <a href="tel:+3227811875" translate="no">02 781 18 75</a></p><p class="hint">Urgence vitale : appelez le 112.</p></section>
  <section class="card helpcontact"><h3>Une idée ou un problème avec l'app ?</h3><p>Dites-nous ce qui pourrait être amélioré, ou ce qui ne marche pas.</p><div class="btnrow"><button type="button" class="btn ghost" id="fbopen">💡 Suggestion</button><button type="button" class="btn ghost" id="fbopen2">⚠️ Signaler un problème</button></div></section>`;
  $("#fbopen").onclick=()=>openFeedback("suggestion"); $("#fbopen2").onclick=()=>openFeedback("probleme");
  $("#back").onclick=()=>{S.screen="home";S.helpQ="";render()};
  $("#tourgo").onclick=()=>openTour();
  const hq=$("#helpq"); let t; hq.oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ S.helpQ=hq.value; const r=hq.value.trim()?helpSearch(hq.value):null;
    const box=$("#helpres"); box.innerHTML=r?(r.length?`<div class="faqlist">${r.map((it,i)=>helpItemHTML(it,i===0)).join("")}</div>`:`<div class="empty">Aucune réponse trouvée. Choisissez un thème ci-dessous ou appelez le secrétariat.</div>`):""; },200); };
  a.onclick=e=>{ const b=e.target.closest("[data-helpact]"); if(b){ e.preventDefault(); helpAct(b.dataset.helpact); } };
}
function patientAccount(a){
  const m=S.me;
  a.innerHTML=`<div class="convhead"><button class="back" id="back" aria-label="Retour">${IC.back}</button><div><h2>Mon compte</h2><small>${esc(S.session.user.email)}</small></div></div>
  <button type="button" class="absrow helprow" data-cs-help>${IC.help}<span>Aide et questions fréquentes</span>${IC.chev||"›"}</button>
  <button type="button" class="absrow helprow" id="fbopen">${SI.idea}<span>Une idée ou un problème avec l'app ?</span>${IC.chev||"›"}</button>
  <section class="card langcard"><h3>Langue de l'application</h3><p class="hint">Les messages restent écrits par le centre en français.</p>${langPickerHTML()}</section>
  ${textSizeHTML()}${themeHTML()}
  ${photoCardHTML("Facultatif. Visible uniquement par vous et par l'équipe du centre, pour vous reconnaître.")}
  ${m.status==="active"?familyCardHTML():""}
  ${contactsCardHTML()}
  <form class="form acct" id="acctform" style="margin-top:12px">
   <div class="row2"><label class="fld" for="a-first">Prénom<input id="a-first" value="${esc(m.first_name)}"></label><label class="fld" for="a-last">Nom<input id="a-last" value="${esc(m.last_name)}"></label></div>
   <div class="row2"><label class="fld" for="a-birth">Date de naissance<input id="a-birth" type="date" value="${esc(m.birth_date||"")}"></label><label class="fld" for="a-phone">Téléphone<input id="a-phone" type="tel" value="${esc(m.phone)}"></label></div>
   <button class="btn" type="submit">Enregistrer</button>
  </form>
  <div style="margin-top:14px">${PRIVACY}</div>
  <section class="card mydata"><h3>Mes données</h3>
   <p class="hint">Téléchargez une copie de vos données (compte, demandes, messages, médicaments), ou supprimez votre compte et tout son contenu.</p>
   <div class="btnrow"><button class="btn ghost" id="export">Télécharger mes données</button><button class="btn ghost danger" id="delask">Supprimer mon compte</button></div>
   <div id="delbox" hidden><p><b>Suppression définitive.</b> Votre compte, vos demandes, messages, pièces jointes et médicaments enregistrés dans l'app seront effacés. Cela ne supprime pas votre dossier médical au centre, conservé selon la loi.</p>
    <label class="fld" for="delconf">Pour confirmer, tapez SUPPRIMER<input id="delconf" autocomplete="off"></label>
    <div class="btnrow"><button class="btn danger" id="delgo" disabled>Supprimer définitivement</button><button class="linkbtn" id="delno">Annuler</button></div></div>
  </section>
  <div class="btnrow" style="margin-top:18px"><button class="btn ghost" id="logout">Se déconnecter</button></div>
  ${versionHTML()}`;
  $("#back").onclick=()=>{S.cdraft=null;S.screen="home";render()};
  $("#fbopen").onclick=()=>openFeedback();
  $("#logout").onclick=logout;
  $("#export").onclick=exportMyData;
  $("#delask").onclick=()=>{ $("#delbox").hidden=false; $("#delconf").focus(); };
  $("#delno").onclick=()=>{ $("#delbox").hidden=true; $("#delconf").value=""; $("#delgo").disabled=true; };
  $("#delconf").oninput=e=>{ $("#delgo").disabled=e.target.value.trim().toUpperCase()!=="SUPPRIMER"; };
  $("#delgo").onclick=async e=>{ e.target.disabled=true;
    if(await run(()=>sb.rpc("delete_my_account"))){ await logout("Votre compte et ses données ont été supprimés."); } else e.target.disabled=false; };
  bindPhotoCard(); bindFamily(); bindLangPicker(); bindContacts(); bindTextSize(); bindTheme();
  $("#acctform").onsubmit=async e=>{ e.preventDefault();
    const upd={first_name:$("#a-first").value.trim(),last_name:$("#a-last").value.trim(),birth_date:$("#a-birth").value||null,phone:$("#a-phone").value.trim()};
    if(await run(()=>sb.from("profiles").update(upd).eq("id",m.id),"Enregistré")) Object.assign(S.me,upd); };
}

/* ----- Autres contacts (Mon compte) : autre numéro, personne à contacter, informations pratiques ----- */
const LIENS=["Conjoint(e)","Parent","Enfant","Frère ou sœur","Ami(e) ou voisin(e)","Aide ou soignant(e) à domicile","Autre"];
function contactsCardHTML(){
  const C=S.cdraft||(S.cdraft={list:JSON.parse(JSON.stringify(S.me.extra_contacts||[])),note:S.me.contact_note||""});
  const row=(c,i)=>`<div class="crow" data-ci="${i}">
    <label class="fld">Type<select data-cf="type"><option value="tel" ${c.type!=="personne"?"selected":""}>Autre numéro de téléphone</option><option value="personne" ${c.type==="personne"?"selected":""}>Personne à contacter</option></select></label>
    ${c.type==="personne"?`<div class="row2"><label class="fld">Nom de la personne<input data-cf="nom" maxlength="80" value="${esc(c.nom||"")}" autocomplete="off"></label>
    <label class="fld">Lien<select data-cf="lien">${LIENS.map(l=>`<option value="${esc(l)}" ${c.lien===l?"selected":""}>${esc(l)}</option>`).join("")}</select></label></div>`:""}
    <div class="crow2"><label class="fld">Téléphone<input data-cf="tel" type="tel" maxlength="30" value="${esc(c.tel||"")}" placeholder="04xx xx xx xx"></label><button type="button" class="linkbtn" data-crm="${i}">Retirer</button></div></div>`;
  return `<section class="card contacts" id="contacts"><h3>Autres contacts</h3>
   <p class="hint">Facultatif. Un autre numéro où vous joindre, ou une personne à prévenir. Visible uniquement par l'équipe du centre.</p>
   ${C.list.map(row).join("")}
   ${C.list.length<5?`<button type="button" class="btn ghost" id="c-add">+ Ajouter un numéro ou une personne</button>`:`<p class="hint">5 contacts maximum.</p>`}
   <label class="fld" style="margin-top:12px">Informations pratiques<textarea id="c-note" rows="2" maxlength="500" placeholder="Ex. joignable seulement après 17 h, parle mieux néerlandais, sonner chez le voisin…">${esc(C.note)}</textarea></label>
   <p class="hint">N'indiquez pas d'informations médicales ici.</p>
   <div class="btnrow"><button type="button" class="btn" id="c-save">Enregistrer les contacts</button></div></section>`;
}
function bindContacts(){
  const C=S.cdraft; if(!$("#contacts")) return;
  const again=()=>{ render(); setTimeout(()=>$("#contacts")?.scrollIntoView({block:"start"}),30); };
  $$("#contacts [data-ci]").forEach(r=>{ const c=C.list[+r.dataset.ci];
    r.querySelectorAll("[data-cf]").forEach(f=>{ f.oninput=f.onchange=()=>{ c[f.dataset.cf]=f.value; if(f.dataset.cf==="type"){ if(c.type==="personne"&&!c.lien) c.lien=LIENS[0]; again(); } }; }); });
  $$("[data-crm]").forEach(b=>b.onclick=()=>{ C.list.splice(+b.dataset.crm,1); again(); });
  const ad=$("#c-add"); if(ad) ad.onclick=()=>{ C.list.push({type:"tel",tel:""}); again(); };
  $("#c-note").oninput=e=>{ C.note=e.target.value; };
  $("#c-save").onclick=async()=>{
    const list=C.list.map(c=>c.type==="personne"?{type:"personne",nom:(c.nom||"").trim(),lien:c.lien||"Autre",tel:(c.tel||"").trim()}:{type:"tel",tel:(c.tel||"").trim()});
    if(list.some(c=>!c.tel)) return toast("Indiquez un numéro de téléphone pour chaque ligne.");
    if(list.some(c=>c.type==="personne"&&!c.nom)) return toast("Indiquez le nom de chaque personne à contacter.");
    const upd={extra_contacts:list,contact_note:C.note.trim()||null};
    if(await run(()=>sb.from("profiles").update(upd).eq("id",S.me.id),"Contacts enregistrés")){ Object.assign(S.me,upd); S.cdraft=null; again(); } };
}

/* ----- Ma famille (Mon compte) ----- */
function familyCardHTML(){
  const F=S.family||{parents:[],children:[],invites:[],sent:[]}, others=(F.parents||[]).filter(p=>!p.me);
  const st=c=>c.status==="pending"?`<span class="pill st-encours">En attente de validation</span>`:c.status==="blocked"?`<span class="pill st-traite">Non validé</span>`:c.age>=CHILD_MAX_AGE?`<span class="pill st-traite">${c.age} ans : propre compte</span>`:`<span class="pill st-reply">Validé</span>`;
  return `<section class="card family" id="family"><h3>Ma famille</h3>
   <p class="hint">Ajoutez vos enfants de moins de 16 ans pour faire des demandes en leur nom (rendez-vous, questions, prescriptions…). Le centre vérifie chaque enfant avant la première demande. À 16 ans, l'enfant crée son propre compte.</p>
   ${(F.invites||[]).map(i=>`<div class="famnote"><b>${esc(i.from||"Un parent")}</b> vous invite à suivre ensemble les demandes de vos enfants.<div class="btnrow"><button class="btn" data-inv="${i.id}" data-acc="1">Accepter</button><button class="btn ghost" data-inv="${i.id}" data-acc="0">Refuser</button></div></div>`).join("")}
   ${famKids().length?`<div class="list">${famKids().map(c=>`<div class="medrow"><div class="ic">${IC.user}</div><div><b>${esc(c.first_name+" "+c.last_name)}</b><small>Né(e) le ${fmtDate(c.birth_date)}</small></div><div class="acts">${st(c)}<button class="linkbtn" style="font-size:12px;color:var(--muted)" data-rmkid="${c.id}">Retirer</button></div></div>`).join("")}</div>`:""}
   <details class="famadd" ${famKids().length?"":"open"}><summary>Ajouter un enfant</summary>
    <div class="row2"><label class="fld">Prénom<input id="k-first" autocomplete="off"></label><label class="fld">Nom<input id="k-last" value="${esc(S.me.last_name||"")}" autocomplete="off"></label></div>
    <label class="fld">Date de naissance<input id="k-birth" type="date"></label>
    <div class="btnrow"><button class="btn" id="k-add">Ajouter</button></div></details>
   <h4>Autre parent</h4>
   ${others.length?`<p>${others.map(p=>`<b>${esc(`${p.first_name||""} ${p.last_name||""}`.trim()||"Autre parent")}</b>`).join(", ")} suit aussi les demandes des enfants.</p><button class="linkbtn" id="f-leave">Quitter cette famille</button>`
   :`<p class="hint">L'autre parent peut suivre les demandes des enfants avec son propre compte (validé). Indiquez l'adresse e-mail de son compte : il recevra une invitation.</p>
    <div class="row2"><label class="fld">E-mail de l'autre parent<input id="f-email" type="email" autocomplete="off"></label><div class="btnrow" style="align-self:end"><button class="btn ghost" id="f-invite">Inviter</button></div></div>
    ${(F.sent||[]).length?`<p class="hint">Invitation envoyée ${fmt(F.sent[F.sent.length-1].created_at)}, en attente de réponse.</p>`:""}`}
  </section>`;
}
function bindFamily(){
  if(!$("#family")) return;
  const reload=async()=>{ await loadPatient(); render(); setTimeout(()=>$("#family")?.scrollIntoView({block:"start"}),50); };
  $("#k-add").onclick=async e=>{ const f=$("#k-first").value.trim(), l=$("#k-last").value.trim(), b=$("#k-birth").value;
    if(!f||!l||!b) return toast("Indiquez le prénom, le nom et la date de naissance.");
    e.target.disabled=true;
    if(await run(()=>sb.rpc("add_child",{p_first:f,p_last:l,p_birth:b}),"Enfant ajouté : le centre va le valider")) await reload(); else e.target.disabled=false; };
  $$("[data-rmkid]").forEach(b=>b.onclick=async()=>{ const c=famKids().find(x=>x.id===b.dataset.rmkid);
    if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent=`Retirer ${c?.first_name||""} ? Confirmer`; b.style.color="var(--danger)"; return; }
    if(await run(()=>sb.rpc("remove_child",{p_child:b.dataset.rmkid}),"Retiré de votre famille")) await reload(); });
  $$("[data-inv]").forEach(b=>b.onclick=async()=>{ const ok=b.dataset.acc==="1";
    if(await run(()=>sb.rpc("respond_family_invite",{p_id:+b.dataset.inv,p_accept:ok}),ok?"Vous suivez maintenant les demandes de vos enfants":"Invitation refusée")) await reload(); });
  const inv=$("#f-invite"); if(inv) inv.onclick=async()=>{ const em=$("#f-email").value.trim(); if(!/^\S+@\S+\.\S+$/.test(em)) return toast("Indiquez une adresse e-mail valide.");
    const r=await run(()=>sb.rpc("invite_coparent",{p_email:em})); if(r){ toast(r.data||"Invitation envoyée"); await reload(); } };
  const lv=$("#f-leave"); if(lv) lv.onclick=async()=>{ if(lv.dataset.sure!=="1"){ lv.dataset.sure="1"; lv.textContent="Vous ne verrez plus les demandes des enfants. Confirmer ?"; lv.style.color="var(--danger)"; return; }
    if(await run(()=>sb.rpc("leave_family"),"Vous avez quitté la famille")) await reload(); };
}

// Droit d'accès et de portabilité : copie lisible de toutes les données du compte
async function exportMyData(){
  await loadPatient();
  const strip=r=>({ demande:r.id, type:TYPES[r.type]?.label||r.type, envoyee_le:r.created_at, statut:stLabelP(r), cloturee_le:r.closed_at, effacee_le:r.purged_at,
    destinataire:reqWho(r), reponses:Object.fromEntries(Object.entries(r.answers||{}).filter(([k])=>!HIDDEN_KEYS.has(k)).map(([k,v])=>[LABELS[k]||k,v])),
    medicaments:(r.request_items||[]).map(i=>({medicament:i.label,boites:i.quantity||1,decision:i.decision})),
    messages:msgsOf(r).map(m=>({de:m.from_patient?"Vous":m.author_label,le:m.created_at,texte:m.body,pieces_jointes:(m.attachments||[]).map(a=>({type:a.kind,nom:a.name,taille_octets:a.size}))})) });
  const data={ exporte_le:new Date().toISOString(), source:"Application du Centre Médical Prince de Liège (app.cmpl.be)",
    compte:{ email:S.session.user.email, prenom:S.me.first_name, nom:S.me.last_name, date_de_naissance:S.me.birth_date, telephone:S.me.phone,
      autres_contacts:S.me.extra_contacts||[], informations_pratiques:S.me.contact_note||null, cree_le:S.me.created_at, valide_le:S.me.approved_at,
      photo_de_profil:AV.get(S.me.id)?"oui (visible dans Mon compte)":"non", notifications_annonces:S.me.news_push, choix_annonces_le:S.me.news_choice_at },
    ma_famille:S.family?{parents:(S.family.parents||[]).map(p=>`${p.first_name||""} ${p.last_name||""}`.trim()),enfants:famKids().map(c=>({prenom:c.first_name,nom:c.last_name,date_de_naissance:c.birth_date,statut:c.status}))}:null,
    demandes:S.reqs.map(r=>({...strip(r),pour:r.child_id?childFirst(r.child_id):"moi"})), mes_medicaments:S.meds.map(m=>({medicament:m.label,derniere_prescription:m.last_granted_at,fois:m.times_granted})),
    notifications:S.notifs.map(n=>({titre:n.title,texte:n.body,le:n.created_at,lue_le:n.read_at})),
    note:"Le contenu des photos, documents et messages vocaux peut être ouvert dans l'app et enregistré depuis chaque conversation." };
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=document.createElement("a"); a.href=url; a.download=`mes-donnees-cmpl-${new Date().toISOString().slice(0,10)}.json`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),5000); toast("Vos données ont été téléchargées");
}

/* ----- formulaire guidé ----- */
function startFlow(k, preset, pour){ (S.flowFiles||[]).forEach(f=>f.url&&URL.revokeObjectURL(f.url)); S.flowFiles=[]; S.flow=k; S.answers=pour&&kids().length?{pour}:{}; S.drug={q:"",basket:preset?[...preset]:[],manual:false}; S.screen="flow"; render(); scrollTo(0,0); }
const activeSteps = () => FLOWS[S.flow].flatMap(s=>guidedOn()&&("g" in s)?(s.g==null?[]:[].concat(s.g)):[s]).filter(s=>!s.when||s.when(S.answers));
function patientFlow(a){
  const steps=activeSteps();
  let html=`<div class="convhead"><button class="back" id="back" aria-label="Retour">${IC.back}</button><div><h2>${TYPES[S.flow].title}</h2><small>Questions guidées</small></div></div><div class="thread">`;
  let current=null;
  for(const s of steps){
    if(s.kind==="note"){ continue; }
    html+=`<div class="bub bot">${esc(qText(s))}</div>`;
    if(s.id in S.answers){ html+=`<div class="bub me">${esc(S.answers[s.id]||"(pas de précision)")}</div><button class="edit" data-edit="${s.id}">Modifier</button>`; }
    else { current=s; break; }
  }
  if(!current) steps.filter(s=>s.kind==="note").forEach(s=>{ const q=typeof s.q==="function"?s.q(S.answers):s.q; if(q) html+=`<div class="bub bot note">${esc(q)}</div>`; });
  html+=`</div>`;
  html+= current ? answerUI(current) : summaryUI();
  a.innerHTML=html;
  $("#back").onclick=()=>{S.screen="home";render()};
  $$("[data-edit]").forEach(b=>b.onclick=()=>{ const ids=steps.map(s=>s.id); ids.slice(ids.indexOf(b.dataset.edit)).forEach(id=>delete S.answers[id]); render(); });
  if(current) bindAnswer(current); else bindSummary();
  const last=a.querySelector(".answer,.summary"); if(last) last.scrollIntoView({block:"nearest"});
}
function filesUI(s){
  const F=S.flowFiles;
  return `<div class="answer"><div class="filelist">${F.length?F.map((f,i)=>`<div class="fileitem">${f.kind==="image"?`<img src="${f.url}" alt="">`:IC.doc}<span><b>${esc(f.name)}</b><small>${f.pages?f.pages+" page"+(f.pages>1?"s":"")+" · ":""}${kb(f.blob.size)}</small></span><button type="button" class="linkbtn" data-frm="${i}">Retirer</button></div>`).join(""):`<p class="hint" style="margin:0">Aucun fichier pour l'instant.</p>`}</div>
   <input type="file" id="ffile" accept="image/*,application/pdf" hidden>
   <div class="btnrow">${F.length<5?`<button type="button" class="btn ghost" id="fscan">${IC.scan} Scanner</button><button type="button" class="btn ghost" id="fpick">${IC.clip} Photo ou PDF</button>`:`<p class="hint">5 fichiers maximum.</p>`}</div>
   <div class="btnrow"><button class="btn" id="fnext" ${F.length||s?.optional?"":"disabled"}>${!F.length&&s?.optional?"Continuer sans document":`Continuer${F.length>1?` avec ${F.length} fichiers`:""}`}</button></div></div>`;
}
function answerUI(s){
  if(s.kind==="files") return filesUI(s);
  if(s.kind==="drug") return drugUI();
  if(s.kind==="choice") return `<div class="answer"><div class="opts">${optsOf(s).map(o=>`<button class="opt" data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div></div>`;
  if(s.kind==="multi") return `<div class="answer"><p class="hint" style="margin:0 0 8px">Plusieurs choix possibles</p><div class="opts">${optsOf(s).map(o=>`<button class="opt multi" aria-pressed="false" data-m="${esc(o)}"><span class="box" aria-hidden="true"></span>${esc(o)}</button>`).join("")}</div><div class="btnrow"><button class="btn" id="mnext" disabled>Continuer</button></div></div>`;
  return `<div class="answer"><label for="ta" class="hint">${s.optional?"Facultatif":"Votre réponse"}</label><textarea id="ta" rows="3" maxlength="${s.max||2000}" placeholder="${esc(s.placeholder||"")}"></textarea>${s.minLen?`<p class="hint small" style="margin:4px 0 0">Obligatoire : quelques mots suffisent.</p>`:""}<div class="btnrow"><button class="btn" id="tnext" ${s.optional?"":"disabled"}>Continuer</button></div></div>`;
}
function bindAnswer(s){
  if(s.kind==="files"){ const F=S.flowFiles, inp=$("#ffile");
    $$("[data-frm]").forEach(b=>b.onclick=()=>{ const f=F.splice(+b.dataset.frm,1)[0]; if(f&&f.url) URL.revokeObjectURL(f.url); render(); });
    const pk=$("#fpick"); if(pk) pk.onclick=()=>inp.click();
    inp.onchange=async()=>{ const f=inp.files[0]; inp.value=""; if(!f) return; try{ F.push(await prepFile(f,"flow")); render(); }catch(e){ toast(e.message); } };
    const sc=$("#fscan"); if(sc) sc.onclick=()=>openScanner(pend=>{ F.push(pend); render(); });
    $("#fnext").onclick=()=>{ S.answers[s.id]=F.map(f=>f.name).join(", "); render(); };
    return; }
  if(s.kind==="drug") return bindDrug(s);
  if(s.kind==="choice") $$("[data-o]").forEach(b=>b.onclick=()=>{ const v=b.dataset.o;
    if(s.jump&&s.jump[v]){ toast("On passe à la demande de rendez-vous"); startFlow(s.jump[v]); return; }
    S.answers[s.id]=v; render(); });
  if(s.kind==="multi"){ const btns=$$("[data-m]"), next=$("#mnext");
    btns.forEach(b=>b.onclick=()=>{ const on=b.getAttribute("aria-pressed")!=="true"; b.setAttribute("aria-pressed", on);
      // « Peu importe » exclut les autres choix, et inversement
      if(on&&s.exclusive) btns.forEach(x=>{ if(x!==b&&(b.dataset.m===s.exclusive||x.dataset.m===s.exclusive)) x.setAttribute("aria-pressed","false"); });
      next.disabled=!btns.some(x=>x.getAttribute("aria-pressed")==="true"); });
    next.onclick=()=>{ S.answers[s.id]=btns.filter(b=>b.getAttribute("aria-pressed")==="true").map(b=>b.dataset.m).join(", "); render(); }; }
  if(s.kind==="text"){ const ta=$("#ta"), n=$("#tnext"); ta.focus({preventScroll:true});
    ta.oninput=()=>{ if(!s.optional) n.disabled=ta.value.trim().length<(s.minLen||1); }; n.onclick=()=>{ S.answers[s.id]=ta.value.trim(); render(); }; }
}
const MAXBOX=6;
const boxes = l => Math.min(MAXBOX, Math.max(1, (S.drug.qty||{})[l]||1));
const boxLine = l => `${l} · ${boxes(l)} boîte${boxes(l)>1?"s":""}`;
const qtyText = n => n>1?` · ${n} boîtes`:` · 1 boîte`;
function drugUI(){
  const D=S.drug; let h=`<div class="answer"><div class="drugbox">`;
  if(S.meds.length&&!D.manual){
    h+=`<p class="hint" style="margin:0">Vos médicaments</p><div class="mymeds">${S.meds.map(m=>`<button class="opt" aria-pressed="${D.basket.includes(m.label)}" data-my="${esc(m.label)}"><span class="box"></span>${esc(m.label)}</button>`).join("")}</div><div class="divider">ou un autre médicament</div>`;
  }
  const extra=D.basket.filter(b=>!S.meds.some(m=>m.label===b));
  if(extra.length) h+=`<div class="basket">${extra.map(b=>`<div class="chip"><span>${esc(b)}</span><button data-rm="${esc(b)}">Retirer</button></div>`).join("")}</div>`;
  if(D.manual){
    h+=`<label for="dman" class="hint">Écrivez le nom tel qu'il figure sur la boîte</label><input type="text" id="dman" maxlength="120" placeholder="Ex. nom, dosage, nombre de comprimés"><div class="btnrow"><button class="btn ghost" id="dmadd" disabled>Ajouter</button><button class="linkbtn" id="dsearch">Revenir à la recherche</button></div>`;
  } else {
    h+=`<label for="dq" class="hint">${D.basket.length?"Ajouter un autre médicament":"Rechercher un médicament"} (nom de la boîte ou molécule)</label>
    <div class="search">${IC.search}<input type="text" id="dq" autocomplete="off" placeholder="Ex. colch, amlo 5, Asaflow…" value="${esc(D.q)}"></div>
    <ul class="sugg" id="sugg" hidden></ul><button class="linkbtn" id="dmanual">Je ne trouve pas mon médicament</button>`;
  }
  if(D.basket.length) h+=`<div class="qtys"><p class="hint" style="margin:0">Nombre de boîtes souhaité</p>${D.basket.map((b,i)=>{ const n=boxes(b); return `<div class="qrow"><span>${esc(b)}</span><div class="stepper" role="group" aria-label="Nombre de boîtes"><button type="button" data-qm="${i}" aria-label="Une boîte de moins" ${n<=1?"disabled":""}>−</button><b aria-live="polite">${n} boîte${n>1?"s":""}</b><button type="button" data-qp="${i}" aria-label="Une boîte de plus" ${n>=MAXBOX?"disabled":""}>+</button></div></div>`; }).join("")}<p class="hint" style="margin:0">Le médecin décide du nombre de boîtes prescrites.</p></div>`;
  h+=`<p class="src">Liste officielle des médicaments disponibles en Belgique (CBIP).</p></div><div class="btnrow"><button class="btn" id="dnext" ${D.basket.length?"":"disabled"}>Continuer${D.basket.length>1?` avec ${D.basket.length} médicaments`:""}</button></div></div>`;
  return h;
}
function bindDrug(s){
  const D=S.drug, again=()=>{ render(); const f=$("#dq")||$("#dman"); if(f) f.focus({preventScroll:true}); };
  $$("[data-rm]").forEach(b=>b.onclick=()=>{ D.basket=D.basket.filter(x=>x!==b.dataset.rm); again(); });
  $$("[data-my]").forEach(b=>b.onclick=()=>{ const l=b.dataset.my; D.basket=D.basket.includes(l)?D.basket.filter(x=>x!==l):[...D.basket,l]; render(); });
  $("#dnext").onclick=()=>{ S.answers[s.id]=D.basket.map(boxLine).join(" ; "); render(); };
  D.qty=D.qty||{};
  $$("[data-qm]").forEach(b=>b.onclick=()=>{ const l=D.basket[+b.dataset.qm]; D.qty[l]=Math.max(1,boxes(l)-1); render(); });
  $$("[data-qp]").forEach(b=>b.onclick=()=>{ const l=D.basket[+b.dataset.qp]; D.qty[l]=Math.min(MAXBOX,boxes(l)+1); render(); });
  if(D.manual){ const i=$("#dman"), ad=$("#dmadd"); i.oninput=()=>ad.disabled=!i.value.trim();
    const add=()=>{ if(!i.value.trim()) return; D.basket.push(i.value.trim()+" (saisi par le patient)"); D.manual=false; again(); };
    ad.onclick=add; i.onkeydown=e=>{ if(e.key==="Enter"){ e.preventDefault(); add(); } }; $("#dsearch").onclick=()=>{ D.manual=false; again(); }; return; }
  const inp=$("#dq"), ul=$("#sugg"); let hl=-1, res=[], timer;
  const pick=r=>{ if(!D.basket.includes(r.label)) D.basket.push(r.label); D.q=""; again(); };
  const paint=()=>{ ul.querySelectorAll("button").forEach((b,i)=>b.classList.toggle("hl",i===hl)); };
  const draw=async()=>{ D.q=inp.value; const q=inp.value, my=++drugSeq;
    if(norm(q).replace(/\s/g,"").length<2){ ul.hidden=true; res=[]; return; }
    ul.hidden=false; ul.innerHTML=`<li class="empty">Recherche…</li>`;
    const r=await searchDrugs(q); if(my!==drugSeq) return;
    if(r===null){ ul.innerHTML=`<li class="empty">La recherche n'est pas disponible pour l'instant. Utilisez « Je ne trouve pas mon médicament ».</li>`; return; }
    res=r; hl=res.length?0:-1;
    const w0=norm(q).trim().split(/\s+/)[0];
    ul.innerHTML=res.length?res.map((x,i)=>`<li><button data-i="${i}" class="${i===hl?"hl":""}"><span class="nm">${hlite(x.label,w0)}</span><span class="fm">${hlite(x.generic,w0)}</span></button></li>`).join(""):`<li class="empty">Aucun résultat. Vérifiez l'orthographe ou utilisez « Je ne trouve pas mon médicament ».</li>`;
    ul.querySelectorAll("[data-i]").forEach(b=>b.onclick=()=>pick(res[+b.dataset.i])); };
  inp.oninput=()=>{ clearTimeout(timer); timer=setTimeout(draw,250); };
  inp.onkeydown=e=>{ if(!res.length) return;
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); hl=(hl+(e.key==="ArrowDown"?1:-1)+res.length)%res.length; paint(); }
    if(e.key==="Enter"&&hl>=0){ e.preventDefault(); pick(res[hl]); } };
  $("#dmanual").onclick=()=>{ D.manual=true; again(); };
  if(D.q) draw();
}
function summaryUI(){
  const now=new Date(), open=isOpen(now);
  const timing = open ? `<p class="route">Urgence vitale : appelez le 112.</p>`
    : `<div class="urgent">${IC.alert}<div><strong>Le centre est fermé.</strong> Votre demande sera vue à partir de ${fmtWhen(nextOpen(now))}.<br>Urgence vitale : appelez le 112.</div></div>`;
  return `<div class="summary"><h3 style="font-size:17px;margin-bottom:10px">Vérifiez votre demande</h3><dl>${answersDL(S.answers)}</dl>${timing}<div class="btnrow"><button class="btn" id="send">Envoyer la demande</button></div></div>`;
}
function bindSummary(){
  $("#send").onclick=async e=>{
    e.target.disabled=true;
    const ans={...S.answers};
    // prestataire choisi (ou seul prestataire de la spécialité)
    let prov = ans.medecin ? P.fromLabel(ans.medecin) : null;
    if(!prov && ans.specialite && P.of(ans.specialite).length===1) prov=P.of(ans.specialite)[0];
    // résultats : le médecin du centre qui a demandé l'examen reçoit la demande
    if(!prov && S.flow==="resultats" && ans.demandeur) prov=P.fromLabel(ans.demandeur);
    if(prov) ans.provider_id=prov.id;
    if(S.flow==="prescription") ans.medicaments=S.drug.basket.map(l=>({label:l,boites:boxes(l)}));
    const kid=kidFromPour(ans.pour);
    const row={type:S.flow, answers:ans}; if(kid) row.child_id=kid.id;
    const r = await run(()=>sb.from("requests").insert(row).select(REQ_SELECT).single());
    if(!r){ e.target.disabled=false; return; }
    S.lastSent=r.data; S.reqs.unshift(r.data);
    if(S.flowFiles&&S.flowFiles.length){ e.target.textContent="Envoi des fichiers…";
      for(const f of S.flowFiles){ const ok=await uploadAtt(r.data.id,f,null); if(!ok){ toast("Un fichier n'a pas pu être envoyé : ajoutez-le dans la conversation."); break; } }
      S.flowFiles=[]; await loadPatient(); }
    openRequest(r.data.id); showSent(r.data);
    loadPatient().then(()=>{ if(S.screen==="req") render(); });
  };
}
/* ---------- après l'envoi : « C'est envoyé ! » ---------- */
/* ----- Photos du centre (carrousel de l'accueil des patients ; gérées par l'administrateur) ----- */
async function loadPhotos(){ const {data,error}=await sb.from("centre_photos").select("*").order("sort").order("id"); S.photos=error?null:(data||[]); }
const PI={ home:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>' };
const MOON_SVG = `<svg class="sun moon" viewBox="0 0 64 64" aria-hidden="true"><path d="M40 10a22 22 0 1 0 14 34A18 18 0 0 1 40 10z" fill="#ffd977"/><circle cx="16" cy="14" r="2" fill="#ffd977"/><circle cx="52" cy="22" r="1.6" fill="#ffd977"/><circle cx="10" cy="40" r="1.4" fill="#ffd977"/></svg>`;
const hmin = m => `${Math.floor(m/60)} h${m%60?" "+String(m%60).padStart(2,"0"):""}`;
function openStatusText(){
  const now=new Date(); if(!Object.keys(S.hours||{}).length) return "";
  if(isOpen(now)) return `Le centre est ouvert jusqu'à ${hmin(S.hours[now.getDay()][1])}`;
  const t=nextOpen(now); if(t===now) return "Le centre est fermé";
  const d0=new Date(now.getFullYear(),now.getMonth(),now.getDate()), d1=new Date(t.getFullYear(),t.getMonth(),t.getDate()), diff=Math.round((d1-d0)/864e5), at=hmin(t.getHours()*60+t.getMinutes());
  return diff===0?`Le centre est fermé – ouvre aujourd'hui à ${at}`:diff===1?`Le centre est fermé – ouvre demain à ${at}`:`Le centre est fermé – ouvre ${t.toLocaleDateString(LOC,{weekday:"long"})} à ${at}`;
}
function photosCarouselHTML(){
  const L=S.photos||[]; if(!L.length) return "";
  return `<div class="car" id="car" aria-roledescription="carrousel" aria-label="Photos du centre">
   ${L.map((p,i)=>`<figure class="cslide ${i===0?"on":""}" data-cview="${esc(p.url)}" aria-hidden="${i!==0}"><span class="cblur" aria-hidden="true" style="background-image:url('${esc(p.url)}')"></span><img src="${esc(p.url)}" alt="${esc(p.caption||"Photo du centre")}">${p.caption?`<figcaption translate="no" dir="auto">${esc(p.caption)}</figcaption>`:""}</figure>`).join("")}
   ${L.length>1?`<div class="cdots">${L.map((_,i)=>`<button type="button" data-cdot="${i}" aria-label="Photo ${i+1}" aria-current="${i===0}"></button>`).join("")}</div>`:""}</div>`;
}
// diaporama : une photo après l'autre (fondu), toutes les 4 secondes ; glisser du doigt pour changer
let carTimer=null, carIdx=0;
function bindCarousel(){
  clearInterval(carTimer); const car=$("#car"); if(!car) return;
  const slides=[...car.querySelectorAll(".cslide")], n=slides.length; let paused=0;
  if(carIdx>=n) carIdx=0;
  const show=i=>{ carIdx=(i+n)%n; slides.forEach((x,k)=>{ x.classList.toggle("on",k===carIdx); x.setAttribute("aria-hidden",String(k!==carIdx)); });
    $$("[data-cdot]").forEach((d,k)=>d.setAttribute("aria-current",String(k===carIdx))); };
  show(carIdx);
  $$("[data-cdot]").forEach(d=>d.onclick=e=>{ e.stopPropagation(); paused=Date.now(); show(+d.dataset.cdot); });
  let x0=null, moved=false;
  car.addEventListener("pointerdown",e=>{ x0=e.clientX; moved=false; });
  car.addEventListener("pointerup",e=>{ if(x0==null) return; const dx=e.clientX-x0; x0=null;
    if(Math.abs(dx)>40&&n>1){ moved=true; paused=Date.now(); show(carIdx+(dx<0?1:-1)); } });
  car.addEventListener("click",e=>{ if(moved||e.target.closest("[data-cdot]")) return; const f=slides[carIdx]; if(f) openViewer(f.dataset.cview); });
  if(n>1) carTimer=setInterval(()=>{ if(!document.body.contains(car)){ clearInterval(carTimer); return; } if(document.hidden||Date.now()-paused<8000) return; show(carIdx+1); },4000);
}
function photosAdminHTML(){
  const L=S.photos;
  if(L===undefined){ loadPhotos().then(()=>{ if(S.cscreen==="news") render(); }); return ""; }
  if(L===null) return `<section class="card"><h3>Photos de l'accueil des patients</h3><p class="hint">Pas encore activé (migration 047 à exécuter dans Supabase).</p></section>`;
  return `<section class="card phadmin"><h3>Photos de l'accueil des patients <small class="hint">(administrateur)</small></h3>
   <p class="hint">Elles défilent en haut de l'accueil des patients. Façade, salle d'attente, cabinets, équipe… En paysage, <b>jamais de patient reconnaissable</b>. 8 photos au maximum.</p>
   <div class="phlist">${L.map((p,i)=>`<div class="phrow"><img src="${esc(p.url)}" alt=""><div class="phc"><input type="text" maxlength="80" data-phcap="${p.id}" value="${esc(p.caption||"")}" placeholder="Légende (facultative), ex. Notre salle d'attente" aria-label="Légende"></div>
     <div class="phacts"><button type="button" class="cbtn sm" data-phmv="${p.id}:-1" ${i===0?"disabled":""} aria-label="Monter">↑</button><button type="button" class="cbtn sm" data-phmv="${p.id}:1" ${i===L.length-1?"disabled":""} aria-label="Descendre">↓</button><button type="button" class="linkbtn" data-phdel="${p.id}">Retirer</button></div></div>`).join("")||`<p class="hint">Aucune photo pour l'instant.</p>`}</div>
   ${L.length<8?`<label class="btn ghost phadd">＋ Ajouter une photo<input type="file" id="ph-file" accept="image/*" hidden></label>`:""}</section>`;
}
function bindPhotosAdmin(){
  const f=$("#ph-file"); if(f) f.onchange=async()=>{ const x=f.files[0]; if(!x) return; f.disabled=true;
    try{ let im=await shrinkPoster(x); if(im.size>3e6) throw new Error("Image trop lourde (3 Mo maximum).");
      const path=`accueil/${Date.now()}-${Math.random().toString(36).slice(2,8)}.jpg`;
      const up=await sb.storage.from("announcements").upload(path,im,{contentType:im.type||"image/jpeg"}); if(up.error) throw up.error;
      const url=sb.storage.from("announcements").getPublicUrl(path).data.publicUrl;
      if(await run(()=>sb.rpc("add_centre_photo",{p_url:url,p_caption:null}),"Photo ajoutée")){ await loadPhotos(); render(); }
      else await sb.storage.from("announcements").remove([path]);
    }catch(e){ toast("La photo n'a pas pu être ajoutée : "+frError(e)); } f.disabled=false; };
  $$("[data-phcap]").forEach(i=>i.onchange=async()=>{ if(await run(()=>sb.rpc("edit_centre_photo",{p_id:+i.dataset.phcap,p_caption:i.value}),"Légende enregistrée")) await loadPhotos(); });
  $$("[data-phmv]").forEach(b=>b.onclick=async()=>{ const [id,d]=b.dataset.phmv.split(":"); if(await run(()=>sb.rpc("move_centre_photo",{p_id:+id,p_dir:+d}))){ await loadPhotos(); render(); } });
  $$("[data-phdel]").forEach(b=>b.onclick=async()=>{ if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent="Confirmer ?"; b.style.color="var(--danger)"; return; }
    const r=await run(()=>sb.rpc("delete_centre_photo",{p_id:+b.dataset.phdel}),"Photo retirée");
    if(r){ const url=r.data||""; const m=url.split("/announcements/")[1]; if(m) await sb.storage.from("announcements").remove([decodeURIComponent(m)]); await loadPhotos(); render(); } });
}
const SUN_SVG = `<svg class="sun" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="14" fill="#ffc94d"/><g stroke="#ffb020" stroke-width="3.5" stroke-linecap="round"><path d="M32 5v7M32 52v7M5 32h7M52 32h7M13 13l5 5M46 46l5 5M13 51l5-5M46 18l5-5"/></g></svg>`;
function showSent(r){
  const old=$("#sent"); if(old) old.remove();
  const delay=r.priority==="haute"?"Elle sera vue dans les 24 heures (heures d'ouverture).":r.priority==="basse"?"Elle sera vue dès que possible (heures d'ouverture).":"Elle sera vue dans les 72 heures (heures d'ouverture).";
  const conf=["#ffc94d","#f28b6b","#7cc8b8","#b7a3ee","#8fc96a","#6fa8e8"].flatMap((c,i)=>[0,1,2].map(j=>`<i style="background:${c};left:${(i*17+j*31)%92+4}%;animation-delay:${(i*3+j)*0.07}s;--r:${(i*47+j*71)%360}deg"></i>`)).join("");
  document.body.insertAdjacentHTML("beforeend",`<div id="sent" class="sent" role="dialog" aria-modal="true" aria-labelledby="sent-t"><div class="confetti" aria-hidden="true">${conf}</div><div class="sentbox">
    <div class="sentcheck" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
    <h2 id="sent-t">C'est envoyé !</h2>
    <p>Votre demande est bien arrivée chez :</p><p class="sentdest" translate="no">${esc(reqWho(r))}</p>
    <div class="sentcard"><p>${delay}</p><p>L'équipe décidera du délai en fonction de votre demande.</p></div>
    <p class="hint">Vous recevrez une notification dès que l'équipe vous répond.</p>
    <button class="btn full" id="sent-ok">Voir ma demande</button><button class="btn ghost full" id="sent-home">Retour à l'accueil</button></div></div>`);
  const close=()=>{ const e=$("#sent"); if(e) e.remove(); };
  $("#sent-ok").onclick=close; $("#sent-home").onclick=()=>{ close(); clearPend(); S.screen="home"; render(); scrollTo(0,0); };
  $("#sent-ok").focus();
}
function patientReq(a){
  const r=S.reqs.find(x=>x.id===S.openReq); if(!r){ S.screen="home"; return draw(); }
  const items=(r.request_items||[]), key="p"+r.id;
  const itemsHTML = r.type==="prescription"&&items.some(i=>i.decision) ? `<div class="itemlist">${items.map(i=>`<div><span>${esc(i.label)}<small class="qty">${qtyText(i.quantity||1)}</small></span><span class="dtag ${i.decision==="accorde"?"ok":"no"}">${i.decision==="accorde"?"Prescrit":i.decision?"Non renouvelé":"En attente"}</span></div>`).join("")}</div>` : "";
  a.className="wrap chatpage";
  a.innerHTML=`<div class="convhead sticky"><button class="back" id="back" aria-label="Retour">${IC.back}</button>${PAV.get(r.provider_id)?avatarHTML(PAV.get(r.provider_id),"",40):`<div class="ic avatar">${IC[r.type]}</div>`}<div style="min-width:0"><h2>${esc(reqWho(r))}</h2><small>${TYPES[r.type].label}${r.child_id?` · pour ${esc(childFirst(r.child_id))}`:""} · ${stLabelP(r)}</small></div></div>
  ${chatHTML(r,"patient")}${itemsHTML}
  ${r.purged_at||r.status==="traite"?`<div class="closed"><b>${r.purged_at?"Conversation effacée":"Conversation clôturée par le centre"}</b><span>${r.purged_at?"":`Vous pouvez la relire jusqu'au ${fmtDate(purgeDate(r))}, date à laquelle elle sera effacée. <b>Pour la garder, enregistrez-la en PDF.</b> `}Pour une suite ou une autre question, ouvrez une nouvelle demande.</span>${r.purged_at?"":`<div class="btnrow savepdf"><button class="btn ghost" id="savepdf">${IC.doc} Enregistrer la conversation (PDF)</button></div>`}<div class="btnrow"><button class="btn" id="newq">Nouvelle question</button><button class="btn ghost" id="newr">Demander un rendez-vous</button></div></div>`
  :guidedReq(r)&&!r.patient_can_reply?`<div class="gwait"><b>Le centre vous répondra ici.</b><span>Pas besoin d'écrire : si l'équipe a besoin d'une précision, elle vous permettra de répondre dans cette conversation.</span><div class="btnrow"><button class="btn ghost" id="gnew">Faire une nouvelle demande</button></div></div><p class="hint center small">Urgence vitale : appelez le 112.</p>`
   :`${guidedReq(r)?`<div class="gask">✍️ <span>L'équipe vous invite à répondre à son message.</span></div>`:""}${composerHTML(key)}<p class="hint center small">Lu pendant les heures d'ouverture. Urgence vitale : appelez le 112.</p>`}`;
  $("#back").onclick=()=>{ clearPend(); S.screen="home"; render(); scrollTo(0,0); };
  if(r.purged_at||r.status==="traite"){ const nq=$("#newq"); if(nq) nq.onclick=()=>startFlow("question"); $("#newr").onclick=()=>startFlow("rdv"); bindSavePdf(r); return; }
  const gn=$("#gnew"); if(gn){ gn.onclick=()=>{ clearPend(); S.screen="home"; render(); scrollTo(0,0); }; return; }
  bindComposer(key, async (text,pend)=>{
    const ok = pend ? await uploadAtt(r.id,pend,text) : await run(()=>sendWithReply(key, rp=>sb.from("messages").insert(rp?{request_id:r.id, body:text, reply_to:rp}:{request_id:r.id, body:text})),"Message envoyé");
    if(!ok) return false;
    S.drafts[key]=""; clearPend(); await loadPatient(); render(); return true;
  });
}

/* =====================================================================
   ÉQUIPE
   ===================================================================== */
// Agenda Rosa des professionnels : chacun s'y connecte avec son propre compte Rosa
const ROSA_PRO_URL="https://hp-calendar.rosa.be/";
const APP_VERSION="20261209e";
const versionHTML = () => `<p class="hint appver" translate="no">Version ${APP_VERSION}</p>`;
const ROLE_LABEL={secretariat:"Secrétariat",provider:"Prestataire",admin:"Administrateur",gestion:"Administration",patient:"Patient"};
const isDesk = () => S.me.role==="secretariat"||S.me.role==="admin";
const isGestion = () => S.me.role==="gestion";
// droits d'administrateur : rôle « Administrateur » ou case « Administrateur » cochée (en plus du rôle)
const isAdminP = p => !!p&&p.role!=="patient"&&(p.role==="admin"||!!p.is_admin);
const isAdmin = () => isAdminP(S.me);
const canPub = () => isDesk()||isGestion();
/* ----- navigation de l'équipe : 3 onglets + « Écrire » + menu de la photo -----
   Ordinateur : onglets en haut. Téléphone : barre en bas (comme les apps habituelles). */
const SI={
 tube:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 2v17.5a2.5 2.5 0 0 1-5 0V2"/><path d="M8.5 2h7"/><path d="M9.5 13h5"/></svg>',
 mega:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11v3a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1Z"/><path d="M16 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
 inbox:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
 tasks:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
 centre:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/><path d="M10 9h4"/></svg>',
 pen:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
 cal:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
 ext:'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
 team:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
 box:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></svg>',
 phone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
 hourglass:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22"/><path d="M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/></svg>',
 ucheck:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/></svg>',
 out:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
 chat:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
 tpl:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>',
 book:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h8M8 11h6"/></svg>',
 phone:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
 link:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
 down:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
};
function centreItems(){
  const it=[];
  if(canPub()) it.push({cs:"news",ic:SI.news||IC.news,t:"Actualités",d:"Annonces pour les patients",n:0});
  if(isAdmin()||isGestion()) it.push({cs:"team",ic:SI.team,t:"Équipe",d:"Collègues et comptes de l'équipe",n:0});
  it.push({cs:"desk",ic:SI.phone,t:"Accueil",d:"La liste commune du secrétariat",n:isDesk()?deskTodayCount():0});
  it.push({cs:"waitlist",ic:SI.hourglass,t:"Listes d'attente",d:"Patients à rappeler en cas de désistement",n:0});
  it.push({cs:"tasks",ic:SI.tasks,t:"Tâches",d:"Ce que l'équipe doit faire",n:myTasks().length,mob:true});
  it.push({cs:"directory",ic:SI.contacts||SI.book,t:"Annuaire",d:"Correspondants, numéros utiles, procédures, documents",n:0});
  it.push({cs:"inventory",ic:SI.box,t:"Inventaire",d:"Matériel à commander",n:invOpen()});
  it.push({cs:"patients",ic:IC.user,t:"Fiches patients",d:"Patients sans compte dans l'app",n:0});
  it.push({cs:"leaves",ic:SI.cal,t:"Congés",d:"Absences et congés de l'équipe",n:0});
  if(isAdmin()) it.push({cs:"accounts",ic:SI.ucheck,t:"Comptes à valider",d:"Nouveaux patients",n:S.pending.length+(S.pendingKids||[]).length});
  return it;
}
const badge = n => n?`<span class="sn" aria-label="${n} en attente">${n}</span>`:"";
/* ---------- disponibilité : Disponible · En pause · Absent(e) ----------
   Pause : plus de notification ni d'e-mail (résumé à la fin de la pause), rien ne change pour les patients.
   Absent(e) : alertes renvoyées au collègue choisi et/ou message automatique aux patients. */
function availState(){
  const s=S.settings||{}, td=todayISO(), now=Date.now();
  if(s.away&&(!s.away_until||td<=s.away_until)) return {k:"away",until:s.away_until};
  if((S.leaves||[]).some(l=>l.user_id===S.me.id&&l.starts<=td&&td<=l.ends)) return {k:"leave"};
  if(s.pause_until&&(s.pause_until==="infinity"||new Date(s.pause_until).getTime()>now)) return {k:"pause",until:s.pause_until};
  return {k:"on"};
}
function pauseText(u){ if(u==="infinity") return "jusqu'à ce que vous la retiriez"; const d=new Date(u), t=d.toLocaleTimeString("fr-BE",{hour:"2-digit",minute:"2-digit"});
  return d.toDateString()===new Date().toDateString()?`jusqu'à ${t}`:`jusqu'au ${d.toLocaleDateString("fr-BE",{weekday:"long",day:"numeric",month:"long"})} à ${t}`; }
const AVAIL_ICON={on:IC.bell,pause:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.7 3.7A6 6 0 0 1 18 9c0 2.6.5 4.4 1.1 5.6M17 17H3.5S6 15.5 6 9c0-.6.1-1.2.2-1.7"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/><path d="m2 2 20 20"/></svg>',
  away:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>'};
AVAIL_ICON.leave=AVAIL_ICON.away;
function availBtnHTML(){ const a=availState(), lab={on:"Disponible",pause:"En pause",away:"Absent(e)",leave:"En congé"}[a.k];
  return `<button type="button" class="savail av-${a.k}" data-avail title="Pause des notifications ou absence">${AVAIL_ICON[a.k]}<span>${lab}</span></button>`; }
function openAvail(){
  const a=availState(), s=S.settings||{}, others=S.team.filter(t=>t.id!==S.me.id&&t.status==="active"&&t.role!=="patient");
  const tomorrow8=()=>{ const d=new Date(); d.setDate(d.getDate()+1); d.setHours(8,0,0,0); return d.toISOString(); };
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-labelledby","av-t");
  const stateLine={on:"Vous êtes <b>disponible</b> : vous recevez vos notifications normalement.",
    pause:`Vos notifications sont <b>en pause</b> ${esc(pauseText(a.until||""))}.`,
    away:`Vous êtes <b>absent(e)</b>${a.until?` jusqu'au ${fmtDate(a.until+"T12:00")} inclus`:""}.`,
    leave:"Vous êtes <b>en congé</b> aujourd'hui (Mon profil → Mes congés)."}[a.k];
  v.innerHTML=`<div class="mbox avbox"><h2 id="av-t">Mes notifications</h2><p class="avstate av-${a.k}">${stateLine}</p>
   ${a.k==="pause"?`<button class="btn full" id="av-resume">Reprendre les notifications</button>`:""}
   ${a.k==="away"?`<button class="btn full" id="av-back">Je suis de retour</button>`:""}
   ${a.k!=="away"&&a.k!=="leave"?`<h3>Pause des notifications</h3>
   <div class="avgrid"><button class="btn ghost" data-pause="1h">1 heure</button><button class="btn ghost" data-pause="t8">Jusqu'à demain 8 h</button><button class="btn ghost" data-pause="inf">Jusqu'à ce que je la retire</button></div>
   <p class="hint">Plus de notification ni d'e-mail, sauf les alertes de sécurité. Les demandes arrivent toujours dans l'app ; vous recevez un résumé à la fin de la pause. Rien ne change pour les patients.</p>`:""}
   ${a.k!=="away"?`<details class="avaway"${a.k==="leave"?" open":""}><summary><h3>Je suis absent(e)</h3></summary>
    <p class="hint">Maladie, imprévu… Vos alertes vont au collègue choisi${S.me.provider_id?" et/ou les patients qui vous écrivent reçoivent un message automatique":""}.</p>
    <label class="fld">Jusqu'au (inclus) — facultatif<input type="date" id="av-until" min="${todayISO()}" value=""></label>
    <label class="fld">Renvoyer mes notifications vers<select id="av-fw"><option value="">Ne pas renvoyer</option>${others.map(t=>`<option value="${t.id}" ${t.id===s.forward_to?"selected":""}>${esc(`${t.first_name||""} ${t.last_name||""}`.trim())} · ${ROLE_LABEL[t.role]}</option>`).join("")}</select></label>
    ${S.me.provider_id?`<label class="chk2"><input type="checkbox" id="av-amsg" checked> Répondre automatiquement aux patients qui m'écrivent</label>
    <textarea id="av-msg" rows="5" maxlength="1000" aria-label="Message automatique"></textarea>`:""}
    <button class="btn" id="av-away">Me déclarer absent(e)</button></details>`:""}
   <div class="btnrow"><button class="btn ghost" id="av-x">Fermer</button><button class="linkbtn" id="av-more">Plus de réglages</button></div></div>`;
  document.body.appendChild(v); const close=()=>v.remove();
  v.onclick=e=>{ if(e.target===v) close(); }; v.querySelector("#av-x").onclick=close;
  v.querySelector("#av-more").onclick=()=>{ close(); S.cscreen="settings"; render(); };
  const done=()=>{ close(); render(); };
  const setPause=async u=>{ const r=await run(()=>sb.rpc("set_my_pause",{p_until:u}),u?"Notifications en pause "+pauseText(u):"Notifications reprises");
    if(r){ S.settings={...(S.settings||{user_id:S.me.id}),pause_until:u}; done(); } };
  v.querySelectorAll("[data-pause]").forEach(b=>b.onclick=()=>{ const k=b.dataset.pause; setPause(k==="1h"?new Date(Date.now()+3600e3).toISOString():k==="t8"?tomorrow8():"infinity"); });
  const rs=v.querySelector("#av-resume"); if(rs) rs.onclick=()=>setPause(null);
  const bk=v.querySelector("#av-back"); if(bk) bk.onclick=async()=>{ bk.disabled=true;
    if(await run(()=>sb.from("staff_settings").upsert({user_id:S.me.id,away:false,away_until:null}),"Bon retour ! Vos notifications reprennent.")){ S.settings={...(S.settings||{}),user_id:S.me.id,away:false,away_until:null}; done(); } else bk.disabled=false; };
  const msg=v.querySelector("#av-msg"), am=v.querySelector("#av-amsg"), un=v.querySelector("#av-until"), fw=v.querySelector("#av-fw");
  if(msg){ msg.dataset.auto="1"; const fill=()=>{ if(msg.dataset.auto) msg.value=awayDefaultText(un.value,fw.value); }; fill();
    un.onchange=fill; fw.onchange=fill; msg.oninput=()=>{ msg.dataset.auto=""; }; am.onchange=()=>{ msg.hidden=!am.checked; }; }
  const ga=v.querySelector("#av-away"); if(ga) ga.onclick=async()=>{
    const row={user_id:S.me.id,away:true,away_until:un.value||null,forward_to:fw.value||null,away_message:am&&am.checked&&msg.value.trim()?msg.value.trim():null};
    if(!row.forward_to&&!row.away_message) return toast(am?"Choisissez un collègue, ou gardez le message automatique.":"Choisissez le collègue qui recevra vos notifications.");
    ga.disabled=true;
    if(await run(()=>sb.from("staff_settings").upsert(row),"Absence enregistrée")){ S.settings={...(S.settings||{}),...row}; done(); } else ga.disabled=false; };
}
function closeDD(){ $$(".dd").forEach(d=>d.hidden=true); $$("[aria-expanded]").forEach(b=>b.setAttribute("aria-expanded","false")); const bk=$(".ddback"); if(bk) bk.hidden=true; document.body.classList.remove("ddopen"); }
function openDD(id){ const d=$("#"+id); if(!d) return; const was=!d.hidden; closeDD(); if(was) return;
  d.hidden=false; $$(`[data-dd="${id}"]`).forEach(b=>b.setAttribute("aria-expanded","true")); const bk=$(".ddback"); if(bk) bk.hidden=false; document.body.classList.add("ddopen");
  const f=d.querySelector(".ddi"); if(f) f.focus({preventScroll:true}); }
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&$(".dd:not([hidden])")) closeDD(); });
// agrandir une image d'annonce, sur tous les écrans (patients, équipe, comptes en attente)
document.addEventListener("click",e=>{ const z=e.target.closest&&e.target.closest("[data-zoom]"); if(!z) return; e.preventDefault(); e.stopPropagation(); openViewer(z.dataset.zoom); },true);
document.addEventListener("keydown",e=>{ if(e.key!=="Enter"&&e.key!==" ") return; const z=e.target.closest&&e.target.closest("[data-zoom]"); if(!z||z.tagName==="BUTTON") return; e.preventDefault(); openViewer(z.dataset.zoom); });
document.addEventListener("click",e=>{ if(!$(".dd:not([hidden])")) return; if(e.target.closest(".dd,[data-dd],#dd-centre-b,#dd-me-b")) return; closeDD(); });
function leavesHTML(){
  const t=todayISO(), rows=(S.teamAbs||[]).slice().sort((x,y)=>(x.starts||"").localeCompare(y.starts||"")||(x.name||"").localeCompare(y.name||""));
  const who=x=>esc(x.provider_id?provName(x.provider_id):(x.name||"—"))+` <small>· ${ROLE_LABEL[x.role]||""}</small>`;
  const when=x=>!x.ends?"En cours, sans date de retour":(x.starts<=t?`En cours, jusqu'au ${fmtDate(x.ends+"T12:00")} inclus`:`Du ${fmtDate(x.starts+"T12:00")} au ${fmtDate(x.ends+"T12:00")} inclus`);
  return `<div class="chead"><div><h1>Congés et absences</h1><p>Les congés programmés et les absences en cours de toute l'équipe. Chacun gère les siens dans Mon profil et notifications.</p></div></div>
  <div class="settings">${rows.length?`<section class="card"><ul class="leavelist">${rows.map(x=>`<li class="${x.starts<=t?"now":""}"><b>${who(x)}</b><span>${when(x)}${x.kind==="absence"?" · absence imprévue":""}</span>${x.forward_name?`<small>Notifications renvoyées vers ${esc(x.forward_name)}</small>`:""}</li>`).join("")}</ul></section>`:`<div class="empty">Aucun congé ni absence prévus.</div>`}
  <div class="btnrow"><button class="btn ghost" data-cs="settings">Gérer mes congés</button></div></div>`;
}
/* =====================================================================
   MESSAGERIE DE L'ÉQUIPE · RÉPONSES TYPES · CLASSEUR
   ===================================================================== */
S.tthread=null; S.team2={threads:[],members:[],msgs:[]}; S.tpls=[]; S.binder=[]; S.bfilter="tout"; S.bq=""; S.bedit=null;
async function loadTeam(){
  try{
    const since=new Date(Date.now()-90*864e5).toISOString();
    const [t,m,g,tp,b]=await Promise.all([
      sb.from("team_threads").select("*").order("last_at",{ascending:false}),
      Promise.resolve(sb.from("team_members").select("thread_id,user_id,last_read_at,pinned_at,marked_unread,flagged_at"))
        .then(r=>r.error?Promise.resolve(sb.from("team_members").select("thread_id,user_id,last_read_at,pinned_at")).then(r2=>r2.error?sb.from("team_members").select("thread_id,user_id,last_read_at"):r2):(S.tflagOk=true,r)),
      Promise.resolve(sb.from("team_messages").select("id,thread_id,author_id,body,request_id,file_mime,file_name,file_size,created_at,reply_to,edited_at,deleted_at").gte("created_at",since).order("created_at").limit(3000))
        .then(r=>r.error?(S.tEditOk=false,Promise.resolve(sb.from("team_messages").select("id,thread_id,author_id,body,request_id,file_mime,file_name,file_size,created_at,reply_to").gte("created_at",since).order("created_at").limit(3000))):(S.tEditOk=true,r))
        .then(r=>r.error?sb.from("team_messages").select("id,thread_id,author_id,body,request_id,file_mime,file_name,file_size,created_at").gte("created_at",since).order("created_at").limit(3000):r),
      sb.from("reply_templates").select("*").order("title"),
      sb.from("binder_items").select("id,category,title,body,phone,url,file_mime,file_name,file_size,updated_by,updated_at,created_at").order("title")]);
    const older=(S.team2.msgs||[]).filter(x=>x.created_at<since&&(t.data||[]).some(th=>th.id===x.thread_id));
    const rx=await Promise.resolve(sb.from("team_message_reactions").select("message_id,user_id,emoji")).catch(e=>({error:e}));
    S.team2={threads:t.data||[],members:m.data||[],msgs:[...older,...(g.data||[])],older:S.team2.older||{},reacts:rx.error?[]:(rx.data||[]),rxOk:!rx.error}; S.tpls=tp.data||[]; S.binder=b.data||[];
  }catch(e){ console.error(e); }
}
const staffName = id => { const t=(S.team||[]).find(x=>x.id===id); if(!t) return "Ancien membre"; return (t.provider_id?provName(t.provider_id):"")||`${t.first_name||""} ${t.last_name||""}`.trim()||ROLE_LABEL[t.role]; };
const staffInitials = id => { const n=staffName(id).replace(/^Dr\.?\s+/,""); return n.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase()||"?"; };
const tMembers = tid => S.team2.members.filter(m=>m.thread_id===tid);
// membres de la conversation en congé ou absents aujourd'hui : ils ne reçoivent pas de notification
function tOffHTML(t){ const td=todayISO(), ids=new Set(tMembers(t.id).map(m=>m.user_id).filter(u=>u!==S.me.id));
  const off={}; (S.teamAbs||[]).forEach(x=>{ if(ids.has(x.user_id)&&x.starts<=td&&(!x.ends||x.ends>=td)){ const o=off[x.user_id]; if(!o||(o.ends&&(!x.ends||x.ends>o.ends))) off[x.user_id]=x; } });
  const l=Object.values(off); if(!l.length) return "";
  const one=x=>`<b>${esc(x.name||staffName(x.user_id))}</b> ${x.kind==="absence"?"est absent(e)":"est en congé"}${x.ends?` jusqu'au ${fmtDate(x.ends+"T12:00")} inclus`:""}`;
  return `<div class="toff" role="note">🌴 ${l.map(one).join(" · ")}. ${l.length>1?"Ces collègues ne reçoivent":"Cette personne ne reçoit"} pas de notification : ${l.length>1?"ils liront":"elle lira"} votre message au retour.${t.kind==="direct"?" Si c'est urgent, écrivez plutôt à un autre collègue.":""}</div>`; }
const tMsgs = tid => S.team2.msgs.filter(m=>m.thread_id===tid);
function tTitle(t){ if(t.kind!=="direct") return t.title||"Groupe"; const o=tMembers(t.id).find(m=>m.user_id!==S.me.id); return o?staffName(o.user_id):"Conversation"; }
function tUnread(t){ const me=tMembers(t.id).find(m=>m.user_id===S.me.id); if(!me) return 0; const n=tMsgs(t.id).filter(m=>m.author_id!==S.me.id&&m.created_at>me.last_read_at).length; return n||(me.marked_unread?1:0); }
const tMe = t => tMembers(t.id).find(m=>m.user_id===S.me.id);
const tFlagged = t => !!tMe(t)?.flagged_at;
const teamUnread = () => (S.team2.threads||[]).reduce((n,t)=>n+tUnread(t),0);
// prénom du collègue (avec l'initiale du nom si deux collègues ont le même prénom)
function staffFirst(id){ const t=(S.team||[]).find(x=>x.id===id); if(!t) return "Ancien membre";
  const f=(t.first_name||"").trim(); if(!f) return staffName(id);
  const same=(S.team||[]).filter(x=>x.id!==id&&x.status==="active"&&(x.first_name||"").trim().toLowerCase()===f.toLowerCase());
  return same.length&&t.last_name?`${f} ${t.last_name.trim()[0].toUpperCase()}.`:f; }
function tPreview(m){ if(!m) return "Aucun message"; const who=m.author_id===S.me.id?"Vous":staffFirst(m.author_id);
  const what=m.deleted_at?"🚫 Message supprimé":m.body||(m.file_mime?(m.file_mime.startsWith("audio")?"🎤 Message vocal":m.file_mime==="application/pdf"?"📄 "+(m.file_name||"PDF"):"📷 Photo"):m.request_id?"📋 Demande jointe":""); return `${who} : ${what}`; }
const avColor = s => ["#702629","#8a6d33","#1d5a8a","#2e6b2f","#6b3d7a","#9a5b00"][[...String(s)].reduce((a,c)=>a+c.charCodeAt(0),0)%6];
function tAvatar(t){ if(t.kind==="direct"){ const o=tMembers(t.id).find(m=>m.user_id!==S.me.id); if(o&&AV.get(o.user_id)) return avatarHTML(AV.get(o.user_id),"",40); return `<span class="tav" style="background:${avColor(o?.user_id||t.id)}">${esc(o?staffInitials(o.user_id):"?")}</span>`; }
  const ini=(t.title||"G").split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase(); return `<span class="tav grp" style="background:${avColor(t.title||t.id)}">${esc(ini)}</span>`; }
const tSorted = () => S.team2.threads.slice().sort((a,b)=>{ const la=tMsgs(a.id).slice(-1)[0], lb=tMsgs(b.id).slice(-1)[0]; return (lb?.created_at||b.last_at).localeCompare(la?.created_at||a.last_at); });
function reqCardHTML(id){ const r=S.reqs.find(x=>x.id===id);
  if(!r) return `<div class="treq off">📋 Demande non accessible ou effacée</div>`;
  return `<button type="button" class="treq" data-openreq="${r.id}">📋<span><b>${esc(reqName(r))} · ${TYPES[r.type].label}</b><small>« ${esc(summaryLine(r.answers))} » · ouvrir ›</small></span></button>`; }
function tMsgHTML(m){ const mine=m.author_id===S.me.id;
  if(m.deleted_at) return `<div class="tmw ${mine?"me":""}" data-mk="t:${m.id}"><div class="bubw"><div class="tm ${mine?"me":""} tdel">${mine?"":`<span class="who">${esc(staffName(m.author_id))}</span>`}<p>🚫 ${mine?"Vous avez supprimé ce message":"Message supprimé"}</p><small>${fmt(m.created_at)}</small></div></div></div>`;
  const file=m.file_mime?(m.file_mime.startsWith("image")?`<button type="button" class="tfile img" data-tfile="${m.id}" data-kind="image"><span class="loading">Photo…</span></button>`
    :m.file_mime.startsWith("audio")?`<div class="tfile" data-tfile="${m.id}" data-kind="audio"><audio controls preload="none"></audio></div>`
    :`<a class="tfile pdf" href="#" data-tfile="${m.id}" data-kind="pdf">📄 ${esc(m.file_name||"document.pdf")}</a>`):"";
  const q=m.reply_to?S.team2.msgs.find(x=>x.id===m.reply_to):null;
  return `<div class="tmw ${mine?"me":""}" data-mk="t:${m.id}"><div class="bubw"><div class="tm ${mine?"me":""}">${mine?"":`<span class="who">${esc(staffName(m.author_id))}</span>`}${m.reply_to?quoteHTML("t",q,q?(q.author_id===S.me.id?"Vous":staffName(q.author_id)):""):""}${m.body?`<p>${esc(m.body)}</p>`:""}${m.request_id?reqCardHTML(m.request_id):""}${file}<small>${m.edited_at?`<button type="button" class="tedit medit" data-mhist="equipe:${m.id}" title="Voir l'historique des modifications">modifié</button> · `:""}${fmt(m.created_at)}</small></div>${S.team2.rxOk||(mine&&S.tEditOk)?`<button type="button" class="mact" data-mact="t:${m.id}" aria-label="Répondre ou réagir" title="Répondre ou réagir">${SI.react}</button>`:""}</div>${reactsHTML("t",m.id,(S.team2.reacts||[]).filter(x=>x.message_id===m.id))}</div>`; }
function tMsgsHTML(t){
  const k="t"+t.id, ms=tMsgs(t.id);
  if(!(k in UNREAD)){ const me=tMembers(t.id).find(m=>m.user_id===S.me.id); UNREAD[k]=me?me.last_read_at:"9999"; }
  const from=UNREAD[k], n=ms.filter(m=>m.author_id!==S.me.id&&m.created_at>from).length; let done=false;
  return ms.map(m=>{ let pre=""; if(!done&&n&&m.author_id!==S.me.id&&m.created_at>from&&m!==ms[0]){ done=true; pre=unreadLine(n); } return pre+tMsgHTML(m); }).join("");
}
function teamHTML2(){
  const F=S.tfilter||"all", all=tSorted(), list=all.filter(t=>tFilterOk(t,F)), cur=S.team2.threads.find(t=>t.id===S.tthread)||null;
  const flags=list.filter(tFlagged).sort((a,b)=>(tMe(b).flagged_at||"").localeCompare(tMe(a).flagged_at||"")), pins=list.filter(t=>tPinned(t)&&!tFlagged(t)), rest=list.filter(t=>!tPinned(t)&&!tFlagged(t));
  const rowH=t=>{ const u=tUnread(t), last=tMsgs(t.id).slice(-1)[0]; return `<button type="button" class="trow ${t.id===S.tthread?"on":""} ${u?"unread":""}" data-thread="${t.id}">${tAvatar(t)}<span class="tx"><b>${tFlagged(t)?`<i class="tflag" aria-label="Prioritaire">${SI.flag}</i>`:""}${tPinned(t)?`<i class="tpin" aria-label="Épinglée">${SI.pin}</i>`:""}${esc(tTitle(t))}${t.patient_related?`<i class="tpat" title="Concerne des patients : effacée après 90 jours">patients</i>`:""}</b><small>${esc(tPreview(last))}</small></span><span class="tside"><small>${last?fmt(last.created_at):""}</small>${u?`<span class="sn">${u}</span>`:""}</span></button>`; };
  const listHTML=`<div class="tlist"><button type="button" class="tnew" id="t-new">+ Nouvelle conversation</button>
    <div class="tfil" role="group" aria-label="Afficher">${TFILTERS.map(([k,l])=>{ const n=k==="all"?0:all.filter(t=>tFilterOk(t,k)).length; return k!=="all"&&!n?"":`<button type="button" data-tf="${k}" aria-pressed="${F===k}">${l}${k==="unread"&&n?` <i>${n}</i>`:""}</button>`; }).join("")}</div>
    ${flags.length?`<p class="tsec tsecflag">${SI.flag} Prioritaires · à ne pas oublier</p>${flags.map(rowH).join("")}`:""}
    ${pins.length?`<p class="tsec">${SI.pin} Épinglées</p>${pins.map(rowH).join("")}`:""}${(flags.length||pins.length)&&rest.length?`<p class="tsec">Autres conversations</p>`:""}
    ${list.length?rest.map(rowH).join(""):`<div class="empty">${F==="all"?"Aucune conversation.":"Aucune conversation dans ce filtre."}</div>`}</div>`;
  const thHTML=cur?`<div class="tthread"><div class="thd"><button type="button" class="back tback" id="t-back" aria-label="Retour aux conversations">${IC.back}</button>${tAvatar(cur)}<div class="thinfo"><b>${esc(tTitle(cur))}</b><small>${esc(tMembers(cur.id).map(m=>m.user_id===S.me.id?"vous":staffName(m.user_id)).join(", "))}</small></div>
      ${S.tflagOk?`<button type="button" class="tpinbtn tflagbtn" id="t-flag" aria-pressed="${tFlagged(cur)}" title="${tFlagged(cur)?"Retirer le drapeau prioritaire":"Marquer comme prioritaire : la conversation reste en haut, avec un drapeau rouge"}">${SI.flag}<span>${tFlagged(cur)?"Prioritaire":"Prioritaire ?"}</span></button>
      <button type="button" class="tpinbtn" id="t-unread" title="Marquer comme non lu et revenir à la liste">${SI.dot}<span>Non lu</span></button>`:""}
      <button type="button" class="tpinbtn" id="t-pin" aria-pressed="${tPinned(cur)}" title="${tPinned(cur)?"Désépingler":"Épingler en haut de la liste"}">${SI.pin}<span>${tPinned(cur)?"Épinglée":"Épingler"}</span></button>
      ${cur.kind==="group"?`<button type="button" class="linkbtn" id="t-addm">Ajouter</button><button type="button" class="linkbtn" id="t-leave">Quitter</button>`:""}</div>
      <label class="tpatsw"><input type="checkbox" id="t-pat" ${cur.patient_related?"checked":""}> <span><b>Concerne des patients</b> ${cur.patient_related?"– messages effacés après 90 jours":"– sinon, les messages sont gardés (organisation du centre)"}</span></label>
      ${tOffHTML(cur)}
      <div class="tmsgs" id="tmsgs">${S.team2.older?.[cur.id]!=="fin"&&!cur.patient_related?`<button type="button" class="linkbtn tolder" id="t-older">Afficher les messages plus anciens</button>`:""}${tMsgsHTML(cur)||`<p class="hint center">Écrivez le premier message.</p>`}</div>
      ${S.tattach&&S.tattach.thread===cur.id?`<div class="tattach">${reqCardHTML(S.tattach.id)}<button type="button" class="linkbtn" id="t-unreq">Retirer</button></div>`:""}
      <div class="tcomp"><button type="button" class="cbtn" id="t-req" title="Joindre une demande de patient" aria-label="Joindre une demande de patient">📋</button>${composerHTML("t"+cur.id)}</div>
      <p class="hint small">${cur.patient_related?"Conversation sur des patients : messages effacés après 90 jours.":"Messages gardés. Un message qui joint une demande de patient est effacé après 90 jours."} Ne remplace pas le dossier médical.</p></div>`
    :`<div class="tthread empty-th"><p class="hint center">Choisissez une conversation, ou créez-en une nouvelle.</p></div>`;
  return `<div class="chead"><div><h1>Messages de l'équipe</h1><p>Conversations à deux ou en groupe. Jamais visibles par les patients.</p></div></div>
  <div class="tpane ${cur?"open":""}">${listHTML}${thHTML}</div>`;
}
let teamRtTimer=null;
function teamRt(){ clearTimeout(teamRtTimer); teamRtTimer=setTimeout(async()=>{ if(!S.me||S.me.role==="patient") return; await loadTeam();
  if(audioPlaying()){ updateBadges(); teamRt(); return; }
  const el=document.activeElement, typing=!!(el&&(el.tagName==="TEXTAREA"||el.tagName==="INPUT"));
  if(S.cscreen==="messages"&&S.tthread){ await sb.rpc("team_read",{p_thread:S.tthread}).then(()=>{ const me=tMembers(S.tthread).find(m=>m.user_id===S.me.id); if(me) me.last_read_at=new Date().toISOString(); }); }
  if(S.cscreen==="messages"&&typing&&$("#tmsgs")){ const t=S.team2.threads.find(x=>x.id===S.tthread); if(t){ $("#tmsgs").innerHTML=tMsgsHTML(t); hydrateTeam(); tScroll(); } updateBadges(); }
  else if(S.cscreen==="messages"&&!S.pend&&!REC&&!CREC) render(); else updateBadges();
 },500); }
const tScroll = () => { const b=$("#tmsgs"); if(!b) return; if(!scrollToUnread(b)) b.scrollTop=b.scrollHeight; };
const TFILES=new Map();
async function teamFile(id){ if(TFILES.has(id)) return TFILES.get(id);
  const p=(async()=>{ const {data,error}=await sb.rpc("team_file",{p_id:id}); if(error) throw error; const d=(data||[])[0]; if(!d) throw new Error("absent");
    const bin=atob(d.data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    const blob=new Blob([u8],{type:d.mime}); return {blob,url:URL.createObjectURL(blob),name:d.name,mime:d.mime}; })();
  TFILES.set(id,p); p.catch(()=>TFILES.delete(id)); return p; }
function hydrateTeam(){ $$("[data-tfile]:not([data-ready])").forEach(async el=>{ el.dataset.ready="1";
  try{ const f=await teamFile(+el.dataset.tfile);
    if(el.dataset.kind==="image"){ el.innerHTML=`<img src="${f.url}" alt="Photo">`; el.onclick=()=>openViewer(f.url); el.querySelector("img").onload=tScroll; }
    else if(el.dataset.kind==="audio"){ const au=el.querySelector("audio"); au.src=f.url; fixAudio(au, f.blob, 0); }
    else el.onclick=async e=>{ e.preventDefault(); if(IS_NATIVE&&SEC()){ try{ await nativePreview(f.blob,f.name); }catch(_){ toast("Ce document n'a pas pu être ouvert."); } } else window.open(f.url,"_blank","noopener"); };
  }catch(e){ el.textContent="Fichier indisponible"; } }); }
/* ---------- discussions de cas (migration 081) ----------
   Espace séparé de la messagerie : une discussion = un titre (sans nom de patient), une note de situation,
   un patient lié (facultatif), des collègues invités et un fil de messages. */
S.cases=[]; S.caseMembers=[]; S.caseMsgs={}; S.casesOk=false;
let CASE_RT=null, caseRtTimer=null;
async function loadCases(){
  const [a,b]=await Promise.all([
    Promise.resolve(sb.from("case_discussions").select("*").order("last_at",{ascending:false}).limit(300)).catch(e=>({error:e})),
    Promise.resolve(sb.from("case_members").select("case_id,user_id,last_read_at,added_at")).catch(e=>({error:e}))]);
  if(a.error||b.error){ S.casesOk=false; S.cases=[]; S.caseMembers=[]; return; }
  S.casesOk=true; S.cases=a.data||[]; S.caseMembers=b.data||[];
  const g=await Promise.resolve(sb.from("case_guests").select("id,case_id,name,role,email,created_by,created_at,consent_at,revoked_at,last_seen_at,views").order("created_at")).catch(e=>({error:e}));
  S.guestsOk=!g.error; S.caseGuests=g.error?[]:(g.data||[]);
  await casePatientsLoad();
  caseRtStart();
  if(S.caseOpen&&!S.cases.some(c=>c.id===S.caseOpen)) S.caseOpen=null;
}
async function casePatientsLoad(){
  const refs=S.cases.map(c=>c.patient_ref).filter(Boolean).map(r=>r.split(":"));
  const p=[...new Set(refs.filter(r=>r[0]==="p"&&!S.profiles[r[1]]).map(r=>r[1]))];
  const c=[...new Set(refs.filter(r=>r[0]==="c"&&!S.children?.[r[1]]).map(r=>r[1]))];
  const r=[...new Set(refs.filter(x=>x[0]==="r"&&!(S.records||[]).some(y=>String(y.id)===x[1])).map(x=>x[1]))];
  try{
    if(p.length){ const {data}=await sb.from("profiles").select("id,first_name,last_name,birth_date,phone").in("id",p); (data||[]).forEach(x=>S.profiles[x.id]={...(S.profiles[x.id]||{}),...x}); }
    if(c.length){ const {data}=await sb.from("children").select("id,first_name,last_name,birth_date,created_by").in("id",c); S.children=S.children||{}; (data||[]).forEach(x=>S.children[x.id]=x); }
    if(r.length){ const {data}=await sb.from("patient_records").select("id,first_name,last_name,birth_date,phone").in("id",r); S.records=S.records||[]; (data||[]).forEach(x=>{ if(!S.records.some(y=>y.id===x.id)) S.records.push(x); }); }
  }catch(e){ console.error(e); }
}
function caseRtStart(){
  if(CASE_RT||!S.casesOk) return;
  try{ CASE_RT=sb.channel("cmpl-cases-"+S.me.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"case_messages"},p=>caseRt(p.new&&p.new.case_id))
    .on("postgres_changes",{event:"*",schema:"public",table:"case_discussions"},()=>caseRt(null))
    .subscribe(); }catch(e){ CASE_RT=null; }
}
function caseRt(cid){ clearTimeout(caseRtTimer); caseRtTimer=setTimeout(async()=>{ if(!S.me||S.me.role==="patient") return;
  await loadCases(); if(cid&&S.caseMsgs[cid]) await loadCaseMsgs(cid);
  if(S.cscreen==="cases"&&S.caseOpen===cid&&cid) sb.rpc("case_read",{p_case:cid}).then(()=>{ const m=caseMe(cid); if(m) m.last_read_at=new Date().toISOString(); updateBadges(); });
  const typing=(document.activeElement&&document.activeElement.id==="c-text")||!!S.pend||(typeof REC!=="undefined"&&!!REC);
  if(S.cscreen==="cases"&&typing&&$("#casemsgs")){ $("#casemsgs").innerHTML=caseMsgsHTML(S.caseOpen); hydrateCase(false); caseScroll(); updateBadges(); }
  else if(S.cscreen==="cases"&&!typing) render(); else updateBadges(); },350); }
async function loadCaseMsgs(id){
  let r=await sb.from("case_messages").select("id,case_id,author_id,guest_id,body,created_at,file_mime,file_name,file_size").eq("case_id",id).order("created_at").limit(1000);
  if(r.error) r=await sb.from("case_messages").select("id,case_id,author_id,guest_id,body,created_at").eq("case_id",id).order("created_at").limit(1000);
  if(r.error) r=await sb.from("case_messages").select("id,case_id,author_id,body,created_at").eq("case_id",id).order("created_at").limit(1000);
  if(!r.error) S.caseMsgs[id]=r.data||[]; }
function caseFileHTML(m){ if(!m.file_mime) return "";
  return m.file_mime.startsWith("image")?`<button type="button" class="tfile img" data-cfile="${m.id}" data-kind="image"><span class="loading">Photo…</span></button>`
    :m.file_mime.startsWith("audio")?`<div class="tfile" data-cfile="${m.id}" data-kind="audio"><audio controls preload="none"></audio></div>`
    :`<a class="tfile pdf" href="#" data-cfile="${m.id}" data-kind="pdf">📄 ${esc(m.file_name||"document.pdf")}</a>`; }
const CFILES=new Map();
async function caseFile(id,guest){ const k=(guest?"g":"s")+id; if(CFILES.has(k)) return CFILES.get(k);
  const p=(async()=>{ const {data,error}=guest?await sb.rpc("guest_case_file",{p_token:GUEST,p_id:id}):await sb.rpc("case_file",{p_id:id}); if(error) throw error; const d=(data||[])[0]; if(!d) throw new Error("absent");
    const bin=atob(d.data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    const blob=new Blob([u8],{type:d.mime}); return {blob,url:URL.createObjectURL(blob),name:d.name,mime:d.mime}; })();
  CFILES.set(k,p); p.catch(()=>CFILES.delete(k)); return p; }
function hydrateCase(guest){ $$("[data-cfile]:not([data-ready])").forEach(async el=>{ el.dataset.ready="1";
  try{ const f=await caseFile(+el.dataset.cfile,guest);
    if(el.dataset.kind==="image"){ el.innerHTML=`<img src="${f.url}" alt="Photo">`; el.onclick=()=>openViewer(f.url); }
    else if(el.dataset.kind==="audio"){ const au=el.querySelector("audio"); au.src=f.url; if(typeof fixAudio==="function") fixAudio(au, f.blob, 0); }
    else el.onclick=async e=>{ e.preventDefault(); if(IS_NATIVE&&SEC()){ try{ await nativePreview(f.blob,f.name); }catch(_){ toast("Ce document n'a pas pu être ouvert."); } } else window.open(f.url,"_blank","noopener"); };
  }catch(e){ el.textContent="Fichier indisponible"; } }); }
const caseGuestsOf = id => (S.caseGuests||[]).filter(g=>g.case_id===id);
const guestLabel = g => g?`${g.name}${g.role?` (${g.role})`:""}`:"Intervenant externe";
const caseMems = id => S.caseMembers.filter(m=>m.case_id===id);
const caseMe = id => S.caseMembers.find(m=>m.case_id===id&&m.user_id===S.me.id);
const caseUnreadOne = c => { const me=caseMe(c.id); return !!me&&(!me.last_read_at||new Date(c.last_at)>new Date(me.last_read_at)); };
const casesUnread = () => S.casesOk?S.cases.filter(c=>!c.closed_at&&caseUnreadOne(c)).length:0;
const casePat = c => { if(!c.patient_ref) return null; const [k,...rest]=c.patient_ref.split(":"); return {k,id:rest.join(":")}; };
const caseCanClose = c => c.created_by===S.me.id||isAdmin();

function casesHTML(){
  if(!S.casesOk) return `<div class="chead"><div><h1>🩺 Discussions de cas</h1></div></div><section class="card"><p class="hint">Cette fonction n'est pas encore activée : la migration 081 doit être exécutée dans Supabase.</p></section>`;
  const c=S.caseOpen&&S.cases.find(x=>x.id===S.caseOpen);
  return c?caseViewHTML(c):caseListHTML(); }
function caseListHTML(){
  const tab=S.caseTab||"open", list=S.cases.filter(c=>tab==="open"?!c.closed_at:!!c.closed_at);
  const nOpen=S.cases.filter(c=>!c.closed_at).length, nClosed=S.cases.length-nOpen;
  return `<div class="chead"><div><h1>🩺 Discussions de cas</h1><p>Réfléchir à plusieurs autour d'un patient, avec les collègues que vous invitez. Seuls les membres invités voient la discussion. Les conclusions vont dans le dossier CareConnect.</p></div>
    <button type="button" class="btn" id="case-new">＋ Nouvelle discussion</button></div>
    <div class="seg" role="group" aria-label="Filtre"><button type="button" data-casetab="open" aria-pressed="${tab==="open"}">En cours (${nOpen})</button><button type="button" data-casetab="closed" aria-pressed="${tab==="closed"}">Clôturées (${nClosed})</button></div>
    <div class="caselist">${list.map(c=>{ const p=casePat(c), mem=caseMems(c.id).filter(m=>m.user_id!==S.me.id), un=caseUnreadOne(c)&&!c.closed_at;
      return `<button type="button" class="card caseitem${un?" unread":""}" data-caseopen="${c.id}"><div class="caseh"><b>${esc(c.title)}</b>${un?`<span class="dot" aria-label="Nouveau"></span>`:""}${c.closed_at?`<span class="pill">Clôturée</span>`:""}</div>
        ${p?`<small>👤 ${esc(pfName(p.k,p.id))}</small>`:""}<small>Avec ${esc(mem.map(m=>staffName(m.user_id)).join(", ")||"personne d'autre")} · ${esc(fmt(c.last_at))}</small></button>`; }).join("")
      ||`<section class="card"><p class="hint">${tab==="open"?"Aucune discussion en cours. Ouvrez-en une pour demander l'avis de vos collègues sur un cas.":"Aucune discussion clôturée."}</p></section>`}</div>
    <p class="hint small">Les discussions clôturées sont effacées automatiquement après 6 mois. Ne remplace pas le dossier médical.</p>`; }
function caseMsgsHTML(id){
  const ms=S.caseMsgs[id]; if(!ms) return `<p class="hint">Chargement…</p>`;
  if(!ms.length) return `<p class="hint casehint">Pas encore de message. Posez votre question à vos collègues.</p>`;
  let last=""; return ms.map(m=>{ const d=new Date(m.created_at).toDateString(), sep=d!==last?`<div class="day"><span>${esc(dayLabel(m.created_at))}</span></div>`:""; last=d;
    if(m.guest_id){ const g=(S.caseGuests||[]).find(x=>x.id===m.guest_id);
      return sep+`<div class="tmw"><div class="bubw"><div class="tm tguest"><span class="who">${esc(guestLabel(g))} <i class="extag">externe</i></span>${m.body?`<p dir="auto">${esc(m.body)}</p>`:""}${caseFileHTML(m)}<small>${esc(hm(m.created_at))}</small></div></div></div>`; }
    if(!m.author_id) return sep+`<p class="casesys">${esc(m.body)} · ${esc(hm(m.created_at))}</p>`;
    const mine=m.author_id===S.me.id;
    return sep+`<div class="tmw ${mine?"me":""}"><div class="bubw"><div class="tm ${mine?"me":""}">${mine?"":`<span class="who">${esc(staffName(m.author_id))}</span>`}${m.body?`<p dir="auto">${esc((m.body))}</p>`:""}${caseFileHTML(m)}<small>${esc(hm(m.created_at))}</small></div></div></div>`; }).join(""); }
function caseScroll(){ const b=$("#casemsgs"); if(b) b.scrollTop=b.scrollHeight; }
function caseViewHTML(c){
  const p=casePat(c), mem=caseMems(c.id), closed=!!c.closed_at, ed=S.caseNoteEdit===c.id;
  return `<div class="chead casehead"><div><button type="button" class="linkbtn" id="case-back">‹ Toutes les discussions</button><h1>${esc(c.title)}</h1>
      <p>${p?`${pfBtn(p.k,p.id,esc(pfName(p.k,p.id)))} · `:""}Ouverte par ${esc(staffName(c.created_by))} le ${esc(fmtDate(c.created_at))}${closed?` · <b>clôturée</b> le ${esc(fmtDate(c.closed_at))}`:""}</p></div></div>
    <div class="casegrid">
     <div class="casemain">
      <section class="card casenote"><div class="casenoteh"><h3>📋 Situation et question</h3>${!closed&&!ed?`<button type="button" class="linkbtn" id="case-note-ed">✏️ Modifier</button>`:""}</div>
       ${ed?`<textarea id="case-note" rows="7" maxlength="8000" dir="auto">${esc(c.note||"")}</textarea><div class="btnrow"><button type="button" class="btn" id="case-note-save">Enregistrer</button><button type="button" class="btn ghost" id="case-note-x">Annuler</button></div>`
         :`<p class="casenotetx" dir="auto">${c.note?esc((c.note)):`<span class="hint">Pas encore de note. Décrivez la situation et la question posée.</span>`}</p>
           ${c.note_at?`<small class="hint">Modifiée par ${esc(staffName(c.note_by))} le ${esc(fmtDate(c.note_at))} à ${esc(hm(c.note_at))} · <button type="button" class="linkbtn" id="case-note-hist">Historique</button></small>`:""}`}
      </section>
      <section class="card casechat"><div class="tmsgs casemsgs" id="casemsgs">${caseMsgsHTML(c.id)}</div>
       ${closed?`<p class="hint casehint">Discussion clôturée.${caseCanClose(c)?" Rouvrez-la pour écrire à nouveau.":""}</p>`
         :`<div class="casecomp2">${composerHTML("k"+c.id)}</div>`}
      </section>
     </div>
     <aside class="card caseside"><h3>Membres (${mem.length})</h3><ul class="casemem">${mem.map(m=>`<li>${esc(staffName(m.user_id))}${m.user_id===c.created_by?` <small>· a ouvert</small>`:""}</li>`).join("")}</ul>
      ${closed?"":`<button type="button" class="btn ghost" id="case-invite">＋ Inviter des collègues</button>`}
      ${S.guestsOk?`<h3 class="caseexh">Intervenants externes</h3>${caseGuestsOf(c.id).length?`<ul class="casemem caseext">${caseGuestsOf(c.id).map(g=>`<li><b>${esc(g.name)}</b>${g.role?` <small>· ${esc(g.role)}</small>`:""}<small class="hint">${esc(g.email)}</small>
          <small class="hint">${g.revoked_at?`Accès retiré le ${esc(fmtDate(g.revoked_at))}`:g.last_seen_at?`Vu ${esc(fmt(g.last_seen_at))} · ${g.views} visite${g.views>1?"s":""}`:"Lien pas encore ouvert"}</small>
          ${!g.revoked_at&&!closed?`<span class="caseextb"><button type="button" class="linkbtn" data-gresend="${g.id}">Renvoyer le lien</button><button type="button" class="linkbtn tdel" data-grevoke="${g.id}">Retirer l'accès</button></span>`:""}</li>`).join("")}</ul>`:`<p class="hint small">Aucun pour l'instant.</p>`}
        ${closed?"":`<button type="button" class="btn ghost" id="case-guest">＋ Inviter un intervenant externe</button>`}
        <p class="hint small">L'externe reçoit un lien personnel par e-mail et voit toute la discussion. Le lien ne marche plus dès que la discussion est clôturée ou que vous retirez l'accès.</p>`:""}
      <div class="btnrow">${caseCanClose(c)?`<button type="button" class="btn ghost" id="case-close">${closed?"Rouvrir":"✓ Clôturer"}</button>`:""}${c.created_by!==S.me.id?`<button type="button" class="btn ghost" id="case-leave">Quitter</button>`:""}</div>
     </aside>
    </div>`; }
function caseNewDialog(pre){
  const others=(S.team||[]).filter(t=>t.status==="active"&&t.id!==S.me.id).sort((a,b)=>staffName(a.id).localeCompare(staffName(b.id)));
  let pat=pre||null;
  const v=document.createElement("div"); v.className="modal casedlg"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-label","Nouvelle discussion de cas");
  v.innerHTML=`<div class="mbox"><h2>🩺 Nouvelle discussion de cas</h2>
    <label class="fld">Titre<input id="cn-title" maxlength="120" placeholder="Ex. Douleurs abdominales récidivantes, quel bilan ?"><small class="hint">Sans nom de patient : le titre apparaît dans les listes.</small></label>
    <div class="fld"><span>Patient concerné <small>(facultatif)</small></span><div id="cn-pat"></div></div>
    <label class="fld">Situation et question<textarea id="cn-note" rows="5" maxlength="8000" placeholder="Contexte utile, ce qui a déjà été fait, la question posée aux collègues"></textarea></label>
    <div class="fld"><span>Collègues invités</span><input id="cn-q" class="pcq" placeholder="Rechercher un collègue…" aria-label="Rechercher un collègue">
     <div class="pclist">${others.map(t=>`<label class="chk2 pcrow" data-n="${esc(staffName(t.id).toLowerCase())}"><input type="checkbox" value="${t.id}"> ${esc(staffName(t.id))} <small>· ${ROLE_LABEL[t.role]}</small></label>`).join("")}</div></div>
    <div class="btnrow"><button type="button" class="btn" id="cn-ok">Ouvrir la discussion</button><button type="button" class="btn ghost" id="cn-x">Annuler</button></div></div>`;
  document.body.appendChild(v);
  const close=()=>{ v.remove(); removeEventListener("keydown",k); }, k=e=>{ if(e.key==="Escape") close(); }; addEventListener("keydown",k);
  v.querySelector("#cn-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  v.querySelector("#cn-q").oninput=e=>{ const q=e.target.value.toLowerCase(); v.querySelectorAll(".pcrow").forEach(r=>r.hidden=!r.dataset.n.includes(q)); };
  const drawPat=()=>{ const box=v.querySelector("#cn-pat");
    if(pat){ box.innerHTML=`<div class="cnpat"><b>👤 ${esc(`${pat.first_name||""} ${pat.last_name||""}`)}</b>${pat.birth_date?` <small>né(e) le ${esc(fmtDate(pat.birth_date))}</small>`:""} <button type="button" class="linkbtn" id="cn-patx">Retirer</button></div>`;
      box.querySelector("#cn-patx").onclick=()=>{ pat=null; drawPat(); }; return; }
    box.innerHTML=`<input id="cn-pq" class="pcq" placeholder="Nom du patient…" aria-label="Rechercher un patient"><div id="cn-pres" class="pclist"></div>`;
    let tm; box.querySelector("#cn-pq").oninput=e=>{ clearTimeout(tm); const w=norm(e.target.value).split(/\s+/).filter(x=>x.length>=2); const res=box.querySelector("#cn-pres");
      if(!w.length){ res.innerHTML=""; return; }
      tm=setTimeout(async()=>{ const recs=(S.records||[]).filter(r=>!r.archived_at&&!r.merged_into&&w.every(x=>norm(`${r.first_name||""} ${r.last_name||""}`).includes(x))).slice(0,12).map(r=>({...r,record:true}));
        const l=[...(await searchPatients(w)||[]),...recs]; res.innerHTML=l.length?l.map(p=>patientPickRow(p)).join(""):`<p class="hint">Aucun patient trouvé.</p>`;
        res.querySelectorAll("[data-pick]").forEach((b,i)=>b.onclick=()=>{ pat=l[i]; drawPat(); }); },250); }; };
  drawPat();
  v.querySelector("#cn-ok").onclick=async e=>{ const title=v.querySelector("#cn-title").value.trim(), note=v.querySelector("#cn-note").value.trim();
    const ids=[...v.querySelectorAll(".pcrow input:checked")].map(i=>i.value);
    if(title.length<2) return toast("Donnez un titre à la discussion.");
    if(!ids.length) return toast("Invitez au moins un collègue.");
    const ref=pat?`${pat.child?"c":pat.record?"r":"p"}:${pat.id}`:null;
    if(pat){ if(pat.child){ S.children=S.children||{}; S.children[pat.id]=pat; } else if(pat.record){ S.records=S.records||[]; if(!S.records.some(x=>x.id===pat.id)) S.records.push(pat); } else S.profiles[pat.id]={...(S.profiles[pat.id]||{}),...pat}; }
    e.target.disabled=true;
    const {data,error}=await sb.rpc("case_start",{p_title:title,p_note:note,p_patient:ref,p_members:ids});
    if(error){ e.target.disabled=false; return toast(frError(error)); }
    close(); toast("Discussion ouverte"); await loadCases(); S.caseOpen=data; S.caseMsgs[data]=[]; S.cscreen="cases"; render(); scrollTo(0,0); };
  v.querySelector("#cn-title").focus();
}
function caseGuestDialog(c){
  const v=tMsgDialog("Inviter un intervenant externe",`<label class="fld">Nom<input id="cg-name" maxlength="120" placeholder="Ex. Dr Claire Martin"></label>
    <label class="fld">Qualité ou spécialité <small>(facultatif)</small><input id="cg-role" maxlength="120" placeholder="Ex. Gastro-entérologue, CHU Saint-Pierre"></label>
    <label class="fld">E-mail<input id="cg-mail" type="email" maxlength="200" autocomplete="off" placeholder="nom@hopital.be"></label>
    <label class="chk2 cgcons"><input type="checkbox" id="cg-ok"> <span><b>J'ai recueilli l'accord du patient</b> pour partager cette discussion avec cet intervenant.</span></label>
    <p class="hint small">Il recevra un lien personnel par e-mail (sans nom de patient ni contenu). Avec ce lien, il voit toute la discussion (titre, patient, note et messages) et peut répondre, sans créer de compte. Le lien ne marche plus dès que la discussion est clôturée ou que vous retirez l'accès. Son accès est inscrit dans la discussion.</p>`,"Envoyer l'invitation","",async()=>{
    const name=v.querySelector("#cg-name").value.trim(), role=v.querySelector("#cg-role").value.trim(), mail=v.querySelector("#cg-mail").value.trim();
    if(name.length<2){ toast("Indiquez le nom de l'intervenant."); return false; }
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)){ toast("Adresse e-mail invalide."); return false; }
    if(!v.querySelector("#cg-ok").checked){ toast("Confirmez que l'accord du patient a été recueilli."); return false; }
    const r=await run(()=>sb.rpc("case_invite_guest",{p_case:c.id,p_name:name,p_role:role||null,p_email:mail,p_consent:true}),"Invitation envoyée à "+mail); if(!r) return false;
    await loadCases(); await loadCaseMsgs(c.id); render(); return true; });
  v.classList.add("casedlg"); v.querySelector("#cg-name").focus(); }
function bindCases(){
  if(!S.casesOk) return;
  $$("[data-casetab]").forEach(b=>b.onclick=()=>{ S.caseTab=b.dataset.casetab; render(); });
  const nw=$("#case-new"); if(nw) nw.onclick=()=>caseNewDialog(null);
  $$("[data-caseopen]").forEach(b=>b.onclick=async()=>{ const id=+b.dataset.caseopen; S.caseOpen=id; S.caseNoteEdit=null; render(); scrollTo(0,0);
    await loadCaseMsgs(id); sb.rpc("case_read",{p_case:id}).then(()=>{ const m=caseMe(id); if(m) m.last_read_at=new Date().toISOString(); updateBadges(); }); if(S.caseOpen===id) render(); });
  const c=S.caseOpen&&S.cases.find(x=>x.id===S.caseOpen); if(!c) return;
  if(!S.caseMsgs[c.id]) loadCaseMsgs(c.id).then(()=>{ if(S.caseOpen===c.id) render(); });
  caseScroll();
  $("#case-back").onclick=()=>{ S.caseOpen=null; S.caseNoteEdit=null; render(); scrollTo(0,0); };
  const ne=$("#case-note-ed"); if(ne) ne.onclick=()=>{ S.caseNoteEdit=c.id; render(); $("#case-note")?.focus(); };
  const nx=$("#case-note-x"); if(nx) nx.onclick=()=>{ S.caseNoteEdit=null; render(); };
  const ns=$("#case-note-save"); if(ns) ns.onclick=async()=>{ const v=$("#case-note").value; ns.disabled=true;
    if(await run(()=>sb.rpc("case_set_note",{p_case:c.id,p_note:v}),"Note enregistrée")){ S.caseNoteEdit=null; await loadCases(); render(); } else ns.disabled=false; };
  const nh=$("#case-note-hist"); if(nh) nh.onclick=async()=>{ const {data,error}=await sb.from("case_note_history").select("old_note,new_note,edited_by,edited_at").eq("case_id",c.id).order("edited_at");
    if(error) return toast(frError(error)); const h=data||[];
    const list=h.length?[`<li><b>Version d'origine</b><p dir="auto">${esc(h[0].old_note||"(vide)")}</p></li>`,...h.map((x,i)=>`<li><b>${i===h.length-1?"Version actuelle":"Version "+(i+2)}</b> <small>par ${esc(staffName(x.edited_by))}, ${esc(fmtDate(x.edited_at))} à ${esc(hm(x.edited_at))}</small><p dir="auto">${esc(x.new_note||"(vide)")}</p></li>`)].join(""):`<li>La note n'a pas encore été modifiée.</li>`;
    const v=tMsgDialog("Historique de la note",`<ol class="mhist">${list}</ol>`,"Fermer","",async()=>true); v.querySelector("[data-no]").remove(); };
  hydrateCase(false);
  if(!c.closed_at) bindComposer("k"+c.id, async (text,pend)=>{
    const args={p_case:c.id,p_body:text||"",p_mime:null,p_name:null,p_data:null};
    if(pend){ toast("Envoi…"); args.p_mime=pend.mime; args.p_name=pend.name; args.p_data=await blobToB64(pend.blob); }
    const {error}=await sb.rpc("case_send",args); if(error){ toast(frError(error)); return false; }
    S.drafts["k"+c.id]=""; clearPend(); await loadCaseMsgs(c.id); await loadCases(); render(); return true; });
  const inv=$("#case-invite"); if(inv) inv.onclick=()=>pickColleagues("Inviter à la discussion",caseMems(c.id).map(m=>m.user_id),async ids=>{
    if(await run(()=>sb.rpc("case_add_members",{p_case:c.id,p_members:ids}),"Invitation envoyée")){ await loadCases(); await loadCaseMsgs(c.id); render(); return true; } return false; });
  const gi=$("#case-guest"); if(gi) gi.onclick=()=>caseGuestDialog(c);
  $$("[data-gresend]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Renvoyer ?")) return; await run(()=>sb.rpc("case_guest_resend",{p_guest:+b.dataset.gresend}),"Lien renvoyé par e-mail"); });
  $$("[data-grevoke]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Retirer l'accès ?")) return;
    if(await run(()=>sb.rpc("case_guest_revoke",{p_guest:+b.dataset.grevoke}),"Accès retiré : le lien ne marche plus")){ await loadCases(); await loadCaseMsgs(c.id); render(); } });
  const cl=$("#case-close"); if(cl) cl.onclick=async()=>{ const on=!c.closed_at; if(on&&!confirmInline(cl,"Clôturer ?")) return;
    if(await run(()=>sb.rpc("case_close",{p_case:c.id,p_close:on}),on?"Discussion clôturée":"Discussion rouverte")){ await loadCases(); await loadCaseMsgs(c.id); render(); } };
  const lv=$("#case-leave"); if(lv) lv.onclick=async()=>{ if(!confirmInline(lv,"Quitter ?")) return;
    if(await run(()=>sb.rpc("case_leave",{p_case:c.id}),"Vous avez quitté la discussion")){ S.caseOpen=null; await loadCases(); render(); } };
}

/* ---------- mur des anecdotes (Pause café, migration 081) ---------- */
const WALL_COLORS=[["jaune","#fff3a6"],["rose","#ffd1dc"],["bleu","#cfe8ff"],["vert","#d4f5c9"],["orange","#ffdcb3"]];
async function loadWall(){ const {data,error}=await sb.rpc("pause_wall"); S.wallOk=!error; S.wall=error?[]:(data||[]); S.wallLoaded=true; }
function wallHTML(){
  if(!S.wallLoaded) return `<section class="card pzcard"><p class="hint">Chargement du mur…</p></section>`;
  if(!S.wallOk) return `<section class="card pzcard"><p class="hint">Le mur des anecdotes n'est pas encore activé : la migration 081 doit être exécutée dans Supabase.</p></section>`;
  const col=S.wallColor||"jaune";
  const rot=id=>((id*37)%7-3)*0.9;
  return `<section class="card pzcard wallform"><h3>📌 Une anecdote drôle avec un patient ?</h3>
     <p class="hint wallwarn">⚠️ Jamais de nom, d'âge, de date, de lieu ni de détail qui permettrait de reconnaître le patient. Restez bienveillant : on rit <i>avec</i>, pas <i>de</i>.</p>
     <textarea id="wall-text" rows="3" maxlength="400" placeholder="Racontez en quelques lignes…" dir="auto">${esc(S.wallDraft||"")}</textarea>
     <div class="wallopts"><div class="wallcols" role="radiogroup" aria-label="Couleur du post-it">${WALL_COLORS.map(([k,h])=>`<button type="button" class="wallcol${k===col?" on":""}" data-wcol="${k}" style="background:${h}" role="radio" aria-checked="${k===col}" aria-label="${k}"></button>`).join("")}</div>
      <label class="chk2"><input type="checkbox" id="wall-anon" ${S.wallAnon?"checked":""}> Anonyme</label>
      <button type="button" class="btn" id="wall-add">📌 Épingler</button></div></section>
   <div class="wallboard">${(S.wall||[]).map(s=>{ const h=(WALL_COLORS.find(x=>x[0]===s.color)||WALL_COLORS[0])[1];
     return `<article class="postit" style="--pc:${h};--rot:${rot(s.id)}deg"><span class="pin" aria-hidden="true"></span><p dir="auto">${esc(s.body)}</p>
       <footer><small>${s.author?esc(s.author):"Anonyme"} · ${esc(fmtDate(s.created_at))}</small><span><button type="button" class="wlaugh${s.laughed?" on":""}" data-wlaugh="${s.id}" aria-pressed="${s.laughed}" title="Ça m'a fait rire">😂 ${s.laughs||""}</button>${s.mine||isAdmin()?`<button type="button" class="wdel" data-wdel="${s.id}" title="Retirer" aria-label="Retirer ce post-it">✕</button>`:""}</span></footer></article>`; }).join("")
     ||`<p class="hint wallempty">Le mur est vide. Épinglez la première anecdote !</p>`}</div>`; }
function bindWall(){
  if(!S.wallLoaded&&!S.wallLoading){ S.wallLoading=true; loadWall().finally(()=>{ S.wallLoading=false; if(S.cscreen==="pause"&&S.pz?.tab==="mur") render(); }); return; }
  const ta=$("#wall-text"); if(!ta) return; ta.oninput=()=>{ S.wallDraft=ta.value; };
  $$("[data-wcol]").forEach(b=>b.onclick=()=>{ S.wallColor=b.dataset.wcol; render(); });
  const an=$("#wall-anon"); if(an) an.onchange=()=>{ S.wallAnon=an.checked; };
  $("#wall-add").onclick=async e=>{ const t=ta.value.trim(); if(t.length<3) return toast("Écrivez votre anecdote."); e.target.disabled=true;
    if(await run(()=>sb.rpc("pause_wall_add",{p_body:t,p_color:S.wallColor||"jaune",p_anon:!!S.wallAnon}),"Épinglé au mur 📌")){ S.wallDraft=""; await loadWall(); render(); } else e.target.disabled=false; };
  $$("[data-wlaugh]").forEach(b=>b.onclick=async()=>{ const id=+b.dataset.wlaugh, s=S.wall.find(x=>x.id===id); const {data,error}=await sb.rpc("pause_wall_laugh",{p_id:id});
    if(error) return toast(frError(error)); s.laughed=!!data; s.laughs=(s.laughs||0)+(data?1:-1); render(); });
  $$("[data-wdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Retirer ?")) return; const id=+b.dataset.wdel;
    if(await run(()=>sb.rpc("pause_wall_delete",{p_id:id}),"Post-it retiré")){ S.wall=S.wall.filter(x=>x.id!==id); render(); } });
}

function pickColleagues(title, exclude, done, withName, pre){
  const others=(S.team||[]).filter(t=>t.status==="active"&&t.id!==S.me.id&&!exclude.includes(t.id)).sort((a,b)=>staffName(a.id).localeCompare(staffName(b.id)));
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true");
  v.innerHTML=`<div class="mbox"><h2>${esc(title)}</h2>${withName?`<label class="fld">Nom du groupe (obligatoire si plusieurs collègues)<input id="pc-name" maxlength="60" placeholder="Ex. Médecins, Secrétariat…"></label>`:""}
    ${withName?`<label class="chk2 pcpat"><input type="checkbox" id="pc-pat"> <span><b>Concerne des patients</b><small>Les messages seront effacés après 90 jours. Sans cette case, ils sont gardés (organisation, fonctionnement, inventaire…).</small></span></label>`:""}
    <input id="pc-q" class="pcq" placeholder="Rechercher un collègue…" aria-label="Rechercher un collègue">
    <div class="pclist">${others.map(t=>`<label class="chk2 pcrow" data-n="${esc(staffName(t.id).toLowerCase())}"><input type="checkbox" value="${t.id}" ${(pre||[]).includes(t.id)?"checked":""}> ${esc(staffName(t.id))} <small>· ${ROLE_LABEL[t.role]}</small></label>`).join("")||`<p class="hint">Personne d'autre à ajouter.</p>`}</div>
    <div class="btnrow"><button class="btn" id="pc-ok">Valider</button><button class="btn ghost" id="pc-x">Annuler</button></div></div>`;
  document.body.appendChild(v); const close=()=>v.remove();
  v.querySelector("#pc-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  v.querySelector("#pc-q").oninput=e=>{ const q=e.target.value.toLowerCase(); v.querySelectorAll(".pcrow").forEach(r=>r.hidden=!r.dataset.n.includes(q)); };
  v.querySelector("#pc-ok").onclick=async()=>{ const ids=[...v.querySelectorAll(".pcrow input:checked")].map(i=>i.value), name=withName?v.querySelector("#pc-name").value.trim():"";
    if(!ids.length&&!pre) return toast("Choisissez au moins un collègue.");
    if(withName&&ids.length>1&&!name) return toast("Donnez un nom au groupe.");
    if(await done(ids,name,!!v.querySelector("#pc-pat")?.checked)) close(); };
  v.querySelector("#pc-q").focus();
}
function pickRequest(done){
  const list=S.reqs.slice().sort((a,b)=>(a.status==="traite")-(b.status==="traite")||new Date(b.created_at)-new Date(a.created_at)).slice(0,200);
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true");
  v.innerHTML=`<div class="mbox"><h2>Joindre une demande</h2><input id="pr-q" class="pcq" placeholder="Nom du patient…" aria-label="Rechercher une demande">
    <div class="pclist">${list.map(r=>`<button type="button" class="prrow" data-pr="${r.id}" data-n="${esc(reqName(r).toLowerCase())}"><b>${esc(reqName(r))}</b><small>${TYPES[r.type].label} · ${esc(summaryLine(r.answers))} · ${fmt(r.created_at)}</small></button>`).join("")||`<p class="hint">Aucune demande.</p>`}</div>
    <div class="btnrow"><button class="btn ghost" id="pr-x">Annuler</button></div></div>`;
  document.body.appendChild(v); const close=()=>v.remove(); v.querySelector("#pr-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  v.querySelector("#pr-q").oninput=e=>{ const q=e.target.value.toLowerCase(); v.querySelectorAll(".prrow").forEach(r=>r.hidden=!r.dataset.n.includes(q)); };
  v.querySelectorAll("[data-pr]").forEach(b=>b.onclick=()=>{ close(); done(+b.dataset.pr); }); v.querySelector("#pr-q").focus();
}
function bindTeam2(){
  $$("[data-thread]").forEach(b=>b.onclick=()=>{ S.tthread=+b.dataset.thread; const me=tMembers(S.tthread).find(m=>m.user_id===S.me.id); UNREAD["t"+S.tthread]=me?me.last_read_at:"9999"; delete UNREAD["s:tmsgs:"+S.tthread]; if(me){ me.last_read_at=new Date().toISOString(); me.marked_unread=false; } render(); sb.rpc("team_read",{p_thread:S.tthread}).then(()=>{}); });
  $("#t-new").onclick=()=>pickColleagues("Nouvelle conversation",[],async(ids,name,pat)=>{ const {data,error}=await sb.rpc("team_start",{p_members:ids,p_title:name||null}); if(error){ toast(frError(error)); return false; }
    if(pat) await sb.rpc("team_set_patient",{p_thread:data,p_on:true}); await loadTeam(); S.tthread=data; render(); return true; },true);
  const back=$("#t-back"); if(back) back.onclick=()=>{ S.tthread=null; render(); };
  $$("[data-tf]").forEach(b=>b.onclick=()=>{ S.tfilter=S.tfilter===b.dataset.tf?"all":b.dataset.tf; render(); });
  const t=S.team2.threads.find(x=>x.id===S.tthread); if(!t) return;
  const fl=$("#t-flag"); if(fl) fl.onclick=async()=>{ const on=!tFlagged(t); if(await run(()=>sb.rpc("team_flag",{p_thread:t.id,p_on:on}),on?"Conversation prioritaire : elle reste en haut":"Drapeau retiré")){ const me=tMe(t); if(me) me.flagged_at=on?new Date().toISOString():null; render(); } };
  const un=$("#t-unread"); if(un) un.onclick=async()=>{ if(await run(()=>sb.rpc("team_mark_unread",{p_thread:t.id,p_on:true}),"Marquée comme non lue")){ const me=tMe(t); if(me) me.marked_unread=true; S.tthread=null; render(); updateBadges(); } };
  $("#t-pin").onclick=async()=>{ const on=!tPinned(t); if(await run(()=>sb.rpc("team_pin",{p_thread:t.id,p_pin:on}),on?"Conversation épinglée":"Conversation désépinglée")){ const me=tMembers(t.id).find(m=>m.user_id===S.me.id); if(me) me.pinned_at=on?new Date().toISOString():null; render(); } };
  $("#t-pat").onchange=async e=>{ const on=e.target.checked; if(await run(()=>sb.rpc("team_set_patient",{p_thread:t.id,p_on:on}),on?"Conversation marquée « patients » : effacée après 90 jours":"Conversation d'organisation : messages gardés")){ t.patient_related=on; render(); } else e.target.checked=!on; };
  const ol=$("#t-older"); if(ol) ol.onclick=()=>{ ol.disabled=true; ol.textContent="Chargement…"; loadOlder(t); };
  hydrateTeam(); requestAnimationFrame(tScroll);
  const add=$("#t-addm"); if(add) add.onclick=()=>pickColleagues("Ajouter au groupe",tMembers(t.id).map(m=>m.user_id),async ids=>{ if(await run(()=>sb.rpc("team_add",{p_thread:t.id,p_members:ids}),"Ajouté au groupe")){ await loadTeam(); render(); return true; } return false; });
  const lv=$("#t-leave"); if(lv) lv.onclick=async()=>{ if(!confirmInline(lv,"Quitter ce groupe ?")) return; if(await run(()=>sb.rpc("team_leave",{p_thread:t.id}),"Vous avez quitté le groupe")){ S.tthread=null; await loadTeam(); render(); } };
  $("#t-req").onclick=()=>pickRequest(id=>{ S.tattach={thread:t.id,id}; render(); $("#c-text")?.focus(); });
  const ur=$("#t-unreq"); if(ur) ur.onclick=()=>{ S.tattach=null; render(); };
  $$("[data-openreq]").forEach(b=>b.onclick=()=>{ S.sel=+b.dataset.openreq; const r=S.reqs.find(x=>x.id===S.sel); if(r){ S.scope="all"; S.iq=""; S.itype="all"; S.archive=r.status==="traite"; } S.cscreen="inbox"; render(); scrollTo(0,0); });
  const key="t"+t.id;
  bindComposer(key, async (text,pend)=>{
    const req=S.tattach&&S.tattach.thread===t.id?S.tattach.id:null;
    const args={p_thread:t.id,p_body:text||"",p_request:req,p_mime:null,p_name:null,p_data:null};
    if(pend){ toast("Envoi…"); args.p_mime=pend.mime; args.p_name=pend.name; args.p_data=await blobToB64(pend.blob); }
    const {error}=await sendWithReply(key, rp=>sb.rpc("team_send",rp&&!pend?{...args,p_reply:rp}:args)); if(error){ toast(frError(error)); return false; }
    S.drafts[key]=""; S.tattach=null; clearPend(); await loadTeam(); render(); return true;
  });
}
// petite confirmation en deux temps (pas de fenêtre système)
function confirmInline(btn,label){ if(btn.dataset.sure) return true; btn.dataset.sure="1"; const old=btn.textContent; btn.textContent=label+" Touchez à nouveau"; setTimeout(()=>{ if(document.body.contains(btn)){ btn.textContent=old; delete btn.dataset.sure; } },4000); return false; }

/* =====================================================================
   RÉPONDRE À UN MESSAGE (CITATION) ET RÉAGIR AVEC UN EMOJI — comme sur WhatsApp
   Ordinateur : survoler la bulle → bouton 🙂, ou clic droit. Téléphone : appui long sur la bulle.
   ===================================================================== */
SI.react='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.2 1.8 3.5 1.8 3.5-1.8 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>';
SI.reply='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
const REACTS=["👍","❤️","😂","😮","😢","🙏","✅"];
S.replyTo=null;   // {key, kind:"r"|"t", id}
function rxFind(kind,id){
  if(kind==="t"){ const m=S.team2.msgs.find(x=>x.id===id); return m?{m,thread:m.thread_id}:null; }
  for(const r of S.reqs||[]){ const m=(r.messages||[]).find(x=>x.id===id); if(m) return {m,r}; } return null; }
function rxSnippet(kind,m){
  if(!m) return "";
  if(kind==="t"){ const t=m.deleted_at?"🚫 Message supprimé":m.body||(m.file_mime?(m.file_mime.startsWith("audio")?"🎤 Message vocal":m.file_mime==="application/pdf"?"📄 "+(m.file_name||"PDF"):"📷 Photo"):m.request_id?"📋 Demande jointe":""); return t.length>140?t.slice(0,140)+"…":t; }
  const a=m.attachments||[];
  let t=(a.length&&AUTO_BODY.test(m.body))||!m.body ? (a[0]?(a[0].kind==="image"?"📷 Photo":a[0].kind==="audio"?"🎤 Message vocal":"📄 "+(a[0].name||"Document")):"") : m.body;
  return t.length>140?t.slice(0,140)+"…":t; }
function rxAuthor(kind,f){
  if(!f) return "";
  if(kind==="t") return f.m.author_id===S.me.id?"Vous":staffName(f.m.author_id);
  const pat=S.me.role==="patient", mine=pat?f.m.from_patient:(!f.m.from_patient&&f.m.author_id===S.me.id);
  return mine?"Vous":(chatName(f.m,f.r,pat?"patient":"centre")||"Le centre"); }
function quoteHTML(kind,q,name){
  if(!q) return `<div class="quote off"><span>Message d'origine non disponible</span></div>`;
  return `<button type="button" class="quote" data-jump="${kind}:${q.id}"><b>${esc(name)}</b><span dir="auto">${esc(rxSnippet(kind,q))}</span></button>`; }
function reactsHTML(kind,id,list,r){
  list=list||[]; if(!list.length) return "";
  const g=new Map(); list.forEach(x=>{ if(!g.has(x.emoji)) g.set(x.emoji,[]); g.get(x.emoji).push(x.user_id); });
  const pat=S.me.role==="patient";
  const who=u=>u===S.me.id?"vous":(S.team||[]).some(t=>t.id===u)?staffName(u):r?patientName(r.patient_id):"un collègue";
  return `<div class="reacts">${[...g].map(([e,us])=>{ const mine=us.includes(S.me.id), oth=us.some(u=>u!==S.me.id);
    const tt=pat?(mine&&oth?"Vous et le centre":mine?"Votre réaction · toucher pour la retirer":"Réaction du centre"):us.map(who).join(", ")+(mine?" · toucher pour retirer":"");
    return `<button type="button" class="rchip${mine?" mine":""}" data-react="${kind}:${id}:${e}" aria-pressed="${mine}" title="${esc(tt)}">${e}${us.length>1?`<i>${us.length}</i>`:""}</button>`; }).join("")}</div>`; }
function myReact(kind,id){
  const f=rxFind(kind,id); if(!f) return null;
  const L=kind==="t"?(S.team2.reacts||[]).filter(x=>x.message_id===id):(f.m.message_reactions||[]);
  return (L.find(x=>x.user_id===S.me.id)||{}).emoji||null; }
function rxRedraw(kind,id){
  const el=document.querySelector(`[data-mk="${kind}:${id}"]`); if(!el) return; const f=rxFind(kind,id); if(!f) return;
  el.querySelector(":scope > .reacts")?.remove();
  el.insertAdjacentHTML("beforeend", kind==="t"?reactsHTML("t",id,(S.team2.reacts||[]).filter(x=>x.message_id===id)):reactsHTML("r",id,f.m.message_reactions,f.r)); }
async function doReact(kind,id,emoji){
  const f=rxFind(kind,id); if(!f) return; const cur=myReact(kind,id), e=cur===emoji?"":emoji;
  const {error}=await sb.rpc(kind==="t"?"react_team_message":"react_message",{p_message:id,p_emoji:e});
  if(error){ toast(frError(error)); return; }
  if(kind==="t"){ S.team2.reacts=(S.team2.reacts||[]).filter(x=>!(x.message_id===id&&x.user_id===S.me.id)); if(e) S.team2.reacts.push({message_id:id,user_id:S.me.id,emoji:e}); }
  else { f.m.message_reactions=(f.m.message_reactions||[]).filter(x=>x.user_id!==S.me.id); if(e) f.m.message_reactions.push({user_id:S.me.id,emoji:e}); }
  rxRedraw(kind,id); }
function rxKey(kind,f){ if(kind==="t") return "t"+f.thread; return (S.me.role==="patient"?"p":"s")+f.r.id; }
function replyBarHTML(key){
  const R=S.replyTo; if(!R||R.key!==key) return ""; const f=rxFind(R.kind,R.id); if(!f) return "";
  return `<div class="replybar" id="replybar"><span class="rbic" aria-hidden="true">${SI.reply}</span><div class="quote"><b>Réponse à ${esc(rxAuthor(R.kind,f))}</b><span dir="auto">${esc(rxSnippet(R.kind,f.m))}</span></div><button type="button" class="cbtn sm" id="c-unreply" aria-label="Annuler la réponse">✕</button></div>`; }
function bindReplyBar(){ const x=$("#c-unreply"); if(x) x.onclick=()=>{ S.replyTo=null; $("#replybar")?.remove(); $("#c-text")?.focus({preventScroll:true}); }; }
function startReply(kind,id){
  const f=rxFind(kind,id), ta=$("#c-text"); if(!f||!ta) return;
  S.replyTo={key:rxKey(kind,f),kind,id};
  $("#replybar")?.remove(); $("#chatbar")?.insertAdjacentHTML("afterbegin",replyBarHTML(S.replyTo.key)); bindReplyBar();
  ta.focus({preventScroll:true}); }
// envoi avec la citation ; si le serveur n'a pas encore la mise à jour (migration 055), on envoie sans citation
async function sendWithReply(key, call){
  const rp=S.replyTo&&S.replyTo.key===key?S.replyTo.id:null;
  let res=await call(rp);
  if(rp&&res&&res.error&&/reply|schema cache|function|column/i.test(JSON.stringify(res.error))) res=await call(null);
  if(res&&!res.error&&rp) S.replyTo=null;
  return res; }
function closeMsgActions(){ $("#mactpop")?.remove(); }
function openMsgActions(mk, anchor){
  closeMsgActions(); const [kind,sid]=mk.split(":"), id=+sid, f=rxFind(kind,id); if(!f) return;
  const canReply=!!$("#c-text")&&!(rxFind(kind,id)?.m.deleted_at), cur=myReact(kind,id), txt=kind==="t"?f.m.body:(f.m.attachments?.length&&AUTO_BODY.test(f.m.body)?"":f.m.body);
  const canReact=(kind==="t"?S.team2.rxOk:RX_OK)&&!f.m.deleted_at;
  const own=kind==="t"&&S.tEditOk&&f.m.author_id===S.me.id&&!f.m.deleted_at;
  const canEdit=(own&&!!f.m.body)||(kind==="r"&&ED_OK&&S.me.role!=="patient"&&!f.m.from_patient&&f.m.author_id===S.me.id&&!!f.m.body&&!AUTO_BODY.test(f.m.body)&&f.r&&f.r.status!=="traite"&&!f.r.purged_at);
  const pop=document.createElement("div"); pop.id="mactpop"; pop.className="mactpop"; pop.setAttribute("role","menu"); pop.setAttribute("aria-label","Actions sur le message");
  pop.innerHTML=`${canReact?`<div class="rrow">${REACTS.map(e=>`<button type="button" role="menuitem" data-pe="${e}" class="${cur===e?"on":""}" aria-label="Réagir ${e}">${e}</button>`).join("")}</div>`:""}
    <div class="racts">${canReply?`<button type="button" role="menuitem" data-pa="reply">${SI.reply}<span>Répondre</span></button>`:""}${txt&&!f.m.deleted_at?`<button type="button" role="menuitem" data-pa="copy">${IC.doc}<span>Copier le texte</span></button>`:""}${canEdit?`<button type="button" role="menuitem" data-pa="edit">✏️<span>Modifier</span></button>`:""}${own?`<button type="button" role="menuitem" data-pa="del" class="danger">🗑️<span>Supprimer</span></button>`:""}</div>`;
  if(!pop.querySelector("button")) return;
  document.body.appendChild(pop);
  const b=(anchor.querySelector(".bub,.tm")||anchor).getBoundingClientRect(), pw=pop.offsetWidth, ph=pop.offsetHeight;
  let top=b.top-ph-8; if(top<8) top=Math.min(innerHeight-ph-8,b.bottom+8);
  const mine=anchor.classList.contains("me"); let left=mine?b.right-pw:b.left; left=Math.max(8,Math.min(innerWidth-pw-8,left));
  pop.style.top=top+"px"; pop.style.left=left+"px";
  anchor.classList.add("mhl");
  const done=()=>{ anchor.classList.remove("mhl"); closeMsgActions(); document.removeEventListener("pointerdown",off,true); removeEventListener("keydown",k); removeEventListener("scroll",done,true); };
  const off=e=>{ if(!pop.contains(e.target)) done(); }, k=e=>{ if(e.key==="Escape") done(); };
  setTimeout(()=>{ document.addEventListener("pointerdown",off,true); addEventListener("scroll",done,true); },0); addEventListener("keydown",k);
  pop.querySelectorAll("[data-pe]").forEach(x=>x.onclick=()=>{ done(); doReact(kind,id,x.dataset.pe); });
  pop.querySelectorAll("[data-pa]").forEach(x=>x.onclick=async()=>{ done();
    if(x.dataset.pa==="reply") startReply(kind,id);
    else if(x.dataset.pa==="edit") (kind==="t"?tEditMsg(f.m):rEditMsg(f.m));
    else if(x.dataset.pa==="del") tDeleteMsg(f.m);
    else { try{ await navigator.clipboard.writeText(txt); toast("Texte copié"); }catch(e){ toast("La copie n'a pas pu être faite."); } } });
  (pop.querySelector("[data-pe],[data-pa]"))?.focus({preventScroll:true});
}
// modifier / supprimer un de ses messages (messagerie de l'équipe)
function tMsgDialog(title,inner,okLabel,okClass,onOk){
  const v=document.createElement("div"); v.className="modal tmdlg"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-label",title);
  v.innerHTML=`<div class="mbox"><h2>${title}</h2>${inner}<div class="btnrow"><button type="button" class="btn ${okClass}" data-ok>${okLabel}</button><button type="button" class="btn ghost" data-no>Annuler</button></div></div>`;
  document.body.appendChild(v);
  const close=()=>{ v.remove(); removeEventListener("keydown",k); }, k=e=>{ if(e.key==="Escape") close(); };
  addEventListener("keydown",k); v.onclick=e=>{ if(e.target===v) close(); }; v.querySelector("[data-no]").onclick=close;
  const ok=v.querySelector("[data-ok]"); ok.onclick=async()=>{ ok.disabled=true; if(await onOk(v)) close(); else ok.disabled=false; };
  return v; }
function tEditMsg(m){
  const v=tMsgDialog("Modifier le message",`<textarea id="tm-edit" rows="4" maxlength="4000" dir="auto">${esc(m.body||"")}</textarea><p class="hint small">Les autres verront la mention « modifié ». Aucune nouvelle notification n'est envoyée.</p>`,"Enregistrer","",async()=>{
    const body=v.querySelector("#tm-edit").value.trim(); if(body===(m.body||"").trim()) return true;
    if(!body&&!m.file_mime&&!m.request_id){ toast("Le message ne peut pas être vide : supprimez-le plutôt."); return false; }
    const r=await run(()=>sb.rpc("team_edit",{p_id:m.id,p_body:body}),"Message modifié"); if(!r) return false;
    m.body=body; m.edited_at=new Date().toISOString(); render(); return true; });
  const ta=v.querySelector("#tm-edit"); ta.focus(); ta.setSelectionRange(ta.value.length,ta.value.length); }
function rEditMsg(m){
  const v=tMsgDialog("Corriger le message",`<textarea id="tm-edit" rows="5" maxlength="4000" dir="auto">${esc(m.body||"")}</textarea><p class="hint small">Le patient verra la mention « modifié » et recevra une notification neutre (« Un message du centre a été corrigé »). L'ancienne version est conservée dans l'historique, visible par l'équipe, et la correction est inscrite dans le journal.</p>`,"Enregistrer la correction","",async()=>{
    const body=v.querySelector("#tm-edit").value.trim(); if(body===(m.body||"").trim()) return true;
    if(!body){ toast("Le message ne peut pas être vide."); return false; }
    const r=await run(()=>sb.rpc("staff_edit_message",{p_id:m.id,p_body:body}),"Message corrigé"); if(!r) return false;
    m.body=body; m.edited_at=new Date().toISOString(); render(); return true; });
  const ta=v.querySelector("#tm-edit"); ta.focus(); ta.setSelectionRange(ta.value.length,ta.value.length); }
async function showMsgHistory(kind,id){
  const {data,error}=await sb.rpc("get_message_history",{p_kind:kind,p_id:id});
  if(error) return toast(frError(error));
  const h=data||[];
  const list=h.length?[`<li><b>Version d'origine</b><p dir="auto">${esc(h[0].old_body||"(vide)")}</p></li>`,
    ...h.map((x,i)=>`<li><b>${i===h.length-1?"Version actuelle":"Version "+(i+2)}</b> <small>modifiée par ${esc(x.edited_by)}, ${esc(fmtDate(x.edited_at))} à ${esc(hm(x.edited_at))}</small><p dir="auto">${esc(x.new_body||"(vide)")}</p></li>`)].join("")
    :`<li>Aucun historique enregistré pour ce message (modifié avant la mise en place de l'historique).</li>`;
  const v=tMsgDialog("Historique des modifications",`<ol class="mhist">${list}</ol>`,"Fermer","",async()=>true);
  v.querySelector("[data-no]").remove(); }
function tDeleteMsg(m){
  tMsgDialog("Supprimer ce message ?",`<p>Il sera remplacé par « Message supprimé » pour tous les membres de la conversation, avec sa pièce jointe et ses réactions. Cette action est définitive.</p>`,"Supprimer","danger",async()=>{
    const r=await run(()=>sb.rpc("team_delete",{p_id:m.id}),"Message supprimé"); if(!r) return false;
    Object.assign(m,{body:"",file_mime:null,file_name:null,file_size:null,request_id:null,edited_at:null,deleted_at:new Date().toISOString()});
    S.team2.reacts=(S.team2.reacts||[]).filter(x=>x.message_id!==m.id); render(); return true; }); }
// gestes communs à toutes les conversations (une seule fois)
(function(){
  let lp=null, suppress=false;
  const target=e=>e.target.closest&&e.target.closest("[data-mk]");
  document.addEventListener("click",e=>{
    if(suppress&&!e.target.closest("#mactpop")){ suppress=false; e.preventDefault(); e.stopPropagation(); return; }
    const rc=e.target.closest("[data-react]"); if(rc){ const [k,i,em]=rc.dataset.react.split(":"); doReact(k,+i,em); return; }
    const mh=e.target.closest("[data-mhist]"); if(mh){ e.stopPropagation(); const [k,i]=mh.dataset.mhist.split(":"); showMsgHistory(k,+i); return; }
    const ma=e.target.closest("[data-mact]"); if(ma){ e.stopPropagation(); openMsgActions(ma.dataset.mact, ma.closest("[data-mk]")); return; }
    const j=e.target.closest("[data-jump]"); if(j){ const el=document.querySelector(`[data-mk="${j.dataset.jump}"]`);
      if(!el){ toast("Ce message n'est plus affiché ici."); return; } el.scrollIntoView({block:"center",behavior:"smooth"}); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
  },true);
  document.addEventListener("contextmenu",e=>{ const t=target(e); if(!t||e.target.closest("audio,input,textarea")) return; e.preventDefault(); openMsgActions(t.dataset.mk,t); });
  document.addEventListener("pointerdown",e=>{ if(e.pointerType==="mouse") return; const t=target(e); if(!t||e.target.closest("audio,.rchip,.mact,.quote,input,textarea")) return;
    const x=e.clientX, y=e.clientY; clearTimeout(lp?.timer);
    lp={x,y,timer:setTimeout(()=>{ lp=null; suppress=true; setTimeout(()=>suppress=false,700); navigator.vibrate?.(15); openMsgActions(t.dataset.mk,t); },480)}; });
  const cancel=()=>{ if(lp){ clearTimeout(lp.timer); lp=null; } };
  document.addEventListener("pointermove",e=>{ if(lp&&Math.hypot(e.clientX-lp.x,e.clientY-lp.y)>10) cancel(); });
  document.addEventListener("pointerup",cancel); document.addEventListener("pointercancel",cancel);
})();

/* =====================================================================
   SUGGESTION OU PROBLÈME — patients et équipe écrivent à l'administrateur de l'app
   ===================================================================== */
SI.idea='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>';
function deviceLabel(){ const u=navigator.userAgent||"";
  const os=/iPhone|iPad|iPod/.test(u)?"iPhone/iPad":/Android/.test(u)?"Android":/Mac OS X/.test(u)?"Mac":/Windows/.test(u)?"Windows":"Autre";
  const br=/Edg\//.test(u)?"Edge":/Firefox\//.test(u)?"Firefox":/Chrome\//.test(u)?"Chrome":/Safari\//.test(u)?"Safari":"";
  return (IS_NATIVE?"App ":"Navigateur ")+os+(br&&!IS_NATIVE?" · "+br:"")+" · "+innerWidth+"×"+innerHeight; }
function openFeedback(kind0){
  const pat=S.me&&S.me.role==="patient"; let kind=kind0||"suggestion";
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-labelledby","fb-t");
  const draw=()=>{ v.innerHTML=`<div class="mbox fbbox"><h2 id="fb-t">Une idée ou un problème ?</h2>
    <div class="seg fbseg" role="radiogroup" aria-label="Type de message"><button type="button" role="radio" data-fk="suggestion" aria-checked="${kind==="suggestion"}">💡 Suggestion</button><button type="button" role="radio" data-fk="probleme" aria-checked="${kind==="probleme"}">⚠️ Signaler un problème</button></div>
    <label class="fld" for="fb-body">${kind==="probleme"?"Qu'est-ce qui ne marche pas ? Où, et que s'est-il passé ?":"Votre idée pour améliorer l'app"}<textarea id="fb-body" rows="5" maxlength="2000" placeholder="${kind==="probleme"?"Ex. Quand je touche « Envoyer », rien ne se passe.":"Ex. Pouvoir choisir l'heure du rappel."}">${esc(v._t||"")}</textarea></label>
    <p class="hint">${pat?"Ce message va à l'équipe qui s'occupe de l'app, pas à votre médecin : n'y mettez pas de question de santé. Pour cela, faites une demande.":"Ce message va à l'administrateur de l'app. Pas de donnée de patient ici."}</p>
    <p class="hint small" translate="no">Version ${APP_VERSION} · ${esc(deviceLabel())}</p>
    <div class="btnrow"><button class="btn" id="fb-go">Envoyer</button><button class="btn ghost" id="fb-x">Annuler</button></div></div>`;
    const ta=v.querySelector("#fb-body"); ta.oninput=()=>{ v._t=ta.value; };
    v.querySelectorAll("[data-fk]").forEach(b=>b.onclick=()=>{ kind=b.dataset.fk; draw(); v.querySelector("#fb-body").focus(); });
    v.querySelector("#fb-x").onclick=close;
    v.querySelector("#fb-go").onclick=async e=>{ const t=ta.value.trim(); if(!t){ toast("Écrivez votre message."); ta.focus(); return; }
      e.target.disabled=true;
      const ok=await run(()=>sb.rpc("send_feedback",{p_kind:kind,p_body:t,p_screen:String((pat?S.screen:S.cscreen)||"").slice(0,40),p_version:APP_VERSION,p_device:deviceLabel().slice(0,120)}),"Merci ! Votre message a bien été envoyé.");
      if(ok){ close(); if(!pat&&isAdmin()&&S.fbLoaded){ await loadFeedback(); if(S.cscreen==="feedback") render(); } } else e.target.disabled=false; }; };
  const close=()=>{ v.remove(); removeEventListener("keydown",k); }, k=e=>{ if(e.key==="Escape") close(); };
  draw(); document.body.appendChild(v); v.onclick=e=>{ if(e.target===v) close(); }; addEventListener("keydown",k);
  v.querySelector("#fb-body").focus();
}
// écran de l'administrateur : toutes les suggestions et les problèmes signalés
S.fbFilter="nouveau";
async function loadFeedback(){ const {data,error}=await sb.from("feedback").select("*").order("created_at",{ascending:false}).limit(500);
  S.fbOk=!error; S.feedback=error?[]:(data||[]); S.fbLoaded=true; }
const fbNew = () => (S.feedback||[]).filter(f=>f.status==="nouveau").length;
function fbAuthor(f){ if(!f.user_id) return "Compte supprimé"; if(f.user_id===S.me.id) return "Vous";
  const t=(S.team||[]).find(x=>x.id===f.user_id); if(t) return staffName(f.user_id)+" · "+(ROLE_LABEL[t.role]||"équipe");
  const pn=patientName(f.user_id); return (pn&&pn!=="?"?pn:"Un patient")+" · patient"; }
function feedbackHTML(){
  if(!S.fbLoaded) return `<div class="chead"><div><h1>Suggestions et problèmes</h1></div></div><div class="empty">Chargement…</div>`;
  const F=S.fbFilter, all=S.feedback||[], L=all.filter(f=>F==="tout"||f.status===F);
  const cnt=k=>all.filter(f=>k==="tout"||f.status===k).length;
  const ST={nouveau:"Nouveau",vu:"Vu",fait:"Fait"};
  return `<div class="chead"><div><h1>Suggestions et problèmes</h1><p>Envoyés par les patients et par l'équipe avec le bouton « Une idée ou un problème ? ». Classés « faits », ils sont effacés après 1 an.</p></div><button class="btn ghost" id="fb-mine">💡 Écrire</button></div>
  ${!S.fbOk?`<p class="hint">Cette rubrique sera disponible après la mise à jour du serveur (migration 055).</p>`:""}
  <div class="tfil fbfil" role="group" aria-label="Afficher">${[["nouveau","Nouveaux"],["vu","Vus"],["fait","Faits"],["tout","Tout"]].map(([k,l])=>`<button type="button" data-fbf="${k}" aria-pressed="${F===k}">${l} <i>${cnt(k)}</i></button>`).join("")}</div>
  <div class="settings">${L.map(f=>`<section class="card fbcard ${f.kind}"><div class="fbhd"><span class="fbk">${f.kind==="probleme"?"⚠️ Problème":"💡 Suggestion"}</span><span class="pill st-${f.status==="fait"?"traite":f.status==="vu"?"encours":"nouveau"}">${ST[f.status]}</span><small>${fmt(f.created_at)}</small></div>
     <p class="fbwho"><b>${esc(fbAuthor(f))}</b></p><p class="fbbody" dir="auto">${esc(f.body)}</p>
     <p class="hint small" translate="no">${[f.screen?"Écran : "+f.screen:"",f.app_version?"Version "+f.app_version:"",f.device||""].filter(Boolean).map(esc).join(" · ")}</p>
     <label class="fld">Note (visible par l'administrateur uniquement)<input data-fbn="${f.id}" maxlength="500" value="${esc(f.admin_note||"")}" placeholder="Ex. corrigé dans la version du 30/10"></label>
     <div class="btnrow">${f.status!=="vu"?`<button type="button" class="btn ghost" data-fbs="${f.id}:vu">Marquer vu</button>`:""}${f.status!=="fait"?`<button type="button" class="btn" data-fbs="${f.id}:fait">Fait ✓</button>`:`<button type="button" class="btn ghost" data-fbs="${f.id}:nouveau">Rouvrir</button>`}</div></section>`).join("")||`<div class="empty">${F==="nouveau"?"Rien de nouveau.":"Aucun message ici."}</div>`}</div>`;
}
function bindFeedback(){
  if(!S.fbLoaded){ loadFeedback().then(()=>{ if(S.cscreen==="feedback") render(); }); return; }
  $("#fb-mine").onclick=()=>openFeedback();
  $$("[data-fbf]").forEach(b=>b.onclick=()=>{ S.fbFilter=b.dataset.fbf; render(); });
  $$("[data-fbs]").forEach(b=>b.onclick=async()=>{ const [id,st]=b.dataset.fbs.split(":"), f=S.feedback.find(x=>x.id===+id), note=$(`[data-fbn="${id}"]`)?.value||"";
    b.disabled=true; if(await run(()=>sb.rpc("set_feedback_status",{p_id:+id,p_status:st,p_note:note}),st==="fait"?"Classé « fait »":st==="vu"?"Marqué vu":"Rouvert")){ f.status=st; f.admin_note=note.trim()||null; render(); } else b.disabled=false; });
  $$("[data-fbn]").forEach(i=>i.onchange=async()=>{ const f=S.feedback.find(x=>x.id===+i.dataset.fbn); if(!f) return;
    if(await run(()=>sb.rpc("set_feedback_status",{p_id:f.id,p_status:f.status,p_note:i.value}),"Note enregistrée")) f.admin_note=i.value.trim()||null; });
}

/* ----- annonces importantes (réservées aux administrateurs) — migration 066 -----
   Fenêtre à l'ouverture de l'app jusqu'à « J'ai compris », puis bandeau épinglé jusqu'à la date de fin. */
S.anns=[]; S.annSeen=new Set(); S.annStats={};
const ANN_AUD={staff:"Équipe",patients:"Patients",all:"Tout le monde"};
const annActive = b => !b.stopped_at && new Date(b.starts_at)<=new Date() && new Date(b.ends_at)>new Date();
const annForMe = b => b.audience==="all" || (b.audience==="staff")===(S.me.role!=="patient");
const myAnns = () => S.me&&S.me.status==="active" ? (S.anns||[]).filter(b=>annActive(b)&&annForMe(b)) : [];
async function loadAnns(){
  if(!S.me||S.me.status!=="active") return;
  const adm=isAdmin();
  const [b,s]=await Promise.all([sb.from("broadcasts").select("*").order("created_at",{ascending:false}).limit(adm?100:20),
    sb.from("broadcast_seen").select("broadcast_id").eq("user_id",S.me.id)]);
  S.annOk=!b.error; S.anns=b.error?[]:(b.data||[]); if(!s.error) S.annSeen=new Set((s.data||[]).map(x=>x.broadcast_id));
  if(adm&&S.annOk){ const r=await sb.rpc("broadcast_stats"); if(!r.error) S.annStats=Object.fromEntries((r.data||[]).map(x=>[x.broadcast_id,x.seen])); }
  S.annLoaded=true;
}
const annWhen = d => new Date(d).toLocaleString("fr-BE",{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"});
function annBannerHTML(){
  const list=myAnns(); if(!list.length) return "";
  return `<div class="annban" role="region" aria-label="Annonces importantes">${list.map(b=>`<button type="button" class="annitem" data-annopen="${b.id}">
    <span class="annic" aria-hidden="true">📢</span><span class="anntx"><small>Annonce importante</small><b dir="auto">${esc(b.title)}</b>${b.body?`<span class="annbody" dir="auto">${esc(b.body)}</span>`:""}</span></button>`).join("")}</div>`;
}
function bindAnnBanner(){ $$("[data-annopen]").forEach(x=>x.onclick=()=>{ const b=S.anns.find(y=>y.id===+x.dataset.annopen); if(b) openAnn(b,{}); }); }
// fenêtre : à l'ouverture (« J'ai compris » obligatoire), depuis le bandeau (« Fermer ») ou en aperçu pour l'administrateur
function openAnn(b,{mustAck=false,preview=false}={}){
  if($(".annmodal")) return;
  const v=document.createElement("div"); v.className="modal annmodal"; v.setAttribute("role",mustAck?"alertdialog":"dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-labelledby","ann-t");
  v.innerHTML=`<div class="mbox annbox"><p class="annkick"><span aria-hidden="true">📢</span> <span>Annonce importante</span></p>
    <h2 id="ann-t" dir="auto">${esc(b.title)}</h2>${b.body?`<p class="annmsg" dir="auto">${esc(b.body)}</p>`:""}
    ${S.me.role!=="patient"&&b.ends_at?`<p class="hint">Affichée jusqu'au ${esc(annWhen(b.ends_at))}${preview&&!b.id?" (aperçu : rien n'est envoyé)":""}</p>`:""}
    <div class="btnrow"><button type="button" class="btn" id="ann-ok">${mustAck?"J'ai compris":"Fermer"}</button></div></div>`;
  const close=()=>{ v.remove(); removeEventListener("keydown",k); setTimeout(annCheck,300); };
  const k=e=>{ if(e.key==="Escape"&&!mustAck) close(); };
  v.querySelector("#ann-ok").onclick=async e=>{
    if(mustAck){ e.target.disabled=true; S.annSeen.add(b.id); const {error}=await sb.rpc("mark_broadcast_seen",{p_id:b.id}); if(error) console.error(error); }
    close(); };
  if(!mustAck) v.onclick=e=>{ if(e.target===v) close(); };
  document.body.appendChild(v); addEventListener("keydown",k); v.querySelector("#ann-ok").focus();
}
// une annonce « en fenêtre » pas encore confirmée : on l'affiche dès que l'écran est libre
function annCheck(){
  if(!S.me||S.me.status!=="active"||S.mfa||S.loading) return;
  if(document.hidden||$(".modal")||$("#lock")||document.querySelector(".viewer,.scanner,.tour")||REC||CREC) return;
  const el=document.activeElement; if(el&&/TEXTAREA|INPUT|SELECT/.test(el.tagName)&&el.value) return;
  const b=myAnns().find(x=>x.popup&&!S.annSeen.has(x.id)); if(b) openAnn(b,{mustAck:true});
}
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(annCheck,600); });
function annRt(){ clearTimeout(annRt.t); annRt.t=setTimeout(async()=>{ try{ await loadAnns(); }catch(e){ console.error(e); return; }
  const el=document.activeElement, typing=el&&/TEXTAREA|INPUT|SELECT/.test(el.tagName);
  if(!typing&&!S.pend&&!REC&&!CREC&&!$(".modal")&&S.screen!=="flow"&&!(S.me.role!=="patient"&&["compose","tasks","inventory"].includes(S.cscreen))) render(); else annCheck(); },500); }

// ----- écran de l'administrateur -----
S.annForm={aud:"staff",title:"",body:"",dur:"today",date:"",popup:true,push:true};
function annEnd(f){ const d=new Date(); d.setHours(23,59,0,0);
  if(f.dur==="date"){ if(!f.date) return null; const x=new Date(f.date+"T23:59:00"); return isNaN(x)?null:x; }
  d.setDate(d.getDate()+({today:0,tomorrow:1,d3:2,w1:6}[f.dur]||0)); return d; }
function annoncesHTML(){
  if(!isAdmin()) return "";
  if(S.annLoaded&&!S.annOk) return `<div class="chead"><div><h1>Annonces importantes</h1></div></div><div class="err">Cette rubrique sera disponible après la mise à jour de la base de données (migration 066).</div>`;
  const f=S.annForm, end=annEnd(f), max=new Date(Date.now()+60*864e5).toISOString().slice(0,10);
  const all=S.anns||[], cur=all.filter(annActive), past=all.filter(b=>!annActive(b)).slice(0,30);
  const row=b=>{ const on=annActive(b), n=S.annStats[b.id]||0;
    return `<div class="annrow${on?" on":""}"><div><b dir="auto">${esc(b.title)}</b>${b.body?`<p dir="auto">${esc(b.body)}</p>`:""}
      <small><span class="pill">${ANN_AUD[b.audience]}</span> ${b.popup?"Fenêtre + bandeau":"Bandeau seul"} · publiée le ${fmtDate(b.created_at)} · ${b.stopped_at?`arrêtée le ${fmtDate(b.stopped_at)}`:on?`jusqu'au ${esc(annWhen(b.ends_at))}`:`terminée le ${fmtDate(b.ends_at)}`}${b.popup?` · <b>${Math.max(0,n-1)}</b> personne${n-1>1?"s ont":" a"} confirmé la lecture`:""}</small></div>
      <div class="acts"><button type="button" class="mini ghostmini" data-annview="${b.id}">Voir</button>${on?`<button type="button" class="mini annstop" data-annstop="${b.id}">Arrêter</button>`:""}</div></div>`; };
  const durs=[["today","Aujourd'hui"],["tomorrow","Jusqu'à demain"],["d3","3 jours"],["w1","1 semaine"],["date","Jusqu'au…"]];
  return `<div class="chead"><div><h1>Annonces importantes</h1><p>Une information à faire voir à tout le monde : elle s'affiche en grand à l'ouverture de l'app, puis reste épinglée en haut de l'écran jusqu'à la date choisie.</p></div></div>
  <div class="settings">
  <section class="card annform"><h3>Nouvelle annonce</h3>
    <p class="fldl">Pour qui ?</p>
    <div class="seg" role="group" aria-label="Pour qui">${Object.entries(ANN_AUD).map(([k,l])=>`<button type="button" data-annaud="${k}" aria-pressed="${f.aud===k}">${k==="staff"?"👥 ":k==="patients"?"🧑 ":"🌐 "}${l}</button>`).join("")}</div>
    <label class="fld">Titre<input type="text" id="ann-title" maxlength="120" value="${esc(f.title)}" placeholder="Ex. Centre fermé ce vendredi après-midi"></label>
    <label class="fld">Message (facultatif)<textarea id="ann-body" rows="4" maxlength="1500" placeholder="Les détails utiles : quoi, quand, que faire.">${esc(f.body)}</textarea></label>
    <p class="fldl">Affichée</p>
    <div class="pchips" role="group" aria-label="Durée">${durs.map(([k,l])=>`<button type="button" class="pchip" data-anndur="${k}" aria-pressed="${f.dur===k}">${l}</button>`).join("")}</div>
    ${f.dur==="date"?`<label class="fld annd">Dernier jour<input type="date" id="ann-date" min="${todayISO()}" max="${max}" value="${esc(f.date)}"></label>`:""}
    <p class="hint">${end?`Jusqu'au ${esc(annWhen(end))}.`:"Choisissez le dernier jour (60 jours au maximum)."}</p>
    <label class="chk2"><input type="checkbox" id="ann-popup" ${f.popup?"checked":""}> Afficher en grand à l'ouverture de l'app (chacun doit toucher « J'ai compris »)</label>
    <label class="chk2"><input type="checkbox" id="ann-push" ${f.push?"checked":""}> Envoyer aussi une notification sur le téléphone, tout de suite</label>
    ${f.push&&f.aud!=="staff"?`<p class="hint">Les patients ne reçoivent la notification que s'ils ont accepté les « annonces importantes du centre ». Tous la verront dans l'app.</p>`:""}
    <p class="hint">Pas de nom de patient ni d'information médicale dans une annonce.</p>
    <div class="btnrow"><button type="button" class="btn" id="ann-go">📢 Publier</button><button type="button" class="btn ghost" id="ann-prev">Aperçu</button></div></section>
  <section class="card"><h3>En cours${cur.length?` (${cur.length})`:""}</h3>${cur.length?cur.map(row).join(""):`<p class="hint">Aucune annonce affichée en ce moment.</p>`}</section>
  ${past.length?`<section class="card"><h3>Terminées</h3>${past.map(row).join("")}<p class="hint">Effacées automatiquement 6 mois après leur fin.</p></section>`:""}
  </div>`;
}
function bindAnnonces(){
  if(!S.annLoaded&&!S.annLoading){ S.annLoading=true; loadAnns().finally(()=>{ S.annLoading=false; if(S.cscreen==="annonces") render(); }); }
  const f=S.annForm, t=$("#ann-title"), bd=$("#ann-body"); if(!t) return;
  const keep=()=>{ f.title=t.value; f.body=bd.value; };
  t.oninput=keep; bd.oninput=keep;
  $$("[data-annaud]").forEach(b=>b.onclick=()=>{ keep(); f.aud=b.dataset.annaud; render(); });
  $$("[data-anndur]").forEach(b=>b.onclick=()=>{ keep(); f.dur=b.dataset.anndur; render(); if(f.dur==="date") $("#ann-date")?.focus(); });
  const dt=$("#ann-date"); if(dt) dt.onchange=()=>{ keep(); f.date=dt.value; render(); };
  $("#ann-popup").onchange=e=>{ f.popup=e.target.checked; };
  $("#ann-push").onchange=e=>{ keep(); f.push=e.target.checked; render(); };
  $("#ann-prev").onclick=()=>{ keep(); if(!f.title.trim()){ toast("Donnez un titre à l'annonce."); t.focus(); return; } openAnn({title:f.title.trim(),body:f.body.trim(),ends_at:annEnd(f)},{preview:true}); };
  $("#ann-go").onclick=async e=>{ keep();
    if(!f.title.trim()){ toast("Donnez un titre à l'annonce."); t.focus(); return; }
    const end=annEnd(f); if(!end){ toast("Choisissez le dernier jour."); return; }
    if(end>new Date(Date.now()+60*864e5)){ toast("Une annonce dure 60 jours au maximum."); return; }
    if(!confirmInline(e.target,`Publier pour : ${ANN_AUD[f.aud].toLowerCase()} ?`)) return;
    e.target.disabled=true;
    const ok=await run(()=>sb.rpc("publish_broadcast",{p_audience:f.aud,p_title:f.title.trim(),p_body:f.body.trim(),p_popup:f.popup,p_ends:end.toISOString(),p_push:f.push}),"Annonce publiée");
    if(ok){ S.annForm={aud:f.aud,title:"",body:"",dur:"today",date:"",popup:true,push:true}; await loadAnns(); render(); } else e.target.disabled=false; };
  $$("[data-annview]").forEach(b=>b.onclick=()=>{ const x=S.anns.find(y=>y.id===+b.dataset.annview); if(x) openAnn(x,{preview:true}); });
  $$("[data-annstop]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Arrêter ?")) return; b.disabled=true;
    if(await run(()=>sb.rpc("stop_broadcast",{p_id:+b.dataset.annstop}),"Annonce arrêtée : elle n'est plus affichée")){ await loadAnns(); render(); } else b.disabled=false; });
}

/* ----- anniversaires de l'équipe ----- */
const MOIS=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
// anniversaires : d'après la date de naissance des comptes (migration 060), sinon dates indiquées à la main (059)
async function loadBirthdays(){ let r=await sb.rpc("team_birthdays"); S.bdV2=!r.error;
  if(r.error) r=await sb.from("staff_birthdays").select("user_id,day,month");
  S.bdOk=!r.error; S.bdays=r.error?[]:(r.data||[]).map(b=>({...b,shared:b.shared!==false})); S.bdLoaded=true; }
function isBdayOn(b,dt){ const m=dt.getMonth()+1, d=dt.getDate(); if(b.month===m&&b.day===d) return true;
  const y=dt.getFullYear(), leap=(y%4===0&&y%100!==0)||y%400===0; return b.month===2&&b.day===29&&m===2&&d===28&&!leap; }
function bdayBannerHTML(){
  if(!S.bdLoaded||!S.bdays?.length) return "";
  const today=new Date(), list=S.bdays.filter(b=>isBdayOn(b,today)&&(b.shared||b.user_id===S.me.id)&&(S.team||[]).some(t=>t.id===b.user_id&&t.status==="active"));
  if(!list.length) return "";
  const me=list.some(b=>b.user_id===S.me.id), others=list.filter(b=>b.user_id!==S.me.id);
  return `<div class="bdban">${me?`<p><span aria-hidden="true">🎂</span> <b>Joyeux anniversaire${S.me.first_name?" "+esc(S.me.first_name):""} !</b> Toute l'équipe vous souhaite une très belle journée.</p>`:""}
    ${others.map(b=>`<p><span aria-hidden="true">🎉</span> Aujourd'hui, c'est l'anniversaire de <b>${esc(staffFirst(b.user_id))}</b>. <button type="button" class="linkbtn" data-bdwrite="${b.user_id}">Lui écrire</button></p>`).join("")}</div>`; }
function bdayCardHTML(){
  if(!S.bdOk) return "";
  const b=(S.bdays||[]).find(x=>x.user_id===S.me.id), fromAccount=S.bdV2&&b&&S.me.birth_date;
  const pick=`<div class="pgrid"><label class="fld">Jour<select id="bd-d"><option value="">—</option>${Array.from({length:31},(_,i)=>`<option ${b?.day===i+1?"selected":""}>${i+1}</option>`).join("")}</select></label>
    <label class="fld">Mois<select id="bd-m"><option value="">—</option>${MOIS.map((m,i)=>`<option value="${i+1}" ${b?.month===i+1?"selected":""}>${m}</option>`).join("")}</select></label></div>
    <div class="btnrow"><button type="button" class="btn ghost" id="bd-save">Enregistrer</button>${b&&!fromAccount?`<button type="button" class="linkbtn" id="bd-del">Retirer</button>`:""}</div>`;
  return `<section class="card"><h3>🎂 Mon anniversaire</h3>
    ${b?`<p>Votre anniversaire : <b>${b.day} ${MOIS[b.month-1]}</b>${fromAccount?" <span class=\"hint\">(d'après la date de naissance de votre compte)</span>":""}</p>`
       :`<p class="hint">Aucune date de naissance dans votre compte : indiquez le jour et le mois si vous le souhaitez.</p>${pick}`}
    <p class="hint">Le jour J à 8 h, vous recevez un petit mot de l'équipe. Vos collègues ne voient que le jour et le mois, jamais l'année.</p>
    ${S.bdV2&&b?`<label class="chk2"><input type="checkbox" id="bd-share" ${b.shared?"checked":""}> Prévenir mes collègues le jour de mon anniversaire</label>`:""}
    ${b&&!fromAccount?`<details class="dkmore"><summary>Changer la date</summary>${pick}</details>`:""}</section>`; }
function bindBdayCard(){
  const sh=$("#bd-share"); if(sh) sh.onchange=async()=>{ const on=sh.checked;
    if(await run(()=>sb.rpc("set_birthday_shared",{p_on:on}),on?"Vos collègues seront prévenus le jour de votre anniversaire":"Votre anniversaire ne sera pas annoncé aux collègues")){ const b=(S.bdays||[]).find(x=>x.user_id===S.me.id); if(b) b.shared=on; } else sh.checked=!on; };
  const sv=$("#bd-save"); if(sv) sv.onclick=async()=>{ const d=+$("#bd-d").value||null, m=+$("#bd-m").value||null; if(!d||!m) return toast("Choisissez le jour et le mois.");
    if(await run(()=>sb.rpc("set_my_birthday",{p_day:d,p_month:m}),`Anniversaire enregistré : ${d} ${MOIS[m-1]}`)){ await loadBirthdays(); render(); } };
  const dl=$("#bd-del"); if(dl) dl.onclick=async()=>{ if(await run(()=>sb.rpc("set_my_birthday",{p_day:null,p_month:null}),"Anniversaire retiré")){ await loadBirthdays(); render(); } };
}
async function writeTo(uid){
  const direct=(S.team2.threads||[]).find(t=>t.kind==="direct"&&tMembers(t.id).some(m=>m.user_id===uid)&&tMembers(t.id).some(m=>m.user_id===S.me.id));
  let id=direct?.id;
  if(!id){ const {data,error}=await sb.rpc("team_start",{p_members:[uid],p_title:null}); if(error){ toast(frError(error)); return; } id=data; await loadTeam(); }
  S.tthread=id; S.cscreen="messages"; S.drafts["t"+id]=S.drafts["t"+id]||"Joyeux anniversaire ! 🎂"; render(); scrollTo(0,0); }

/* ----- fiches conseils (PDF du centre, à envoyer aux patients) ----- */
const FICHES_LIB=[
 ["Prévention","fiche-coeur-prevention.pdf","Protéger son cœur et ses artères","Alimentation et activité physique pour l'adulte"],
 ["Vaccination","fiche-vaccination-enfants.pdf","Calendrier de vaccination de l'enfant","Programme ONE, nouveau calendrier du 1er novembre 2026"],
 ["Diabète","fiche-diabete-alimentation.pdf","Bien manger avec un diabète","Assiette, aliments à privilégier, hypoglycémie"],
 ["Diabète","fiche-diabete-ramadan.pdf","Diabète et jeûne du ramadan","Peut-on jeûner, médicaments, glycémie, quand rompre le jeûne"],
 ["Diabète","fiche-hypoglycemie.pdf","L'hypoglycémie","Les signes, la règle des « 15 », l'éviter"],
 ["Grossesse","fiche-grossesse-dates-cles.pdf","Grossesse : les dates clés","NIPT, échographies, test du sucre, vaccins, médicaments à éviter, démarches"],
 ["Grossesse","fiche-grossesse-tension-alimentation.pdf","Grossesse : tension artérielle et alimentation","Signes d'alerte, mesurer sa tension, prise de poids, aliments à éviter"],
 ["Poids","fiche-obesite-adulte.pdf","Surpoids et obésité chez l'adulte","Alimentation, activité, accompagnement, médicaments, chirurgie"],
 ["Poids","fiche-obesite-enfant.pdf","Surpoids et obésité de l'enfant","En famille, sans régime : repas, activité, écrans, sommeil"],
 ["Alimentation","fiche-cholesterol-triglycerides.pdf","Cholestérol et triglycérides","À éviter, à privilégier"],
 ["Alimentation","fiche-calculs-vesicule.pdf","Calculs de la vésicule biliaire","Limiter les crises, signes d'alerte"],
 ["Alimentation","fiche-diverticulite.pdf","Diverticules et diverticulite","Pendant la poussée, puis prévention"],
 ["Alimentation","fiche-vitamines-b12-b9.pdf","Vitamines B12 et B9 (folates)","Sources alimentaires, quand compléter"]];
// fiches ajoutées par l'administrateur (base de données) + fiches fournies avec l'app
async function loadHandouts(){
  const [h,x]=await Promise.all([sb.from("handouts").select("id,category,title,subtitle,file_name,file_size,created_at,updated_at").order("category").order("title"), sb.from("handouts_hidden").select("file")]);
  S.handoutsOk=!h.error; S.handouts=h.error?[]:(h.data||[]); S.handoutsHidden=x.error?[]:(x.data||[]).map(r=>r.file); S.handoutsLoaded=true;
}
function allFiches(withHidden){
  const hid=new Set(S.handoutsHidden||[]);
  const base=FICHES_LIB.map(x=>({src:"app",id:x[1],cat:x[0],title:x[2],sub:x[3],hidden:hid.has(x[1])})).filter(x=>withHidden||!x.hidden);
  const db=(S.handouts||[]).map(h=>({src:"db",id:h.id,cat:h.category,title:h.title,sub:h.subtitle||"",size:h.file_size,at:h.updated_at||h.created_at}));
  return [...base,...db];
}
const ficheCats = L => [...new Set(L.map(x=>x.cat))].sort((a,b)=>a.localeCompare(b,"fr"));
async function ficheBlob(x){
  if(x.src==="db"){ const {data,error}=await sb.rpc("get_handout",{p_id:x.id}); if(error||!data||!data[0]) throw error||new Error("Fiche introuvable.");
    const bin=atob(data[0].data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i); return new Blob([u8],{type:"application/pdf"}); }
  const r=await fetch("fiches/"+x.id+"?v="+APP_VERSION,{cache:"no-cache"}); if(!r.ok) throw new Error("Fiche introuvable."); return new Blob([await r.blob()],{type:"application/pdf"});
}
async function openFiche(x,btn){ if(btn) btn.disabled=true;
  try{ const blob=await ficheBlob(x); if(IS_NATIVE&&SEC()){ await nativePreview(blob,x.title+".pdf"); } else { const u=URL.createObjectURL(blob); window.open(u,"_blank","noopener"); setTimeout(()=>URL.revokeObjectURL(u),60000); } }
  catch(e){ toast("La fiche n'a pas pu être ouverte."); } finally{ if(btn) btn.disabled=false; } }
async function pickFiche(done){
  if(!S.handoutsLoaded) await loadHandouts();
  const L=allFiches(false), cats=ficheCats(L);
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-labelledby","pf-t");
  v.innerHTML=`<div class="mbox ficbox"><h2 id="pf-t">Joindre une fiche conseil</h2><p class="hint">Le PDF est joint au message : vous pouvez ajouter un mot avant d'envoyer.</p>
    <input id="pf-q" class="pcq" type="search" placeholder="Rechercher une fiche…" aria-label="Rechercher une fiche">
    <div class="ficlist">${cats.map(c=>`<p class="srg" data-cat>${esc(c)}</p>${L.filter(x=>x.cat===c).map((x,i)=>`<div class="ficrow" data-n="${esc(norm(x.title+" "+x.sub+" "+c))}"><button type="button" class="ficpick" data-fk="${L.indexOf(x)}"><span class="sric">📋</span><span><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span></button><button type="button" class="linkbtn" data-fv="${L.indexOf(x)}">Voir</button></div>`).join("")}`).join("")||`<p class="hint">Aucune fiche.</p>`}</div>
    <div class="btnrow"><button class="btn ghost" id="pf-x">Annuler</button></div></div>`;
  document.body.appendChild(v); const close=()=>v.remove(); v.querySelector("#pf-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  v.querySelector("#pf-q").oninput=e=>{ const q=norm(e.target.value); v.querySelectorAll(".ficrow").forEach(r=>r.hidden=!!q&&!r.dataset.n.includes(q)); };
  v.querySelectorAll("[data-fv]").forEach(b=>b.onclick=()=>openFiche(L[+b.dataset.fv],b));
  v.querySelectorAll("[data-fk]").forEach(b=>b.onclick=async()=>{ const x=L[+b.dataset.fk]; b.disabled=true;
    try{ const blob=await ficheBlob(x); close(); await done({kind:"pdf",mime:"application/pdf",name:x.title.slice(0,70)+".pdf",blob}); }
    catch(e){ b.disabled=false; toast("La fiche n'a pas pu être chargée. Réessayez."); } });
}
function fichesHTML(){
  if(!S.handoutsLoaded) return `<div class="chead"><div><h1>Fiches conseils</h1></div></div><div class="empty">Chargement…</div>`;
  const adm=isAdmin(), L=allFiches(adm), cats=ficheCats(L), D=S.ficDraft;
  const row=x=>`<div class="medrow ficrow2${x.hidden?" fichid":""}" data-n="${esc(norm(x.title+" "+x.sub+" "+x.cat))}"><div class="ic">📋</div><div><b>${esc(x.title)}</b><small>${esc(x.sub)}${x.src==="db"?` · ajoutée ${fmt(x.at)} · ${kb(x.size)}`:" · fournie avec l'app"}${x.hidden?" · <b>masquée</b>":""}</small></div>
    <div class="acts"><button type="button" class="mini ghostmini" data-fo="${L.indexOf(x)}">Ouvrir</button>${x.hidden?"":`<button type="button" class="mini" data-fsend="${L.indexOf(x)}">${SI.pen}<span>Envoyer à un patient</span></button>`}${adm?(x.src==="db"?`<button type="button" class="linkbtn" data-fe="${x.id}">Modifier</button><button type="button" class="linkbtn" data-fd="${x.id}">Supprimer</button>`:`<button type="button" class="linkbtn" data-fh="${esc(x.id)}" data-on="${x.hidden?0:1}">${x.hidden?"Afficher":"Masquer"}</button>`):""}</div></div>`;
  const form=adm&&D?`<section class="card taskform"><h3>${D.id?"Modifier la fiche":"Ajouter une fiche"}</h3>
     ${D.id?"":`<div class="fld">Fichier PDF (5 Mo maximum)<div class="btnrow" style="margin:4px 0 0"><button type="button" class="btn ghost" id="fa-pick">${IC.clip} ${D.file?"Changer de fichier":"Choisir le PDF"}</button>${D.file?`<span class="hint">${esc(D.file.name)} · ${kb(D.file.size)}</span>`:""}</div><input type="file" id="fa-file" accept="application/pdf" hidden></div>`}
     <label class="fld">Titre<input id="fa-title" maxlength="120" value="${esc(D.title)}" placeholder="Ex. Hypertension : réduire le sel"></label>
     <label class="fld">Courte description (facultatif)<input id="fa-sub" maxlength="160" value="${esc(D.sub)}" placeholder="Ex. Les aliments les plus salés, astuces"></label>
     <label class="fld">Catégorie<input id="fa-cat" maxlength="40" list="fa-cats" value="${esc(D.cat)}" placeholder="Ex. Alimentation"><datalist id="fa-cats">${cats.map(c=>`<option value="${esc(c)}">`).join("")}</datalist></label>
     <div class="btnrow"><button class="btn" id="fa-save">${D.id?"Enregistrer":"Ajouter la fiche"}</button><button class="btn ghost" id="fa-x">Annuler</button></div>
     <p class="hint">Uniquement des documents généraux, jamais de donnée d'un patient. Le PDF est contrôlé (filtre anti-PDF piégé) avant d'être accepté.</p></section>`:"";
  return `<div class="chead"><div><h1>Fiches conseils</h1><p>Des fiches PDF à envoyer aux patients : « Envoyer à un patient » à côté de la fiche, ou 📋 à côté du champ de message dans une conversation.</p></div>${adm&&!D&&S.handoutsOk?`<button class="btn" id="fa-new">+ Ajouter une fiche</button>`:""}</div>
  <div class="ficsearch"><input id="fic-q" class="pcq" type="search" placeholder="Rechercher une fiche : diabète, vaccin, cholestérol…" aria-label="Rechercher une fiche" value="${esc(S.ficQ||"")}" autocomplete="off"></div>
  <div class="settings">${form}${adm&&!S.handoutsOk?`<p class="hint">Pour ajouter vos propres fiches, la mise à jour du serveur (migration 054) doit d'abord être faite.</p>`:""}
  ${cats.map(c=>`<section class="card ficcat"><h3>${esc(c)}</h3><div class="list">${L.filter(x=>x.cat===c).map(row).join("")}</div></section>`).join("")}
  <div class="empty" id="fic-none" hidden>Aucune fiche ne correspond. Essayez un autre mot.</div>
  <p class="hint">Conseils généraux, relus par le centre.${adm?" Les fiches masquées ne sont plus proposées à l'équipe ; vous pouvez les afficher à nouveau.":" Pour proposer une nouvelle fiche ou une correction, parlez-en à l'administrateur."}</p></div>`;
}
function bindFiches(){
  if(!S.handoutsLoaded){ loadHandouts().then(()=>{ if(S.cscreen==="fiches") render(); }); return; }
  const adm=isAdmin(), L=allFiches(adm);
  $$("[data-fo]").forEach(b=>b.onclick=()=>openFiche(L[+b.dataset.fo],b));
  const fq=$("#fic-q"), filt=()=>{ const q=norm(fq.value.trim()); S.ficQ=fq.value; let any=false;
    $$(".ficcat").forEach(sec=>{ let n=0; sec.querySelectorAll(".ficrow2").forEach(r=>{ const ok=!q||q.split(/\s+/).every(w=>r.dataset.n.includes(w)); r.hidden=!ok; if(ok) n++; }); sec.hidden=!n; if(n) any=true; });
    $("#fic-none").hidden=any||!$$(".ficcat").length; };
  if(fq){ fq.oninput=filt; filt(); }
  $$("[data-fsend]").forEach(b=>b.onclick=async()=>{ const x=L[+b.dataset.fsend]; b.disabled=true;
    try{ const blob=await ficheBlob(x);
      const C=S.compose||(S.compose={patient:null,subject:"Information",body:"",files:[],reply:true,q:""});
      if(C.files.length>=5){ b.disabled=false; return toast("Déjà 5 pièces jointes dans le message en cours : retirez-en une d'abord."); }
      const name=x.title.slice(0,70)+".pdf";
      if(!C.files.some(f=>f.name===name)) C.files.push({key:"compose",kind:"pdf",mime:"application/pdf",name,blob});
      if(!C.body.trim()) C.body="Bonjour,\n\nVous trouverez ci-joint la fiche « "+x.title+" ».\n\n";
      S.cscreen="compose"; render(); scrollTo(0,0);
      toast(C.patient?"Fiche jointe au message":"Fiche jointe : choisissez maintenant le patient");
    }catch(e){ b.disabled=false; toast("La fiche n'a pas pu être chargée. Réessayez."); } });
  const nw=$("#fa-new"); if(nw) nw.onclick=()=>{ S.ficDraft={title:"",sub:"",cat:"",file:null}; render(); };
  $$("[data-fe]").forEach(b=>b.onclick=()=>{ const h=(S.handouts||[]).find(x=>x.id===+b.dataset.fe); S.ficDraft={id:h.id,title:h.title,sub:h.subtitle||"",cat:h.category}; render(); scrollTo(0,0); });
  $$("[data-fd]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return; if(await run(()=>sb.rpc("delete_handout",{p_id:+b.dataset.fd}),"Fiche supprimée")){ await loadHandouts(); render(); } });
  $$("[data-fh]").forEach(b=>b.onclick=async()=>{ const on=b.dataset.on==="1"; if(await run(()=>sb.rpc("set_handout_hidden",{p_file:b.dataset.fh,p_hidden:on}),on?"Fiche masquée":"Fiche affichée")){ await loadHandouts(); render(); } });
  const D=S.ficDraft; if(!D) return;
  const f={title:"#fa-title",sub:"#fa-sub",cat:"#fa-cat"}; Object.entries(f).forEach(([k,sel])=>{ const el=$(sel); el.oninput=()=>{ D[k]=el.value; }; });
  const inp=$("#fa-file"), pk=$("#fa-pick"); if(pk) pk.onclick=()=>inp.click();
  if(inp) inp.onchange=()=>{ const x=inp.files[0]; inp.value=""; if(!x) return;
    if(!(x.type==="application/pdf"||/\.pdf$/i.test(x.name))) return toast("Choisissez un fichier PDF.");
    if(x.size>5*1048576) return toast("Ce PDF est trop lourd (5 Mo maximum).");
    D.file=x; if(!D.title) D.title=x.name.replace(/\.pdf$/i,"").replace(/[-_]+/g," ").slice(0,120); render(); };
  $("#fa-x").onclick=()=>{ S.ficDraft=null; render(); };
  $("#fa-save").onclick=async e=>{ const btn=e.target;
    if(!D.id&&!D.file) return toast("Choisissez d'abord le fichier PDF.");
    if(!D.title.trim()||!D.cat.trim()) return toast("Indiquez le titre et la catégorie.");
    btn.disabled=true; btn.textContent="Envoi…";
    const ok=D.id ? await run(()=>sb.rpc("edit_handout",{p_id:D.id,p_category:D.cat,p_title:D.title,p_subtitle:D.sub}),"Fiche modifiée")
      : await run(async()=>sb.rpc("add_handout",{p_category:D.cat,p_title:D.title,p_subtitle:D.sub,p_name:D.file.name,p_data:await blobToB64(D.file)}),"Fiche ajoutée : elle est disponible pour toute l'équipe");
    if(ok){ S.ficDraft=null; await loadHandouts(); render(); } else { btn.disabled=false; btn.textContent=D.id?"Enregistrer":"Ajouter la fiche"; } };
}

/* ----- réponses types ----- */
const canCentreTpl = () => S.me.role==="secretariat"||S.me.role==="admin";
function tplFill(body,r){ const first=r?(r.child_id?(S.children?.[r.child_id]?.first_name||""):(S.profiles[r.patient_id]?.first_name||"")):"";
  return body.replace(/\{pr[ée]nom\}/gi,first).replace(/ ,/g,","); }
function bindTplPicker(r){
  const b=$("#c-tpl"); if(!b) return;
  b.onclick=e=>{ e.stopPropagation(); const old=$("#tplpop"); if(old){ old.remove(); return; }
    const rk=t=>(t.category||"general")===(r&&r.type)?0:(t.category||"general")==="general"?1:2;
    const mine=S.tpls.filter(t=>t.owner_id===S.me.id).sort((a,b)=>rk(a)-rk(b)), centre=S.tpls.filter(t=>!t.owner_id).sort((a,b)=>rk(a)-rk(b)); let tab=mine.length?"mine":"centre";
    const pop=document.createElement("div"); pop.id="tplpop"; pop.className="tplpop"; pop.setAttribute("role","dialog"); pop.setAttribute("aria-label","Réponses types");
    const paint=()=>{ const L=tab==="mine"?mine:centre;
      pop.innerHTML=`<div class="seg"><button type="button" data-tt="mine" aria-pressed="${tab==="mine"}">Mes réponses</button><button type="button" data-tt="centre" aria-pressed="${tab==="centre"}">Réponses du centre</button></div>
      <div class="tpllist">${L.map(t=>`<button type="button" class="tplit" data-tpl="${t.id}"><b>${esc(t.title)}${t.category&&t.category!=="general"&&typeof TPL_CAT!=="undefined"?` <span class="tplcat">${TPL_CAT[t.category]}</span>`:""}</b><span>${esc(tplFill(t.body,r).slice(0,140))}</span></button>`).join("")||`<p class="hint">${tab==="mine"?"Vous n'avez pas encore de réponse type.":"Aucune réponse du centre."}</p>`}</div>
      <button type="button" class="linkbtn" id="tpl-manage">+ Créer une réponse type · Gérer</button>`;
      pop.querySelectorAll("[data-tt]").forEach(x=>x.onclick=ev=>{ ev.stopPropagation(); tab=x.dataset.tt; paint(); });
      pop.querySelectorAll("[data-tpl]").forEach(x=>x.onclick=()=>{ const t=S.tpls.find(y=>y.id===+x.dataset.tpl), ta=$("#c-text"); if(!t||!ta) return;
        const txt=tplFill(t.body,r), st=ta.selectionStart??ta.value.length, en=ta.selectionEnd??ta.value.length;
        ta.value=ta.value.slice(0,st)+(st&&!/\s$/.test(ta.value.slice(0,st))?"\n":"")+txt+ta.value.slice(en); ta.dispatchEvent(new Event("input")); pop.remove(); ta.focus(); });
      pop.querySelector("#tpl-manage").onclick=()=>{ pop.remove(); S.cscreen="templates"; render(); scrollTo(0,0); }; };
    paint(); $("#chatbar").appendChild(pop);
    const off=ev=>{ if(!pop.contains(ev.target)&&ev.target!==b){ pop.remove(); document.removeEventListener("click",off); } }; setTimeout(()=>document.addEventListener("click",off),0); };
}
function templatesHTML(){
  const mine=S.tpls.filter(t=>t.owner_id===S.me.id), centre=S.tpls.filter(t=>!t.owner_id), ed=S.tedit;
  const canEd=t=>t.owner_id===S.me.id||(!t.owner_id&&(canCentreTpl()||t.created_by===S.me.id));
  const groups=Object.keys(TPL_CAT).map(k=>[k,centre.filter(t=>(t.category||"general")===k)]).filter(([,L])=>L.length);
  const row=t=>`<li><div><b>${esc(t.title)}</b> <span class="tplcat">${TPL_CAT[t.category||"general"]||""}</span><p>${esc(t.body)}</p></div>${canEd(t)?`<span class="tplact"><button type="button" class="linkbtn" data-tedit="${t.id}">Modifier</button><button type="button" class="linkbtn" data-tdel="${t.id}">Supprimer</button></span>`:""}</li>`;
  return `<div class="chead"><div><h1>Réponses types</h1><p>Des textes prêts à insérer dans vos réponses aux patients (bouton ${"💬"} à côté de la zone de message). Vous pouvez toujours les modifier avant d'envoyer.</p></div></div>
  <div class="settings">
   <section class="card"><h3>${ed&&ed.id?"Modifier la réponse":"Nouvelle réponse type"}</h3>
    <label class="fld">Titre<input id="tp-title" maxlength="80" value="${esc(ed?.title||"")}" placeholder="Ex. Prescription prête"></label>
    <label class="fld">Texte<textarea id="tp-body" rows="5" maxlength="2000" placeholder="Bonjour {prénom}, …">${esc(ed?.body||"")}</textarea></label>
    <p class="hint">Astuce : écrivez <b>{prénom}</b>, il sera remplacé par le prénom du patient.</p>
    <label class="fld">Type de demande<select id="tp-cat">${Object.entries(TPL_CAT).map(([k,l])=>`<option value="${k}" ${(ed?.category||"general")===k?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="chk2"><input type="checkbox" id="tp-centre" ${ed&&ed.id&&!ed.owner_id?"checked":""} ${ed&&ed.id?"disabled":""}> Réponse du centre (partagée avec toute l'équipe)</label>
    <p class="hint">Un ton courtois et respectueux : bonjour, merci, une formule de politesse. Pas d'information médicale propre à un patient dans un modèle.</p>
    <div class="btnrow"><button class="btn" id="tp-save">${ed&&ed.id?"Enregistrer":"Ajouter"}</button>${ed?`<button class="btn ghost" id="tp-cancel">Annuler</button>`:""}</div></section>
   <section class="card"><h3>Mes réponses</h3>${mine.length?`<ul class="tplman">${mine.map(row).join("")}</ul>`:`<p class="hint">Aucune pour l'instant.</p>`}</section>
   <section class="card"><h3>Réponses du centre</h3>${groups.length?groups.map(([k,L])=>`<h4 class="tplgh">${TPL_CAT[k]}</h4><ul class="tplman">${L.map(row).join("")}</ul>`).join(""):`<p class="hint">Aucune.</p>`}<p class="hint">Tout le monde peut en proposer ; chacun modifie les siennes, le secrétariat et l'administrateur toutes.</p></section>
  </div>`;
}
function bindTemplates(){
  $("#tp-save").onclick=async()=>{ const title=$("#tp-title").value.trim(), body=$("#tp-body").value.trim(), category=$("#tp-cat")?.value||"general"; if(!title||!body) return toast("Indiquez un titre et un texte.");
    const ed=S.tedit, centre=!!$("#tp-centre")?.checked;
    const ok = ed&&ed.id ? await run(()=>sb.from("reply_templates").update({title,body,category,updated_at:new Date().toISOString()}).eq("id",ed.id),"Enregistré")
                         : await run(()=>sb.from("reply_templates").insert({title,body,category,owner_id:centre?null:S.me.id,created_by:S.me.id}),"Réponse ajoutée");
    if(ok){ S.tedit=null; await loadTeam(); render(); } };
  const c=$("#tp-cancel"); if(c) c.onclick=()=>{ S.tedit=null; render(); };
  $$("[data-tedit]").forEach(b=>b.onclick=()=>{ S.tedit=S.tpls.find(t=>t.id===+b.dataset.tedit)||null; render(); scrollTo(0,0); });
  $$("[data-tdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return; if(await run(()=>sb.from("reply_templates").delete().eq("id",+b.dataset.tdel),"Supprimée")){ await loadTeam(); render(); } });
}

/* ----- classeur du centre ----- */
const BCAT={numero:["Numéros utiles","☎"],procedure:["Procédures","📄"],document:["Documents","📎"]};
function binderHTML(embedded){
  const q=S.bq.toLowerCase(), f=S.bfilter, ed=S.bedit;
  const list=S.binder.filter(b=>(f==="tout"||b.category===f)&&(!q||(b.title+" "+b.body+" "+(b.phone||"")+" "+(b.url||"")).toLowerCase().includes(q)));
  const form=ed?`<section class="card binform"><h3>${ed.id?"Modifier la fiche":"Nouvelle fiche"}</h3>
    <div class="pgrid"><label class="fld">Catégorie<select id="bf-cat">${Object.entries(BCAT).map(([k,[l]])=>`<option value="${k}" ${ed.category===k?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="fld">Titre<input id="bf-title" maxlength="120" value="${esc(ed.title||"")}" placeholder="Ex. Laboratoire, pharmacie de garde…"></label></div>
    <label class="fld">Texte (facultatif)<textarea id="bf-body" rows="5" maxlength="8000">${esc(ed.body||"")}</textarea></label>
    <div class="pgrid"><label class="fld">Téléphone (facultatif)<input id="bf-phone" maxlength="40" value="${esc(ed.phone||"")}" inputmode="tel"></label>
    <label class="fld">Lien web (facultatif)<input id="bf-url" maxlength="500" value="${esc(ed.url||"")}" placeholder="https://…" inputmode="url"></label></div>
    <label class="fld">Fichier (photo ou PDF, 10 Mo maximum)<input type="file" id="bf-file" accept="image/*,application/pdf"></label>
    ${ed.file_name?`<label class="chk2"><input type="checkbox" id="bf-rmfile"> Retirer le fichier actuel (${esc(ed.file_name)})</label>`:""}
    <div class="btnrow"><button class="btn" id="bf-save">Enregistrer</button><button class="btn ghost" id="bf-cancel">Annuler</button>${ed.id?`<button class="btn ghost danger" id="bf-del">Supprimer</button>`:""}</div></section>`:"";
  return `${embedded?`<div class="dirsubh"><p class="hint">Numéros utiles, procédures et documents de l'équipe.</p>${ed?"":`<button class="btn" id="b-add">＋ Ajouter une fiche</button>`}</div>`:`<div class="chead"><div><h1>Classeur du centre</h1><p>Numéros utiles, procédures et documents de l'équipe. Visible par toute l'équipe, jamais par les patients.</p></div>${ed?"":`<button class="btn" id="b-add">+ Ajouter</button>`}</div>`}
  <div class="settings">${form}
   <input class="pcq" id="b-q" value="${esc(S.bq)}" placeholder="Rechercher : labo, stérilisation, garde…" aria-label="Rechercher dans le classeur">
   <div class="tabs" role="group" aria-label="Catégorie">${[["tout","Tout"],...Object.entries(BCAT).map(([k,[l]])=>[k,l])].map(([k,l])=>`<button class="tab" data-bf="${k}" aria-pressed="${f===k}">${l}</button>`).join("")}</div>
   ${list.length?list.map(b=>`<details class="bincard"><summary><span class="bic">${BCAT[b.category][1]}</span><span class="btx"><b>${esc(b.title)}</b><small>${esc([b.phone,b.url&&b.url.replace(/^https?:\/\//,"").replace(/\/$/,""),b.file_name].filter(Boolean).join(" · ")||BCAT[b.category][0])}</small></span></summary>
     <div class="bbody">${b.body?`<p>${esc(b.body)}</p>`:""}
      <div class="btnrow">${b.phone?`<a class="btn ghost" href="tel:${esc(b.phone.replace(/[^0-9+]/g,""))}">${SI.phone} Appeler</a>`:""}${b.url?`<a class="btn ghost" href="${esc(b.url)}" target="_blank" rel="noopener">${SI.link} Ouvrir le site</a>`:""}${b.file_name?`<button type="button" class="btn ghost" data-bfile="${b.id}">📎 ${esc(b.file_name)}</button>`:""}<button type="button" class="linkbtn" data-bedit="${b.id}">Modifier</button></div>
      <p class="hint small">Mis à jour ${fmt(b.updated_at)}${b.updated_by?` par ${esc(staffName(b.updated_by))}`:""}</p></div></details>`).join("")
     :`<div class="empty">${S.binder.length?"Aucun résultat.":"Le classeur est vide. Ajoutez la première fiche."}</div>`}
  </div>`;
}
function bindBinder(){
  const add=$("#b-add"); if(add) add.onclick=()=>{ S.bedit={category:S.bfilter!=="tout"?S.bfilter:"numero"}; render(); scrollTo(0,0); };
  const q=$("#b-q"); if(q) q.oninput=()=>{ S.bq=q.value; const pos=q.selectionStart; render(); const n=$("#b-q"); n.focus(); n.setSelectionRange(pos,pos); };
  $$("[data-bf]").forEach(b=>b.onclick=()=>{ S.bfilter=b.dataset.bf; render(); });
  $$("[data-bedit]").forEach(b=>b.onclick=()=>{ S.bedit={...S.binder.find(x=>x.id===+b.dataset.bedit)}; render(); scrollTo(0,0); });
  $$("[data-bfile]").forEach(b=>b.onclick=async()=>{ b.disabled=true;
    try{ const {data,error}=await sb.rpc("binder_file",{p_id:+b.dataset.bfile}); if(error) throw error; const d=(data||[])[0]; if(!d) throw new Error("absent");
      const bin=atob(d.data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i); const blob=new Blob([u8],{type:d.mime});
      if(d.mime.startsWith("image")) openViewer(URL.createObjectURL(blob)); else if(IS_NATIVE&&SEC()) await nativePreview(blob,d.name); else window.open(URL.createObjectURL(blob),"_blank","noopener");
    }catch(e){ toast("Ce fichier n'a pas pu être ouvert."); } b.disabled=false; });
  if(!S.bedit) return;
  $("#bf-cancel").onclick=()=>{ S.bedit=null; render(); };
  const del=$("#bf-del"); if(del) del.onclick=async()=>{ if(!confirmInline(del,"Supprimer ?")) return; if(await run(()=>sb.rpc("binder_delete",{p_id:S.bedit.id}),"Fiche supprimée")){ S.bedit=null; await loadTeam(); render(); } };
  $("#bf-save").onclick=async e=>{ const title=$("#bf-title").value.trim(); if(!title) return toast("Indiquez un titre.");
    let url=$("#bf-url").value.trim(); if(url&&!/^https?:\/\//i.test(url)) url="https://"+url;
    const args={p_id:S.bedit.id||null,p_category:$("#bf-cat").value,p_title:title,p_body:$("#bf-body").value,p_phone:$("#bf-phone").value,p_url:url||null,p_mime:null,p_name:null,p_data:null,p_remove_file:!!$("#bf-rmfile")?.checked};
    const f=$("#bf-file").files[0];
    if(f){ if(f.size>10*1048576) return toast("Fichier trop lourd (10 Mo maximum).");
      const isPdf=f.type==="application/pdf"||/\.pdf$/i.test(f.name); e.target.disabled=true;
      try{ const blob=isPdf?f:await shrinkImage(f); args.p_mime=isPdf?"application/pdf":"image/jpeg"; args.p_name=(isPdf?(f.name||"document.pdf"):"photo.jpg").slice(0,120); args.p_data=await blobToB64(blob); }
      catch(err){ e.target.disabled=false; return toast("Ce fichier n'a pas pu être lu."); } }
    e.target.disabled=true;
    if(await run(()=>sb.rpc("binder_save",args),"Fiche enregistrée")){ S.bedit=null; await loadTeam(); render(); } else e.target.disabled=false; };
}

function staffHelpHTML(){
  const Q=[
   ["Répondre à un patient","Ouvrez la demande dans « Demandes », écrivez votre message en bas (texte, photo, document ou message vocal), puis Envoyer. Quand tout est réglé, touchez « Clôturer »."],
   ["Transmettre une demande à un collègue","Dans la demande, touchez « Transférer » et choisissez le collègue. Il est prévenu tout de suite."],
   ["Écrire à un patient qui n'a rien demandé","Bouton « Écrire à un patient » (en haut sur ordinateur, au centre de la barre sur téléphone), puis cherchez le patient."],
   ["Être prévenu sur mon téléphone","Mon profil et notifications → « Quand me prévenir » et « Activer les notifications ». Vous pouvez aussi choisir d'être prévenu en dehors des heures d'ouverture."],
   ["Je suis absent(e)","Mon profil et notifications → « En cas d'absence » : vos alertes peuvent être renvoyées à un collègue, avec un message automatique pour les patients."],
   ["Écrire à un collègue","Onglet « Messages » : conversations à deux ou en groupe, et « Tout le centre ». Le bouton 📋 joint une demande de patient : votre collègue l'ouvre en un clic s'il y a accès. Les messages sont effacés après 90 jours."],
   ["Réponses types","Dans une demande, le bouton 💬 à côté de la zone de message insère un texte prêt (le prénom du patient est ajouté). Créez les vôtres dans Moi → Mes réponses types."],
   ["Le classeur du centre","Secrétariat → Annuaire → onglet « Classeur » : numéros utiles, procédures et documents. Toute l'équipe peut ajouter et modifier les fiches."],
   ["Le menu","Sur ordinateur, le menu est à gauche, rangé en 4 rubriques : Patients (demandes, écrire, fiches, listes d'attente), Équipe (messages, tâches, congés), Secrétariat (accueil, horaires, caisse) et Le centre (actualités, classeur, inventaire). Sur téléphone : la barre du bas, et « Plus » pour tout le reste. Le chiffre rouge indique ce qui attend."],
   ["Commande vocale","Le micro 🎤 à côté de la loupe : dites par exemple « Tâche pour Fatima : rappeler le labo demain, urgent », « Message à Karim : … », « Transmission pour Sarah jusqu'à vendredi : … », « Commander 3 boîtes de gants taille M », « Congé du 22 au 26 décembre », « Pause des notifications 2 heures », « Ouvre les demandes » ou « Cherche Dupont ». L'app montre ce qu'elle a compris : vous corrigez si besoin et vous confirmez. Rien n'est fait sans votre accord. Si le grand micro n'apparaît pas (certains téléphones), touchez le micro du clavier."],
   ["Rechercher","La loupe (ou Ctrl K sur ordinateur) cherche partout : patients, demandes et leurs messages, messages de l'équipe, tâches, fiches, listes d'attente, inventaire, classeur, actualités, réponses types, caisse. Touchez un résultat pour l'ouvrir."],
   ["Épingler et classer les conversations","Messages : touchez « Épingler » en haut d'une conversation pour la garder tout en haut de votre liste (vos épingles ne changent rien pour les collègues). Les filtres Non lues · Prioritaires · Groupes · À deux · Patients trient la liste."],
   ["Suivi des examens demandés","Tâches → « 🧪 Examen demandé » (prestataires) : choisissez le patient, cochez les examens (prise de sang, échographie, IRM…), ajoutez une précision et la date où les résultats sont attendus (raccourcis 3 jours, 1 semaine…). L'examen reste dans vos tâches : « Résultats reçus » quand ils arrivent, puis cochez la case quand le patient a été contacté. Rappel le jour prévu ; en rouge si les résultats tardent. Filtre « 🧪 Examens » pour tout voir d'un coup. Effacé 90 jours après avoir été coché, comme les autres tâches liées à un patient."],
   ["Notification de nouvelle tâche","Quand un collègue vous confie une tâche ou vous ajoute dans « Aussi concernés », vous recevez une notification (sans le titre ni le nom du patient) ; elle arrive aussi le soir et le week-end, sauf si vous avez décoché « Équipe » dans Mon profil. Le secrétariat est prévenu quand quelqu'un d'autre ajoute quelque chose à la liste de l'Accueil."],
   ["Infos et documents (accueil)","Secrétariat → Infos et documents. Coordonnées : nom, adresse, BCE, IBAN, avec des boutons « Copier » (ex. pour un fournisseur) ; l'administrateur les modifie avec le crayon. Reçu : nom du patient, montant, moyen de paiement, objet → « Créer le reçu » fait un PDF numéroté (R-2026-0001) à imprimer ; en espèces, il peut aussi aller dans la Caisse. Facture : destinataire, lignes et montants, texte libre → PDF numéroté (F-2026-0001) avec l'IBAN et la communication. Documents : tous les reçus et factures, à rouvrir ou imprimer ; une erreur se corrige en annulant (jamais en effaçant). Prestataires : choisissez un prestataire pour voir ses infos (jours, tarifs, à savoir…). Mots de passe (secrétariat et administration) : chiffrés, « Afficher » ou « Copier » ; chaque affichage est noté."],
   ["Inventaire : le stock","Le centre → Inventaire → 📦 Stock : un onglet par famille (Administratif, Médicaments, Vaccins, Matériel médical, Cuisine, Entretien, Salle d'attente). Une ligne par article avec le total, où il est rangé et la péremption la plus proche (rouge : périmé, orange : bientôt ou en partie périmé). Touchez un article : quantité par local avec − / +, date de péremption, n° de lot (médicaments, vaccins), et « Ajouter à À commander ». « ⚠️ Alertes » ne montre que ce qui est périmé, bientôt périmé ou sous le stock minimum. « Excel » télécharge tout le stock. Toute l'équipe peut modifier."],
   ["Anniversaires","L'anniversaire vient de la date de naissance de votre compte (les collègues ne voient que le jour et le mois). Le jour J à 8 h, vous recevez un petit mot, et vos collègues un rappel ; les anniversaires du week-end sont annoncés le vendredi. Moi → Mon profil → « Mon anniversaire » : décochez « Prévenir mes collègues » si vous préférez rester discret. Ce jour-là, un bandeau dans Demandes et Messages propose « Lui écrire »."],
   ["Ne pas oublier de répondre","Messages : en haut d'une conversation, « Prioritaire » met un drapeau rouge ; la conversation reste tout en haut de votre liste jusqu'à ce que vous retiriez le drapeau. « Non lu » la remet en gras avec une pastille, comme si vous ne l'aviez pas ouverte, jusqu'à ce que vous la rouvriez. Ces repères sont personnels : les collègues ne voient rien changer."],
   ["Ce qui est gardé, ce qui est effacé","Gardé : messages de l'équipe sur l'organisation, inventaire, congés, tâches sans patient, classeur, horaires (5 ans), caisse (10 ans). Effacé : conversations avec les patients (7 jours après la clôture), conversations d'équipe marquées « Concerne des patients » et messages qui joignent une demande (90 jours), tâches liées à un patient (90 jours après)."],
   ["Joindre un document à une tâche","Tâches et Accueil : en créant la tâche, « Joindre un document » (photo, PDF) ou « Scanner » ; ou plus tard, « Joindre » sous la tâche. 10 documents maximum, 5 Mo chacun. Seules les personnes de la tâche les voient ; ils sont effacés 90 jours après que la tâche est faite. Touchez un document pour l'ouvrir."],
   ["Discussions de cas","Équipe → Discussions de cas : « Nouvelle discussion », un titre sans nom de patient, le patient concerné (facultatif), la situation et la question, puis les collègues à inviter. Seuls les membres voient la discussion. Chacun peut compléter la note (avec historique) et répondre ; on peut inviter d'autres collègues en cours de route. La personne qui l'a ouverte la clôture quand c'est réglé : les conclusions vont dans CareConnect, et les discussions clôturées sont effacées après 6 mois. Aussi depuis la page d'un patient : « 🩺 Discussion de cas ». Les notifications ne contiennent jamais le titre ni le patient."],
   ["Inviter un intervenant externe","Dans une discussion de cas : « Inviter un intervenant externe » (nom, spécialité, e-mail), après avoir recueilli l'accord du patient. Il reçoit un lien personnel par e-mail, sans nom de patient ; avec ce lien il voit toute la discussion et peut répondre, sans compte. Le lien ne marche plus dès que la discussion est clôturée ou que vous retirez l'accès. Vous voyez quand il l'a ouvert ; « Renvoyer le lien » s'il ne le retrouve plus. Il reçoit un e-mail quand l'équipe écrit (au plus un par heure)."],
   ["Mur des anecdotes","Pause café → 📌 Anecdotes : un tableau de post-its où chacun épingle un épisode drôle vécu avec un patient, en son nom ou anonymement. Jamais de détail qui permettrait de reconnaître le patient. 😂 pour dire que ça vous a fait rire ; chacun peut retirer ses post-its."],
   ["Corriger un message envoyé à un patient","Dans une demande, sur un de vos messages : 🙂 (ou clic droit) sur ordinateur, appui long sur téléphone, puis « Modifier ». Le patient voit la mention « modifié » et reçoit une notification neutre. L'ancienne version est gardée : touchez « modifié » pour voir tout l'historique (qui, quand, quoi). La correction est aussi inscrite dans le journal. Les messages des patients ne sont jamais modifiables, et une conversation classée doit être rouverte avant correction."],
   ["Modifier ou supprimer un message","Dans les messages de l'équipe, sur un de vos messages : survolez la bulle et cliquez sur 🙂 (ou clic droit) sur ordinateur, appui long sur téléphone, puis « Modifier » ou « Supprimer ». Un message modifié porte la mention « modifié » (touchez-la pour voir l'historique) ; un message supprimé est remplacé par « Message supprimé » pour tout le monde, avec sa pièce jointe. Aucune notification n'est envoyée."],
   ["Répondre à un message et réagir","Comme sur WhatsApp, dans les demandes et dans les messages de l'équipe. Sur ordinateur : passez la souris sur une bulle et cliquez sur 🙂 (ou clic droit). Sur téléphone : appui long sur la bulle. Choisissez un emoji (il s'affiche sous la bulle ; touchez-le à nouveau pour le retirer) ou « Répondre » : le message est cité au-dessus de votre réponse. Touchez une citation pour retrouver le message d'origine."],
   ["Une idée ou un problème ?","Moi → « Une idée ou un problème ? » envoie une suggestion ou signale un souci de l'app à l'administrateur (la version et le type d'appareil sont ajoutés automatiquement). Les patients ont le même bouton dans Mon compte et dans l'Aide. L'administrateur les lit dans Le centre → Suggestions."],
   ["Envoyer une fiche conseil","Le centre → Fiches conseils : cherchez la fiche (titre, sujet), puis « Envoyer à un patient » : l'écran Écrire à un patient s'ouvre avec le PDF déjà joint ; choisissez le patient, ajoutez un mot, envoyez. Dans une conversation déjà ouverte, le bouton 📋 à côté du message fait la même chose."],
   ["Agenda Rosa","« Agenda Rosa » ouvre votre agenda Rosa dans l'app (téléphone) ou dans une fenêtre à côté (ordinateur). Connexion avec votre propre compte Rosa."],
   ["Horaires de l'accueil","Secrétariat → Horaires : touchez une case pour encoder l'arrivée, le départ et la pause d'une accueillante (ou un congé, une maladie…) ; chaque accueillante peut corriger les heures de toute l'équipe de l'accueil. Sous le tableau, une case libre pour les désidératas et indisponibilités de la semaine. Les heures de la semaine se calculent toutes seules. L'administration valide la semaine. Onglet « Mois » : le total par personne et le fichier Excel pour le secrétariat social."],
   ["Caisse","Secrétariat → Caisse : encodez chaque paiement en espèces (montant, prestataire, prestation). Jamais de nom de patient. Une erreur ne s'efface pas : « Annuler » avec un motif. Le 1er du mois, le résumé du mois précédent part par e-mail à l'administration, avec le fichier Excel."],
   ["Trouver et trier les demandes","Onglet Demandes : « Les miennes / Secrétariat / Tout le centre » choisit les demandes affichées ; la recherche trouve un patient par son nom ; les pastilles colorées filtrent par type. Les demandes sont rangées par ce qu'il faut faire : urgent ou en retard, le patient a répondu, nouvelles. « En attente du patient » (vous avez répondu) est replié en bas. Les renouvellements simples peuvent être accordés à la suite dans « Prescriptions en série », après les avoir faits dans CareConnect."],
   ["Un patient sans compte dans l'app","Patients → Fiches patients : créez une fiche (nom, prénom, date de naissance, téléphone, e-mail). Vous pouvez ensuite lui lier une tâche, en parler à un collègue (« En parler ») ou l'inviter par e-mail à créer son compte. Jamais de note médicale dans une fiche. Quand le patient s'inscrit, l'administrateur relie son compte à la fiche dans Comptes à valider."],
   ["Photos de l'accueil des patients","Administrateur : Le centre → Actualités → « Photos de l'accueil des patients ». Ajoutez jusqu'à 8 photos du centre (en paysage, jamais de patient reconnaissable), une légende si vous voulez, et l'ordre avec ↑ ↓. Elles défilent en haut de l'accueil des patients."],
   ["La liste de l'accueil","Secrétariat → Accueil : la liste commune du secrétariat (appels à passer, choses à ne pas oublier). Écrivez la tâche, choisissez le jour et, si besoin, l'heure (« vers 14h30 ») : à cette heure-là, le secrétariat reçoit une notification. Toute l'équipe la voit, peut y ajouter quelque chose et cocher ce qui est fait. Ces tâches communes n'apparaissent plus dans « Tâches », qui ne montre que vos tâches personnelles et celles que vous confiez."],
   ["Les listes d'attente","Patients → Listes d'attente : un patient à rappeler en cas de désistement, pour un prestataire. Ajoutez-le (patient de l'app, fiche ou simplement nom + téléphone), avec un motif court et ses disponibilités. Quand une place se libère : « Pas de réponse » note l'appel, « RDV fixé » le retire de la liste. Jamais de détail médical."],
   ["Rassurer le patient : « Vu »","Dans une demande, le bouton « ✓ Vu · prévenir le patient » lui affiche « Votre demande a été vue… Elle est en cours de traitement » et lui envoie une notification (sans e-mail). Au transfert, la case « Prévenir le patient » (cochée) lui indique à qui sa demande a été transmise."],
   ["Transférer avec un mot","Dans une demande, choisissez le collègue dans « Transférer à », écrivez un mot dans le champ en dessous, puis Transférer. Le collègue voit le mot en haut de la demande ; le patient ne le voit jamais."],
   ["Ne pas être dérangé(e)","Touchez la cloche en haut de l'écran (à côté de « Écrire à un patient »). « Pause des notifications » : 1 heure, jusqu'à demain 8 h ou jusqu'à ce que vous la retiriez ; les demandes arrivent toujours dans l'app et vous recevez un résumé à la fin de la pause. « Je suis absent(e) » (ou un congé encodé dans Mes congés) : plus aucune notification, les demandes de patients vont au collègue choisi (ou au secrétariat) et les patients reçoivent un message automatique ; vos collègues voient dans la conversation que vous êtes absent(e). Cloche barrée orange = en pause ; rouge = absent(e)."],
   ["Rappel avant l'échéance d'une tâche","Équipe → Tâches : mettez une échéance, cochez « Recevoir un rappel par e-mail » et choisissez quand (le jour même, la veille, 48 h, 72 h ou 1 semaine avant). L'e-mail part à 8 h vers la personne qui doit faire la tâche. Vous pouvez changer le rappel d'une tâche existante avec la petite cloche 🔔. Les tâches sont classées de la plus urgente à la moins urgente."],
   ["Ordinateur de confiance (accueil)","Au moment du code de sécurité, cochez « Faire confiance à cet ordinateur » : pendant 90 jours, l'e-mail et le mot de passe suffisent sur cet ordinateur, avec déconnexion après 2 heures d'inactivité. Uniquement sur un ordinateur du centre. Pour le retirer : Mon profil et notifications → Ordinateurs de confiance."],
   ["Valider les comptes des patients","Seul un administrateur valide les nouveaux comptes et les enfants ajoutés par un parent (Patients → Comptes à valider). Un administrateur peut donner ces droits à n'importe quel membre de l'équipe (secrétariat compris) : Équipe → Comptes de l'équipe → case « Administrateur ». La personne garde son rôle."],
   ["Priorité des tâches et récapitulatif par e-mail","Équipe → Tâches : chaque tâche a une priorité (haute, normale, basse), modifiable directement dans le tableau. Triez par priorité ou par échéance ; touchez une ligne pour voir ses détails (note, documents, rappel, personnes). En haut de la liste, « Récapitulatif de mes tâches par e-mail » : choisissez les jours et une ou plusieurs heures pour recevoir la liste de vos tâches à faire. Rien n'est envoyé s'il n'y a rien à faire, et l'e-mail ne contient jamais de nom de patient."],
   ["Mes tâches dans mon calendrier","Tâches → « Mes tâches dans mon calendrier » → Activer, puis ouvrez une tâche avec échéance et touchez « 📅 Ajouter à mon calendrier » (seules les tâches choisies y vont ; réunions et visites prévues au choix) : elles apparaissent dans le Calendrier de l'iPhone ou du Mac, dans Google Agenda ou dans Outlook, avec une alerte, et se mettent à jour toutes seules. Le lien est personnel ; les tâches liées à un patient y apparaissent sans nom. « Arrêter » ou « Nouveau lien » le désactive."],
   ["Visites à domicile (médecins généralistes)","Patients → Visites à domicile : ajoutez les patients que vous voyez à domicile, avec un rythme (chaque mois…), la prochaine visite et une note de suivi. L'adresse vient de la page patient (📍 ouvre Google Maps). « Mettre dans la tournée d'aujourd'hui » prépare l'itinéraire de la journée. Après la visite : « ✓ Noter la visite ». Les autres médecins généralistes voient aussi votre liste, pour vous remplacer."],
   ["Rappels de suivi","Sur la page d'un patient, ou dans Tâches → 🔔 Rappels : « revoir dans 3 mois », « vaccin grippe en octobre »… Le jour venu, le rappel devient une tâche dans la liste de la personne choisie. Il peut se répéter (tous les 3 mois, tous les ans…)."],
   ["Transmissions","Équipe → Transmissions : avant une absence, laissez un message à un ou plusieurs collègues, avec les patients à suivre. Ils le voient sur leur tableau de bord pendant la période choisie et reçoivent une notification sans détail."],
   ["Locaux","Secrétariat → Locaux : la vue « Par jour » montre qui occupe chaque local, heure par heure. « Habituel » : l'occupation de chaque semaine (ex. Dr X au local 1 le lundi de 9 h à 13 h). « Réserver » ou « Libérer un créneau » : un changement pour un jour seulement. Le secrétariat et l'administrateur gèrent la liste des locaux."],
   ["Checklists","Secrétariat → Checklists : ouverture, fermeture, contrôle de la semaine. Chacun coche ce qu'il a fait (nom et heure notés) et note la température du frigo à vaccins : une valeur en dehors de 2 à 8 °C est signalée en rouge, aussi sur le tableau de bord. L'historique garde 3 ans de relevés."],
   ["Réunions d'équipe","Équipe → Réunions : chacun ajoute ses points à l'ordre du jour. Pendant la réunion, « Rédiger le procès-verbal » : présents, décisions point par point (« En faire une tâche »), compte rendu. « Clôturer » archive le PV, téléchargeable en PDF. Une réunion qui a déjà eu lieu ? « Ajouter une réunion passée » sous « Réunions précédentes », puis rédigez son PV. Un PV archivé se modifie avec « Modifier le PV ». Dans le PV, rien n'est enregistré avant « Enregistrer » : « Annuler » abandonne les changements. Réunions restreintes : « ＋ Réunion restreinte » crée un groupe (ex. « Médecins généralistes ») avec ses membres ; seuls eux voient ses réunions, ses points et ses PV. L'onglet du groupe fonctionne comme celui de toute l'équipe ; « Gérer le groupe » pour changer le nom ou les membres. Quand un point est ajouté à l'ordre du jour d'une réunion planifiée, les participants (l'équipe ou les membres du groupe) reçoivent une notification, sans le contenu du point."],
   ["Réponses types du centre","Dans une conversation, le bouton 💬 propose d'abord les réponses du type de la demande (rendez-vous, prescription…). Tout le monde peut proposer une réponse du centre, avec un ton courtois et respectueux."],
   ["Page patient (adresse, infos pratiques, contacts)","Chaque patient a sa page, visible uniquement par l'équipe : ouvrez-la avec « 👤 Page patient » dans une demande ou une tâche, avec la recherche (Ctrl K) ou depuis Fiches patients. Notez l'adresse, les infos pratiques (étage, sonnette, code de la porte, maison de repos…) et les contacts utiles (infirmière, famille, aidant…). L'adresse et les infos pratiques s'affichent aussi en résumé dans ses demandes. Jamais d'informations médicales : le dossier reste dans CareConnect."],
   ["Pause café","Équipe → Pause café : le mot du jour (de 5 à 8 lettres selon le jour, 8 le vendredi, 6 essais), le sudoku du jour (simple ou moyen), la devinette, la citation du jour et une minute de respiration guidée. Le même contenu pour toute l'équipe. Masquable dans Réglages → Ambiance."],
   ["Sondages","Équipe → Sondages : posez une question à l'équipe (« Où mange-t-on vendredi ? »), avec 2 à 8 réponses, un ou plusieurs choix, anonyme ou non, et une date de fin. L'équipe reçoit une notification sans la question."],
   ["Mercis, emoji et couleur","Sur le tableau de bord, « ＋ Dire merci » pour remercier un collègue : il reçoit une notification et le merci reste affiché deux semaines. Dans Réglages, choisissez votre emoji et votre couleur (affichés à côté de votre nom) et activez ou non les petites célébrations."],
   ["Tableau de bord","Sur ordinateur, l'app s'ouvre sur le tableau de bord : vos demandes à traiter (les urgentes en premier), vos tâches, les messages de l'équipe non lus, les examens à suivre et ce qui se passe aujourd'hui au centre (absences, anniversaires, annonces, inventaire). Touchez un compteur ou une ligne pour y aller. Sur téléphone, l'app s'ouvre toujours sur les demandes ; le tableau de bord est dans « Plus »."],
   ["Annonces importantes (administrateurs)","Le centre → Annonces importantes : choisissez pour qui (équipe, patients ou tout le monde), un titre, un message et jusqu'à quand. L'annonce s'affiche en grand à l'ouverture de l'app (chacun touche « J'ai compris »), puis reste épinglée en haut de l'écran jusqu'au dernier jour choisi. Vous voyez combien de personnes l'ont lue et pouvez l'arrêter à tout moment. Notification sur le téléphone en option ; les patients ne la reçoivent que s'ils ont accepté les annonces du centre."],
   ["Annuaire des correspondants","Secrétariat → Annuaire. Onglet « Contacts » : spécialistes, hôpitaux, labos, kinés, infirmiers… Chaque contact peut avoir plusieurs téléphones, e-mails et adresses, chacun avec son entité si vous le souhaitez (hôpital, clinique, cabinet privé, GSM privé…), et une note pour l'équipe. ⭐ pour les favoris, « Copier » pour coller les coordonnées dans un courrier. Onglet « Classeur » : numéros utiles, procédures et documents. Sur la page d'un patient, « 📇 Ou depuis l'annuaire » ajoute un correspondant à ses contacts."],
   ["Suivi des factures","Infos et documents → Documents : chaque facture affiche « À payer », « En retard » (échéance dépassée) ou « Payée le… ». Le filtre « Impayées » donne le total à encaisser. « ✓ Payée » enregistre la date du paiement ; « 📄 Rappel » prépare une lettre de rappel (PDF) à envoyer au destinataire."],
   ["Statistiques du mois (administrateurs)","Le centre → Statistiques : demandes reçues, délai de première réponse, part des demandes traitées dans le délai annoncé, répartition par type, par prestataire, par heure et par jour, comparées au mois précédent. Aucun nom de patient."],
   ["Journal et sauvegarde (administrateurs)","Le centre → Journal et sauvegarde : qui a ouvert quelle demande, écrit, classé, transféré, modifié un compte, affiché un mot de passe, créé ou annulé un reçu, sur les 3 derniers mois (export Excel possible). « Télécharger la sauvegarde » produit un fichier Excel des patients, pages patients, annuaire, tâches et factures : à garder sur un ordinateur protégé du centre. Un rappel arrive le 1er de chaque mois."],
   ["Face ID sur l'iPhone","Dans l'app iPhone : Mon profil et notifications → Face ID. Ensuite l'app se déverrouille avec votre visage, sans code. Après une connexion avec e-mail, mot de passe et Face ID, l'écran de connexion propose « Se connecter avec Face ID » : plus besoin de retaper l'e-mail et le mot de passe. Désactiver Face ID dans Mon profil efface aussi cette connexion rapide."],
   ["Un problème avec l'app","Prévenez l'administrateur du centre en précisant l'écran concerné (une capture d'écran aide beaucoup)."]];
  return `<div class="chead"><div><h1>Aide</h1><p>Les réponses aux questions les plus fréquentes de l'équipe.</p></div></div>
  <div class="settings">${Q.map(([q,r])=>`<details class="faq card"><summary>${q}</summary><p>${r}</p></details>`).join("")}${versionHTML()}</div>`;
}
/* =====================================================================
   TABLEAU DE BORD (proposition) : l'essentiel de la journée en un coup d'œil
   ===================================================================== */
SI.dash='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>';
const dashReqs = () => (S.reqs||[]).filter(r=>r.status!=="traite"&&awaitingStaff(r)&&(myQueue(r)||(!S.me.provider_id&&S.me.role==="admin")))
  .sort((x,y)=>reqGroup(x)-reqGroup(y)||new Date(x.due_at||8.64e15)-new Date(y.due_at||8.64e15));
const dashExams = () => (S.tasks||[]).filter(t=>!t.done_at&&isExam(t)&&forMe(t));
/* =====================================================================
   AMBIANCE (072) : emoji et couleur, pensée du jour, saisons, célébrations, mercis
   ===================================================================== */
S.flair={}; S.kudos=[]; S.polls=[]; S.pvotes={}; S.pcounts={}; S.presults={}; S.pauseRes=[];
const FLAIR_EMOJIS=["🌻","🌷","🌿","🍀","🌈","☀️","🌙","⭐","🍊","🍓","🫐","🥑","☕","🍵","🧁","🐝","🦋","🐢","🦊","🐼","🐧","🐳","🎈","🎵","📚","🚲","⚽","🎾","🧩","🩺"];
const FLAIR_COLORS=["#ffe3d6","#fde3ef","#ebe4fb","#dcebfb","#d9f1ee","#e2f2d9","#fdf0c9","#f0e4d8"];
const flairOf = id => S.flair[id]||{};
const flairEmoji = id => flairOf(id).emoji||"";
const joyFxOn = () => { try{ return localStorage.getItem("cmpl_fx")!=="0"; }catch(e){ return true; } };
const pauseOn = () => { try{ return localStorage.getItem("cmpl_pause")!=="0"; }catch(e){ return true; } };
const dayNum = () => Math.floor(Date.parse(todayISO()+"T00:00:00Z")/864e5);
// pensées du jour (textes originaux)
const JOY_LINES=["Un sourire à l'accueil vaut bien un bon traitement.","Aujourd'hui, une chose à la fois — et un café entre les deux ☕","Chaque patient rassuré est une petite victoire.","On avance mieux en équipe qu'en courant seul.","Pensez à boire un verre d'eau : vous aussi, vous comptez 💧","Une journée bien remplie commence par un bonjour.","Le travail bien fait, c'est aussi celui qu'on partage.","Une pause de deux minutes, c'est aussi du soin.","Un merci dit aujourd'hui fait du bien toute la semaine.","Rien ne presse au point de ne pas pouvoir respirer un grand coup.","Les petites attentions font les grandes équipes.","Écouter, c'est déjà soigner un peu.","Aujourd'hui, félicitez-vous pour une chose bien faite.","La patience est un médicament sans ordonnance.","Un bon rire vaut mieux qu'une longue réunion 😄","Prenez soin de vous comme vous prenez soin des autres.","Chaque jour est une nouvelle page : écrivons-la ensemble.","Le meilleur outil du centre, c'est l'équipe.","Une question bête ? Ça n'existe pas : demandez !","Ranger son bureau, c'est ranger un peu sa tête.","Un pas après l'autre, on arrive toujours quelque part.","La bienveillance est contagieuse : propagez-la !","Ce que vous faites compte, même quand personne ne le voit.","Un café partagé vaut deux cafés bus seul.","Fermez les yeux dix secondes. Voilà, ça va mieux.","Le sourire est la plus courte distance entre deux personnes.","Aujourd'hui, soyons fiers du travail accompli.","On n'est jamais trop nombreux pour dire bonjour.","Respirez : le monde tourne aussi pendant votre pause.","Une équipe qui rit ensemble travaille mieux ensemble."];
const joyLine = () => JOY_LINES[(dayNum()*7)%JOY_LINES.length];
// décor de saison (discret)
function seasonDeco(){
  const m=new Date().getMonth()+1;
  const g=(m>=9&&m<=11)?`<path d="M40 30c14-18 40-16 46 2-16 12-34 12-46-2z" fill="#f4a261"/><path d="M150 18c10-14 30-12 34 2-12 9-26 9-34-2z" fill="#e9c46a"/><path d="M110 70c12-16 36-14 41 2-14 11-30 11-41-2z" fill="#e76f51"/><path d="M178 78c8-11 24-10 27 1-9 7-20 7-27-1z" fill="#f4a261"/><circle cx="20" cy="88" r="5" fill="#e9c46a"/><circle cx="200" cy="44" r="4" fill="#e76f51"/>`
    :(m===12||m<=2)?`<g fill="none" stroke="#8ab4f8" stroke-width="2.5" stroke-linecap="round">${[[40,34,12],[150,26,9],[112,78,11],[190,80,8]].map(([x,y,r])=>`<path d="M${x-r} ${y}h${2*r}M${x} ${y-r}v${2*r}M${x-r*.7} ${y-r*.7}l${1.4*r} ${1.4*r}M${x-r*.7} ${y+r*.7}l${1.4*r} ${-1.4*r}"/>`).join("")}</g><circle cx="80" cy="92" r="3" fill="#f4c542"/><circle cx="205" cy="40" r="3" fill="#f4c542"/>`
    :(m>=3&&m<=5)?`${[[44,36,"#f7a8c4"],[150,24,"#c9a7f5"],[112,76,"#f7c873"],[188,82,"#f7a8c4"]].map(([x,y,c])=>`<g fill="${c}">${[0,72,144,216,288].map(a=>`<ellipse cx="${x}" cy="${y-8}" rx="5" ry="8" transform="rotate(${a} ${x} ${y})"/>`).join("")}</g><circle cx="${x}" cy="${y}" r="4" fill="#ffd166"/>`).join("")}`
    :`<circle cx="170" cy="40" r="22" fill="#ffd166"/><g stroke="#ffd166" stroke-width="3" stroke-linecap="round">${[0,45,90,135,180,225,270,315].map(a=>`<path d="M170 40m${Math.cos(a*Math.PI/180)*30} ${Math.sin(a*Math.PI/180)*30}l${Math.cos(a*Math.PI/180)*9} ${Math.sin(a*Math.PI/180)*9}"/>`).join("")}</g><path d="M30 90c20-14 40 14 60 0s40 14 60 0" fill="none" stroke="#8ecae6" stroke-width="3" stroke-linecap="round"/>`;
  return `<svg class="joydeco" viewBox="0 0 220 120" aria-hidden="true"><g opacity=".85">${g}</g></svg>`;
}
// célébration : confettis (si activés) + petit message
function joyCelebrate(msg,key){
  if(key){ const k="cmpl_joy_"+key+"_"+todayISO(); try{ if(sessionStorage.getItem(k)) return; sessionStorage.setItem(k,"1"); }catch(e){} }
  if(Date.now()-(joyCelebrate.last||0)<90e3) return; joyCelebrate.last=Date.now();
  const t=document.createElement("div"); t.className="joytoast"; t.setAttribute("role","status"); t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),3800);
  if(!joyFxOn()||matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c=document.createElement("div"); c.className="joyconf"; const col=["#e76f51","#f4a261","#e9c46a","#2a9d8f","#8ab4f8","#c77dff"];
  for(let i=0;i<70;i++){ const x=document.createElement("i"); x.style.left=Math.random()*100+"vw"; x.style.background=col[i%6]; x.style.animationDelay=(Math.random()*.6)+"s"; x.style.setProperty("--r",Math.round(Math.random()*90)+"deg"); c.appendChild(x); }
  document.body.appendChild(c); setTimeout(()=>c.remove(),3600);
}
// surveille quelques compteurs : passage à zéro = petite fête
function joyWatch(){
  if(!S.me||S.me.role==="patient"||S.me.status!=="active"||!S.reqs) return;
  const n=dashReqs().length, t=myTasks().filter(x=>!x.done_at).length;
  if(S.joyR>0&&n===0) joyCelebrate("🎉 Plus aucune demande en attente — bravo !","inbox");
  else if(S.joyT>0&&t===0) joyCelebrate("✨ Toutes vos tâches sont faites. Bravo !","tasks");
  S.joyR=n; S.joyT=t;
}

/* ----- mercis ----- */
const kudosRecent = () => (S.kudos||[]).filter(k=>Date.now()-new Date(k.created_at)<14*864e5);
const KUDO_REPLIES=["Avec plaisir 😊","De rien !","C'était normal 💪","Merci à toi aussi 🙏","Toujours là pour toi 🤝"];
function kudoNoteHTML(k){
  const mine=k.from_id===S.me.id||k.to_id===S.me.id||isAdmin(), forMe=k.to_id===S.me.id&&"reply" in k;
  const choose=forMe&&(!k.reply||S.kdReply===k.id);
  return `<div class="mnote" style="--mc:${esc(k.color||"#fff1c9")}"><p>Merci <b>${esc(flairEmoji(k.to_id))} ${esc(staffFirst(k.to_id))}</b> ${esc(k.body)}</p><small>— ${esc(flairEmoji(k.from_id))} ${esc(staffFirst(k.from_id))} · ${fmt(k.created_at)}${mine?` <button type="button" class="linkbtn" data-kdel="${k.id}">retirer</button>`:""}</small>
    ${k.reply&&!choose?`<p class="kreply">↩︎ <b>${esc(staffFirst(k.to_id))}</b> : ${esc(k.reply)}${forMe?` <button type="button" class="linkbtn" data-kdchg="${k.id}">changer</button>`:""}</p>`:""}
    ${choose?`<div class="kreplies" role="group" aria-label="Répondre au merci">${KUDO_REPLIES.map(r=>`<button type="button" class="kchip${k.reply===r?" on":""}" data-kdrep="${k.id}" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>`:""}</div>`;
}
function kudoFormHTML(){
  const F=S.kdForm; if(!F) return "";
  return `<div class="kform"><label class="fld">Merci à<select id="kd-to"><option value="">Choisir…</option>${activeStaff().filter(t=>t.id!==S.me.id).map(t=>`<option value="${t.id}" ${F.to===t.id?"selected":""}>${esc(staffName(t.id))}</option>`).join("")}</select></label>
    <label class="fld">Pour…<input type="text" id="kd-b" maxlength="280" value="${esc(F.body)}" placeholder="ton aide ce matin à l'accueil 🙏"></label>
    <div class="kcols">${FLAIR_COLORS.slice(0,6).map(c=>`<button type="button" class="kcol" style="background:${c}" data-kcol="${c}" aria-pressed="${F.color===c}" aria-label="Couleur"></button>`).join("")}</div>
    <div class="btnrow"><button type="button" class="btn" id="kd-go">🙏 Envoyer le merci</button><button type="button" class="btn ghost" id="kd-x">Annuler</button></div></div>`;
}
function bindKudos(){
  const n=$("#kd-new"); if(n) n.onclick=()=>{ S.kdForm={to:"",body:"",color:FLAIR_COLORS[(dayNum()+S.kudos.length)%6]}; render(); $("#kd-to")?.focus(); };
  $$("[data-kdrep]").forEach(b=>b.onclick=async()=>{ const k=S.kudos.find(x=>x.id===+b.dataset.kdrep); const r=b.dataset.r===k.reply?null:b.dataset.r; b.disabled=true;
    const {error}=await sb.rpc("kudos_reply",{p_id:k.id,p_reply:r}); if(error){ b.disabled=false; return toast(frError(error)); }
    k.reply=r; k.reply_at=r?new Date().toISOString():null; S.kdReply=null; render(); if(r) toast("Réponse envoyée"); });
  $$("[data-kdchg]").forEach(b=>b.onclick=()=>{ S.kdReply=+b.dataset.kdchg; render(); });
  $$("[data-kdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Retirer ?")) return; if(await run(()=>sb.from("kudos").delete().eq("id",+b.dataset.kdel),"Retiré")){ S.kudos=S.kudos.filter(k=>k.id!==+b.dataset.kdel); render(); } });
  const F=S.kdForm; if(!F||!$("#kd-go")) return;
  const keep=()=>{ F.to=$("#kd-to").value; F.body=$("#kd-b").value; };
  $("#kd-to").onchange=keep; $("#kd-b").oninput=keep;
  $$("[data-kcol]").forEach(b=>b.onclick=()=>{ keep(); F.color=b.dataset.kcol; render(); });
  $("#kd-x").onclick=()=>{ S.kdForm=null; render(); };
  $("#kd-go").onclick=async e=>{ keep(); if(!F.to) return toast("Choisissez le collègue à remercier."); if(!F.body.trim()) return toast("Écrivez pourquoi vous le remerciez.");
    e.target.disabled=true; let body=F.body.trim(); if(!/^(pour|d'|de |du |des )/i.test(body)) body="pour "+body;
    if(await run(()=>sb.from("kudos").insert({from_id:S.me.id,to_id:F.to,body,color:F.color}),"Merci envoyé 🙏")){ S.kdForm=null; await loadOrg(); render(); joyCelebrate("🙏 Merci envoyé !"); } else e.target.disabled=false; };
}

/* ----- réglages : mon emoji, ma couleur, ambiance ----- */
function flairSettingsHTML(){
  const f=flairOf(S.me.id);
  return `<section class="card tscard"><h3>Mon emoji et ma couleur</h3><p class="hint">Affichés à côté de votre nom : tableau de bord, mercis, locaux.</p>
    <div class="flgrid">${FLAIR_EMOJIS.map(e=>`<button type="button" class="flem" data-flem="${e}" aria-pressed="${f.emoji===e}">${e}</button>`).join("")}</div>
    <div class="kcols">${FLAIR_COLORS.map(c=>`<button type="button" class="kcol" style="background:${c}" data-flcol="${c}" aria-pressed="${f.color===c}" aria-label="Couleur ${c}"></button>`).join("")}</div></section>
  <section class="card tscard"><h3>Ambiance</h3>
    <label class="chk2"><input type="checkbox" id="fx-on" ${joyFxOn()?"checked":""}> Petites célébrations (confettis quand tout est traité)</label>
    <label class="chk2"><input type="checkbox" id="pause-on" ${pauseOn()?"checked":""}> Afficher l'onglet « ☕ Pause café »</label>
    <p class="hint">Ces deux réglages ne valent que pour cet appareil.</p></section>`;
}
function bindFlairSettings(){
  const save=async patch=>{ const cur={...flairOf(S.me.id),...patch}; S.flair[S.me.id]=cur;
    const {error}=await sb.from("staff_flair").upsert({user_id:S.me.id,emoji:cur.emoji||null,color:cur.color||null,updated_at:new Date().toISOString()});
    if(error){ toast(/staff_flair/.test(error.message||"")?"Disponible après la mise à jour du serveur (migration 072).":frError(error)); return; } toast("Enregistré"); render(); };
  $$("[data-flem]").forEach(b=>b.onclick=()=>save({emoji:b.dataset.flem}));
  $$("[data-flcol]").forEach(b=>b.onclick=()=>save({color:b.dataset.flcol}));
  const fx=$("#fx-on"); if(fx) fx.onchange=()=>{ try{ localStorage.setItem("cmpl_fx",fx.checked?"1":"0"); }catch(e){} if(fx.checked) joyCelebrate("🎉 Voilà à quoi ça ressemble !"); };
  const pz=$("#pause-on"); if(pz) pz.onchange=()=>{ try{ localStorage.setItem("cmpl_pause",pz.checked?"1":"0"); }catch(e){} render(); };
}

/* =====================================================================
   TABLEAU DE BORD (compact : tout sur une page)
   ===================================================================== */
function dashHTML(){
  const now=new Date(), td=todayISO(), R=dashReqs(), U=R.filter(r=>reqGroup(r)===0), rep=R.filter(r=>reqGroup(r)===1);
  const T=myTasks().filter(t=>!isExam(t)).sort(byPrio), Tl=T.filter(t=>t.due_date&&t.due_date<td), Tt=T.filter(t=>t.due_date===td), Th=T.filter(t=>prioOf(t)==="haute");
  const E=dashExams(), Eg=E.filter(t=>t.exam_results_at), El=E.filter(t=>!t.exam_results_at&&t.due_date&&t.due_date<td);
  const th=tSorted().filter(t=>tUnread(t)||tFlagged(t)).slice(0,6), nU=teamUnread(), nF=(S.team2.threads||[]).filter(tFlagged).length;
  const rx=R.filter(isSimpleRx).length;
  const abs=(S.teamAbs||[]).filter(x=>x.starts<=td&&(!x.ends||x.ends>=td));
  const bd=(S.bdays||[]).filter(b=>isBdayOn(b,now)&&(b.shared||b.user_id===S.me.id));
  const KIC={inbox:"📥",messages:"💬",tasks:"✅",exams:"🧪"};
  const kpi=(go,n,l,sub,cls="")=>`<button type="button" class="dkpi k-${go} ${cls}${n?"":" zero"}" data-dgo="${go}"><i class="kic" aria-hidden="true">${KIC[go]}</i><span class="kt"><b>${n}</b> <span>${l}</span></span>${sub?`<small>${sub}</small>`:""}</button>`;
  const nm=r=>reqName(r);
  const reqRow=r=>`<button type="button" class="drow${reqGroup(r)===0?" hot":""}" data-dreq="${r.id}"><span class="dic t-${r.type}" aria-hidden="true">${IEMO[r.type]||"📋"}</span>
    <span class="dtx"><b>${esc(nm(r))}</b><small>${TYPES[r.type]?.label||""}${newPatientMsg(r)?" · a répondu":""}</small></span>${dueTagI(r)}</button>`;
  const taskRow=t=>{ const late=t.due_date&&t.due_date<td, d=t.due_date?(t.due_date===td?"Aujourd'hui":new Date(t.due_date+"T12:00").toLocaleDateString(LOC,{day:"numeric",month:"short"})):"";
    return `<button type="button" class="drow" data-dtask="${t.id}"><span class="tprio pr-${prioOf(t)}">${PRIO[prioOf(t)][0]}</span><span class="dtx"><b>${esc(t.title)}</b>${taskPatShort(t)?`<small>👤 ${esc(taskPatShort(t))}</small>`:""}</span><span class="ddue${late?" late":t.due_date===td?" today":""}">${late?"⚠️ ":""}${d}</span></button>`; };
  const examRow=t=>`<button type="button" class="drow" data-dtask="${t.id}"><span class="dic" aria-hidden="true">🧪</span><span class="dtx"><b>${esc(taskPatShort(t))}</b><small>${esc((t.exam_types||[]).join(", "))}</small></span>${t.exam_results_at?`<span class="ipill rep">à communiquer</span>`:t.due_date&&t.due_date<td?`<span class="ipill late">en retard</span>`:`<span class="ipill wait">en attente</span>`}</button>`;
  const thRow=t=>{ const last=tMsgs(t.id).slice(-1)[0], u=tUnread(t); return `<button type="button" class="drow" data-dthread="${t.id}">${tAvatar(t)}<span class="dtx"><b>${tFlagged(t)?"🚩 ":""}${esc(tTitle(t))}</b><small>${esc(tPreview(last))}</small></span>${u?`<span class="dnum">${u}</span>`:""}</button>`; };
  const empty=(ic,b,s)=>`<span class="joyempty"><span class="yay">${ic}</span><b>${b}</b><small>${s}</small></span>`;
  const card=(ic,title,go,body,emptyH,extra="",cls="")=>`<section class="card dcard ${cls}"><header><h3><span class="cic" aria-hidden="true">${ic}</span>${title}</h3>${go?`<button type="button" class="linkbtn" data-dgo="${go}">Tout voir ›</button>`:""}</header><div class="dbody">${body||emptyH}${extra}</div></section>`;
  const adm=isAdmin(), nAcc=adm?S.pending.length+(S.pendingKids||[]).length:0, nInv=invOpen(), nFb=adm?fbNew():0;
  const fl=flairOf(S.me.id), pollsTodo=(S.polls||[]).filter(p=>pollOpen(p)&&!S.pvotes[p.id]);
  const motDone=(()=>{ try{ const st=JSON.parse(localStorage.getItem("cmpl_mot_"+todayISO())||"null"); return st&&st.done; }catch(e){ return false; } })();
  const KU=kudosRecent().slice(0,4);
  const today=`${bd.map(b=>`<p class="dline">🎂 ${b.user_id===S.me.id?"<b>Joyeux anniversaire !</b> 🎉":`Anniversaire de <b>${esc(staffFirst(b.user_id))}</b> <button type="button" class="linkbtn" data-bdwrite="${b.user_id}">Lui écrire</button>`}</p>`).join("")}
      ${abs.length?abs.map(x=>`<p class="dline">🌴 <b>${esc(x.provider_id?provName(x.provider_id):(x.name||"—"))}</b> ${x.kind==="absence"?"absent(e)":"en congé"}${x.ends?` jusqu'au ${fmtDate(x.ends+"T12:00")}`:""}</p>`).join(""):`<p class="dline">👥 Toute l'équipe est présente.</p>`}
      ${myAnns().map(b=>`<button type="button" class="dline dlink dann" data-annopen="${b.id}">📢 <b>${esc(b.title)}</b></button>`).join("")}
      ${dashOrgHTML()}
      ${pollsTodo.slice(0,2).map(p=>`<button type="button" class="dline dlink dpoll" data-cs="polls">📊 Sondage : <b>${esc(p.question)}</b> · voter ›</button>`).join("")}
      ${pauseOn()&&!motDone?`<button type="button" class="dline dlink" data-cs="pause">🧩 Le mot du jour vous attend ›</button>`:""}
      ${nInv?`<button type="button" class="dline dlink" data-cs="inventory">📦 <b>${nInv}</b> article${nInv>1?"s":""} à commander ›</button>`:""}
      ${nAcc?`<button type="button" class="dline dlink" data-cs="accounts">🧑‍⚕️ <b>${nAcc}</b> compte${nAcc>1?"s":""} patient à valider ›</button>`:""}
      ${nFb?`<button type="button" class="dline dlink" data-cs="feedback">💡 <b>${nFb}</b> nouvelle${nFb>1?"s":""} suggestion${nFb>1?"s":""} ›</button>`:""}`;
  return `<div class="dash">
  <div class="dbhead joyhero">${seasonDeco()}
    <div class="dbh"><p class="greet"><span class="joyav" style="background:${esc(fl.color||"#ffe3d6")}" title="Votre emoji (Réglages)">${fl.emoji||"🙂"}</span>${greetWord()} ${esc(S.me.first_name||"")} 👋 <b class="dday">${now.toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long"}).replace(/^./,c=>c.toUpperCase())}</b>
      ${isOpen(now)?'<span class="state on">Centre ouvert</span>':`<span class="state off">Fermé · réouverture ${fmtWhen(nextOpen(now))}</span>`}</p>
      <p class="joyline">💭 ${esc(joyLine())}</p></div>
    <div class="dquick"><button type="button" class="btn" data-cs="compose">${SI.pen}<span>Écrire à un patient</span></button><button type="button" class="btn ghost" data-dnew="task">＋ Tâche</button>${canExam()?`<button type="button" class="btn ghost" data-dnew="exam">🧪 Examen</button>`:""}<button type="button" class="btn ghost" data-rosa>${SI.cal}<span>Rosa</span></button></div></div>
  <div class="dkpis">
    ${kpi("inbox",R.length,"demande"+(R.length>1?"s":"")+" à traiter",U.length?`<em>🔴 ${U.length} urgente${U.length>1?"s":""} ou en retard</em>`:rep.length?`${rep.length} patient${rep.length>1?"s ont":" a"} répondu`:"",U.length?"hot":"")}
    ${kpi("messages",nU,"message"+(nU>1?"s":"")+" d'équipe",nF?`🚩 ${nF} prioritaire${nF>1?"s":""}`:nU?"non lu"+(nU>1?"s":""):"tout est lu")}
    ${kpi("tasks",T.length,"tâche"+(T.length>1?"s":"")+" à faire",Tl.length?`<em>⚠️ ${Tl.length} en retard</em>`+(Tt.length?` · ${Tt.length} aujourd'hui`:""):Tt.length?`${Tt.length} pour aujourd'hui`:Th.length?`${Th.length} prioritaire${Th.length>1?"s":""}`:"",Tl.length?"warn":"")}
    ${canExam()?kpi("exams",Eg.length,"résultat"+(Eg.length>1?"s":"")+" à communiquer",`${E.length-Eg.length} en attente${El.length?` · <em>${El.length} en retard</em>`:""}`,Eg.length?"ok":""):""}
  </div>
  <div class="dcols">
    <div class="dcol">
      ${dashHoHTML()}
      ${card("📥","À traiter en priorité","inbox",R.slice(0,15).map(reqRow).join(""),empty("🎉","Plus rien en attente !","Bravo à toute l'équipe. Un petit café ? ☕"),
        (R.length>15?`<p class="dmore">+ ${R.length-15} autre${R.length-15>1?"s":""}</p>`:"")+(rx>=2?`<button type="button" class="drx" data-dgo="inbox">💊 <b>${rx} prescriptions simples</b> à accorder en série ›</button>`:""),"dgrow")}
      ${isAdmin()?`<section class="card dcard pendov" id="pendov"><header><h3><span class="cic" aria-hidden="true">⏳</span>Demandes en attente par prestataire</h3></header><div class="dbody"><p class="hint" style="margin:0 0 6px">Anonyme : ni patient, ni type de demande.</p><div id="pendov-body"><p class="hint">Chargement…</p></div></div></section>`:""}
    </div>
    <div class="dcol">
      ${card("✅","Mes tâches","tasks",T.slice(0,12).map(taskRow).join(""),empty("✨","Liste vide !","Profitez-en pour souffler un peu."),"","dgrow")}
      ${canExam()?card("🧪","Examens à suivre","exams",[...Eg,...El,...E.filter(t=>!Eg.includes(t)&&!El.includes(t))].slice(0,8).map(examRow).join(""),`<p class="dempty">Aucun examen en attente.</p>`):""}
    </div>
    <div class="dcol">
      <section class="card dcard dtoday"><header><h3><span class="cic" aria-hidden="true">📅</span>Aujourd'hui au centre</h3></header><div class="dbody">${today}</div></section>
      ${card("💬","Équipe","messages",th.map(thRow).join(""),empty("📭","Tout est lu","Rien de neuf du côté de l'équipe."))}
      <section class="card dcard dmerci"><header><h3><span class="cic" aria-hidden="true">🙏</span>Mercis de l'équipe</h3>${S.kdForm?"":`<button type="button" class="linkbtn" id="kd-new">＋ Dire merci</button>`}</header>
        <div class="dbody">${kudoFormHTML()}${KU.map(kudoNoteHTML).join("")||(S.kdForm?"":`<p class="dempty">Un collègue vous a aidé ? Dites-lui merci 🙂</p>`)}</div></section>
    </div>
  </div></div>`;
}

/* =====================================================================
   PAUSE CAFÉ : mot du jour, devinette du jour, une minute pour respirer
   ===================================================================== */
// mots de 5 lettres (sans accents) — le même mot pour toute l'équipe, chaque jour
const MOTS5=("ARBRE AVION BALLE BARBE BATON BIERE BLANC BOIRE BOITE BRUIT CABLE CADRE CALME CANNE CARTE CAUSE CHAIR CHAMP CHANT CHAUD CHIEN CHOSE CIDRE CLAIR CLOUS COEUR CORDE CORPS COUPE COURS COURT CRABE CREME CRIER CROIX DANSE DATTE DEBUT DOIGT DOUCE DRAPS ECOLE EPICE ETAGE FABLE FARCE FERME FETES FIBRE FILLE FLEUR FORET FORME FRAIS FRUIT GARDE GLACE GRAIN GRAND GUIDE HERBE HEURE HIVER HOTEL HUILE IMAGE JAUNE JEUNE JOUER JOURS JUPES LAINE LAMPE LAPIN LARGE LIVRE LOUPE LUNDI MAGIE MAIRE MANGO MARIN MELON MERCI METRE MIEUX MONDE MONTS MOTOS MUSEE NAGER NEIGE NOIRE NUAGE OCEAN OLIVE OMBRE ONGLE ORAGE ORGUE PAGES PANDA PARCS PATES PAUSE PECHE PEINE PELLE PERLE PETIT PHARE PIANO PIECE PIEDS PISTE PLAGE PLANT PLATS PLUIE POIRE POMME PONTS PORTE POSTE POUCE PRIER PRUNE QUAIS RADIO RANGE RAYON REGLE REINE RESTE REVES RIRES RIVES ROCHE ROUGE ROUTE RUCHE SABLE SALON SAPIN SAUCE SAULE SAVON SIGNE SINGE SOLDE SOUPE STADE STYLO SUCRE TABLE TAPIS TARTE TASSE TEMPS TERRE TETES TIGRE TITRE TOILE TRAIN VACHE VAGUE VALSE VENTS VERRE VIGNE VILLE VITRE VOILE ZEBRE ACIER AIDER AIMER AMOUR ANGLE ARENE ATOME AUTRE BADGE BAGUE BASSE BELLE BLOND BOSSE BULLE CAFES CANOT CERFS CLOWN COLLE CONTE COUDE CRAIE CYGNE DEFIS DINER DOUZE DROLE EPAIS FACES FAUNE FEVES FILET FINAL FOIRE FOLLE FOULE GANTS GENOU GLOBE GOMME GORGE GRUES HAMAC HIBOU KAYAK KIWIS LIANE LILAS LITRE LOTUS LUTIN MARGE MASSE MERLE MINCE MOINE NAPPE NICHE NOYAU OASIS OPERA PAUME PIPES PIZZA PLUME POELE POLKA POUPE PRISE PUNCH RADIS RECIT ROBOT ROSES RUBAN SALSA SAUTS SIROP SONGE SPORT SUITE TACHE TANGO THONS TRAME VELOS VERTS VIDEO").split(/\s+/).filter(w=>/^[A-Z]{5}$/.test(w));
const MOTS_L={5:MOTS5,6:"ANIMAL ARGENT AVENIR BALCON BANANE BATEAU BEURRE BOUGIE BOUCHE BOUTON BRIQUE BUREAU CADEAU CAHIER CAMION CANARD CARNET CARTON CASQUE CERISE CHAISE CHALET CHATON CHEMIN CHEVAL CINEMA CITRON CLIENT COCHON COMBAT COPAIN COUSIN CRAYON CUISSE DEHORS DESSIN DINDON DOUCHE ECLAIR ENFANT ETOILE FLACON FOURMI GARAGE GATEAU GENOUX GIRAFE GLOIRE GOUTTE GRANGE HOMARD HUMEUR JARDIN JAMBON JOUEUR LEGUME LETTRE MAISON MANCHE MARCHE MARINE MENTHE METIER MIROIR MONTRE MOUTON MUSCLE NATURE OISEAU ORANGE ORTEIL PAILLE PALAIS PANIER PAPIER PARDON PAROLE PATRON PEIGNE PENSEE PERSIL PIGEON PILOTE PLANTE POISON POIVRE POLICE POTAGE POULET POUMON PRINCE PROJET RADEAU RAISIN RAPIDE REMEDE RENARD REVEIL RIVAGE ROCHER ROSEAU SAISON SALADE SAUMON SAVEUR SECRET SIESTE SIGNAL SOLEIL SOMMET SOURIS SOUPIR SOURCE TALENT TENNIS TIROIR TOMATE TORTUE TOUCHE TRAJET TRESOR TUNNEL VALISE VALLEE VERGER VERNIS VIANDE VIOLON VISAGE VOLCAN VOYAGE ACCENT ACTEUR ADULTE AGNEAU AMANDE ANNEAU ARCHER AUTEUR AVOCAT BAGAGE BANQUE BARQUE BASSIN BETISE BOUCLE BROSSE BUFFET CABANE CANAPE CASTOR CHANCE CHEVRE CIGALE CIRQUE CLOCHE COFFRE COLERE DESERT DOMINO DRAGON EGLISE EPONGE ERABLE FAUCON FESTIN FLECHE FLOCON FRAISE FUSEAU GRILLE JAGUAR JASMIN JUMEAU LEVURE LIMACE LOUTRE MANGUE MARRON MASQUE MESURE MINUTE MOUCHE MOULIN MOUSSE MUGUET NAVIRE NOUGAT PAGODE PAPAYE PARFUM PELOTE PIRATE POTIER PUZZLE RAMEAU REFUGE REQUIN RIDEAU SORBET TETARD TISANE TOUCAN TREFLE TRICOT TULIPE VAPEUR YAOURT AMITIE ANANAS BAMBOU FARINE LAITUE PYJAMA HELICE MANEGE MOUFLE SAPHIR".split(" "),7:"ABEILLE ABRICOT ARMOIRE ATELIER AUTOMNE BERCEAU BISCUIT BONHEUR BRANCHE CERVEAU CHIFFRE COLLINE CORBEAU COUTEAU CRAVATE CRISTAL DAUPHIN DIAMANT DOSSIER DOUCEUR ECHARPE FENETRE FORMULE FROMAGE GALETTE GOBELET GORILLE GRENIER HAMSTER HORLOGE INSECTE JOURNAL LAVANDE LEOPARD LESSIVE LIBERTE LICORNE LUMIERE MAGASIN MAILLOT MANTEAU MARMITE MATELAS OLIVIER OREILLE PECHEUR PENDULE PINCEAU POULAIN PRAIRIE RECOLTE RIVIERE ROBINET ROULEAU SALAIRE SANDALE SEMAINE SERPENT SIFFLET SILENCE SUCETTE TABLEAU TAMBOUR TAUREAU TEMPETE THEATRE TROPHEE VELOURS VENDEUR VOILIER ACCUEIL ADRESSE BALEINE CAROTTE CHAPEAU CHATEAU CHEMISE CLAVIER CONCERT COUSSIN CRAPAUD CUISINE DESSERT DOCTEUR DOMAINE FAMILLE FICELLE GLACIER GRENADE GUITARE HARICOT HOPITAL JOURNEE LECTURE MARTEAU MATINEE MEDECIN MELODIE MESSAGE MICROBE MOUETTE MUSIQUE NAVETTE PATIENT PELOUSE PISCINE PLACARD PLANETE POISSON POMPIER PORTAIL POUSSIN RECETTE RENTREE REPONSE SOURIRE TARTINE TROUSSE VITRINE VOISINE VOITURE BIBERON CHARIOT CIGOGNE COSTUME ECHELLE ENCRIER EPINARD ETAGERE FLAMANT HORAIRE MUSCADE PARRAIN POTIRON SERRURE CASCADE FOUGERE PAPRIKA PIVOINE PRALINE ROMARIN TERRIER TOURNOI TRAPEZE VERANDA VIRGULE".split(" "),8:"ECUREUIL ARAIGNEE BAGUETTE BANLIEUE BOUSSOLE CAMPAGNE CEINTURE CHAUSSON CHENILLE CHOCOLAT COMPTOIR COQUILLE CUILLERE DENTISTE DIMANCHE ELEPHANT EPICERIE ESCALIER ESCARGOT FAUTEUIL FONTAINE HERISSON HISTOIRE LANTERNE LIBRAIRE LIMONADE MAQUETTE MARCHAND MEDAILLE MENSONGE MONTAGNE MOUCHOIR OMELETTE ORCHIDEE OREILLER PANTALON PAPILLON PASTEQUE PEINTURE PINGOUIN PLANCHER POUBELLE QUARTIER RACLETTE RAQUETTE SAUCISSE SOUCOUPE SUCRERIE TERRASSE TRACTEUR TRAINEAU TROTTOIR VACANCES VENDREDI VIOLETTE VOLAILLE AQUARIUM ARROSOIR ASPIRINE AVENTURE BRACELET BROUETTE CARTABLE CHAMPION CHANTEUR CHEMINEE CORRIDOR CREVETTE DOUANIER ENSEMBLE EQUIPAGE GOURMAND MARMOTTE MARRAINE NOISETTE PAQUEBOT PERRUQUE PETANQUE PISTACHE SANGLIER SOUVENIR TABOURET TOBOGGAN TOURISTE TRICYCLE TROUPEAU CERFEUIL BOUTIQUE CAPUCINE CHAUDRON NARCISSE".split(" ")};
// longueur du mot selon le jour : lun 5 · mar 6 · mer 7 · jeu 5 · ven 8 (défi) · sam 6 · dim 7
const motLen = () => [7,5,6,7,5,8,6][new Date(todayISO()+"T12:00").getDay()];
const AZERTY=["AZERTYUIOP","QSDFGHJKLM","↵WXCVBN⌫"];
const motOfDay = () => { const L=MOTS_L[motLen()]; return L[(dayNum()*7919)%L.length]; };
function motEval(g,a){ const n=a.length, r=Array(n).fill("x"), left={};
  for(let i=0;i<n;i++){ if(g[i]===a[i]) r[i]="g"; else left[a[i]]=(left[a[i]]||0)+1; }
  for(let i=0;i<n;i++){ if(r[i]!=="g"&&left[g[i]]){ r[i]="y"; left[g[i]]--; } } return r; }
const motKey = () => "cmpl_mot_"+(S.me?.id||"")+"_"+todayISO();
function motState(){ const n=motOfDay().length; try{ const s=JSON.parse(localStorage.getItem(motKey())||"null"); if(s&&Array.isArray(s.g)&&s.g.every(w=>w.length===n)&&(s.cur||"").length<=n) return s; }catch(e){} return {g:[],done:false,won:false,cur:""}; }
function motSave(s){ try{ localStorage.setItem(motKey(),JSON.stringify(s)); }catch(e){} }
const MOT_EMO={g:"🟩",y:"🟨",x:"⬜"};
const motGrid = (s,a) => s.g.map(w=>motEval(w,a).map(c=>MOT_EMO[c]).join("")).join("\n");


// citation du jour (sagesse, philosophie, spiritualité, littérature, proverbes)
const QUOTES=[["Ce n'est pas parce que les choses sont difficiles que nous n'osons pas, c'est parce que nous n'osons pas qu'elles sont difficiles.", "Sénèque"], ["Il n'y a pas de vent favorable pour celui qui ne sait pas où il va.", "Sénèque"], ["Pendant qu'on la remet à plus tard, la vie passe.", "Sénèque"], ["La vie, si tu sais l'employer, est longue.", "Sénèque"], ["Nous souffrons plus souvent en imagination que dans la réalité.", "Sénèque"], ["Hâte-toi de bien vivre et songe que chaque jour est à lui seul une vie.", "Sénèque"], ["Ce n'est pas l'homme qui a peu, mais celui qui désire davantage, qui est pauvre.", "Sénèque"], ["Ne perds plus de temps à discuter de ce que doit être un homme de bien : sois-en un.", "Marc Aurèle"], ["La meilleure façon de se venger, c'est de ne pas ressembler à celui qui nous a offensé.", "Marc Aurèle"], ["Le bonheur de ta vie dépend de la qualité de tes pensées.", "Marc Aurèle"], ["Accomplis chaque action comme si elle était la dernière de ta vie.", "Marc Aurèle"], ["Ce qui trouble les hommes, ce ne sont pas les choses, mais les jugements qu'ils portent sur les choses.", "Épictète"], ["Il y a des choses qui dépendent de nous, et d'autres qui n'en dépendent pas.", "Épictète"], ["N'exige pas que les choses arrivent comme tu le veux, mais veuille qu'elles arrivent comme elles arrivent, et tu seras heureux.", "Épictète"], ["Parce que c'était lui, parce que c'était moi.", "Michel de Montaigne"], ["Chaque homme porte la forme entière de l'humaine condition.", "Michel de Montaigne"], ["Mieux vaut une tête bien faite que bien pleine.", "Michel de Montaigne"], ["La plus certaine marque de la sagesse, c'est une réjouissance constante.", "Michel de Montaigne"], ["Il faut toujours être botté et prêt à partir.", "Michel de Montaigne"], ["Le cœur a ses raisons que la raison ne connaît point.", "Blaise Pascal"], ["L'homme n'est qu'un roseau, le plus faible de la nature ; mais c'est un roseau pensant.", "Blaise Pascal"], ["Tout le malheur des hommes vient d'une seule chose, qui est de ne savoir pas demeurer en repos dans une chambre.", "Blaise Pascal"], ["Je n'ai fait celle-ci plus longue que parce que je n'ai pas eu le loisir de la faire plus courte.", "Blaise Pascal"], ["Nous avons tous assez de force pour supporter les maux d'autrui.", "François de La Rochefoucauld"], ["Il est plus honteux de se défier de ses amis que d'en être trompé.", "François de La Rochefoucauld"], ["Rien ne sert de courir ; il faut partir à point.", "Jean de La Fontaine"], ["Patience et longueur de temps font plus que force ni que rage.", "Jean de La Fontaine"], ["On a souvent besoin d'un plus petit que soi.", "Jean de La Fontaine"], ["Aide-toi, le Ciel t'aidera.", "Jean de La Fontaine"], ["Travaillez, prenez de la peine : c'est le fonds qui manque le moins.", "Jean de La Fontaine"], ["Il faut cultiver notre jardin.", "Voltaire"], ["Le mieux est l'ennemi du bien.", "Voltaire"], ["Le travail éloigne de nous trois grands maux : l'ennui, le vice et le besoin.", "Voltaire"], ["L'art de la médecine consiste à distraire le malade pendant que la nature le guérit.", "attribué à Voltaire"], ["Je pense, donc je suis.", "René Descartes"], ["Le bon sens est la chose du monde la mieux partagée.", "René Descartes"], ["Ce que l'on conçoit bien s'énonce clairement.", "Nicolas Boileau"], ["Vingt fois sur le métier remettez votre ouvrage.", "Nicolas Boileau"], ["Il faut manger pour vivre, et non pas vivre pour manger.", "Molière"], ["À vaincre sans péril, on triomphe sans gloire.", "Pierre Corneille"], ["Aux âmes bien nées, la valeur n'attend point le nombre des années.", "Pierre Corneille"], ["Le rire, c'est le soleil : il chasse l'hiver du visage humain.", "Victor Hugo"], ["Ceux qui vivent, ce sont ceux qui luttent.", "Victor Hugo"], ["La musique exprime ce qui ne peut être dit et sur quoi il est impossible de rester silencieux.", "Victor Hugo"], ["Aimer, c'est agir.", "Victor Hugo"], ["On ne voit bien qu'avec le cœur. L'essentiel est invisible pour les yeux.", "Antoine de Saint-Exupéry"], ["C'est le temps que tu as perdu pour ta rose qui fait ta rose si importante.", "Antoine de Saint-Exupéry"], ["Aimer, ce n'est pas se regarder l'un l'autre, c'est regarder ensemble dans la même direction.", "Antoine de Saint-Exupéry"], ["Pour ce qui est de l'avenir, il ne s'agit pas de le prévoir, mais de le rendre possible.", "Antoine de Saint-Exupéry"], ["Toutes les grandes personnes ont d'abord été des enfants. (Mais peu d'entre elles s'en souviennent.)", "Antoine de Saint-Exupéry"], ["Être homme, c'est précisément être responsable.", "Antoine de Saint-Exupéry"], ["Il est bien plus difficile de se juger soi-même que de juger autrui.", "Antoine de Saint-Exupéry"], ["Il faut imaginer Sisyphe heureux.", "Albert Camus"], ["Au milieu de l'hiver, j'ai découvert en moi un invincible été.", "Albert Camus"], ["La vraie générosité envers l'avenir consiste à tout donner au présent.", "Albert Camus"], ["Le véritable voyage de découverte ne consiste pas à chercher de nouveaux paysages, mais à avoir de nouveaux yeux.", "Marcel Proust"], ["Le pessimisme est d'humeur ; l'optimisme est de volonté.", "Alain"], ["Il faut vouloir être heureux et y mettre du sien.", "Alain"], ["L'avenir n'est pas ce qui va arriver, mais ce que nous allons faire.", "Henri Bergson"], ["Exige beaucoup de toi-même et attends peu des autres : ainsi beaucoup d'ennuis te seront épargnés.", "Confucius"], ["Ce que tu ne veux pas qu'on te fasse, ne le fais pas aux autres.", "Confucius"], ["L'homme de bien est exigeant envers lui-même ; l'homme de peu est exigeant envers les autres.", "Confucius"], ["Apprendre sans réfléchir est vain ; réfléchir sans apprendre est dangereux.", "Confucius"], ["Peu importe que tu avances lentement, pourvu que tu ne t'arrêtes pas.", "attribué à Confucius"], ["Un voyage de mille lieues commence toujours par un premier pas.", "Lao Tseu"], ["Celui qui connaît les autres est sage ; celui qui se connaît lui-même est éclairé.", "Lao Tseu"], ["Savoir se contenter de ce que l'on a, c'est être riche.", "Lao Tseu"], ["Tout ce que je sais, c'est que je ne sais rien.", "Socrate"], ["Une vie sans examen ne vaut pas la peine d'être vécue.", "Socrate, selon Platon"], ["Une hirondelle ne fait pas le printemps.", "Aristote"], ["On ne se baigne jamais deux fois dans le même fleuve.", "Héraclite"], ["De tous les biens que la sagesse procure pour le bonheur de toute la vie, l'amitié est de beaucoup le plus grand.", "Épicure"], ["Cueille le jour présent, en te fiant le moins possible au lendemain.", "Horace"], ["Goutte à goutte, l'eau creuse la pierre.", "Ovide"], ["Le travail opiniâtre vient à bout de tout.", "Virgile"], ["Tant qu'il y a de la vie, il y a de l'espoir.", "Cicéron"], ["La vie est courte, l'art est long, l'occasion fugitive, l'expérience trompeuse, le jugement difficile.", "Hippocrate"], ["Je le pansai, Dieu le guérit.", "Ambroise Paré"], ["Le hasard ne favorise que les esprits préparés.", "Louis Pasteur"], ["Rien ne se perd, rien ne se crée, tout se transforme.", "Antoine Lavoisier"], ["La vie, c'est comme une bicyclette : il faut avancer pour ne pas perdre l'équilibre.", "Albert Einstein"], ["L'imagination est plus importante que le savoir.", "Albert Einstein"], ["Dans la vie, rien n'est à craindre, tout est à comprendre.", "Marie Curie"], ["Aime ton prochain comme toi-même.", "La Bible (Lévitique 19,18)"], ["Il y a un temps pour tout, un temps pour toute chose sous les cieux.", "La Bible (Ecclésiaste 3,1)"], ["Ne vous inquiétez pas du lendemain, car le lendemain aura soin de lui-même. À chaque jour suffit sa peine.", "La Bible (Matthieu 6,34)"], ["Heureux les artisans de paix.", "La Bible (Matthieu 5,9)"], ["L'amour est patient, il est plein de bonté.", "La Bible (1 Corinthiens 13,4)"], ["Tout ce que vous voulez que les hommes fassent pour vous, faites-le de même pour eux.", "La Bible (Matthieu 7,12)"], ["Il y a plus de bonheur à donner qu'à recevoir.", "La Bible (Actes 20,35)"], ["Un cœur joyeux est un bon remède.", "La Bible (Proverbes 17,22)"], ["Dieu n'impose à aucune âme une charge supérieure à sa capacité.", "Le Coran (2,286)"], ["À côté de la difficulté est, certes, une facilité.", "Le Coran (94,5)"], ["Quiconque sauve une vie, c'est comme s'il avait sauvé l'humanité tout entière.", "Le Coran (5,32)"], ["Repousse le mal par ce qui est meilleur.", "Le Coran (41,34)"], ["Le sourire que tu adresses à ton frère est une aumône.", "Hadith rapporté par At-Tirmidhî"], ["Le fort n'est pas celui qui terrasse les autres, mais celui qui se maîtrise dans la colère.", "Hadith rapporté par Al-Bukhârî"], ["Aucun de vous n'est vraiment croyant tant qu'il n'aime pas pour son frère ce qu'il aime pour lui-même.", "Hadith rapporté par Al-Bukhârî"], ["Dieu n'a fait descendre aucune maladie sans faire descendre aussi son remède.", "Hadith rapporté par Al-Bukhârî"], ["Celui qui sauve une vie sauve le monde entier.", "Le Talmud"], ["Si je ne suis pas pour moi, qui le sera ? Mais si je ne suis que pour moi, que suis-je ? Et si ce n'est pas maintenant, quand ?", "Hillel l'Ancien"], ["Ce n'est pas à toi d'achever l'ouvrage, mais tu n'es pas libre de t'y soustraire.", "Pirkei Avot (Rabbi Tarfon)"], ["La haine ne s'éteint pas par la haine ; elle s'éteint par l'amour.", "Le Dhammapada"], ["Tu as droit à l'action, mais jamais à ses fruits.", "La Bhagavad-Gîtâ"], ["Le travail est l'amour rendu visible.", "Khalil Gibran"], ["Vos enfants ne sont pas vos enfants. Ils sont les fils et les filles de l'appel de la Vie à elle-même.", "Khalil Gibran"], ["Hier n'est que le souvenir d'aujourd'hui, et demain est le rêve d'aujourd'hui.", "Khalil Gibran"], ["La générosité, c'est donner plus que vous ne pouvez.", "Khalil Gibran"], ["Aime, et fais ce que tu veux.", "Saint Augustin"], ["Le monde est un livre, et ceux qui ne voyagent pas n'en lisent qu'une page.", "attribué à saint Augustin"], ["Il faut avoir patience avec tout le monde, mais premièrement avec soi-même.", "Saint François de Sales"], ["Que rien ne te trouble, que rien ne t'effraie ; tout passe.", "Thérèse d'Avila"], ["Ce que nous faisons n'est qu'une goutte d'eau dans l'océan. Mais si cette goutte n'existait pas, elle manquerait à l'océan.", "Mère Teresa"], ["L'obscurité ne peut pas chasser l'obscurité ; seule la lumière le peut. La haine ne peut pas chasser la haine ; seul l'amour le peut.", "Martin Luther King"], ["Nous devons apprendre à vivre ensemble comme des frères, sinon nous allons mourir ensemble comme des idiots.", "Martin Luther King"], ["L'éducation est l'arme la plus puissante pour changer le monde.", "Nelson Mandela"], ["Avant tout, ne pas nuire.", "Principe hippocratique"], ["La santé n'est pas tout, mais sans la santé, tout n'est rien.", "Arthur Schopenhauer"], ["Ce qui ne me tue pas me rend plus fort.", "Friedrich Nietzsche"], ["Sans la musique, la vie serait une erreur.", "Friedrich Nietzsche"], ["Deux choses remplissent le cœur d'une admiration toujours nouvelle : le ciel étoilé au-dessus de moi et la loi morale en moi.", "Emmanuel Kant"], ["Ose savoir !", "Emmanuel Kant"], ["Tout ce qui est précieux est aussi difficile que rare.", "Baruch Spinoza"], ["Ne pas railler, ne pas déplorer, ne pas détester, mais comprendre.", "Baruch Spinoza"], ["La beauté sauvera le monde.", "Fiodor Dostoïevski"], ["Le monde entier est un théâtre, et tous, hommes et femmes, n'en sont que les acteurs.", "William Shakespeare"], ["Tout peut être enlevé à un homme, sauf une chose : la dernière des libertés humaines, choisir son attitude face aux circonstances.", "Viktor Frankl"], ["Un seul être vous manque, et tout est dépeuplé.", "Alphonse de Lamartine"], ["Science sans conscience n'est que ruine de l'âme.", "François Rabelais"], ["Mieux est de ris que de larmes écrire, pour ce que rire est le propre de l'homme.", "François Rabelais"], ["Je me presse de rire de tout, de peur d'être obligé d'en pleurer.", "Beaumarchais"], ["La plus perdue de toutes les journées est celle où l'on n'a pas ri.", "Nicolas de Chamfort"], ["Les grandes pensées viennent du cœur.", "Vauvenargues"], ["Le bonheur, c'est d'être heureux ; ce n'est pas de faire croire aux autres qu'on l'est.", "Jules Renard"], ["L'attention est la forme la plus rare et la plus pure de la générosité.", "Simone Weil"], ["Le courage, c'est de chercher la vérité et de la dire.", "Jean Jaurès"], ["Je n'ai jamais eu de chagrin qu'une heure de lecture ne m'ait ôté.", "Montesquieu"], ["Pour devenir vraiment grand, il faut être avec les hommes, et non au-dessus d'eux.", "Montesquieu"], ["Il n'y a qu'un bonheur dans la vie, c'est d'aimer et d'être aimé.", "George Sand"], ["Le bonheur est la seule chose qui se double si on le partage.", "Albert Schweitzer"], ["En Afrique, quand un vieillard meurt, c'est une bibliothèque qui brûle.", "Amadou Hampâté Bâ"], ["Sois heureux un instant : cet instant, c'est ta vie.", "attribué à Omar Khayyâm"], ["Si vous pensez que vous êtes trop petit pour changer quoi que ce soit, essayez donc de dormir avec un moustique.", "attribué au dalaï-lama"], ["Vis comme si tu devais mourir demain ; apprends comme si tu devais vivre toujours.", "attribué au Mahatma Gandhi"], ["« Je fais ma part. »", "Légende du colibri, racontée par Pierre Rabhi"], ["Rien ne sert de penser, il faut réfléchir avant.", "Pierre Dac"], ["Une fois qu'on a passé les bornes, il n'y a plus de limites.", "Alphonse Allais"], ["Seul on va plus vite, ensemble on va plus loin.", "Proverbe africain"], ["Il faut tout un village pour élever un enfant.", "Proverbe africain"], ["L'arbre qui tombe fait plus de bruit que la forêt qui pousse.", "Proverbe africain"], ["Quand tu ne sais pas où tu vas, regarde d'où tu viens.", "Proverbe africain"], ["Le meilleur moment pour planter un arbre, c'était il y a vingt ans. Le deuxième meilleur moment, c'est maintenant.", "Proverbe chinois"], ["Quand on boit l'eau, il faut penser à la source.", "Proverbe chinois"], ["Celui qui pose une question est bête cinq minutes ; celui qui n'en pose pas le reste toute sa vie.", "Proverbe chinois"], ["Celui qui a la santé a l'espoir, et celui qui a l'espoir a tout.", "Proverbe arabe"], ["Si ce que tu as à dire n'est pas plus beau que le silence, alors tais-toi.", "Proverbe arabe"], ["Le chameau ne voit pas sa propre bosse.", "Proverbe arabe"], ["Tombe sept fois, relève-toi huit.", "Proverbe japonais"], ["Petit à petit, l'oiseau fait son nid.", "Proverbe français"], ["Après la pluie, le beau temps.", "Proverbe français"], ["Qui va doucement va sûrement.", "Proverbe italien"], ["Un sourire coûte moins cher que l'électricité, mais donne autant de lumière.", "attribué à l'abbé Pierre"]];

/* ----- sudoku du jour : 2 niveaux, grilles à solution unique ----- */
const SDK={easy:"094000706000006100005973402020018009040090053009030871280400517470320060050000004894152736732846195615973482327518649148697253569234871283469517471325968956781324|258000146407026050016000279709602004560089007104300060041000020000000408005900030258793146497126853316548279739612584562489317184375962941837625673251498825964731|600017083210685049008002050001870960530100008006094030102300500007000304090040020654917283213685749978432651421873965539126478786594132142368597867259314395741826|190804573000010206582000410000001090049605008760980050003040060604000801908006040196824573437519286582763419825431697349675128761982354273148965654297831918356742|347000620000480301086020954000200790091007000870000010020130080708604500430072009347951628952486371186723954564218793291367845873549216629135487718694532435872169|914060325300000947500003006106500704029000050000009610780094501000700039091300070914867325368125947572943186136582794429671853857439612783294561645718239291356478|050267804060540000040003605805620039904030700001700500592006400006000050013400260359267814268541397147983625875624139924135786631798542592816473486372951713459268|680100300070005082050207000140060070006750100020890500004008910510476000208910045682149357971635482453287691145362879896754123327891564734528916519476238268913745|003280095070605834600309201005800900006050020000700048020068700061900300807500016413287695279615834658349271745821963986453127132796548324168759561974382897532416|000000760200803001030167002318900520790451300000300009060014200000032608023089400481295763276843951935167842318976524792451386654328179869714235147532698523689417|000841275800607340407020108508006000200085000100090086020968007000070650040002890639841275812657349457329168598136724264785931173294586325968417981473652746512893|000702403607840050000050000300021084180070036040600000020389045050467900000015378518792463697843152432156897376921584189574236245638719721389645853467921964215378|501070009090000000402006080700940261008607390900200500020460810864700050009830420581372649697584132432196785753948261218657394946213578325469817864721953179835426|080000005070831090900054010400215068036000000020080947702306189000009426000028070184962735275831694963754812497215368836497251521683947752346189318579426649128573|070080045230146070000970036084739000000000413362400009600028004500600000408007501976283145235146978841975236184739652759862413362451789617528394593614827428397561|061032840300480021004010003140207080906801070800350000009008500000003762053000098561932847397485621284716953145267389936841275872359416629178534418593762753624198|054230108000000000902015634001470006326581009040903001238090000000007013407000080654239178173648295982715634891472356326581749745963821238194567569827413417356982|010008006007530120205610709000005000000006871000700040190857000048362900760091508419278356687539124235614789876145293354926871921783645193857462548362917762491538|050000460080520097907040052800402000402701580379000210000300000720800000093214670251978463684523197937146852815492736462731589379685214148367925726859341593214678|002050178174068253000100000081030000039500080600070304007006845800005761006001002962453178174968253358127496781634529439512687625879314217396845893245761546781932|014000509003040100980005020546070000109036457700200060005402816002063700001007002614728539253649178987315624546971283129836457738254961375492816892163745461587392|024007650900016703000054002008762000000809020090541000079120500263000081040008230124387659985216743736954812318762495457839126692541378879123564263475981541698237|030460000570300690102009470027050031853704002000000000209800006700105004310642009938467215574321698162589473427956831853714962691238547249873156786195324315642789|000050001700810039100067850345000008000400510907205060089006374406090025001500900863952741752814639194367852345671298628439517917285463589126374436798125271543986|090402138000030602000800000009250070145087000070943500021305480903000200057008069596472138718539642234816795369251874145687923872943516621395487983764251457128369|040680900008000140370090600000300029010009070980760015160000080027036501030175260541687932698253147372491658756318429213549876984762315165924783427836591839175264|703000960201004370609000504430079000000340090007581000360108457574600800000007006743825961251964378689713524436279185815346792927581643362198457574632819198457236|060020081000103720000978000000506090620890034809014500306759400090002006070600350763425981948163725152978643417536298625897134839214567386759412591342876274681359|002060090400391002391802006203000940000000021010724800008000209025609300930018050582467193467391582391852476253186947874935621619724835148573269725649318936218754|000620800003480907800010450000000695600902040045308100400200031070546289529000000754629813163485927892713456238174695617952348945368172486297531371546289529831764|001004706305007200400200350000009635600078000109350040000902078018700060740065103291534786385697214467281359874129635653478921129356847536912478918743562742865193|080006000203500060600070008540001300039025001720004805400007010918463502300159000187346259293518764654972138546891327839725641721634895465287913918463572372159486|506700040090800750207003691600085230103090004800430000400078000025960018000250006516729843394816752287543691649185237173692584852437169461378925725964318938251476|013845000060010005050096312307060400100504090900070068592080600000409027001032000213845976769213845854796312327968451186524793945371268592187634638459127471632589|813670009096200140074100060000807500005060030060502490950700000002050904037900015813674259596283147274195863349817526125469738768532491951746382682351974437928615|007203400341009208006850010814000700020070560700020084600085100139000020058030009587213496341769258296854317814596732923478561765321984672985143139647825458132679|140050092859300607073040000007400019320007050600000470015903020760800000008004561146758392859321647273649185587436219324197856691582473415963728762815934938274561|070030090000800400520000370083529160904103028100680007630700040200090780840002009476235891391867452528941376783529164964173528152684937639718245215496783847352619|004820000030000200090500760928304000005080040040705802063498001001003409080152037614827953537946218892531764928364175175289346346715892763498521251673489489152637|000004730300758001000000402128070340030401900090003185960000570704596000005007809659124738342758691871639452128975346536481927497263185963812574784596213215347869|000072400084005700006430000050640030300928104400513000005200319010794500092001800931872465284165793576439281158647932367928154429513678745286319813794526692351847|700009518250000007809751004000674392040510086600000005010007260497002050000105000764239518251846937839751624185674392942513786673928145518497263497362851326185479|628035907700008050001040620856400000040703015307052006200500100165370000003006000628135947794628351531947628856491732942763815317852496279584163165379284483216579|082701005030400061960003000090005070004638109510000304103000006640002708027910040482761935735429861961583427398145672274638159516297384153874296649352718827916543|370548000145062000800001200000487000700605940030210087450703006007090400093050010372548169145962378869371254916487523728635941534219687451723896287196435693854712|000069001510470600236508000000620003070834060623791080950000010000087050001000347784269531519473628236518794498625173175834269623791485957346812342187956861952347|709000408000051030012040500084500209097602803023400000900306080008004395400095007759263418846751932312948576184537269597612843623489751975326184268174395431895627|095300420410050800000704000860475239940000100003198700080000040634009000509040380795386421416952873328714695861475239947263158253198764182537946634829517579641382|008051670510007038900400500000136027060072050000000163280009000095704086040805001438251679512697438976483512854136927163972854729548163281369745395714286647825391|000007300010839520300240197038010000600003208290080053003050060000671002007028045952167384714839526386245197438512679675493218291786453823954761549671832167328945|020071900039050217175000684500080090000140005003900000200390041081060579047000300428671953639854217175239684564783192892146735713925468256397841381462579947518326|000015700000027603200030581073080060601000250924506300396000840000243970700900000839615724415827693267439581573182469681394257924576318396751842158243976742968135|040000519005010206910050003058730090067001030093800127009104060380007000020500048842376519735419286916258473158732694267941835493865127579184362384627951621593748|309005060042000009806003402020300706050070040000100590700204630000530974430096120319425867542867319876913452124359786953678241687142593791284635268531974435796128|610207000030950080209408030190820467063001020800564091000100900007005004041000050618237549734956182259418736195823467463791825872564391586142973927385614341679258|860050040079010385053074020004580000090002071601000000085127600210408053000630000862953147479216385153874926734581269598362471621749538385127694216498753947635812|007896530045013000008007001029630078706004005080502000003100040162000857050020300217896534645213789398457261529631478736984125481572693873165942162349857954728316|003001507890300060175602300000807600720103485608420700002006900000294050000000071263981547894375162175642398431857629729163485658429713582716934317294856946538271|030004000000926300000538000010042057406700983750069020940600200800001504270083090532174869187926345694538712319842657426715983758369421941657238863291574275483196|020658000460971008008003601679000800000807000010509300096280743507000006040000985921658437463971528758423691679132854235847169814569372196285743587394216342716985".split("|"),med:"004986071000000432500003000400500000906001040728030150000607000040010900107000000234986571689175432571243698413568729956721843728439156892657314345812967167394285|000100000000680005000240030004900500006521047005030209901008020700019003080000050638195472247683195519247836324976518896521347175834269961358724752419683483762951|064070900000003504013000000600847050007005200300260070130008400009300080000090700864571923792683514513924867621847359987135246345269178136758492479312685258496731|060004007001700000200650040600480709000090028070126000400001000180270500000045000563914287841732965297658341625483719314597628978126453459361872186279534732845196|502140009000030007809700600700308060010900000060007001001480975000001800000205000572146389146839257839752614794318562215964738368527491621483975457691823983275146|061800749000000000042009008009238006600000000405000030080502007904006020200100080361825749897314265542679318719238456638451972425967831183542697954786123276193584|000007080730015000080200000008004100000080007900501060006050710800100009010063842629347581734815926185296374368724195451689237972531468296458713843172659517963842|005800000000741502040005008053020479900300000076500000000050980090000004007080301325869147689741532741235698853126479914378265276594813132457986598613724467982351|800000000509008276002045001008024709000000350300590008070000000405080610000007500813762495549138276762945831158324769694871352327596148271653984435289617986417523|500020064009000070120800935000017400301000690200400058068000000000640000000038006573129864689354271124876935856917423341582697297463158468795312732641589915238746|020000600703010000004000058047080032901020700036701000300200040008004000000830570825493617763518429194672358547986132981325764236741985359267841678154293412839576|670040000200000100431502806086000095000300010007600408102000700005700300000200009678143952259876143431592876386417295924358617517629438162935784895764321743281569|509480600007200800800010720146000050030000000070500100700004009003600002080900470529487613317256894864319725146793258235168947978542136751824369493671582682935471|000000003032509100000043589853000700100750328700010906070000000080060400000090000598671243432589167617243589853926714169754328724318956276435891985167432341892675|000900206148007039900000000006000400080426000000095008400058300800100705005700020753914286148267539962583147396871452581426973274395618427658391839142765615739824|037005009000040780540100000006300508903000040420000100060400002090030070300090601837265419612943785549187326176324598953816247428579163761458932295631874384792651|408000000000006803006182790000008900395200100000500060050800039004003580010000020478935216129476853536182794642318975395267148781594362257841639964723581813659427|000006080400700002300180900050031806000027000809000001005200400103070000920604003592346187481759632376182954257931846614827395839465721765293418143578269928614573|008300600900020543000600001002800350056000084000900016000070008010203005620000009548319672961728543273645891192864357756132984384957216439576128817293465625481739|000000007087000423600203009050090000098040001000800290000000305040516970009400600325984167987165423614273859452391786798642531136857294861729345243516978579438612|000008030000003200730020480100080570000040090028305000004207010009060004203004700692458137485713269731629485146982573357146892928375641564237918879561324213894756|000060074003000206006000000300600001000908000068710420009102708105006000600400905821369574793541286546287139357624891214938657968715423439152768175896342682473915|040000800200819000008007359060070003001090740504000000000051000105782030080000020749563812253819467618427359962174583831295746574638291426351978195782634387946125|600002040401506700070481500004000230006075900035000010000120000007000001300007050653792148481536729972481563794618235126375984835249617549123876267854391318967452|030078001008036540700090063014050700000600000027009004065100402001000000000060009436578921198236547752491863614352798389647215527819634965183472871924356243765189|104030576072605000603000000000400002000768004008003009400000090020004001080926000194832576872695143653147928367459812219768354548213769436581297925374681781926435|000060920070500008300081070000000000007006059250400080000040500130670000620835100581764923479523618362981475913258764847316259256497381798142536135679842624835197|904730000000020700000916005701009638000000020809000500007452060000003050006007300984735216615824793372916485751249638463578921829361574137452869248693157596187342|000102340080094100000007000093000000400015080051039002248001030010920000000058000579162348386594127124387695893246751462715983751839462248671539615923874937458216|030405100000096000704000059206000070000601930300000046903508710501000000002300000639485127125796384784132659296843571457621938318957246943568712561274893872319465|000005600080034027701000095000500030309640000504003000000810000053462070200000060932175648685934127741286395826591734379648512514723986467819253153462879298357461|600200050004000020100845060318000640500610002006000030060020007035080000700100400683279154954361728127845963318752649549613872276498531861524397435987216792136485|780010502100009700000020013050260040000000008040093200018000400506034020000501000783416592162359784495827613357268149629145378841793256918672435576934821234581967|503020009090703005008600000050007086000438510801000047002000060005080001017000000543821679196743825728659134254917386679438512831562947982175463365284791417396258|000301005000000007003450060802000004050907600060204958030020040608000000001005820946371285215869437783452169892516374354987612167234958539128746628743591471695823|000054070094807000002900530007010600043080005058000000030040100406700000700100490361254879594837261872961534927315648143689725658472913239546187416798352785123496|900017306000000090300920700100340200000060900090002004000084500704030600210005030925817346867453192341926758186349275472568913593172864639784521754231689218695437|805306004703418000020000000000000810104803009002000006200004000030002945008900060895326174763418592421579638976245813154863729382791456219654387637182945548937261|400020009001000603020000800100002406050060000000890750900006000016780040030019068483621579571948623629375814197532486854167392362894751948256137216783945735419268|608003200105002403004000061350001000006200004000000005900035002503607000002910000678143259195762483234598761359471826786259314421386975917835642543627198862914537|030009206000320700000140093000068300000002080008500401480090035506004020009000000731859246945326718862147593174968352653412987298573461487291635516734829329685174|000000000002040300060730005073609014090100000100020000000005090004968270839070100345896721782541369961732845273689514498157632156423987627315498514968273839274156|208500000004002680190000000020700000000800031503901002002005070006200904700600210268574193354192687197368425621753849479826531583941762912485376836217954745639218|000000000001290060695001003000080090400062800060500304980000032156000007007050008248635179731298465695741283512384796473962851869517324984176532156823947327459618|042060007030020000000030080000803005003000940016500000060140000001000704054382106142968357638725419975431682497813265583276941216594873369147528821659734754382196|901400050705610000200800930070104060060280074000070800600090000000000600090360008981423756735619482246857931578134269169285374324976815652798143813542697497361528|000000000002087050000490008030600000654020890000740060020801900700900084003004620548216739192387456376495218837659142654123897219748365425861973761932584983574621|800003400000845000001070080900000000000050000004001028040328065160000072020607049852163497697845231431279586916482753283756914574931628749328165168594372325617849|090040300300000400100000078720054000019002500035010200000100004040705100801400003296847315387561429154293678728654931419372586635918247572136894943785162861429753|370100209150000000004700010000000503001000090003007081002869004090310007006570000378156249159243678624798315947681523281435796563927481732869154495312867816574932|800190400000006800150020690080050004040700203700402000001200008070000510000610009862197435937546821154823697286359174549761283713482956491275368678934512325618749|090600080200804090004017060060020374000000000103009000048200900000400617070090008795632481216854793834917562569128374487365129123749856648271935952483617371596248|783004000402070000050030400000307005037500000020018070340065001070009860000700000783654912492871536651932487814397625937526148526418379348265791275149863169783254|701000069000090700000701500100060200008070153500000000000004030203000891856003007721845369485396712369721584134569278698472153572138946917284635243657891856913427|002408000000070000570920083690004050000807400000000910040580002750000040920700060162438579839175624574926183697314258215897436483652917346581792758269341921743865|090000000600000000000008361038000000570000130240700608000600800004872900865300204192563487683147529457928361938216745576489132241735698729654813314872956865391274|831700000069030070002100603080000200204053080906000000007004000005080010620000940831796452469235871752148693583419267274653189916827534197564328345982716628371945|000806000906047003100052006850001024000005080700000001400500060008603400010000205345896172926147853187352946853971624291465387764238591432519768578623419619784235|760090504000060079090200800007000008010584007200907005008050300003006001600003000762398514831465279594271863457632198319584627286917435128759346943826751675143982|056000030002900004007380000608040053000801002000500000005430800009008605204000309956174238832956714147382596698247153573891462421563987765439821319728645284615379".split("|")};
const sdkLvl = () => (S.pz&&S.pz.sdl)||"easy";
const sdkOfDay = l => { const L=SDK[l], x=L[(dayNum()*31+(l==="med"?7:0))%L.length]; return {p:x.slice(0,81),s:x.slice(81)}; };
const sdkKey = l => "cmpl_sdk_"+todayISO()+"_"+l;
function sdkState(l){ try{ const s=JSON.parse(localStorage.getItem(sdkKey(l))||"null"); if(s&&typeof s.v==="string"&&s.v.length===81) return s; }catch(e){} return {v:sdkOfDay(l).p,t0:Date.now(),done:false,secs:0,chk:false}; }
function sdkSave(l,s){ try{ localStorage.setItem(sdkKey(l),JSON.stringify(s)); }catch(e){} }
function sdkConflicts(v){ const bad=new Set();
  for(let i=0;i<81;i++){ const d=v[i]; if(d==="0") continue; const r=Math.floor(i/9), c=i%9, br=r-r%3, bc=c-c%3;
    for(let j=0;j<81;j++){ if(j===i||v[j]!==d) continue; const r2=Math.floor(j/9), c2=j%9; if(r2===r||c2===c||(r2-r2%3===br&&c2-c2%3===bc)) bad.add(i); } }
  return bad; }
const mmss = n => `${Math.floor(n/60)} min ${String(n%60).padStart(2,"0")} s`;
function sdkHTML(){
  const l=sdkLvl(), G=sdkOfDay(l), st=sdkState(l), sel=S.pz.sds, bad=sdkConflicts(st.v), selD=sel!=null?st.v[sel]:"0";
  const cnt=d=>[...st.v].filter(x=>x===d).length;
  const cells=[...st.v].map((d,i)=>{ const giv=G.p[i]!=="0", r=Math.floor(i/9), c=i%9;
    const peer=sel!=null&&(Math.floor(sel/9)===r||sel%9===c||(Math.floor(sel/27)===Math.floor(i/27)&&Math.floor((sel%9)/3)===Math.floor(c/3)));
    const cls=["sdc",giv?"giv":"",i===sel?"sel":peer?"peer":"",d!=="0"&&d===selD&&i!==sel?"same":"",bad.has(i)&&!giv?"bad":"",st.chk&&!giv&&d!=="0"&&d!==G.s[i]?"wrong":"",c%3===2&&c<8?"br":"",r%3===2&&r<8?"bb":""].filter(Boolean).join(" ");
    return `<button type="button" class="${cls}" data-sdc="${i}" ${giv||st.done?"aria-disabled=\"true\"":""} aria-label="Ligne ${r+1}, colonne ${c+1}${d!=="0"?" : "+d:" : vide"}">${d!=="0"?d:""}</button>`; }).join("");
  return `<section class="card pzcard sdkcard"><div class="sdktop"><div class="seg" role="group" aria-label="Niveau"><button type="button" data-sdl="easy" aria-pressed="${l==="easy"}">Simple</button><button type="button" data-sdl="med" aria-pressed="${l==="med"}">Moyen</button></div>
      <span class="hint">${st.done?`✅ Résolu en ${mmss(st.secs)}`:`${[...st.v].filter(x=>x==="0").length} cases à remplir`}</span></div>
    <div class="sdgrid" role="grid" aria-label="Grille de sudoku">${cells}</div>
    ${st.done?`<div class="mend"><b>🎉 Bravo, grille ${l==="easy"?"simple":"moyenne"} terminée !</b><p class="hint">${l==="easy"?"Essayez le niveau moyen, ou revenez demain.":"Revenez demain pour de nouvelles grilles."}</p></div>`
      :`<div class="sdpad">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" class="mk sdk" data-sdn="${n}" ${cnt(String(n))>=9?"disabled":""}>${n}</button>`).join("")}<button type="button" class="mk sdk wide" data-sdn="0" aria-label="Effacer">⌫</button></div>
       <div class="btnrow sdkbtns"><button type="button" class="btn ghost" id="sdk-chk">${st.chk?"Masquer les erreurs":"🔍 Vérifier"}</button><button type="button" class="linkbtn" id="sdk-reset">Recommencer</button></div>
       <p class="hint mhelp">Remplissez chaque ligne, chaque colonne et chaque carré de 3×3 avec les chiffres de 1 à 9. Touchez une case, puis un chiffre (ou le clavier). Un même chiffre en double s'affiche en rouge.</p>`}
  </section>`;
}
function bindSdk(){
  const P=S.pz, l=sdkLvl(), G=sdkOfDay(l);
  $$("[data-sdl]").forEach(b=>b.onclick=()=>{ P.sdl=b.dataset.sdl; P.sds=null; render(); });
  $$("[data-sdc]").forEach(b=>b.onclick=()=>{ const i=+b.dataset.sdc; P.sds=G.p[i]==="0"?i:(P.sds===i?null:i); render(); });
  const put=d=>{ const st=sdkState(l), i=P.sds; if(st.done||i==null||G.p[i]!=="0") return;
    st.v=st.v.slice(0,i)+d+st.v.slice(i+1);
    if(st.v===G.s){ st.done=true; st.secs=Math.round((Date.now()-st.t0)/1000); sdkSave(l,st); P.sds=null; render(); joyCelebrate(`🔢 Sudoku ${l==="easy"?"simple":"moyen"} résolu en ${mmss(st.secs)} !`); return; }
    sdkSave(l,st); render(); };
  $$("[data-sdn]").forEach(b=>b.onclick=()=>put(b.dataset.sdn));
  const ck=$("#sdk-chk"); if(ck) ck.onclick=()=>{ const st=sdkState(l); st.chk=!st.chk; sdkSave(l,st);
    if(st.chk){ const n=[...st.v].filter((d,i)=>G.p[i]==="0"&&d!=="0"&&d!==G.s[i]).length; toast(n?`${n} case${n>1?"s":""} à revoir (en rouge).`:"Aucune erreur pour l'instant 👍"); } render(); };
  const rs=$("#sdk-reset"); if(rs) rs.onclick=()=>{ if(!confirmInline(rs,"Tout effacer ?")) return; try{ localStorage.removeItem(sdkKey(l)); }catch(e){} P.sds=null; render(); };
  document.onkeydown=e=>{ if(S.cscreen!=="pause"||S.pz?.tab!=="sdk"||e.metaKey||e.ctrlKey||e.altKey) return; const el=document.activeElement; if(el&&/INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
    if(/^[1-9]$/.test(e.key)){ e.preventDefault(); put(e.key); }
    else if(e.key==="Backspace"||e.key==="Delete"||e.key==="0"){ e.preventDefault(); put("0"); }
    else if(/^Arrow/.test(e.key)&&P.sds!=null){ e.preventDefault(); const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9}[e.key]; let i=P.sds;
      for(let k=0;k<9;k++){ i=(i+d+81)%81; if(G.p[i]==="0") break; } P.sds=i; render(); } };
}

// devinettes (classiques populaires)
const DEVINETTES=[["Qu'est-ce qui a des dents mais ne mord jamais ?","Un peigne."],["Plus on en prend, plus on en laisse derrière soi. Qu'est-ce que c'est ?","Des pas."],["Qu'est-ce qui monte et ne redescend jamais ?","L'âge."],["Je suis plein de trous mais je retiens l'eau. Qui suis-je ?","Une éponge."],["Qu'est-ce qui a des aiguilles mais ne coud jamais ?","Une horloge (ou un sapin !)."],["Qu'est-ce qui court sans jamais marcher ?","L'eau d'une rivière."],["Je commence la nuit et je termine le matin. Qui suis-je ?","La lettre N."],["Qu'est-ce qui est à toi, mais que les autres utilisent plus que toi ?","Ton prénom."],["Qu'est-ce qui se mouille en séchant ?","Une serviette."],["Plus je suis chaud, plus je suis frais. Qui suis-je ?","Le pain."],["Qu'est-ce qui a un cou mais pas de tête ?","Une bouteille."],["Qu'est-ce qui peut remplir une pièce sans prendre de place ?","La lumière."],["Je ne peux pas parler, mais je réponds quand on me parle. Qui suis-je ?","L'écho."],["Qu'est-ce qui a quatre pieds le matin, deux à midi et trois le soir ?","L'homme (énigme du Sphinx) : bébé, adulte, puis avec une canne."],["Qu'est-ce qui est noir quand on l'achète, rouge quand on l'utilise et gris quand on le jette ?","Le charbon."],["Qu'est-ce qui a une tête et une queue mais pas de corps ?","Une pièce de monnaie."],["On me trouve une fois dans une minute, deux fois dans un moment, jamais dans cent ans. Qui suis-je ?","La lettre M."],["Qu'est-ce qui voyage dans le monde entier en restant dans un coin ?","Un timbre."],["Plus il y en a, moins on voit. Qu'est-ce que c'est ?","Le brouillard (ou l'obscurité)."],["Qu'est-ce qui a un lit mais ne dort jamais ?","Une rivière."],["Qu'est-ce qui se casse dès qu'on prononce son nom ?","Le silence."],["J'ai des villes mais pas de maisons, des forêts mais pas d'arbres, de l'eau mais pas de poissons. Qui suis-je ?","Une carte."],["Qu'est-ce qui a des yeux mais ne voit pas ?","Une pomme de terre (ou une aiguille !)."],["Qu'est-ce qui monte quand la pluie descend ?","Un parapluie (qu'on ouvre)."],["Je suis toujours devant toi mais tu ne peux jamais me voir. Qui suis-je ?","Le futur."],["Qu'est-ce qui a une bouche mais ne mange jamais ?","Une rivière (son embouchure) — ou un volcan !"],["Qu'est-ce qui fait le tour de la maison sans bouger ?","Le mur (ou la clôture)."],["Qu'est-ce qui est plus léger qu'une plume, mais que même l'homme le plus fort ne peut retenir plus de quelques minutes ?","Son souffle."],["Qu'est-ce qui s'allonge quand on lui coupe les deux bouts ?","Un fossé (ou une tranchée)."],["Le père de Toto a trois fils : Riri, Fifi et… ?","Toto !"],["Qu'est-ce qui est jaune et qui attend ?","Jonathan."],["Qu'est-ce qui a des feuilles mais n'est pas un arbre ?","Un livre."],["Quel est le comble pour un médecin ?","D'avoir un patient… impatient !"],["Pourquoi les plongeurs plongent-ils toujours en arrière ?","Parce que sinon, ils tombent dans le bateau."],["Qu'est-ce qui est vert, qui monte et qui descend ?","Un petit pois dans un ascenseur."],["Je suis grand quand je suis jeune et petit quand je suis vieux. Qui suis-je ?","Une bougie."],["Qu'est-ce qui peut voyager autour du monde en restant immobile ?","Un timbre sur une lettre (ou la Terre elle-même !)."]];
const devOfDay = () => DEVINETTES[(dayNum()*13)%DEVINETTES.length];

async function loadPauseRes(){ const {data,error}=await sb.from("pause_results").select("*").eq("day",todayISO()); if(!error) S.pauseRes=data||[]; S.pauseLoaded=true; }
function pauseHTML(){
  const P=S.pz||(S.pz={tab:"mot",devOpen:false,breath:false}), a=motOfDay(), st=motState();
  const tabs=`<div class="seg pztabs" role="group" aria-label="Pause"><button type="button" data-pztab="mot" aria-pressed="${P.tab==="mot"}">🧩 Mot du jour</button><button type="button" data-pztab="sdk" aria-pressed="${P.tab==="sdk"}">🔢 Sudoku</button><button type="button" data-pztab="dev" aria-pressed="${P.tab==="dev"}">🤔 Devinette</button><button type="button" data-pztab="cit" aria-pressed="${P.tab==="cit"}">💬 Citation</button><button type="button" data-pztab="mur" aria-pressed="${P.tab==="mur"}">📌 Anecdotes</button><button type="button" data-pztab="resp" aria-pressed="${P.tab==="resp"}">🌬️ Respirer</button></div>`;
  const head=`<div class="chead pzhead"><div><h1>☕ Pause café</h1><p>Deux minutes pour souffler entre deux patients. Le même mot, le même sudoku et la même devinette pour toute l'équipe, chaque jour.</p></div></div>`;
  let body="";
  if(P.tab==="mot"){
    const rows=[...st.g,...(st.done?[]:[st.cur])]; while(rows.length<6) rows.push("");
    const keyState={}; for(const w of st.g){ motEval(w,a).forEach((c,i)=>{ const k=w[i], o=keyState[k]; if(c==="g"||(c==="y"&&o!=="g")||(!o)) keyState[k]=c==="x"&&o?o:c; }); }
    const grid=rows.slice(0,6).map((w,ri)=>{ const ev=ri<st.g.length?motEval(st.g[ri],a):null; return `<div class="mrow" style="--mn:${a.length}">${[...Array(a.length).keys()].map(i=>`<span class="mt${ev?" "+ev[i]:w[i]?" f":""}">${w[i]||""}</span>`).join("")}</div>`; }).join("");
    const team=(S.pauseRes||[]).filter(r=>r.game==="mot");
    body=`<section class="card pzcard"><div class="mgrid" aria-label="Grille du mot du jour">${grid}</div>
      ${st.done?`<div class="mend">${st.won?`<b>🎉 Trouvé en ${st.g.length}/6 !</b>`:`<b>Le mot était <span class="mword">${a}</span></b>`}<p class="hint">Revenez demain pour un nouveau mot.</p><button type="button" class="btn ghost" id="mot-share">📋 Copier mon résultat</button></div>`
        :`<div class="mkb">${AZERTY.map(r=>`<div>${[...r].map(k=>`<button type="button" class="mk${k==="↵"||k==="⌫"?" wide":""} ${keyState[k]||""}" data-mk="${k}" aria-label="${k==="↵"?"Valider":k==="⌫"?"Effacer":k}">${k==="↵"?"Valider":k}</button>`).join("")}</div>`).join("")}</div>
         <p class="hint mhelp">Aujourd'hui : un mot de <b>${a.length} lettres</b>${a.length===8?" (le défi du vendredi 💪)":""}, à trouver en 6 essais. 🟩 bonne lettre bien placée · 🟨 lettre présente ailleurs · ⬜ absente. Sans accents.</p>`}
      </section>
      <section class="card pzcard"><h3>Aujourd'hui dans l'équipe</h3>${team.length?team.map(r=>`<p class="pzres">${esc(flairEmoji(r.user_id))} <b>${esc(whoS(r.user_id))}</b> : ${r.solved?`trouvé en ${r.tries}/6`:"pas trouvé"}</p>`).join(""):`<p class="hint">Personne n'a encore fini le mot du jour. À vous de jouer !</p>`}</section>`;
  } else if(P.tab==="sdk"){
    body=sdkHTML();
  } else if(P.tab==="mur"){
    body=wallHTML();
  } else if(P.tab==="cit"){
    const n=QUOTES.length, k=(((dayNum()*37)+(P.citOff||0))%n+n)%n, [q,au]=QUOTES[k];
    body=`<section class="card pzcard citcard"><div class="citmark" aria-hidden="true">“</div><blockquote class="cittx">${esc(q)}</blockquote><p class="citau">— ${esc(au)}</p>
      <div class="btnrow tipnav"><button type="button" class="btn ghost" id="cit-prev">‹ Précédente</button>${P.citOff?`<button type="button" class="btn ghost" id="cit-today">Citation du jour</button>`:""}<button type="button" class="btn ghost" id="cit-next">Suivante ›</button></div>
      <div class="btnrow tipnav"><button type="button" class="linkbtn" id="cit-copy">📋 Copier la citation</button></div>
      <p class="hint">${P.citOff?`Citation ${k+1} sur ${n}.`:"Une nouvelle citation chaque jour, la même pour toute l'équipe."}</p></section>`;
  } else if(P.tab==="dev"){
    const [q,r]=devOfDay();
    body=`<section class="card pzcard devcard"><p class="devq">${esc(q)}</p>${P.devOpen?`<p class="deva">💡 ${esc(r)}</p>`:`<button type="button" class="btn" id="dev-show">Voir la réponse</button>`}<p class="hint">Une nouvelle devinette chaque jour. Posez-la à vos collègues avant de regarder 😉</p></section>`;
  } else {
    body=`<section class="card pzcard breath"><div class="bcircle${P.breath?" on":""}" aria-hidden="true"><span id="br-t">${P.breath?"Inspirez…":"Prêt ?"}</span></div>
      <p class="hint">Cohérence cardiaque : inspirez 5 secondes, expirez 5 secondes, pendant une minute. Suivez le cercle.</p>
      <button type="button" class="btn" id="br-go">${P.breath?"Arrêter":"▶ Commencer (1 minute)"}</button></section>`;
  }
  return head+tabs+body;
}
function bindPause(){
  if(!S.pauseLoaded&&!S.pauseLoading){ S.pauseLoading=true; loadPauseRes().catch(()=>{ S.pauseLoaded=true; }).finally(()=>{ S.pauseLoading=false; if(S.cscreen==="pause") render(); }); }
  const P=S.pz; $$("[data-pztab]").forEach(b=>b.onclick=()=>{ P.tab=b.dataset.pztab; stopBreath(); render(); });
  if(P.tab==="mur") bindWall();
  const pzt=$(".pztabs"), pza=pzt&&pzt.querySelector("[aria-pressed=true]"); if(pzt&&pza&&pzt.scrollWidth>pzt.clientWidth) pzt.scrollLeft=pza.offsetLeft-(pzt.clientWidth-pza.offsetWidth)/2;
  if(P.tab==="mot"){
    const a=motOfDay();
    const press=async k=>{ const st=motState(); if(st.done) return;
      if(k==="⌫"||k==="BACKSPACE"){ st.cur=st.cur.slice(0,-1); }
      else if(k==="↵"||k==="ENTER"){ if(st.cur.length<a.length){ toast(`Il faut ${a.length} lettres.`); return; }
        st.g.push(st.cur); st.cur=""; const won=st.g[st.g.length-1]===a;
        if(won||st.g.length>=6){ st.done=true; st.won=won; motSave(st); render();
          if(won) joyCelebrate(`🧩 Mot du jour trouvé en ${st.g.length}/6 !`);
          const {error}=await sb.from("pause_results").insert({user_id:S.me.id,day:todayISO(),game:"mot",tries:st.g.length,solved:won,grid:motGrid(st,a).replace(/\n/g," ")});
          if(!error) await loadPauseRes(); if(S.cscreen==="pause") render(); return; } }
      else if(/^[A-Z]$/.test(k)&&st.cur.length<a.length){ st.cur+=k; }
      motSave(st); render(); };
    $$("[data-mk]").forEach(b=>b.onclick=()=>press(b.dataset.mk));
    document.onkeydown=e=>{ if(S.cscreen!=="pause"||S.pz?.tab!=="mot"||e.metaKey||e.ctrlKey||e.altKey) return; const el=document.activeElement; if(el&&/INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
      const k=e.key.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g,""); if(/^[A-Z]$/.test(k)||k==="ENTER"||k==="BACKSPACE"){ e.preventDefault(); press(k); } };
    const sh=$("#mot-share"); if(sh) sh.onclick=()=>{ const st=motState(); copyText(`Mot du jour CMPL ${new Date().toLocaleDateString("fr-BE")} (${a.length} lettres) — ${st.won?st.g.length:"X"}/6\n${motGrid(st,a)}`); };
  } else if(P.tab==="sdk") bindSdk();
  else document.onkeydown=null;
  const cn=$("#cit-next"), cp=$("#cit-prev"), ct=$("#cit-today"), cc=$("#cit-copy");
  if(cn) cn.onclick=()=>{ P.citOff=(P.citOff||0)+1; render(); };
  if(cp) cp.onclick=()=>{ P.citOff=(P.citOff||0)-1; render(); };
  if(ct) ct.onclick=()=>{ P.citOff=0; render(); };
  if(cc) cc.onclick=()=>{ const n=QUOTES.length, k=(((dayNum()*37)+(P.citOff||0))%n+n)%n; copyText(`« ${QUOTES[k][0]} » — ${QUOTES[k][1]}`); };
  const dv=$("#dev-show"); if(dv) dv.onclick=()=>{ P.devOpen=true; render(); };
  const br=$("#br-go"); if(br) br.onclick=()=>{ if(P.breath){ stopBreath(); render(); return; } P.breath=true; render(); runBreath(); };
}
function runBreath(){ let n=0; stopBreath.t=setInterval(()=>{ n++; const t=$("#br-t"); if(!t||S.cscreen!=="pause"){ stopBreath(); return; }
  if(n>=12){ stopBreath(); S.pz.breath=false; render(); toast("Bravo, une minute pour vous 🌿"); return; } t.textContent=n%2?"Expirez…":"Inspirez…"; },5000); }
function stopBreath(){ clearInterval(stopBreath.t); if(S.pz) S.pz.breath=false; }

/* =====================================================================
   SONDAGES D'ÉQUIPE
   ===================================================================== */
const pollOpen = p => !p.closed_at&&(!p.closes_at||new Date(p.closes_at)>new Date());
const POLL_END=[["","Pas de date limite"],["tonight","Ce soir"],["1","Demain soir"],["3","Dans 3 jours"],["7","Dans 1 semaine"]];
function pollEnd(k){ if(!k) return null; const d=new Date(); if(k!=="tonight") d.setDate(d.getDate()+(+k)); d.setHours(20,0,0,0); return d.toISOString(); }
async function loadPolls(){
  const [p,v,c]=await Promise.all([sb.from("polls").select("*").order("created_at",{ascending:false}).limit(40), sb.from("poll_votes").select("*").eq("user_id",S.me.id), sb.rpc("poll_counts")]);
  if(p.error){ S.pollOk=false; return; } S.pollOk=true; S.polls=p.data||[]; S.pvotes=Object.fromEntries((v.data||[]).map(x=>[x.poll_id,x.choices])); S.pcounts=Object.fromEntries((c.data||[]).map(x=>[x.poll_id,x.voters]));
}
async function loadPollResults(ids){ await Promise.all(ids.map(id=>sb.rpc("poll_results",{p_poll:id}).then(r=>{ if(!r.error) S.presults[id]=r.data||[]; }))); }
function pollsHTML(){
  const head=`<div class="chead"><div><h1>📊 Sondages</h1><p>Une petite question à l'équipe : où manger vendredi, quelle date pour la réunion, quel cadeau pour un départ… Chacun vote en un geste.</p></div></div>`;
  if(!S.orgLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(S.pollOk===false) return head+`<div class="err">Les sondages seront disponibles après la mise à jour de la base de données (migration 072).</div>`;
  const F=S.plForm, open=S.polls.filter(pollOpen), past=S.polls.filter(p=>!pollOpen(p)).slice(0,10);
  const form=F?`<section class="card plform"><h3>Nouveau sondage</h3>
    <label class="fld">Question<input type="text" id="pl-q" maxlength="200" value="${esc(F.q)}" placeholder="Ex. Où mange-t-on vendredi ?"></label>
    <p class="fldl">Réponses possibles</p>${F.opts.map((o,i)=>`<div class="ploe"><input type="text" data-plo="${i}" maxlength="120" value="${esc(o)}" placeholder="Réponse ${i+1}">${F.opts.length>2?`<button type="button" class="linkbtn tdel" data-plox="${i}">Retirer</button>`:""}</div>`).join("")}
    ${F.opts.length<8?`<button type="button" class="btn ghost" id="pl-oadd">＋ Ajouter une réponse</button>`:""}
    <div class="row2"><label class="fld">Fin du vote<select id="pl-end">${POLL_END.map(([k,l])=>`<option value="${k}" ${F.end===k?"selected":""}>${l}</option>`).join("")}</select></label><div>
      <label class="chk2"><input type="checkbox" id="pl-multi" ${F.multi?"checked":""}> Plusieurs choix possibles</label>
      <label class="chk2"><input type="checkbox" id="pl-anon" ${F.anon?"checked":""}> Vote anonyme</label></div></div>
    <p class="hint">L'équipe reçoit une notification (sans la question).</p>
    <div class="btnrow"><button type="button" class="btn" id="pl-go">📊 Lancer le sondage</button><button type="button" class="btn ghost" id="pl-x">Annuler</button></div></section>`:"";
  const card=p=>{ const mine=S.pvotes[p.id], opn=pollOpen(p), res=S.presults[p.id], showRes=!!res&&(!!mine||!opn||p.created_by===S.me.id), n=S.pcounts[p.id]||0, E=S.plEdit===p.id;
    const counts=p.options.map((_,i)=>(res||[]).filter(v=>(v.choices||[]).includes(i)).length), max=Math.max(1,...counts);
    return `<article class="card plcard${opn?"":" past"}"><header><div><h3>${esc(p.question)}</h3><small>${esc(flairEmoji(p.created_by))} ${esc(whoS(p.created_by))} · ${fmt(p.created_at)}${p.anonymous?" · anonyme":""}${p.multi?" · plusieurs choix":""} · ${n} vote${n>1?"s":""}${opn?(p.closes_at?` · jusqu'au ${fmt(p.closes_at)}`:""):" · terminé"}</small></div>
      ${(p.created_by===S.me.id||isAdmin())?`<span>${opn?`<button type="button" class="linkbtn" data-plclose="${p.id}">Clôturer</button> `:""}<button type="button" class="linkbtn tdel" data-pldel="${p.id}">Supprimer</button></span>`:""}</header>
      ${opn&&(!mine||E)?`<div class="plopts">${p.options.map((o,i)=>`<button type="button" class="plopt" data-plv="${p.id}:${i}" aria-pressed="${!!(S.plSel?.[p.id]||mine||[]).includes(i)}">${p.multi?"☐":"○"} ${esc(o)}</button>`).join("")}</div>
        ${p.multi?`<button type="button" class="btn" data-plsend="${p.id}">Voter</button>`:""}`
       :showRes?`<div class="plres">${p.options.map((o,i)=>`<div class="plbar${(mine||[]).includes(i)?" plme":""}"><span class="plfill" style="width:${Math.round(counts[i]/max*100)}%"></span><span class="pll">${esc(o)}</span><b>${counts[i]}</b>${!p.anonymous&&counts[i]?`<small>${(res||[]).filter(v=>(v.choices||[]).includes(i)).map(v=>esc(flairEmoji(v.user_id)+" "+staffFirst(v.user_id))).join(", ")}</small>`:""}</div>`).join("")}</div>
         ${opn&&mine?`<button type="button" class="linkbtn" data-pledit="${p.id}">Changer mon vote</button>`:""}`:`<p class="hint">Chargement des résultats…</p>`}
    </article>`; };
  return head+`${F?form:`<div class="btnrow" style="margin:0 0 12px"><button type="button" class="btn" id="pl-new">＋ Nouveau sondage</button></div>`}
    ${open.length?open.map(card).join(""):`<div class="empty">Aucun sondage en cours. Lancez le premier !</div>`}
    ${past.length?`<h3 class="secth">Sondages terminés</h3>${past.map(card).join("")}`:""}`;
}
function bindPolls(){
  if(!S.orgLoaded&&!S.orgLoading){ S.orgLoading=true; loadOrg().catch(e=>{ console.error(e); S.orgOk=false; S.orgLoaded=true; }).finally(()=>{ S.orgLoading=false; softRender("polls"); }); return; }
  const need=S.polls.filter(p=>!S.presults[p.id]&&(S.pvotes[p.id]||!pollOpen(p)||p.created_by===S.me.id)).map(p=>p.id);
  if(need.length&&!S.plLoading){ S.plLoading=true; loadPollResults(need).finally(()=>{ S.plLoading=false; softRender("polls"); }); }
  const reload=async()=>{ await loadPolls(); S.presults={}; render(); };
  const nw=$("#pl-new"); if(nw) nw.onclick=()=>{ S.plForm={q:"",opts:["",""],end:"",multi:false,anon:false}; render(); $("#pl-q")?.focus(); };
  const vote=async(id,choices)=>{ const {error}=await sb.rpc("poll_vote",{p_poll:id,p_choices:choices}); if(error){ toast(frError(error)); return; } S.plEdit=null; S.plSel={}; toast("Vote enregistré 👍"); await reload(); };
  $$("[data-plv]").forEach(b=>b.onclick=()=>{ const [id,i]=b.dataset.plv.split(":").map(Number), p=S.polls.find(x=>x.id===id);
    if(!p.multi) return vote(id,[i]); S.plSel=S.plSel||{}; const cur=S.plSel[id]||[...(S.pvotes[id]||[])]; S.plSel[id]=cur.includes(i)?cur.filter(x=>x!==i):[...cur,i]; render(); });
  $$("[data-plsend]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.plsend, c=(S.plSel||{})[id]||S.pvotes[id]||[]; if(!c.length) return toast("Choisissez au moins une réponse."); vote(id,c); });
  $$("[data-pledit]").forEach(b=>b.onclick=()=>{ S.plEdit=+b.dataset.pledit; render(); });
  $$("[data-plclose]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Clôturer ?")) return; if(await run(()=>sb.from("polls").update({closed_at:new Date().toISOString()}).eq("id",+b.dataset.plclose),"Sondage clôturé")) await reload(); });
  $$("[data-pldel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return; if(await run(()=>sb.from("polls").delete().eq("id",+b.dataset.pldel),"Sondage supprimé")) await reload(); });
  const F=S.plForm; if(!F) return;
  const keep=()=>{ F.q=$("#pl-q").value; $$("[data-plo]").forEach(i=>F.opts[+i.dataset.plo]=i.value); F.end=$("#pl-end").value; F.multi=$("#pl-multi").checked; F.anon=$("#pl-anon").checked; };
  $$(".plform input,.plform select").forEach(el=>{ el.oninput=el.onchange=keep; });
  const oa=$("#pl-oadd"); if(oa) oa.onclick=()=>{ keep(); F.opts.push(""); render(); $$("[data-plo]").slice(-1)[0]?.focus(); };
  $$("[data-plox]").forEach(b=>b.onclick=()=>{ keep(); F.opts.splice(+b.dataset.plox,1); render(); });
  $("#pl-x").onclick=()=>{ S.plForm=null; render(); };
  $("#pl-go").onclick=async e=>{ keep(); const opts=F.opts.map(o=>o.trim()).filter(Boolean);
    if(!F.q.trim()) return toast("Écrivez la question."); if(opts.length<2) return toast("Il faut au moins deux réponses."); e.target.disabled=true;
    if(await run(()=>sb.from("polls").insert({question:F.q.trim(),options:opts,multi:F.multi,anonymous:F.anon,closes_at:pollEnd(F.end),created_by:S.me.id}),"Sondage lancé 📊")){ S.plForm=null; await reload(); } else e.target.disabled=false; };
}

function bindDash(){
  bindKudos();
  if($("#pendov-body")) loadPendingOverview();
  const go=k=>{ if(k==="exams"){ S.cscreen="tasks"; S.tview="todo"; S.tkind="exam"; } else if(k==="inbox"){ S.cscreen="inbox"; S.archive=false; S.itype="all"; S.iq=""; if(S.me.provider_id) S.scope="mine"; } else S.cscreen=k; render(); scrollTo(0,0); };
  $$("[data-dgo]").forEach(b=>b.onclick=()=>go(b.dataset.dgo));
  $$("[data-dreq]").forEach(b=>b.onclick=()=>{ const r=S.reqs.find(x=>x.id===+b.dataset.dreq); if(!r) return;
    S.cscreen="inbox"; S.archive=false; S.itype="all"; S.iq=""; S.short=false; S.sel=r.id;
    S.scope=r.queue==="prestataires"?(r.provider_id===S.me.provider_id?"mine":"prestataires"):r.queue; render(); scrollTo(0,0); });
  $$("[data-dtask]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.dtask; S.topen=S.topen||new Set(); S.topen.add(id); S.cscreen="tasks"; S.tview="todo"; S.tkind="all"; render();
    setTimeout(()=>document.querySelector(`[data-topen="${id}"]`)?.scrollIntoView({block:"center"}),50); });
  $$("[data-dthread]").forEach(b=>b.onclick=()=>{ S.tthread=+b.dataset.dthread; S.cscreen="messages"; render(); scrollTo(0,0); });
  $$("[data-dnew]").forEach(b=>b.onclick=()=>{ S.cscreen="tasks"; S.tformOpen=true; S.tdraft=S.tdraft||{title:"",notes:"",due:"",to:"me",patient:null,q:"",remind:null}; S.tdraft.mode=b.dataset.dnew;
    if(S.tdraft.mode==="exam"&&!S.tdraft.due) S.tdraft.due=addDays(todayISO(),7); render(); scrollTo(0,0); });
}

/* =====================================================================
   PAGE PATIENT (équipe) — adresse, infos pratiques, contacts utiles (068)
   Visible uniquement par l'équipe. Pas d'informations médicales (dossier dans CareConnect).
   ===================================================================== */
S.pfInfo={};
const PF_COL={p:"patient_id",c:"child_id",r:"record_id"};
const PF_ROLES=["Infirmière à domicile","Maison de repos","Famille","Aidant / personne de confiance","Kiné","Pharmacie","Médecin spécialiste","Assistante sociale","Autre"];
function pfPerson(k,id){
  if(k==="p") return S.profiles[id]||null;
  if(k==="c") return S.children?.[id]||null;
  return (S.records||[]).find(x=>x.id===id)||null; }
const pfName = (k,id) => { const p=pfPerson(k,id); return p?`${p.first_name||""} ${p.last_name||""}`.trim():"Patient"; };
const pfAge = d => { if(!d) return ""; const b=new Date(d+"T12:00"), n=new Date(); let a=n.getFullYear()-b.getFullYear(); if(n<new Date(n.getFullYear(),b.getMonth(),b.getDate())) a--; return a; };
async function loadPfInfo(k,id){
  const key=k+":"+id, {data,error}=await sb.from("patient_info").select("*").eq(PF_COL[k],id).maybeSingle();
  if(error){ S.pfOk=false; return null; } S.pfOk=true; S.pfInfo[key]=data||{}; return S.pfInfo[key]; }
// ouvre la page (p : patient avec compte, c : enfant, r : fiche sans compte) ; person = objet déjà connu (recherche)
async function openPatientFile(k,id,person){
  if(person){ if(k==="p") S.profiles[id]={...(S.profiles[id]||{}),...person}; else if(k==="c") S.children[id]={...(S.children[id]||{}),...person}; }
  if(S.cscreen!=="pfile") S.pfBack=S.cscreen;
  S.pf={k,id}; S.pfEdit=null; S.pfFu=null; S.cscreen="pfile"; render(); scrollTo(0,0);
  const need=[];
  if(k==="p"&&!(S.profiles[id]&&"extra_contacts" in S.profiles[id])) need.push(sb.from("profiles").select("id,first_name,last_name,birth_date,phone,extra_contacts,contact_note").eq("id",id).maybeSingle().then(r=>{ if(r.data) S.profiles[id]=r.data; }));
  if(k==="c"&&!S.children[id]) need.push(sb.from("children").select("id,first_name,last_name,birth_date,status,created_by").eq("id",id).maybeSingle().then(r=>{ if(r.data) S.children[id]=r.data; }));
  need.push(loadPfInfo(k,id));
  await Promise.all(need);
  if(k==="c"){ const par=S.children[id]?.created_by; if(par&&!S.profiles[par]){ const r=await sb.from("profiles").select("id,first_name,last_name,birth_date,phone,extra_contacts,contact_note").eq("id",par).maybeSingle(); if(r.data) S.profiles[par]=r.data; } }
  if(S.cscreen==="pfile"&&S.pf&&S.pf.id===id&&!S.pfEdit) render();
}
document.addEventListener("click",e=>{ const b=e.target.closest("[data-pfopen]"); if(!b||!S.me||S.me.role==="patient") return;
  e.preventDefault(); e.stopPropagation(); const [k,id]=b.dataset.pfopen.split(":"); closeDD&&closeDD(); $(".srch")?.remove(); openPatientFile(k,id); },true);
const pfBtn = (k,id,label="Fiche") => id?`<button type="button" class="linkbtn pfbtn" data-pfopen="${k}:${id}" title="Ouvrir la page du patient">👤 ${label}</button>`:"";
const telHref = t => "tel:"+String(t||"").replace(/[^\d+]/g,"");
function pfAddr(i){ return [i.street,[i.postal_code,i.city].filter(Boolean).join(" ")].filter(Boolean).join(", "); }
// aperçu discret dans une demande ou une tâche : adresse + infos pratiques
function pfPeekHTML(k,id){ return id?`<div class="pfpeek" data-pfpeek="${k}:${id}"></div>`:""; }
async function fillPfPeeks(){
  for(const el of $$("[data-pfpeek]")){ if(el.dataset.done) continue; el.dataset.done="1"; const [k,id]=el.dataset.pfpeek.split(":");
    const i=S.pfInfo[k+":"+id]||await loadPfInfo(k,id); if(!i||!document.body.contains(el)) continue;
    const a=pfAddr(i), n=(i.contacts||[]).length;
    if(a||i.note||n) el.innerHTML=`<span>📍 ${a?esc(a):"<i>adresse non notée</i>"}</span>${i.note?`<span class="pfnote">ℹ︎ ${esc(i.note.length>160?i.note.slice(0,160)+"…":i.note)}</span>`:""}${n?`<span>📞 ${n} contact${n>1?"s":""} utile${n>1?"s":""}</span>`:""}`; } }

function pfileHTML(){
  const {k,id}=S.pf||{}, p=pfPerson(k,id);
  if(k==="c"&&!S.guardians[id]) loadGuardians([id]).then(ch=>{ if(ch&&S.pf&&S.pf.id===id) render(); });
  if(!p) return `<div class="chead"><div><h1>Page patient</h1></div></div><div class="empty">Chargement…</div>`;
  const i=S.pfInfo[k+":"+id], E=S.pfEdit, nm=pfName(k,id), age=pfAge(p.birth_date);
  const parent=k==="c"?S.profiles[p.created_by]:null;
  const reqs=(S.reqs||[]).filter(r=>!r.purged_at&&r.status!=="traite"&&(k==="p"?r.patient_id===id&&!r.child_id:k==="c"?r.child_id===id:false));
  const tasks=(S.tasks||[]).filter(t=>!t.done_at&&t[PF_COL[k]]===id);
  const kind=k==="p"?`<span class="pftag ok">Compte dans l'app</span>`:k==="c"?`<span class="pftag">👪 Compte enfant, géré par ${esc((S.guardians[id]||[]).length?guardianNames(id):(parent?`${parent.first_name} ${parent.last_name}`:"ses parents"))}</span>`:`<span class="pftag none">Sans compte dans l'app</span>`;
  const contactRow=c=>`<div class="pfc"><span class="pfrole">${esc(c.role||"Contact")}</span><div><b>${esc(c.name||"")}</b>${c.note?`<small>${esc(c.note)}</small>`:""}</div>
    <div class="pfcl">${c.phone?`<a href="${telHref(c.phone)}">📞 ${esc(c.phone)}</a>`:""}${c.email?`<a href="mailto:${esc(c.email)}">✉️ ${esc(c.email)}</a>`:""}</div></div>`;
  const addr=i?pfAddr(i):"";
  const view=i===undefined?`<p class="hint">Chargement…</p>`:S.pfOk===false?`<div class="err">Cette partie sera disponible après la mise à jour de la base de données (migration 068).</div>`:`
    <section class="card pfcard"><header><h3>📍 Adresse et accès</h3><button type="button" class="linkbtn" id="pf-edit">✏️ ${addr||i.note||(i.contacts||[]).length?"Modifier":"Compléter"}</button></header>
      ${addr?`<p class="pfaddr">${esc(i.street||"")}${i.street?"<br>":""}${esc([i.postal_code,i.city].filter(Boolean).join(" "))}</p>
        <p class="pfmap"><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr+", Belgique")}" target="_blank" rel="noopener">🗺️ Voir sur la carte</a><button type="button" class="linkbtn" data-copy="${esc(addr)}">Copier l'adresse</button></p>`:`<p class="hint">Aucune adresse notée.</p>`}
      ${i.note?`<div class="pfinfo"><b>Infos pratiques</b><p>${esc(i.note)}</p></div>`:""}
    </section>
    <section class="card pfcard"><header><h3>📞 Contacts utiles</h3></header>
      ${(i.contacts||[]).length?(i.contacts||[]).map(contactRow).join(""):`<p class="hint">Infirmière, maison de repos, famille… <button type="button" class="linkbtn" id="pf-edit2">Ajouter un contact</button></p>`}
    </section>
    ${i.updated_at?`<p class="hint pfmeta">Modifié par ${esc(teamName(i.updated_by))} · ${fmt(i.updated_at)}</p>`:""}`;
  const edit=E?`<section class="card pfcard pfform"><h3>📍 Adresse et accès</h3>
      <label class="fld">Rue et numéro<input type="text" id="pf-street" maxlength="200" value="${esc(E.street)}" placeholder="Rue du Potaerdenberg 21, boîte 4"></label>
      <div class="row2"><label class="fld">Code postal<input type="text" id="pf-postal" maxlength="12" inputmode="numeric" value="${esc(E.postal_code)}"></label><label class="fld">Commune<input type="text" id="pf-city" maxlength="80" value="${esc(E.city)}"></label></div>
      <label class="fld">Infos pratiques<textarea id="pf-note" rows="4" maxlength="2000" placeholder="Ex. 2e étage sans ascenseur, sonnette « Dupont », code porte 1234, chien à la maison, préfère être appelé le matin…">${esc(E.note)}</textarea></label>
      <h3>📞 Contacts utiles</h3>
      <datalist id="pf-roles">${PF_ROLES.map(r=>`<option value="${esc(r)}">`).join("")}</datalist>
      ${E.contacts.map((c,n)=>`<div class="pfcedit" data-pfc="${n}">
        <div class="row2"><label class="fld">Rôle<input type="text" list="pf-roles" data-f="role" maxlength="40" value="${esc(c.role||"")}" placeholder="Infirmière à domicile"></label><label class="fld">Nom<input type="text" data-f="name" maxlength="100" value="${esc(c.name||"")}" placeholder="Julie, Soins à domicile Anderlecht"></label></div>
        <div class="row2"><label class="fld">Téléphone<input type="tel" data-f="phone" maxlength="40" value="${esc(c.phone||"")}"></label><label class="fld">E-mail<input type="email" data-f="email" maxlength="160" value="${esc(c.email||"")}"></label></div>
        <div class="pfcrow"><label class="fld">Remarque<input type="text" data-f="note" maxlength="200" value="${esc(c.note||"")}" placeholder="Passe le mardi et le vendredi"></label><button type="button" class="linkbtn tdel" data-pfcdel="${n}">Retirer</button></div></div>`).join("")}
      ${E.contacts.length<10?`<div class="pfcadd"><button type="button" class="btn ghost" id="pf-cadd">＋ Ajouter un contact</button>${S.dir&&S.dir.length?`<label class="fld pfdir">📇 Ou depuis l'annuaire<select id="pf-dir"><option value="">— Choisir —</option>${S.dir.slice().sort((a,b)=>a.name.localeCompare(b.name,"fr")).map(d=>`<option value="${d.id}">${esc(d.name)}${d.specialty?` · ${esc(d.specialty)}`:""}${d.org?` · ${esc(d.org)}`:""}</option>`).join("")}</select></label>`:""}</div>`:""}
      <p class="hint">Visible uniquement par l'équipe du centre. Pas d'informations médicales : le dossier médical reste dans CareConnect.</p>
      <div class="btnrow"><button type="button" class="btn" id="pf-save">Enregistrer</button><button type="button" class="btn ghost" id="pf-x">Annuler</button></div></section>`:"";
  const own=k==="p"?p:parent;
  return `<div class="pfhead"><button class="back" id="pf-back" aria-label="Retour">${IC.back}</button>
    ${k==="p"?avatarHTML(AV.get(id),nm,56):avatarHTML(null,nm,56)}
    <div class="pfwho"><h1>${esc(nm)}</h1><p>${p.birth_date?`Né(e) le ${fmtDate(p.birth_date)}${age!==""?` · ${age} an${age>1?"s":""}`:""}`:""}${p.phone?` · Tél. <a href="${telHref(p.phone)}">${esc(p.phone)}</a>`:""}${k==="r"&&p.email?` · ${esc(p.email)}`:""}</p>${kind}</div>
    <div class="pfacts">${k!=="r"?`<button type="button" class="btn" id="pf-write">${SI.pen}<span>Écrire</span></button>`:`<button type="button" class="btn ghost" id="pf-redit">Modifier l'identité</button>`}
      <button type="button" class="btn ghost" id="pf-task">＋ Tâche</button>${canExam()?`<button type="button" class="btn ghost" id="pf-exam">🧪 Examen</button>`:""}<button type="button" class="btn ghost" id="pf-talk">💬 En parler</button>${S.casesOk?`<button type="button" class="btn ghost" id="pf-case">🩺 Discussion de cas</button>`:""}</div></div>
  <div class="pfgrid"><div class="pfcol">${E?edit:view}</div>
   <div class="pfcol">
    ${own&&(own.phone||(own.extra_contacts||[]).length||own.contact_note)?`<section class="card pfcard"><header><h3>👤 Coordonnées données par ${k==="c"?"le parent":"le patient"}</h3></header>
      ${k==="c"?`<p><b>${esc(own.first_name+" "+own.last_name)}</b>${own.phone?` · <a href="${telHref(own.phone)}">${esc(own.phone)}</a>`:""}</p>`:""}${extraContactsHTML(own)}<p class="hint">Le patient les gère lui-même dans « Mon compte ».</p></section>`:""}
    ${pfFuHTML(k,id)}
    <section class="card pfcard"><header><h3>📥 En cours au centre</h3></header>
      ${reqs.map(r=>`<button type="button" class="drow" data-pfreq="${r.id}"><span class="dic">${IEMO[r.type]||"📋"}</span><span class="dtx"><b>${TYPES[r.type]?.label||"Demande"}</b><small>${fmt(r.created_at)}</small></span>${dueTagI(r)}</button>`).join("")}
      ${tasks.map(t=>`<button type="button" class="drow" data-dtask="${t.id}"><span class="dic">${isExam(t)?"🧪":"✅"}</span><span class="dtx"><b>${esc(isExam(t)?(t.exam_types||[]).join(", "):t.title)}</b><small>${isExam(t)?(t.exam_results_at?"résultats reçus, à communiquer":"en attente des résultats"):"pour "+esc(taskForLabel(t))}</small></span>${t.due_date?`<span class="ddue${t.due_date<todayISO()?" late":""}">${new Date(t.due_date+"T12:00").toLocaleDateString(LOC,{day:"numeric",month:"short"})}</span>`:""}</button>`).join("")}
      ${reqs.length||tasks.length?"":`<p class="dempty">Aucune demande ni tâche en cours.</p>`}</section>
   </div></div>`;
}
function bindPfile(){
  const {k,id}=S.pf, p=pfPerson(k,id); if(!p) return;
  $("#pf-back").onclick=()=>{ S.cscreen=S.pfBack&&S.pfBack!=="pfile"?S.pfBack:"dash"; S.pfEdit=null; render(); };
  const startEdit=()=>{ const i=S.pfInfo[k+":"+id]||{}; S.pfEdit={street:i.street||"",postal_code:i.postal_code||"",city:i.city||"",note:i.note||"",contacts:JSON.parse(JSON.stringify(i.contacts||[]))}; if(!S.pfEdit.contacts.length) S.pfEdit.contacts.push({}); render(); $("#pf-street")?.focus(); };
  ["#pf-edit","#pf-edit2"].forEach(s=>{ const b=$(s); if(b) b.onclick=startEdit; });
  const nm=pfName(k,id), who={p:{patient_id:id},c:{child_id:id},r:{record_id:id}}[k];
  const pt=k==="r"?{...p,record:true}:k==="c"?{...p,child:true}:{...p};
  const w=$("#pf-write"); if(w) w.onclick=()=>{ S.cscreen="compose"; S.compose=S.compose||{patient:null,subject:SUBJECTS[0],body:"",files:[],reply:true,q:""}; S.compose.patient=pt; render(); scrollTo(0,0); };
  const re=$("#pf-redit"); if(re) re.onclick=()=>{ S.recEdit=id; S.recDraft={first:p.first_name,last:p.last_name,birth:p.birth_date,phone:p.phone||"",email:p.email||""}; S.cscreen="patients"; render(); scrollTo(0,0); };
  const nt=(mode)=>{ S.tdraft={title:"",notes:"",due:mode==="exam"?addDays(todayISO(),7):"",to:"me",patient:pt,q:"",remind:null,mode}; S.tformOpen=true; S.tview="todo"; S.cscreen="tasks"; render(); scrollTo(0,0); (mode==="exam"?null:$("#tk-title"))?.focus(); };
  $("#pf-task").onclick=()=>nt("task"); const ex=$("#pf-exam"); if(ex) ex.onclick=()=>nt("exam");
  const pfc=$("#pf-case"); if(pfc) pfc.onclick=()=>caseNewDialog(k==="r"?{...p,id,record:true}:k==="c"?{...p,id,child:true}:{...p,id});
  $("#pf-talk").onclick=()=>pickColleagues("En parler avec…",[],async(ids,name)=>{ const {data,error}=await sb.rpc("team_start",{p_members:ids,p_title:name||null}); if(error){ toast(frError(error)); return false; }
    await loadTeam(); S.tthread=data; S.drafts["t"+data]=`À propos de ${nm}${p.birth_date?` (né(e) le ${fmtDate(p.birth_date)})`:""} : `; S.cscreen="messages"; render(); const c=$("#c-text"); if(c){ c.focus(); c.setSelectionRange(c.value.length,c.value.length); } });
  $$("[data-pfreq]").forEach(b=>b.onclick=()=>{ const r=S.reqs.find(x=>x.id===+b.dataset.pfreq); if(!r) return; S.cscreen="inbox"; S.archive=false; S.itype="all"; S.iq=""; S.sel=r.id; S.scope="all"; render(); scrollTo(0,0); });
  $$("[data-dtask]").forEach(b=>b.onclick=()=>{ const tid=+b.dataset.dtask; S.topen=S.topen||new Set(); S.topen.add(tid); S.cscreen="tasks"; S.tview="todo"; S.tkind="all"; render(); });
  $$("[data-copy]").forEach(b=>b.onclick=()=>copyText(b.dataset.copy));
  bindPfFu(k,id);
  const E=S.pfEdit; if(!E) return;
  const sync=()=>{ E.street=$("#pf-street").value; E.postal_code=$("#pf-postal").value; E.city=$("#pf-city").value; E.note=$("#pf-note").value;
    $$("[data-pfc]").forEach(row=>{ const c=E.contacts[+row.dataset.pfc]; row.querySelectorAll("[data-f]").forEach(x=>c[x.dataset.f]=x.value); }); };
  $$(".pfform input,.pfform textarea").forEach(x=>x.oninput=sync);
  if(E&&!S.dirLoaded&&!S.dirLoading){ S.dirLoading=true; loadDirectory().finally(()=>{ S.dirLoading=false; if(S.cscreen==="pfile"&&S.pfEdit===E&&S.dir.length&&!isTyping()) render(); }); }
  const pd=$("#pf-dir"); if(pd) pd.onchange=()=>{ const d=S.dir.find(x=>x.id===+pd.value); if(!d) return; sync();
    const c={role:(d.specialty||dirCat(d.category)[2]).slice(0,40),name:[d.name,d.org].filter(Boolean).join(", ").slice(0,100),phone:(dirCh(d).find(x=>x.k==="tel")||{}).v||"",email:(dirCh(d).find(x=>x.k==="mail")||{}).v||"",note:""};
    const last=E.contacts[E.contacts.length-1]; if(last&&!Object.values(last).some(v=>(v||"").trim())) E.contacts[E.contacts.length-1]=c; else E.contacts.push(c); render(); };
  const ca=$("#pf-cadd"); if(ca) ca.onclick=()=>{ sync(); E.contacts.push({}); render(); $$("[data-pfc]").slice(-1)[0]?.querySelector("input")?.focus(); };
  $$("[data-pfcdel]").forEach(b=>b.onclick=()=>{ sync(); E.contacts.splice(+b.dataset.pfcdel,1); render(); });
  $("#pf-x").onclick=()=>{ S.pfEdit=null; render(); };
  $("#pf-save").onclick=async e=>{ sync(); e.target.disabled=true;
    const contacts=E.contacts.map(c=>Object.fromEntries(Object.entries(c).map(([a,v])=>[a,(v||"").trim()]).filter(([,v])=>v))).filter(c=>c.name||c.phone||c.email);
    const ok=await run(()=>sb.rpc("save_patient_info",{p_patient:who.patient_id||null,p_child:who.child_id||null,p_record:who.record_id||null,p_street:E.street,p_postal:E.postal_code,p_city:E.city,p_note:E.note,p_contacts:contacts}),"Page patient enregistrée");
    if(!ok){ e.target.disabled=false; return; }
    S.pfInfo[k+":"+id]={...(S.pfInfo[k+":"+id]||{}),street:E.street.trim()||null,postal_code:E.postal_code.trim()||null,city:E.city.trim()||null,note:E.note.trim()||null,contacts,updated_by:S.me.id,updated_at:new Date().toISOString()};
    S.pfEdit=null; render(); };
}

S.hoRead=new Set(); S.hos=[];
SI.contacts='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M4 7h4M4 12h4M4 17h4"/><circle cx="13" cy="10" r="2.5"/><path d="M9.5 17c.6-2 2-3 3.5-3s2.9 1 3.5 3"/></svg>';
SI.stats='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>';
SI.shield='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>';
SI.poll='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>';
SI.coffee='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/></svg>';
SI.house='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/></svg>';
SI.handover='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3.5h6v3H9z"/><path d="M8.5 11h7M8.5 15h5"/></svg>';
SI.door='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/></svg>';
SI.checks='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 1.5 1.5L8 5"/><path d="m4 12 1.5 1.5L8 11"/><path d="m4 18 1.5 1.5L8 17"/><path d="M11 6.5h9M11 12.5h9M11 18.5h9"/></svg>';
SI.meet='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M2.5 20c.6-3.4 2.8-5 5.5-5s4.9 1.6 5.5 5"/><path d="M14 15.3c.8-.3 1.6-.4 2.5-.4 2.3 0 4.2 1.4 4.8 4.6"/></svg>';
/* =====================================================================
   ORGANISATION DU CABINET ET DES SOINS (069)
   ===================================================================== */
const refOf = o => o.patient_id?["p",o.patient_id]:o.child_id?["c",o.child_id]:["r",o.record_id];
const refArgs = sel => ({patient_id:sel.k==="p"?sel.id:null, child_id:sel.k==="c"?sel.id:null, record_id:sel.k==="r"?sel.id:null});
const isoDow = d => new Date(d+"T12:00").getDay()||7;
const dLong = d => new Date(d+"T12:00").toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long"});
const dShort = d => { const x=new Date(d+"T12:00"); return x.toLocaleDateString(LOC,{day:"numeric",month:"short",...(x.getFullYear()!==new Date().getFullYear()?{year:"numeric"}:{})}); };
const daysBetween = (a,b) => Math.round((new Date(b+"T12:00")-new Date(a+"T12:00"))/864e5);
const hmT = t => { const [h,m]=String(t||"").split(":"); return `${+h} h${m&&m!=="00"?" "+m:""}`; };
const isGPme = () => { const pv=(S.providers||[]).find(p=>p.id===S.me.provider_id); return !!(pv&&pv.specialty===GP); };
const activeStaff = () => (S.team||[]).filter(t=>t.status==="active"&&t.role!=="patient");
const whoS = id => id===S.me.id?"moi":staffName(id);
const isTyping = () => { const el=document.activeElement; return !!(el&&/TEXTAREA|INPUT|SELECT/.test(el.tagName)&&el.type!=="checkbox"); };
const softRender = scr => { if(S.cscreen===scr&&!isTyping()) render(); };
async function ensurePeople(objs){
  const ps=new Set(), cs=new Set();
  for(const o of objs){ if(o.patient_id&&!S.profiles[o.patient_id]) ps.add(o.patient_id); if(o.child_id&&!S.children[o.child_id]) cs.add(o.child_id); }
  const jobs=[];
  if(ps.size) jobs.push(sb.from("profiles").select("id,first_name,last_name,birth_date,phone,extra_contacts,contact_note").in("id",[...ps]).then(r=>{ for(const p of r.data||[]) S.profiles[p.id]=p; }));
  if(cs.size) jobs.push(sb.from("children").select("id,first_name,last_name,birth_date,status,created_by").in("id",[...cs]).then(r=>{ for(const c of r.data||[]) S.children[c.id]=c; }));
  await Promise.all(jobs);
}
async function loadPfInfos(objs){
  const by={p:new Set(),c:new Set(),r:new Set()};
  for(const o of objs){ const [k,id]=refOf(o); if(id&&!((k+":"+id) in S.pfInfo)) by[k].add(id); }
  await Promise.all(Object.entries(by).filter(([,v])=>v.size).map(([k,v])=>sb.from("patient_info").select("*").in(PF_COL[k],[...v]).then(r=>{
    if(r.error) return; for(const id of v) S.pfInfo[k+":"+id]=S.pfInfo[k+":"+id]||{}; for(const i of r.data||[]) if(i[PF_COL[k]]) S.pfInfo[k+":"+i[PF_COL[k]]]=i; })));
}
const refName = o => { const [k,id]=refOf(o); return pfName(k,id); };
const refBirth = o => { const [k,id]=refOf(o); return pfPerson(k,id)?.birth_date; };

/* ----- sélecteur de patient réutilisable ----- */
function ppickHTML(P,id){
  if(P.sel) return `<div class="ppsel">👤 <b>${esc(P.sel.name)}</b>${P.sel.birth?` · né(e) le ${fmtDate(P.sel.birth)}`:""}${P.sel.k==="r"?" · <i>fiche sans compte</i>":P.sel.k==="c"?" · enfant":""} <button type="button" class="linkbtn" data-ppclear="${id}">Changer</button></div>`;
  return `<div class="ppick"><input type="search" class="pcq" data-ppq="${id}" placeholder="Nom du patient…" value="${esc(P.q||"")}" autocomplete="off" aria-label="Rechercher un patient"><div class="ppres" data-ppres="${id}" aria-live="polite"></div></div>`;
}
function bindPpick(P,id,onPick){
  const c=$(`[data-ppclear="${id}"]`); if(c) c.onclick=()=>{ P.sel=null; render(); $(`[data-ppq="${id}"]`)?.focus(); };
  const inp=$(`[data-ppq="${id}"]`), box=$(`[data-ppres="${id}"]`); if(!inp) return; let t;
  const go=async()=>{ P.q=inp.value; const words=norm(inp.value).split(/\s+/).filter(Boolean);
    if(!words.length||words.join("").length<2){ box.innerHTML=""; return; }
    const recs=recordsMatching(words).slice(0,6), ps=(await searchPatients(words))||[]; if(inp.value!==P.q) return;
    const all=[...ps.map(p=>({k:p.child?"c":"p",id:p.id,name:`${p.first_name||""} ${p.last_name||""}`.trim(),birth:p.birth_date,o:p})),
               ...recs.map(r=>({k:"r",id:r.id,name:`${r.first_name} ${r.last_name}`,birth:r.birth_date,o:r}))];
    box.innerHTML=all.length?all.map((x,i)=>`<button type="button" class="pprow" data-ppi="${i}"><b>${esc(x.name)}</b><small>${x.birth?fmtDate(x.birth):""}${x.k==="c"?" · enfant":x.k==="r"?" · fiche sans compte":""}</small></button>`).join("")
      :`<p class="hint">Aucun patient trouvé. <button type="button" class="linkbtn" data-ppnew>Créer une fiche sans compte</button></p>`;
    box.querySelectorAll("[data-ppi]").forEach(b=>b.onclick=()=>{ const x=all[+b.dataset.ppi];
      if(x.k==="p") S.profiles[x.id]={...(S.profiles[x.id]||{}),...x.o}; if(x.k==="c") S.children[x.id]={...(S.children[x.id]||{}),...x.o};
      P.sel={k:x.k,id:x.id,name:x.name,birth:x.birth}; P.q=""; if(onPick) onPick(P.sel); render(); });
    const nw=box.querySelector("[data-ppnew]"); if(nw) nw.onclick=()=>{ S.recBack=null; S.cscreen="patients"; render(); scrollTo(0,0); }; };
  inp.oninput=()=>{ clearTimeout(t); t=setTimeout(go,250); }; if(inp.value) go();
}
const staffOpts = (cur,withMe=true) => activeStaff().filter(t=>withMe||t.id!==S.me.id).map(t=>`<option value="${t.id}" ${cur===t.id?"selected":""}>${esc(t.id===S.me.id?"Moi":staffName(t.id))}</option>`).join("");

/* ----- PDF texte simple (procès-verbal…) ----- */
async function textPdf(title, sub, blocks, opts={}){
  const W=595.28, H=841.89, M=50, CW=W-2*M, pages=[]; let ops=[], y=0;
  const RED="0.439 0.149 0.161", GOLD="0.624 0.510 0.282", GREY="0.43 0.37 0.36", INK="0.17 0.11 0.11";
  const newPage=()=>{ ops=[]; pages.push(ops); y=H-M; };
  const need=h=>{ if(y-h<M+24) newPage(); };
  const text=(t,x,size,{bold=false,color=INK}={})=>ops.push(`BT /${bold?"F2":"F1"} ${size} Tf ${color} rg ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(t)} Tj ET`);
  const para=(t,{size=10.5,bold=false,color=INK,indent=0,gap=3}={})=>{ for(const l of wrapText(t,size,CW-indent,bold)){ need(size+gap); y-=size+gap; text(l,M+indent,size,{bold,color}); } };
  const rule=()=>{ need(14); y-=8; ops.push(`0.85 0.80 0.76 RG 0.6 w ${M} ${y.toFixed(2)} m ${W-M} ${y.toFixed(2)} l S`); y-=6; };
  newPage();
  y-=12; text("CENTRE MÉDICAL",M,12,{bold:true,color:RED}); y-=15; text("PRINCE DE LIÈGE",M,12,{bold:true,color:GOLD});
  y-=13; text(winText("21-23 rue du Potaerdenberg, 1070 Anderlecht · 02 781 18 75"),M,8.5,{color:GREY}); y-=10; rule(); y-=6;
  para(title,{size:15,bold:true,gap:6}); for(const s of sub) para(s,{size:10,color:GREY});
  for(const b of blocks){ if(b.rule) rule(); else if(b.h){ need(30); y-=6; para(b.h,{size:11.5,bold:true,gap:5}); } else para(b.p||"",{indent:b.indent||0,color:b.grey?GREY:INK,bold:!!b.bold,size:b.size||10.5}); }
  const N=pages.length, parts=[], offs=[]; let len=0;
  const bytes=s=>{ const u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i)&255; return u; };
  const push=x=>{ const bb=typeof x==="string"?bytes(x):x; parts.push(bb); len+=bb.length; };
  const obj=(n,body)=>{ offs[n]=len; push(`${n} 0 obj\n`); body(); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const P0=5, total=P0+N*2;
  obj(1,()=>push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2,()=>push(`<< /Type /Pages /Kids [${pages.map((_,i)=>`${P0+i*2} 0 R`).join(" ")}] /Count ${N} >>`));
  obj(3,()=>push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  obj(4,()=>push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
  pages.forEach((o,i)=>{ y=M-4; ops=o; text(winText(`${opts.footer||"Document interne"} · Page ${i+1}/${N}`),M,8,{color:GREY}); const cs=o.join("\n");
    obj(P0+i*2,()=>push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${P0+i*2+1} 0 R >>`));
    obj(P0+i*2+1,()=>push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`)); });
  const xref=len; let x=`xref\n0 ${total}\n0000000000 65535 f \n`; for(let n=1;n<total;n++) x+=String(offs[n]).padStart(10,"0")+" 00000 n \n";
  push(x+`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts,{type:"application/pdf"});
}

/* ----- chargement commun (tableau de bord) ----- */
async function loadOrg(){
  if(!S.me||S.me.role==="patient"||S.me.status!=="active") return;
  const from=addDays(todayISO(),-7);
  const [h,hr,rm,sl,bk,ct,cr,mt,mi]=await Promise.all([
    sb.from("handovers").select("*").gte("ends_on",addDays(todayISO(),-60)).order("starts_on",{ascending:false}).limit(60),
    sb.from("handover_reads").select("handover_id").eq("user_id",S.me.id),
    sb.from("rooms").select("*").order("sort_order").order("name"),
    sb.from("room_slots").select("*"),
    sb.from("room_bookings").select("*").gte("on_date",from).order("on_date").limit(3000),
    sb.from("checklist_templates").select("*").order("sort_order").order("id"),
    sb.from("checklist_runs").select("*").gte("period",addDays(todayISO(),-40)),
    sb.from("meetings").select("*").order("starts_at",{ascending:false}).limit(300),
    sb.from("meeting_items").select("*").order("sort_order").order("created_at")]);
  S.orgOk=!h.error;
  S.hos=h.data||[]; S.hoRead=new Set((hr.data||[]).map(x=>x.handover_id));
  S.rooms=rm.data||[]; S.rslots=sl.data||[]; S.rbook=bk.data||[]; S.rbookFrom=from;
  S.cltpl=ct.data||[]; S.clruns=cr.data||[]; S.meetings=mt.data||[]; S.mitems=mi.data||[];
  { const [g,gm]=await Promise.all([Promise.resolve(sb.from("meeting_groups").select("*").order("name")).catch(e=>({error:e})),Promise.resolve(sb.from("meeting_group_members").select("group_id,user_id")).catch(e=>({error:e}))]);
    S.mgOk=!g.error&&!gm.error; S.mgroups=S.mgOk?(g.data||[]):[]; S.mgmembers=S.mgOk?(gm.data||[]):[];
    if(S.mtGroup&&!S.mgroups.some(x=>x.id===S.mtGroup)) S.mtGroup=null; }
  const [fl,ku]=await Promise.all([sb.from("staff_flair").select("*"), sb.from("kudos").select("*").order("created_at",{ascending:false}).limit(30)]);
  if(!fl.error) S.flair=Object.fromEntries((fl.data||[]).map(f=>[f.user_id,f])); if(!ku.error) S.kudos=ku.data||[];
  await loadPolls().catch(()=>{ S.pollOk=false; });
  S.orgLoaded=true;
}
const orgMissing = () => S.orgLoaded&&S.orgOk===false?`<div class="err">Cette rubrique sera disponible après la mise à jour de la base de données (migration 069).</div>`:"";

/* =====================================================================
   VISITES À DOMICILE (médecins généralistes)
   ===================================================================== */
const HV_FREQ=[["","Pas de rythme fixe"],["7","Chaque semaine"],["14","Toutes les 2 semaines"],["30","Chaque mois"],["60","Tous les 2 mois"],["90","Tous les 3 mois"],["180","Tous les 6 mois"]];
async function loadVisits(){
  const [v,l]=await Promise.all([sb.from("home_visits").select("*").order("created_at"), sb.from("home_visit_log").select("*").order("visited_on",{ascending:false}).limit(1000)]);
  S.hvOk=!v.error; S.hvList=v.data||[]; S.hvLog=l.data||[];
  await Promise.all([ensurePeople(S.hvList), loadPfInfos(S.hvList)]); S.hvLoaded=true;
}
const hvNext = v => v.planned_on || (v.last_visit&&v.every_days?addDays(v.last_visit,v.every_days):null);
const hvAddr = v => { const [k,id]=refOf(v), i=S.pfInfo[k+":"+id]||{}; return pfAddr(i); };
const mapsUrl = a => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a+", Belgique")}`;
function visitsHTML(){
  const V=S.hv||(S.hv={tab:"mine",open:new Set(),add:null});
  const head=`<div class="chead"><div><h1>Visites à domicile</h1><p>Vos patients suivis à domicile : adresse, dernière visite, prochaine visite et note de suivi. Les autres médecins généralistes du centre voient aussi les listes, pour pouvoir vous remplacer.</p></div></div>`;
  if(!S.hvLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(S.hvOk===false) return head+`<div class="err">Cette rubrique sera disponible après la mise à jour de la base de données (migration 069).</div>`;
  const td=todayISO(), mine=S.hvList.filter(v=>v.owner_id===S.me.id), L=(V.tab==="mine"?mine:S.hvList).slice()
    .sort((a,b)=>(a.planned_on===td?0:1)-(b.planned_on===td?0:1)||(hvNext(a)||"9999").localeCompare(hvNext(b)||"9999")||refName(a).localeCompare(refName(b)));
  const today=L.filter(v=>v.planned_on===td), addrs=today.map(hvAddr).filter(Boolean);
  const route=addrs.length?`https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(addrs[addrs.length-1]+", Belgique")}${addrs.length>1?`&waypoints=${encodeURIComponent(addrs.slice(0,-1).slice(0,9).map(a=>a+", Belgique").join("|"))}`:""}`:"";
  const A=V.add;
  const addForm=A?`<section class="card hvadd"><h3>Ajouter un patient à ma liste</h3>${ppickHTML(A.P,"hv")}
    <div class="row2"><label class="fld">Rythme des visites<select id="hv-every">${HV_FREQ.map(([k,l])=>`<option value="${k}" ${A.every===k?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="fld">Prochaine visite prévue<input type="date" id="hv-plan" min="${td}" value="${esc(A.plan||"")}"></label></div>
    <label class="fld">Dernière visite (si déjà vu)<input type="date" id="hv-last" max="${td}" value="${esc(A.last||"")}"></label>
    <label class="fld">Note de suivi<textarea id="hv-note" rows="3" maxlength="2000" placeholder="Ex. surveillance des pieds, pansement, renouvellement mensuel…">${esc(A.note||"")}</textarea></label>
    <p class="hint">L'adresse et les infos pratiques viennent de la page du patient. Note courte : le dossier médical reste dans CareConnect.</p>
    <div class="btnrow"><button type="button" class="btn" id="hv-save" ${A.P.sel?"":"disabled"}>Ajouter à ma liste</button><button type="button" class="btn ghost" id="hv-x">Annuler</button></div></section>`:"";
  const row=v=>{ const nx=hvNext(v), late=nx&&nx<td, open=V.open.has(v.id), a=hvAddr(v), [k,id]=refOf(v), age=pfAge(refBirth(v)), logs=S.hvLog.filter(l=>l.visit_id===v.id);
    const nxt=v.planned_on?`<b class="${v.planned_on===td?"hvtoday":late?"late":""}">${v.planned_on===td?"Aujourd'hui":(late?"⚠️ ":"")+"Prévue "+dShort(v.planned_on)}</b>`
      :nx?`<span class="${late?"late":""}">${late?"⚠️ À revoir depuis le ":"Vers le "}${dShort(nx)}</span>`:`<span class="hint">—</span>`;
    return `<div class="hvr${open?" open":""}${v.planned_on===td?" today":""}" role="row">
      <button type="button" class="hvn" data-hvopen="${v.id}" aria-expanded="${open}"><b>${esc(refName(v))}</b><small>${age!==""?age+" ans":""}${V.tab==="all"&&v.owner_id!==S.me.id?` · liste de ${esc(staffName(v.owner_id))}`:""}</small></button>
      <span class="hva">${a?`<a href="${mapsUrl(a)}" target="_blank" rel="noopener" title="Ouvrir dans Google Maps">📍 ${esc(a)}</a>`:`<button type="button" class="linkbtn" data-pfopen="${k}:${id}">＋ Ajouter l'adresse</button>`}</span>
      <span class="hvl">${v.last_visit?`${dShort(v.last_visit)}<small>il y a ${daysBetween(v.last_visit,td)} j</small>`:`<span class="hint">jamais</span>`}</span>
      <span class="hvx">${nxt}</span>
      <span class="hvnote">${v.note?esc(v.note.length>90?v.note.slice(0,90)+"…":v.note):`<span class="hint">—</span>`}</span>
      <button type="button" class="tcx" data-hvopen="${v.id}" aria-label="${open?"Masquer":"Détails"}">${open?"▴":"▾"}</button></div>
      ${open?`<div class="hvd"><div class="hvdg">
        <label class="fld">Note de suivi<textarea data-hvnote="${v.id}" rows="3" maxlength="2000">${esc(v.note||"")}</textarea></label>
        <div class="row2"><label class="fld">Rythme<select data-hvevery="${v.id}">${HV_FREQ.map(([kk,l])=>`<option value="${kk}" ${String(v.every_days||"")===kk?"selected":""}>${l}</option>`).join("")}</select></label>
        <label class="fld">Visite prévue le<input type="date" data-hvplan="${v.id}" min="${td}" value="${esc(v.planned_on||"")}"></label></div>
        <div class="btnrow"><button type="button" class="btn ghost" data-hvsave="${v.id}">Enregistrer</button><button type="button" class="linkbtn" data-hvtoday="${v.id}">🚗 Mettre dans la tournée d'aujourd'hui</button></div></div>
       <div class="hvdg"><h4>✓ Visite faite</h4><div class="row2"><label class="fld">Le<input type="date" data-hvdd="${v.id}" max="${td}" value="${td}"></label><label class="fld">Remarque (facultatif)<input type="text" data-hvdn="${v.id}" maxlength="500" placeholder="Ex. pansement refait"></label></div>
        <button type="button" class="btn" data-hvdone="${v.id}">✓ Noter la visite</button>
        ${logs.length?`<h4>Visites précédentes</h4><ul class="hvlog">${logs.slice(0,8).map(l=>`<li><b>${fmtDate(l.visited_on+"T12:00")}</b> · ${esc(staffName(l.by_user))}${l.note?` · ${esc(l.note)}`:""}</li>`).join("")}</ul>`:""}
        <p class="hvfoot">${pfBtn(k,id,"Page patient")}${v.owner_id===S.me.id||isAdmin()?` <button type="button" class="linkbtn tdel" data-hvdel="${v.id}">Retirer de la liste</button>`:""}</p></div></div>`:""}`; };
  return head+`<div class="hvtop"><div class="seg" role="group" aria-label="Liste"><button type="button" data-hvtab="mine" aria-pressed="${V.tab==="mine"}">Ma liste (${mine.length})</button><button type="button" data-hvtab="all" aria-pressed="${V.tab==="all"}">Tous les médecins (${S.hvList.length})</button></div>
    ${A?"":`<button type="button" class="btn" id="hv-add">＋ Ajouter un patient</button>`}</div>
  ${addForm}
  ${today.length?`<section class="card hvtour"><h3>🚗 Tournée d'aujourd'hui (${today.length})</h3><p>${today.map(v=>`<b>${esc(refName(v))}</b>${hvAddr(v)?"":" <span class=\"late\">(adresse manquante)</span>"}`).join(" → ")}</p>${route?`<a class="btn" href="${route}" target="_blank" rel="noopener">🗺️ Itinéraire dans Google Maps</a>`:""}</section>`:""}
  ${L.length?`<div class="hvt" role="table" aria-label="Visites à domicile"><div class="hvr thead" role="row"><span>Patient</span><span>Adresse</span><span>Dernière visite</span><span>Prochaine</span><span>Note de suivi</span><span></span></div>${L.map(row).join("")}</div>`
    :`<div class="empty">${V.tab==="mine"?"Aucun patient dans votre liste. Ajoutez les patients que vous voyez à domicile.":"Aucun patient suivi à domicile."}</div>`}`;
}
function bindVisits(){
  if(!S.hvLoaded&&!S.hvLoading){ S.hvLoading=true; loadVisits().catch(e=>{ console.error(e); S.hvOk=false; S.hvLoaded=true; }).finally(()=>{ S.hvLoading=false; softRender("visits"); }); return; }
  const V=S.hv;
  $$("[data-hvtab]").forEach(b=>b.onclick=()=>{ V.tab=b.dataset.hvtab; render(); });
  $$("[data-hvopen]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.hvopen; V.open.has(id)?V.open.delete(id):V.open.add(id); render(); });
  const ad=$("#hv-add"); if(ad) ad.onclick=()=>{ V.add={P:{q:"",sel:null},every:"30",plan:"",last:"",note:""}; render(); $('[data-ppq="hv"]')?.focus(); };
  const A=V.add;
  if(A){ bindPpick(A.P,"hv");
    const keep=()=>{ A.every=$("#hv-every").value; A.plan=$("#hv-plan").value; A.last=$("#hv-last").value; A.note=$("#hv-note").value; };
    ["#hv-every","#hv-plan","#hv-last","#hv-note"].forEach(s=>{ const el=$(s); el.oninput=el.onchange=keep; });
    $("#hv-x").onclick=()=>{ V.add=null; render(); };
    $("#hv-save").onclick=async e=>{ keep(); if(!A.P.sel) return toast("Choisissez le patient.");
      if(S.hvList.some(v=>v.owner_id===S.me.id&&refOf(v)[1]===A.P.sel.id)) return toast("Ce patient est déjà dans votre liste.");
      e.target.disabled=true;
      const row={...refArgs(A.P.sel),owner_id:S.me.id,every_days:A.every?+A.every:null,planned_on:A.plan||null,last_visit:A.last||null,note:A.note.trim()||null};
      if(await run(()=>sb.from("home_visits").insert(row),"Patient ajouté à votre liste")){ V.add=null; await loadVisits(); render(); } else e.target.disabled=false; }; }
  $$("[data-hvsave]").forEach(b=>b.onclick=async()=>{ const id=+b.dataset.hvsave, v=S.hvList.find(x=>x.id===id);
    const upd={note:$(`[data-hvnote="${id}"]`).value.trim()||null,every_days:$(`[data-hvevery="${id}"]`).value?+$(`[data-hvevery="${id}"]`).value:null,planned_on:$(`[data-hvplan="${id}"]`).value||null,updated_at:new Date().toISOString()};
    if(await run(()=>sb.from("home_visits").update(upd).eq("id",id),"Enregistré")){ Object.assign(v,upd); render(); } });
  $$("[data-hvtoday]").forEach(b=>b.onclick=async()=>{ const id=+b.dataset.hvtoday, v=S.hvList.find(x=>x.id===id);
    if(await run(()=>sb.from("home_visits").update({planned_on:todayISO()}).eq("id",id),"Ajouté à la tournée d'aujourd'hui")){ v.planned_on=todayISO(); render(); scrollTo(0,0); } });
  $$("[data-hvdone]").forEach(b=>b.onclick=async()=>{ const id=+b.dataset.hvdone, d=$(`[data-hvdd="${id}"]`).value, n=$(`[data-hvdn="${id}"]`).value;
    if(!d) return toast("Indiquez la date de la visite."); b.disabled=true;
    if(await run(()=>sb.rpc("home_visit_done",{p_id:id,p_date:d,p_note:n}),"Visite notée")){ await loadVisits(); render(); } else b.disabled=false; });
  $$("[data-hvdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Retirer ?")) return;
    if(await run(()=>sb.from("home_visits").delete().eq("id",+b.dataset.hvdel),"Retiré de la liste")){ S.hvList=S.hvList.filter(x=>x.id!==+b.dataset.hvdel); render(); } });
}

/* =====================================================================
   RAPPELS DE SUIVI
   ===================================================================== */
const FU_REP=[["","Une seule fois"],["1","Tous les mois"],["3","Tous les 3 mois"],["6","Tous les 6 mois"],["12","Tous les ans"]];
const FU_QUICK=[["1m","Dans 1 mois",1],["3m","3 mois",3],["6m","6 mois",6],["1y","1 an",12]];
const addMonths = (d,n) => { const x=new Date(d+"T12:00"); x.setMonth(x.getMonth()+n); return x.toISOString().slice(0,10); };
async function loadFollowups(){ const {data,error}=await sb.from("followups").select("*").eq("active",true).order("due_on").limit(1000);
  S.fuOk=!error; S.fus=data||[]; await ensurePeople(S.fus); S.fuLoaded=true; }
const newFu = sel => ({P:{q:"",sel:sel||null},reason:"",quick:"3m",due:addMonths(todayISO(),3),rep:"",owner:S.me.id});
function fuFormHTML(F,id,withPicker){
  return `<div class="fuform">${withPicker?ppickHTML(F.P,id):""}
    <label class="fld">Motif du rappel<input type="text" data-fur="${id}" maxlength="200" value="${esc(F.reason)}" placeholder="Ex. Contrôle de tension, vaccin grippe, prise de sang annuelle…"></label>
    <p class="fldl">Quand ?</p><div class="pchips">${FU_QUICK.map(([k,l])=>`<button type="button" class="pchip" data-fuq="${id}:${k}" aria-pressed="${F.quick===k}">${l}</button>`).join("")}<input type="date" class="fudate" data-fud="${id}" min="${addDays(todayISO(),1)}" value="${esc(F.due)}" aria-label="Date du rappel"></div>
    <div class="row2"><label class="fld">Répéter<select data-furep="${id}">${FU_REP.map(([k,l])=>`<option value="${k}" ${F.rep===k?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="fld">Pour<select data-fuo="${id}">${staffOpts(F.owner)}</select></label></div>
    <p class="hint">Le jour venu, le rappel devient une tâche dans la liste de la personne choisie.</p>
    <div class="btnrow"><button type="button" class="btn" data-fusave="${id}">🔔 Programmer le rappel</button><button type="button" class="btn ghost" data-fux="${id}">Annuler</button></div></div>`;
}
function bindFuForm(F,id,done){
  if(F.P&&!F.P.sel) bindPpick(F.P,id);
  const r=$(`[data-fur="${id}"]`); if(!r) return; r.oninput=()=>{ F.reason=r.value; };
  $$(`[data-fuq^="${id}:"]`).forEach(b=>b.onclick=()=>{ const k=b.dataset.fuq.split(":")[1], q=FU_QUICK.find(x=>x[0]===k); F.quick=k; F.due=addMonths(todayISO(),q[2]); render(); });
  const d=$(`[data-fud="${id}"]`); d.onchange=()=>{ F.due=d.value; F.quick=""; render(); };
  $(`[data-furep="${id}"]`).onchange=e=>{ F.rep=e.target.value; }; $(`[data-fuo="${id}"]`).onchange=e=>{ F.owner=e.target.value; };
  $(`[data-fux="${id}"]`).onclick=()=>done(false);
  $(`[data-fusave="${id}"]`).onclick=async e=>{ F.reason=r.value;
    if(!F.P.sel) return toast("Choisissez le patient."); if(!F.reason.trim()) return toast("Indiquez le motif du rappel."); if(!F.due||F.due<=todayISO()) return toast("Choisissez une date à venir.");
    e.target.disabled=true;
    const row={...refArgs(F.P.sel),owner_id:F.owner,created_by:S.me.id,reason:F.reason.trim(),due_on:F.due,repeat_months:F.rep?+F.rep:null};
    if(await run(()=>sb.from("followups").insert(row),`Rappel programmé le ${dShort(F.due)}`)){ await loadFollowups(); done(true); } else e.target.disabled=false; };
}
function fuRowHTML(f,withPatient){
  return `<div class="furow"><span class="fudt${f.due_on<=addDays(todayISO(),7)?" soon":""}">${dShort(f.due_on)}<small>${new Date(f.due_on+"T12:00").getFullYear()}</small></span>
    <div><b>${esc(f.reason)}</b><small>${withPatient?`${esc(refName(f))} · `:""}pour ${esc(whoS(f.owner_id))}${f.repeat_months?` · 🔁 ${FU_REP.find(x=>x[0]===String(f.repeat_months))?.[1].toLowerCase()||"tous les "+f.repeat_months+" mois"}`:""}</small></div>
    <span class="furact">${withPatient?pfBtn(...refOf(f)):""}${f.owner_id===S.me.id||f.created_by===S.me.id||isAdmin()?`<button type="button" class="linkbtn tdel" data-fudel="${f.id}">Supprimer</button>`:""}</span></div>`;
}
function bindFuRows(){ $$("[data-fudel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return;
  if(await run(()=>sb.from("followups").delete().eq("id",+b.dataset.fudel),"Rappel supprimé")){ S.fus=S.fus.filter(x=>x.id!==+b.dataset.fudel); render(); } }); }
// onglet « Rappels » dans Tâches
function fuPanelHTML(){
  if(!S.fuLoaded) return `<p class="hint">Chargement…</p>`;
  if(S.fuOk===false) return `<div class="err">Les rappels seront disponibles après la mise à jour de la base de données (migration 069).</div>`;
  const mine=S.fus.filter(f=>f.owner_id===S.me.id), others=S.fus.filter(f=>f.owner_id!==S.me.id&&f.created_by===S.me.id);
  return `<div class="fupanel">${S.fuNew?`<section class="card"><h3>Nouveau rappel de suivi</h3>${fuFormHTML(S.fuNew,"fun",true)}</section>`:`<button type="button" class="btn" id="fu-new">＋ Nouveau rappel</button>`}
    <section class="card"><h3>🔔 Mes rappels à venir (${mine.length})</h3>${mine.length?mine.map(f=>fuRowHTML(f,true)).join(""):`<p class="hint">Aucun rappel programmé. Exemple : « revoir dans 3 mois », « vaccin grippe en octobre ».</p>`}</section>
    ${others.length?`<section class="card"><h3>Programmés pour des collègues (${others.length})</h3>${others.map(f=>fuRowHTML(f,true)).join("")}</section>`:""}</div>`;
}
function bindFuPanel(){
  if(!S.fuLoaded&&!S.fuLoading){ S.fuLoading=true; loadFollowups().catch(()=>{ S.fuOk=false; S.fuLoaded=true; }).finally(()=>{ S.fuLoading=false; softRender("tasks"); }); return; }
  const n=$("#fu-new"); if(n) n.onclick=()=>{ S.fuNew=newFu(); render(); $('[data-ppq="fun"]')?.focus(); };
  if(S.fuNew) bindFuForm(S.fuNew,"fun",ok=>{ S.fuNew=null; render(); });
  bindFuRows();
}
// carte sur la page patient
function pfFuHTML(k,id){
  if(!S.fuLoaded) return `<section class="card pfcard"><header><h3>🔔 Rappels de suivi</h3></header><p class="hint">Chargement…</p></section>`;
  if(S.fuOk===false) return "";
  const L=S.fus.filter(f=>f[PF_COL[k]]===id);
  return `<section class="card pfcard"><header><h3>🔔 Rappels de suivi</h3>${S.pfFu?"":`<button type="button" class="linkbtn" id="pf-fuadd">＋ Programmer</button>`}</header>
    ${S.pfFu?fuFormHTML(S.pfFu,"pff",false):""}
    ${L.length?L.map(f=>fuRowHTML(f,false)).join(""):S.pfFu?"":`<p class="hint">Aucun rappel. Ex. « contrôle de tension dans 3 mois ».</p>`}</section>`;
}
function bindPfFu(k,id){
  if(!S.fuLoaded&&!S.fuLoading){ S.fuLoading=true; loadFollowups().catch(()=>{ S.fuOk=false; S.fuLoaded=true; }).finally(()=>{ S.fuLoading=false; if(!S.pfEdit) softRender("pfile"); }); }
  const a=$("#pf-fuadd"); if(a) a.onclick=()=>{ const p=pfPerson(k,id); S.pfFu=newFu({k,id,name:pfName(k,id),birth:p?.birth_date}); render(); $('[data-fur="pff"]')?.focus(); };
  if(S.pfFu) bindFuForm(S.pfFu,"pff",()=>{ S.pfFu=null; render(); });
  bindFuRows();
}

/* =====================================================================
   TRANSMISSIONS
   ===================================================================== */
const hoActive = h => h.ends_on>=todayISO();
const hoForMe = () => (S.hos||[]).filter(h=>(h.recipients||[]).includes(S.me.id)&&h.author_id!==S.me.id);
const hoUnread = () => hoForMe().filter(h=>hoActive(h)&&!S.hoRead.has(h.id));
const newHo = () => ({id:null,rec:[],starts:todayISO(),ends:addDays(todayISO(),7),body:"",patients:[],P:{q:"",sel:null}});
function hoCardHTML(h,mine){
  const unread=!mine&&!S.hoRead.has(h.id), cur=h.starts_on<=todayISO()&&hoActive(h);
  return `<article class="card hocard${unread?" unread":""}${hoActive(h)?"":" past"}"><header><div><b>${mine?`Pour ${esc((h.recipients||[]).map(staffName).join(", "))}`:`De ${esc(staffName(h.author_id))}`}</b>
    <small>Du ${dShort(h.starts_on)} au ${dShort(h.ends_on)}${cur?" · <span class=\"hocur\">en cours</span>":hoActive(h)?" · à venir":" · terminée"}${unread?" · <b class=\"honew\">nouveau</b>":""}</small></div>
    ${mine&&hoActive(h)?`<span><button type="button" class="linkbtn" data-hoedit="${h.id}">Modifier</button> <button type="button" class="linkbtn tdel" data-hodel="${h.id}">Supprimer</button></span>`:""}</header>
    ${h.body?`<p class="hobody">${esc(h.body)}</p>`:""}
    ${(h.patients||[]).length?`<h4>Patients à suivre</h4><ul class="hopat">${h.patients.map(p=>`<li><button type="button" class="linkbtn" data-pfopen="${p.k}:${p.id}">👤 ${esc(p.name||pfName(p.k,p.id))}</button>${p.note?` — ${esc(p.note)}`:""}</li>`).join("")}</ul>`:""}</article>`;
}
function handoversHTML(){
  const head=`<div class="chead"><div><h1>Transmissions</h1><p>Avant une absence, laissez à vos collègues ce qu'il faut savoir : patients à surveiller, résultats attendus, choses en cours. Ils la voient sur leur tableau de bord pendant la période choisie.</p></div></div>`;
  if(!S.orgLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(S.orgOk===false) return head+orgMissing();
  const forMe=hoForMe(), mine=(S.hos||[]).filter(h=>h.author_id===S.me.id), E=S.hoEdit;
  const form=E?`<section class="card hoform"><h3>${E.id?"Modifier la transmission":"Nouvelle transmission"}</h3>
    <p class="fldl">Pour qui ?</p><div class="pchips">${activeStaff().filter(t=>t.id!==S.me.id).map(t=>`<button type="button" class="pchip" data-horec="${t.id}" aria-pressed="${E.rec.includes(t.id)}">${esc(staffName(t.id))}</button>`).join("")}</div>
    <div class="row2"><label class="fld">Du<input type="date" id="ho-s" value="${esc(E.starts)}"></label><label class="fld">Au<input type="date" id="ho-e" min="${esc(E.starts)}" value="${esc(E.ends)}"></label></div>
    <label class="fld">Message<textarea id="ho-b" rows="5" maxlength="4000" placeholder="Ex. Je suis absent du 10 au 17. Dr X reprend mes demandes. Le labo doit renvoyer…">${esc(E.body)}</textarea></label>
    <p class="fldl">Patients à suivre</p>
    ${E.patients.map((p,i)=>`<div class="hopedit"><b>👤 ${esc(p.name)}</b><input type="text" data-hopn="${i}" maxlength="300" value="${esc(p.note||"")}" placeholder="Ce qu'il faut savoir ou faire"><button type="button" class="linkbtn tdel" data-hopx="${i}">Retirer</button></div>`).join("")}
    ${E.patients.length<30?ppickHTML(E.P,"ho"):""}
    <p class="hint">Visible uniquement par les collègues choisis (et l'administrateur). Vos collègues reçoivent une notification sans détail.</p>
    <div class="btnrow"><button type="button" class="btn" id="ho-save">${E.id?"Enregistrer":"📋 Envoyer la transmission"}</button><button type="button" class="btn ghost" id="ho-x">Annuler</button></div></section>`:"";
  return head+`${E?"":`<div class="btnrow" style="margin-bottom:12px"><button type="button" class="btn" id="ho-new">＋ Écrire une transmission</button></div>`}${form}
    <h3 class="secth">Pour moi</h3>${forMe.length?forMe.map(h=>hoCardHTML(h,false)).join(""):`<p class="hint">Aucune transmission pour vous.</p>`}
    <h3 class="secth">Écrites par moi</h3>${mine.length?mine.map(h=>hoCardHTML(h,true)).join(""):`<p class="hint">Aucune.</p>`}`;
}
function bindHandovers(){
  if(!S.orgLoaded&&!S.orgLoading){ S.orgLoading=true; loadOrg().catch(e=>{ console.error(e); S.orgOk=false; S.orgLoaded=true; }).finally(()=>{ S.orgLoading=false; softRender("handovers"); }); return; }
  // marquer comme lues celles affichées
  for(const h of hoUnread()){ S.hoRead.add(h.id); sb.from("handover_reads").insert({handover_id:h.id,user_id:S.me.id}).then(r=>{ if(r.error) console.error(r.error); updateBadges(); }); }
  const n=$("#ho-new"); if(n) n.onclick=()=>{ S.hoEdit=newHo(); render(); };
  $$("[data-hoedit]").forEach(b=>b.onclick=()=>{ const h=S.hos.find(x=>x.id===+b.dataset.hoedit); S.hoEdit={id:h.id,rec:[...h.recipients],starts:h.starts_on,ends:h.ends_on,body:h.body||"",patients:JSON.parse(JSON.stringify(h.patients||[])),P:{q:"",sel:null}}; render(); scrollTo(0,0); });
  $$("[data-hodel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return; if(await run(()=>sb.from("handovers").delete().eq("id",+b.dataset.hodel),"Transmission supprimée")){ S.hos=S.hos.filter(x=>x.id!==+b.dataset.hodel); render(); } });
  const E=S.hoEdit; if(!E) return;
  const keep=()=>{ E.starts=$("#ho-s").value; E.ends=$("#ho-e").value; E.body=$("#ho-b").value; $$("[data-hopn]").forEach(i=>E.patients[+i.dataset.hopn].note=i.value); };
  ["#ho-s","#ho-e","#ho-b"].forEach(s=>{ const el=$(s); el.oninput=el.onchange=keep; }); $$("[data-hopn]").forEach(i=>i.oninput=keep);
  $$("[data-horec]").forEach(b=>b.onclick=()=>{ keep(); const id=b.dataset.horec; E.rec=E.rec.includes(id)?E.rec.filter(x=>x!==id):[...E.rec,id]; render(); });
  $$("[data-hopx]").forEach(b=>b.onclick=()=>{ keep(); E.patients.splice(+b.dataset.hopx,1); render(); });
  if(E.patients.length<30) bindPpick(E.P,"ho",sel=>{ keep(); if(!E.patients.some(p=>p.id===sel.id)) E.patients.push({k:sel.k,id:sel.id,name:sel.name,note:""}); E.P.sel=null; });
  $("#ho-x").onclick=()=>{ S.hoEdit=null; render(); };
  $("#ho-save").onclick=async e=>{ keep();
    if(!E.rec.length) return toast("Choisissez au moins un collègue."); if(!E.starts||!E.ends||E.ends<E.starts) return toast("Vérifiez les dates.");
    if(!E.body.trim()&&!E.patients.length) return toast("Écrivez un message ou ajoutez un patient.");
    e.target.disabled=true;
    const row={recipients:E.rec,starts_on:E.starts,ends_on:E.ends,body:E.body.trim()||null,patients:E.patients.map(p=>({k:p.k,id:p.id,name:p.name,note:(p.note||"").trim()||undefined})),updated_at:new Date().toISOString()};
    const ok=E.id?await run(()=>sb.from("handovers").update(row).eq("id",E.id),"Transmission modifiée"):await run(()=>sb.from("handovers").insert({...row,author_id:S.me.id}),"Transmission envoyée");
    if(ok){ S.hoEdit=null; await loadOrg(); render(); } else e.target.disabled=false; };
}

/* ----- réponses types : catégories ----- */
const TPL_CAT={general:"Général",rdv:"Rendez-vous",question:"Question",prescription:"Prescription",resultats:"Résultats",rapport:"Rapport",document:"Document"};
/* =====================================================================
   LOCAUX : occupation habituelle et exceptionnelle
   ===================================================================== */
const RM_DAYS=["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];
const RM_PAL=["#ffe3d6","#d9f1ee","#e2f2d9","#ebe4fb","#dcebfb","#fdf0c9","#fde3ef","#e6f0d8","#f0e4d8"];
const rmColor = key => { if(S.flair&&S.flair[key]&&S.flair[key].color) return S.flair[key].color; let h=0; for(const c of String(key||"")) h=(h*31+c.charCodeAt(0))>>>0; return RM_PAL[h%RM_PAL.length]; };
const tmin = t => { const [h,m]=String(t).split(":"); return (+h)*60+(+m||0); };
const rmWho = b => b.user_id?staffName(b.user_id):(b.label||"—");
const canRooms = () => isAdmin()||["secretariat","gestion"].includes(S.me.role);
const slotValid = (s,d) => (!s.valid_from||s.valid_from<=d)&&(!s.valid_to||s.valid_to>=d);
function roomDay(roomId,d){
  const dow=isoDow(d), bks=(S.rbook||[]).filter(b=>b.room_id===roomId&&b.on_date===d);
  const over=(a,b)=>tmin(a.starts)<tmin(b.ends)&&tmin(b.starts)<tmin(a.ends);
  const usual=(S.rslots||[]).filter(s=>s.room_id===roomId&&s.weekday===dow&&slotValid(s,d))
    .map(s=>({...s,type:"usual",off:bks.some(b=>over(s,b))}));
  return [...usual,...bks.map(b=>({...b,type:b.kind==="free"?"free":"exc"}))].sort((a,b)=>tmin(a.starts)-tmin(b.starts));
}
async function loadBookingsFrom(d){ const from=addDays(d,-7); if(S.rbookFrom&&from>=S.rbookFrom) return;
  const {data}=await sb.from("room_bookings").select("*").gte("on_date",from).order("on_date").limit(3000); S.rbook=data||[]; S.rbookFrom=from; }

/* ----- Où est le matériel (migration 094) ----- */
async function loadEquip(){ const r=await sb.from("equipment").select("*").order("name"); S.equipOk=!r.error; S.equip=r.error?[]:(r.data||[]); S.equipLoaded=true; if(S.equipOk) equipRtStart(); }
let equipCh=null;
function equipRtStart(){ if(equipCh) return; try{ equipCh=sb.channel("equip").on("postgres_changes",{event:"*",schema:"public",table:"equipment"},async()=>{ await loadEquip(); if(S.cscreen==="equip") render(); }).subscribe(); }catch(e){} }
function myRoomNow(){
  const d=todayISO(), now=new Date(), t=now.getHours()*60+now.getMinutes(); let best=null;
  for(const r of (S.rooms||[]).filter(x=>x.active)){ for(const e of roomDay(r.id,d)){ if(e.user_id!==S.me.id||e.type==="free"||e.off) continue;
    const cover=tmin(e.starts)<=t&&t<tmin(e.ends); if(cover) return r.name; if(!best) best=r.name; } }
  return best;
}
const eqHome = e => e.home_location||"";
const eqAway = e => !!e.holder_id || (e.location||"")!==(e.home_location||"");
function equipStatusHTML(e){
  if(!eqAway(e)) return eqHome(e)?`<span class="eqok">📍 À sa place : <b>${esc(eqHome(e))}</b></span>`:`<span class="eqnone">Place habituelle non indiquée : touchez le crayon pour l'ajouter</span>`;
  const who=e.holder_id?(e.holder_id===S.me.id?"chez vous":`chez ${esc(staffName(e.holder_id))}`):"";
  const since=e.moved_at?` · depuis ${new Date(e.moved_at).toDateString()===new Date().toDateString()?new Date(e.moved_at).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"}):fmtDate(e.moved_at.slice(0,10))}`:"";
  return `<span class="eqaway">🧳 ${who}${e.location?`${who?" · ":""}<b>${esc(e.location)}</b>`:""}${since}</span>`;
}
function equipHTML(){
  const head=`<div class="chead"><div><h1>Où est le matériel</h1><p>Le matériel partagé du centre : qui l'a et dans quel local. Touchez « Chez moi » quand vous le prenez, « Rangé » quand vous le remettez à sa place.</p></div></div>`;
  if(!S.equipLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(!S.equipOk) return head+`<div class="empty">Cette fonction nécessite la migration 094 dans Supabase.</div>`;
  const E=S.eq||(S.eq={edit:null,add:false}), room=myRoomNow();
  const list=(S.equip||[]).map(e=>E.edit===e.id?`<div class="eqrow edit"><div class="row2"><label class="fld">Nom<input type="text" id="eq-n" maxlength="80" value="${esc(e.name)}"></label><label class="fld">Place habituelle<input type="text" id="eq-h" maxlength="80" value="${esc(e.home_location||"")}" placeholder="Ex. armoire du local 2"></label></div>
      <label class="fld">Remarque (facultatif)<input type="text" id="eq-x" maxlength="200" value="${esc(e.note||"")}" placeholder="Ex. électrodes dans la boîte bleue"></label>
      <div class="btnrow"><button type="button" class="btn" data-eqsave="${e.id}">Enregistrer</button><button type="button" class="btn ghost danger" data-eqdel="${e.id}">Supprimer</button><button type="button" class="btn ghost" data-eqx>Annuler</button></div></div>`
    :`<div class="eqrow${eqAway(e)?" away":""}"><div class="eqmain"><b>${esc(e.name)}</b>${equipStatusHTML(e)}${e.note?`<small>${esc(e.note)}</small>`:""}</div>
      <div class="eqacts">${e.holder_id===S.me.id?"":`<button type="button" class="btn small" data-eqtake="${e.id}">Chez moi</button>`}${eqAway(e)?`<button type="button" class="btn ghost small" data-eqback="${e.id}">Rangé</button>`:""}<button type="button" class="iconbtn" data-eqedit="${e.id}" aria-label="Modifier ${esc(e.name)}">${SI.pencil||"✏️"}</button></div></div>`).join("");
  return head+`<p class="hint eqroom">${room?`Votre local en ce moment, d'après les Locaux : <b>${esc(room)}</b>.`:`Aucun local ne vous est attribué en ce moment dans « Locaux » : l'app vous demandera où vous êtes.`}</p>
    <div class="eqlist">${list||`<div class="empty">Aucun matériel pour l'instant.</div>`}</div>
    ${E.add?`<section class="card"><h3>Ajouter du matériel</h3><div class="row2"><label class="fld">Nom<input type="text" id="eq-nn" maxlength="80" placeholder="Ex. Spiromètre"></label><label class="fld">Place habituelle (facultatif)<input type="text" id="eq-nh" maxlength="80" placeholder="Ex. armoire du local 2"></label></div>
      <div class="btnrow"><button type="button" class="btn" id="eq-addok">Ajouter</button><button type="button" class="btn ghost" id="eq-addx">Annuler</button></div></section>`
      :`<div class="btnrow"><button type="button" class="btn ghost" id="eq-add">＋ Ajouter du matériel</button></div>`}`;
}
function equipWhere(e,onDone){
  const rooms=(S.rooms||[]).filter(r=>r.active), def=myRoomNow()||"";
  tMsgDialog(`Où se trouve « ${esc(e.name)} » ?`,`<label class="fld">Local${rooms.length?`<select id="eqw-s"><option value="">Autre (à écrire)</option>${rooms.map(r=>`<option ${r.name===def?"selected":""}>${esc(r.name)}</option>`).join("")}</select>`:""}</label>
    <label class="fld" id="eqw-tl" ${rooms.length&&def?"hidden":""}>Lieu<input type="text" id="eqw-t" maxlength="80" placeholder="Ex. bureau du Dr X, salle d'attente"></label>`,"Enregistrer","",async v=>{
    const sel=v.querySelector("#eqw-s"), txt=v.querySelector("#eqw-t").value.trim(), where=(sel&&sel.value)||txt;
    if(!where){ toast("Indiquez où se trouve le matériel."); return false; }
    return await onDone(where); });
  const sel=document.querySelector("#eqw-s"); if(sel) sel.onchange=()=>{ document.querySelector("#eqw-tl").hidden=!!sel.value; };
}
function bindEquip(){
  if(!S.equipLoaded){ loadEquip().then(()=>{ if(S.cscreen==="equip") render(); }); if(!S.orgLoaded&&typeof loadOrg==="function") loadOrg().then(()=>{ if(S.cscreen==="equip") render(); }); return; }
  const E=S.eq||(S.eq={edit:null,add:false}), byId=id=>(S.equip||[]).find(x=>x.id===+id);
  const save=async(id,patch,msg)=>{ if(await run(()=>sb.from("equipment").update(patch).eq("id",+id),msg)){ await loadEquip(); render(); return true; } return false; };
  $$("[data-eqtake]").forEach(b=>b.onclick=()=>{ const e=byId(b.dataset.eqtake), room=myRoomNow();
    if(room) return save(e.id,{holder_id:S.me.id,location:room},`${e.name} : chez vous (${room})`);
    equipWhere(e,where=>save(e.id,{holder_id:S.me.id,location:where},`${e.name} : chez vous (${where})`)); });
  $$("[data-eqback]").forEach(b=>b.onclick=()=>{ const e=byId(b.dataset.eqback);
    if(e.home_location) return save(e.id,{holder_id:null,location:e.home_location},`${e.name} : rangé`);
    equipWhere(e,where=>save(e.id,{holder_id:null,location:where},`${e.name} : rangé`)); });
  $$("[data-eqedit]").forEach(b=>b.onclick=()=>{ E.edit=+b.dataset.eqedit; render(); });
  $$("[data-eqx]").forEach(b=>b.onclick=()=>{ E.edit=null; render(); });
  $$("[data-eqsave]").forEach(b=>b.onclick=async()=>{ const e=byId(b.dataset.eqsave), n=$("#eq-n").value.trim(), h=$("#eq-h").value.trim()||null, x=$("#eq-x").value.trim()||null;
    if(!n) return toast("Le nom ne peut pas être vide.");
    const patch={name:n,home_location:h,note:x}; if(!eqAway(e)) patch.location=h;
    if(await save(e.id,patch,"Enregistré")){ E.edit=null; render(); } });
  $$("[data-eqdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ce matériel ?")) return;
    if(await run(()=>sb.from("equipment").delete().eq("id",+b.dataset.eqdel),"Matériel supprimé")){ E.edit=null; await loadEquip(); render(); } });
  const add=$("#eq-add"); if(add) add.onclick=()=>{ E.add=true; render(); $("#eq-nn")?.focus(); };
  const ax=$("#eq-addx"); if(ax) ax.onclick=()=>{ E.add=false; render(); };
  const ok=$("#eq-addok"); if(ok) ok.onclick=async()=>{ const n=$("#eq-nn").value.trim(), h=$("#eq-nh").value.trim()||null; if(!n) return toast("Indiquez le nom du matériel.");
    if(await run(()=>sb.from("equipment").insert({name:n,home_location:h,location:h}),`${n} ajouté`)){ E.add=false; await loadEquip(); render(); } };
}
function roomsHTML(){
  const head=`<div class="chead"><div><h1>Locaux</h1><p>Qui occupe quel local, jour par jour : l'occupation habituelle (chaque semaine) et les changements exceptionnels.</p></div></div>`;
  if(!S.orgLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(S.orgOk===false) return head+orgMissing();
  const R=S.rm||(S.rm={tab:"day",date:todayISO(),form:null,sel:null});
  const rooms=(S.rooms||[]).filter(r=>r.active);
  const tabs=`<div class="seg" role="group" aria-label="Vue"><button type="button" data-rmtab="day" aria-pressed="${R.tab==="day"}">📅 Par jour</button><button type="button" data-rmtab="week" aria-pressed="${R.tab==="week"}">🔁 Habituel</button>${canRooms()?`<button type="button" data-rmtab="manage" aria-pressed="${R.tab==="manage"}">⚙️ Liste des locaux</button>`:""}</div>`;
  if(!rooms.length&&R.tab!=="manage") return head+tabs+`<div class="empty">Aucun local pour l'instant. ${canRooms()?`<button type="button" class="linkbtn" data-rmtab="manage">Ajouter les locaux du centre</button>`:"Le secrétariat ou l'administrateur peut les ajouter."}</div>`;
  const F=R.form;
  const form=F?`<section class="card rmform"><h3>${F.type==="usual"?(F.id?"Modifier l'occupation habituelle":"Occupation habituelle"):F.kind==="free"?"Libérer un créneau":"Réservation exceptionnelle"}</h3>
    <div class="row2"><label class="fld">Local<select id="rm-room">${rooms.map(r=>`<option value="${r.id}" ${+F.room===r.id?"selected":""}>${esc(r.name)}</option>`).join("")}</select></label>
    ${F.type==="usual"?`<label class="fld">Jour<select id="rm-dow">${RM_DAYS.map((d,i)=>`<option value="${i+1}" ${+F.dow===i+1?"selected":""}>${d}</option>`).join("")}</select></label>`:`<label class="fld">Date<input type="date" id="rm-date" value="${esc(F.date)}"></label>`}</div>
    <div class="row2"><label class="fld">De<input type="time" id="rm-s" step="900" value="${esc(F.starts)}"></label><label class="fld">À<input type="time" id="rm-e" step="900" value="${esc(F.ends)}"></label></div>
    ${F.kind==="free"?"":`<div class="row2"><label class="fld">Qui ?<select id="rm-u"><option value="">Autre (à écrire)</option>${staffOpts(F.user)}</select></label>${F.user?"":`<label class="fld">Nom<input type="text" id="rm-l" maxlength="60" value="${esc(F.label||"")}" placeholder="Ex. Whisper Audition"></label>`}</div>`}
    ${F.type==="usual"?`<div class="row2"><label class="fld">À partir du (facultatif)<input type="date" id="rm-from" value="${esc(F.from||"")}"></label><label class="fld">Jusqu'au (facultatif)<input type="date" id="rm-to" value="${esc(F.to||"")}"></label></div>`
      :`<label class="fld">Remarque (facultatif)<input type="text" id="rm-n" maxlength="200" value="${esc(F.note||"")}" placeholder="${F.kind==="free"?"Ex. Dr X en congé":"Ex. remplacement"}"></label>`}
    <div class="btnrow"><button type="button" class="btn" id="rm-save">Enregistrer</button>${F.id?`<button type="button" class="btn ghost danger" id="rm-del">Supprimer</button>`:""}<button type="button" class="btn ghost" id="rm-x">Annuler</button></div></section>`:"";
  let body="";
  if(R.tab==="day"){
    const d=R.date, all=rooms.flatMap(r=>roomDay(r.id,d)), h0=Math.min(8,...all.map(b=>Math.floor(tmin(b.starts)/60))), h1=Math.max(19,...all.map(b=>Math.ceil(tmin(b.ends)/60))), span=(h1-h0)*60;
    const pos=b=>`left:${((tmin(b.starts)-h0*60)/span*100).toFixed(2)}%;width:${((tmin(b.ends)-tmin(b.starts))/span*100).toFixed(2)}%`;
    const block=b=>`<button type="button" class="rmb ${b.type}${b.off?" off":""}" style="${pos(b)};${b.type==="free"?"":`background:${rmColor(b.user_id||b.label)}`}" data-rmb="${b.type}:${b.id}" title="${esc(`${hmT(b.starts)} – ${hmT(b.ends)} · ${b.type==="free"?"libéré":rmWho(b)}${b.type==="exc"?" (exceptionnel)":b.off?" (remplacé ce jour-là)":""}${b.note?" · "+b.note:""}`)}">
      <b>${b.type==="free"?"Libéré":esc(rmWho(b))}</b><small>${hmT(b.starts)}–${hmT(b.ends)}${b.type==="exc"?" · exceptionnel":""}</small></button>`;
    const mineToday=rooms.flatMap(r=>roomDay(r.id,d).filter(b=>b.user_id===S.me.id&&b.type!=="free"&&!b.off).map(b=>`<b>${esc(r.name)}</b> de ${hmT(b.starts)} à ${hmT(b.ends)}`));
    body=`<div class="rmnav"><button type="button" class="btn ghost" data-rmday="-1" aria-label="Jour précédent">‹</button><input type="date" id="rm-day" value="${d}" aria-label="Jour"><button type="button" class="btn ghost" data-rmday="1" aria-label="Jour suivant">›</button>${d!==todayISO()?`<button type="button" class="linkbtn" data-rmday="0">Aujourd'hui</button>`:""}<b class="rmdl">${dLong(d).replace(/^./,c=>c.toUpperCase())}</b>
      <span class="rmadd"><button type="button" class="btn" data-rmnew="exc">＋ Réserver</button><button type="button" class="btn ghost" data-rmnew="free">Libérer un créneau</button></span></div>
      ${mineToday.length?`<p class="rmme">🚪 Vous : ${mineToday.join(" · ")}</p>`:""}
      <div class="rmgrid"><div class="rmrow rmhead"><span></span><div class="rmtrack">${Array.from({length:h1-h0+1},(_,i)=>`<i style="left:${(i*60/span*100).toFixed(2)}%">${h0+i} h</i>`).join("")}</div></div>
      ${rooms.map(r=>`<div class="rmrow"><span class="rmname"><b>${esc(r.name)}</b>${r.note?`<small>${esc(r.note)}</small>`:""}</span><div class="rmtrack">${Array.from({length:h1-h0},(_,i)=>`<em style="left:${(i*60/span*100).toFixed(2)}%"></em>`).join("")}${roomDay(r.id,d).map(block).join("")||""}</div></div>`).join("")}</div>
      <p class="hint">Couleur pleine : occupation habituelle. Bord pointillé : exceptionnel. Hachuré : créneau libéré ce jour-là. Touchez un créneau pour le modifier.</p>`;
  } else if(R.tab==="week"){
    body=`<div class="btnrow" style="margin:0 0 10px"><button type="button" class="btn" data-rmnew="usual">＋ Ajouter une occupation habituelle</button></div>
      <div class="rmweek">${rooms.map(r=>`<section class="card"><h3>${esc(r.name)}</h3>${[1,2,3,4,5,6].map(dw=>{ const L=(S.rslots||[]).filter(s=>s.room_id===r.id&&s.weekday===dw).sort((a,b)=>tmin(a.starts)-tmin(b.starts));
        return `<div class="rmwd"><span>${RM_DAYS[dw-1]}</span><div>${L.map(s=>`<button type="button" class="rmchip" style="background:${rmColor(s.user_id||s.label)}" data-rmb="usual:${s.id}">${hmT(s.starts)}–${hmT(s.ends)} · <b>${esc(rmWho(s))}</b>${s.valid_from||s.valid_to?` <small>(${s.valid_from?"dès "+dShort(s.valid_from):""}${s.valid_to?" jusqu'au "+dShort(s.valid_to):""})</small>`:""}</button>`).join("")||`<small class="hint">libre</small>`}</div></div>`; }).join("")}</section>`).join("")}</div>`;
  } else {
    body=`<section class="card"><h3>Locaux du centre</h3>${(S.rooms||[]).map((r,i)=>`<div class="rmman${r.active?"":" off"}"><input type="text" data-rmname="${r.id}" maxlength="60" value="${esc(r.name)}" aria-label="Nom du local"><input type="text" data-rmnote="${r.id}" maxlength="200" value="${esc(r.note||"")}" placeholder="Remarque (ex. échographe, lavabo)" aria-label="Remarque">
      <button type="button" class="mini ghostmini" data-rmup="${r.id}" ${i?"":"disabled"} aria-label="Monter">↑</button><button type="button" class="mini ghostmini" data-rmact="${r.id}">${r.active?"Masquer":"Réactiver"}</button><button type="button" class="linkbtn tdel" data-rmdel="${r.id}">Supprimer</button></div>`).join("")||`<p class="hint">Aucun local.</p>`}
      <div class="rmman"><input type="text" id="rm-newname" maxlength="60" placeholder="Nom du nouveau local (ex. Local 3)"><button type="button" class="btn" id="rm-newadd">＋ Ajouter</button></div>
      <p class="hint">Les noms se modifient directement (enregistré en quittant le champ). Supprimer un local efface aussi ses occupations.</p></section>`;
  }
  return head+tabs+form+body;
}
function bindRooms(){
  if(!S.orgLoaded&&!S.orgLoading){ S.orgLoading=true; loadOrg().catch(e=>{ console.error(e); S.orgOk=false; S.orgLoaded=true; }).finally(()=>{ S.orgLoading=false; softRender("rooms"); }); return; }
  const R=S.rm; if(!R) return;
  $$("[data-rmtab]").forEach(b=>b.onclick=()=>{ R.tab=b.dataset.rmtab; R.form=null; render(); });
  const setDay=async d=>{ R.date=d; await loadBookingsFrom(d); render(); };
  $$("[data-rmday]").forEach(b=>b.onclick=()=>setDay(+b.dataset.rmday?addDays(R.date,+b.dataset.rmday):todayISO()));
  const di=$("#rm-day"); if(di) di.onchange=()=>{ if(di.value) setDay(di.value); };
  const firstRoom=(S.rooms||[]).find(r=>r.active)?.id;
  $$("[data-rmnew]").forEach(b=>b.onclick=()=>{ const t=b.dataset.rmnew;
    R.form=t==="usual"?{type:"usual",room:firstRoom,dow:isoDow(R.date)>6?1:isoDow(R.date),starts:"09:00",ends:"13:00",user:S.me.id,label:"",from:"",to:""}
                      :{type:"booking",kind:t==="free"?"free":"booking",room:firstRoom,date:R.date,starts:"09:00",ends:"13:00",user:t==="free"?"":S.me.id,label:"",note:""};
    render(); scrollTo(0,0); });
  $$("[data-rmb]").forEach(b=>b.onclick=()=>{ const [t,id]=b.dataset.rmb.split(":");
    if(t==="usual"){ const s=S.rslots.find(x=>x.id===+id); if(!s) return;
      if(R.tab==="day"&&!s.off){ R.form={type:"booking",kind:"free",room:s.room_id,date:R.date,starts:s.starts.slice(0,5),ends:s.ends.slice(0,5),user:"",label:"",note:"",fromSlot:s.id}; }
      else R.form={type:"usual",id:s.id,room:s.room_id,dow:s.weekday,starts:s.starts.slice(0,5),ends:s.ends.slice(0,5),user:s.user_id||"",label:s.label||"",from:s.valid_from||"",to:s.valid_to||""}; }
    else { const k=S.rbook.find(x=>x.id===+id); if(!k) return; R.form={type:"booking",id:k.id,kind:k.kind,room:k.room_id,date:k.on_date,starts:k.starts.slice(0,5),ends:k.ends.slice(0,5),user:k.user_id||"",label:k.label||"",note:k.note||""}; }
    render(); scrollTo(0,0); });
  const F=R.form;
  if(F){
    const keep=()=>{ F.room=$("#rm-room").value; if($("#rm-dow")) F.dow=$("#rm-dow").value; if($("#rm-date")) F.date=$("#rm-date").value; F.starts=$("#rm-s").value; F.ends=$("#rm-e").value;
      if($("#rm-u")) F.user=$("#rm-u").value; if($("#rm-l")) F.label=$("#rm-l").value; if($("#rm-from")) F.from=$("#rm-from").value; if($("#rm-to")) F.to=$("#rm-to").value; if($("#rm-n")) F.note=$("#rm-n").value; };
    $$(".rmform input,.rmform select").forEach(el=>{ el.oninput=el.onchange=keep; }); const u=$("#rm-u"); if(u) u.onchange=()=>{ keep(); render(); };
    $("#rm-x").onclick=()=>{ R.form=null; render(); };
    const del=$("#rm-del"); if(del) del.onclick=async()=>{ if(!confirmInline(del,"Supprimer ?")) return; const tbl=F.type==="usual"?"room_slots":"room_bookings";
      if(await run(()=>sb.from(tbl).delete().eq("id",F.id),"Supprimé")){ R.form=null; await loadOrg(); await loadBookingsFrom(R.date); render(); } };
    $("#rm-save").onclick=async e=>{ keep();
      if(!F.starts||!F.ends||F.ends<=F.starts) return toast("L'heure de fin doit être après l'heure de début.");
      if(F.kind!=="free"&&!F.user&&!(F.label||"").trim()) return toast("Indiquez qui occupe le local.");
      if(F.type!=="usual"&&!F.date) return toast("Choisissez la date.");
      e.target.disabled=true;
      const row=F.type==="usual"?{room_id:+F.room,weekday:+F.dow,starts:F.starts,ends:F.ends,user_id:F.user||null,label:F.user?null:(F.label||"").trim()||null,valid_from:F.from||null,valid_to:F.to||null}
        :{room_id:+F.room,on_date:F.date,starts:F.starts,ends:F.ends,kind:F.kind,user_id:F.kind==="free"?null:F.user||null,label:F.kind==="free"||F.user?null:(F.label||"").trim()||null,note:(F.note||"").trim()||null};
      const tbl=F.type==="usual"?"room_slots":"room_bookings";
      const ok=F.id?await run(()=>sb.from(tbl).update(row).eq("id",F.id),"Enregistré"):await run(()=>sb.from(tbl).insert(row),F.kind==="free"?"Créneau libéré ce jour-là":"Enregistré");
      if(ok){ if(F.type!=="usual") R.date=F.date; R.form=null; await loadOrg(); await loadBookingsFrom(R.date); render(); } else e.target.disabled=false; };
  }
  // gestion des locaux
  $$("[data-rmname]").forEach(i=>i.onchange=async()=>{ const v=i.value.trim(); if(!v) return toast("Le nom ne peut pas être vide."); await run(()=>sb.from("rooms").update({name:v}).eq("id",+i.dataset.rmname),"Nom enregistré"); const r=S.rooms.find(x=>x.id===+i.dataset.rmname); if(r) r.name=v; });
  $$("[data-rmnote]").forEach(i=>i.onchange=async()=>{ await run(()=>sb.from("rooms").update({note:i.value.trim()||null}).eq("id",+i.dataset.rmnote),"Enregistré"); const r=S.rooms.find(x=>x.id===+i.dataset.rmnote); if(r) r.note=i.value.trim()||null; });
  $$("[data-rmact]").forEach(b=>b.onclick=async()=>{ const r=S.rooms.find(x=>x.id===+b.dataset.rmact); if(await run(()=>sb.from("rooms").update({active:!r.active}).eq("id",r.id),r.active?"Local masqué":"Local réactivé")){ r.active=!r.active; render(); } });
  $$("[data-rmup]").forEach(b=>b.onclick=async()=>{ const L=S.rooms, i=L.findIndex(x=>x.id===+b.dataset.rmup); if(i<1) return; [L[i-1],L[i]]=[L[i],L[i-1]];
    await Promise.all(L.map((r,n)=>{ r.sort_order=n; return sb.from("rooms").update({sort_order:n}).eq("id",r.id); })); render(); });
  $$("[data-rmdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer le local ?")) return; if(await run(()=>sb.from("rooms").delete().eq("id",+b.dataset.rmdel),"Local supprimé")){ await loadOrg(); render(); } });
  const na=$("#rm-newadd"); if(na) na.onclick=async()=>{ const v=$("#rm-newname").value.trim(); if(!v) return toast("Donnez un nom au local.");
    if(await run(()=>sb.from("rooms").insert({name:v,sort_order:(S.rooms||[]).length}),"Local ajouté")){ await loadOrg(); render(); $("#rm-newname")?.focus(); } };
}

/* =====================================================================
   CHECKLISTS
   ===================================================================== */
const CL_SCHED={daily:"Chaque jour",weekly:"Chaque semaine",monthly:"Chaque mois"};
const clPeriod = (t,d=todayISO()) => t.schedule==="weekly"?mondayOf(d):t.schedule==="monthly"?d.slice(0,8)+"01":d;
const clRun = (t,p) => (S.clruns||[]).find(r=>r.template_id===t.id&&r.period===p);
const clDone = (t,r) => (t.items||[]).filter(i=>r&&r.vals&&r.vals[i.id]).length;
const clTempBad = (i,v) => i.kind==="temp"&&v!=null&&v!==""&&((i.min!=null&&+v<i.min)||(i.max!=null&&+v>i.max));
function clAlerts(){ const out=[]; for(const t of (S.cltpl||[]).filter(x=>x.active)){ const r=clRun(t,clPeriod(t)); if(!r) continue;
  for(const i of t.items) if(clTempBad(i,r.vals?.[i.id]?.v)) out.push(`${t.title} : ${i.label.replace(/\s*\(°C\)/,"")} ${r.vals[i.id].v} °C`); } return out; }
function checklistsHTML(){
  const head=`<div class="chead"><div><h1>Checklists</h1><p>Ouverture, fermeture et contrôles réguliers : chacun coche ce qu'il a fait, l'heure et le nom sont notés.</p></div></div>`;
  if(!S.orgLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(S.orgOk===false) return head+orgMissing();
  const C=S.cl||(S.cl={tab:"today",edit:null}), T=(S.cltpl||[]).filter(t=>t.active), td=todayISO();
  const tabs=`<div class="seg" role="group" aria-label="Vue"><button type="button" data-cltab="today" aria-pressed="${C.tab==="today"}">À faire</button><button type="button" data-cltab="hist" aria-pressed="${C.tab==="hist"}">Historique</button>${canRooms()?`<button type="button" data-cltab="manage" aria-pressed="${C.tab==="manage"}">⚙️ Modifier les listes</button>`:""}</div>`;
  if(C.tab==="today"){
    return head+tabs+`<div class="clgrid">${T.map(t=>{ const p=clPeriod(t), r=clRun(t,p), n=clDone(t,r), m=t.items.length;
      return `<section class="card clcard${n>=m?" done":""}"><header><h3>${n>=m?"✅":"☑️"} ${esc(t.title)}</h3><span class="clprog"><b>${n}/${m}</b><small>${t.schedule==="daily"?"aujourd'hui":t.schedule==="weekly"?"semaine du "+dShort(p):"mois de "+new Date(p+"T12:00").toLocaleDateString(LOC,{month:"long"})}</small></span></header>
        <div class="clbar"><i style="width:${Math.round(n/m*100)}%"></i></div>
        ${t.items.map(i=>{ const v=r?.vals?.[i.id]; const bad=clTempBad(i,v?.v);
          return `<div class="clit${v?" on":""}${bad?" bad":""}">${i.kind==="temp"?`<span class="cltemp"><input type="number" step="0.1" inputmode="decimal" data-clv="${t.id}:${i.id}" value="${v?esc(String(v.v)):""}" aria-label="${esc(i.label)}"><i>°C</i></span>`:`<button type="button" class="clck" data-clc="${t.id}:${i.id}" aria-pressed="${!!v}" aria-label="${esc(i.label)}">${v?"✓":""}</button>`}
            <div><span>${esc(i.label)}</span>${v?`<small>${esc(whoS(v.by))} · ${new Date(v.at).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"})}${t.schedule!=="daily"?" le "+fmtDate(v.at):""}</small>`:""}${bad?`<small class="clbad">⚠️ En dehors de ${i.min} à ${i.max} °C : prévenez le responsable des vaccins et notez ce qui a été fait.</small>`:i.kind==="temp"&&i.min!=null?`<small>Normal : ${i.min} à ${i.max} °C</small>`:""}</div></div>`; }).join("")}
        <label class="fld clnote">Remarque<input type="text" data-cln="${t.id}" maxlength="1000" value="${esc(r?.note||"")}" placeholder="Ex. ampoule à changer dans le local 2"></label></section>`; }).join("")||`<div class="empty">Aucune checklist.</div>`}</div>`;
  }
  if(C.tab==="hist"){
    const days=Array.from({length:14},(_,i)=>addDays(td,-i));
    return head+tabs+T.map(t=>{ const periods=t.schedule==="daily"?days:t.schedule==="weekly"?[...new Set(days.map(mondayOf))]:[...new Set(days.map(d=>d.slice(0,8)+"01"))];
      const temps=t.items.filter(i=>i.kind==="temp");
      return `<section class="card"><h3>${esc(t.title)}</h3><div class="clhist">${periods.map(p=>{ const r=clRun(t,p), n=clDone(t,r), m=t.items.length;
        return `<div class="clh ${n>=m?"ok":n?"part":"none"}"><b>${t.schedule==="daily"?new Date(p+"T12:00").toLocaleDateString(LOC,{weekday:"short",day:"numeric"}):dShort(p)}</b><span>${n>=m?"✓":n?`${n}/${m}`:"–"}</span>${temps.map(i=>{ const v=r?.vals?.[i.id]?.v; return v!=null?`<small class="${clTempBad(i,v)?"clbad":""}">${v} °C</small>`:""; }).join("")}${r?.note?`<small title="${esc(r.note)}">💬</small>`:""}</div>`; }).join("")}</div></section>`; }).join("");
  }
  const E=C.edit;
  return head+tabs+(E?`<section class="card clform"><h3>${E.id?"Modifier la checklist":"Nouvelle checklist"}</h3>
    <div class="row2"><label class="fld">Titre<input type="text" id="cl-t" maxlength="80" value="${esc(E.title)}"></label><label class="fld">Fréquence<select id="cl-s">${Object.entries(CL_SCHED).map(([k,l])=>`<option value="${k}" ${E.schedule===k?"selected":""}>${l}</option>`).join("")}</select></label></div>
    <p class="fldl">Points à cocher</p>${E.items.map((i,n)=>`<div class="clie"><input type="text" data-cli="${n}" maxlength="120" value="${esc(i.label)}" placeholder="Ex. Alarme désactivée"><select data-clk="${n}"><option value="check" ${i.kind!=="temp"?"selected":""}>Case à cocher</option><option value="temp" ${i.kind==="temp"?"selected":""}>Température</option></select>${i.kind==="temp"?`<input type="number" data-clmin="${n}" value="${i.min??2}" aria-label="Minimum" title="Minimum °C"><input type="number" data-clmax="${n}" value="${i.max??8}" aria-label="Maximum" title="Maximum °C">`:""}<button type="button" class="linkbtn tdel" data-clix="${n}">Retirer</button></div>`).join("")}
    ${E.items.length<30?`<button type="button" class="btn ghost" id="cl-iadd">＋ Ajouter un point</button>`:""}
    <div class="btnrow"><button type="button" class="btn" id="cl-save">Enregistrer</button><button type="button" class="btn ghost" id="cl-x">Annuler</button>${E.id?`<button type="button" class="linkbtn tdel" id="cl-arch">Archiver cette checklist</button>`:""}</div></section>`
    :`<div class="btnrow" style="margin:0 0 10px"><button type="button" class="btn" id="cl-new">＋ Nouvelle checklist</button></div>${T.map(t=>`<section class="card"><header class="clmh"><h3>${esc(t.title)}</h3><span class="hint">${CL_SCHED[t.schedule]} · ${t.items.length} points</span><button type="button" class="linkbtn" data-cledit="${t.id}">Modifier</button></header></section>`).join("")}`);
}
function bindChecklists(){
  if(!S.orgLoaded&&!S.orgLoading){ S.orgLoading=true; loadOrg().catch(e=>{ console.error(e); S.orgOk=false; S.orgLoaded=true; }).finally(()=>{ S.orgLoading=false; softRender("checklists"); }); return; }
  const C=S.cl; if(!C) return;
  $$("[data-cltab]").forEach(b=>b.onclick=()=>{ C.tab=b.dataset.cltab; C.edit=null; render(); });
  const set=async(tid,item,value,note)=>{ const t=S.cltpl.find(x=>x.id===tid), p=clPeriod(t);
    const {error}=await sb.rpc("checklist_set",{p_template:tid,p_period:p,p_item:item,p_value:value,p_note:note??null}); if(error){ toast(frError(error)); return false; }
    let r=clRun(t,p); if(!r){ r={template_id:tid,period:p,vals:{},note:null}; S.clruns.push(r); }
    if(item){ if(value===null||value===false) delete r.vals[item]; else r.vals[item]={v:value,by:S.me.id,at:new Date().toISOString()}; }
    if(note!=null) r.note=note||null; return true; };
  $$("[data-clc]").forEach(b=>b.onclick=async()=>{ const [t,i]=b.dataset.clc.split(":"), on=b.getAttribute("aria-pressed")!=="true"; b.disabled=true; const tt=S.cltpl.find(x=>x.id===+t), before=clDone(tt,clRun(tt,clPeriod(tt)));
    if(await set(+t,i,on?true:null)){ render(); if(on&&before<tt.items.length&&clDone(tt,clRun(tt,clPeriod(tt)))>=tt.items.length) joyCelebrate(`✅ ${tt.title} : tout est coché, merci !`); } else b.disabled=false; });
  $$("[data-clv]").forEach(inp=>inp.onchange=async()=>{ const [t,i]=inp.dataset.clv.split(":"), v=inp.value.trim().replace(",","."); if(v!==""&&isNaN(+v)) return toast("Indiquez un nombre.");
    if(await set(+t,i,v===""?null:+v)){ const tt=S.cltpl.find(x=>x.id===+t), it=tt.items.find(x=>x.id===i); if(clTempBad(it,v)) toast("⚠️ Température en dehors des normes"); render(); } });
  $$("[data-cln]").forEach(inp=>inp.onchange=async()=>{ if(await set(+inp.dataset.cln,null,null,inp.value.trim())) toast("Remarque enregistrée"); });
  const nw=$("#cl-new"); if(nw) nw.onclick=()=>{ C.edit={id:null,title:"",schedule:"daily",items:[{label:"",kind:"check"}]}; render(); $("#cl-t")?.focus(); };
  $$("[data-cledit]").forEach(b=>b.onclick=()=>{ const t=S.cltpl.find(x=>x.id===+b.dataset.cledit); C.edit={id:t.id,title:t.title,schedule:t.schedule,items:JSON.parse(JSON.stringify(t.items))}; render(); });
  const E=C.edit; if(!E) return;
  const keep=()=>{ E.title=$("#cl-t").value; E.schedule=$("#cl-s").value; $$("[data-cli]").forEach(i=>E.items[+i.dataset.cli].label=i.value);
    $$("[data-clmin]").forEach(i=>E.items[+i.dataset.clmin].min=i.value===""?null:+i.value); $$("[data-clmax]").forEach(i=>E.items[+i.dataset.clmax].max=i.value===""?null:+i.value); };
  $$(".clform input,.clform select").forEach(el=>el.oninput=keep);
  $$("[data-clk]").forEach(s=>s.onchange=()=>{ keep(); const it=E.items[+s.dataset.clk]; it.kind=s.value; if(s.value==="temp"){ it.min=it.min??2; it.max=it.max??8; } render(); });
  $$("[data-clix]").forEach(b=>b.onclick=()=>{ keep(); E.items.splice(+b.dataset.clix,1); render(); });
  const ia=$("#cl-iadd"); if(ia) ia.onclick=()=>{ keep(); E.items.push({label:"",kind:"check"}); render(); $$("[data-cli]").slice(-1)[0]?.focus(); };
  $("#cl-x").onclick=()=>{ C.edit=null; render(); };
  const ar=$("#cl-arch"); if(ar) ar.onclick=async()=>{ if(!confirmInline(ar,"Archiver ?")) return; if(await run(()=>sb.from("checklist_templates").update({active:false}).eq("id",E.id),"Checklist archivée (l'historique est gardé)")){ C.edit=null; await loadOrg(); render(); } };
  $("#cl-save").onclick=async e=>{ keep(); const items=E.items.filter(i=>i.label.trim()).map((i,n)=>({id:i.id||("i"+Date.now().toString(36)+n),label:i.label.trim(),kind:i.kind==="temp"?"temp":"check",...(i.kind==="temp"?{min:i.min??null,max:i.max??null}:{})}));
    if(!E.title.trim()) return toast("Donnez un titre."); if(!items.length) return toast("Ajoutez au moins un point.");
    e.target.disabled=true; const row={title:E.title.trim(),schedule:E.schedule,items};
    const ok=E.id?await run(()=>sb.from("checklist_templates").update(row).eq("id",E.id),"Checklist enregistrée"):await run(()=>sb.from("checklist_templates").insert({...row,sort_order:(S.cltpl||[]).length+1}),"Checklist créée");
    if(ok){ C.edit=null; await loadOrg(); render(); } else e.target.disabled=false; };
}

/* =====================================================================
   RÉUNIONS D'ÉQUIPE : ordre du jour et procès-verbal
   ===================================================================== */
const mtNext = (g=null) => (S.meetings||[]).filter(m=>!m.closed_at&&(m.group_id??null)===g).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at))[0]||null;
const mgName = g => g?((S.mgroups||[]).find(x=>x.id===g)?.name||"Groupe"):"Toute l'équipe";
const mgMembers = g => (S.mgmembers||[]).filter(m=>m.group_id===g).map(m=>m.user_id);
const mtWhen = m => new Date(m.starts_at).toLocaleString(LOC,{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"}).replace(/^./,c=>c.toUpperCase());
const mtItems = (id,g=null) => (S.mitems||[]).filter(i=>i.meeting_id===id&&(id!==null||(i.group_id??null)===g));
async function mtPdf(m){
  const items=mtItems(m.id), blocks=[];
  if((m.attendees||[]).length) blocks.push({h:"Présents"},{p:(m.attendees||[]).map(staffName).join(", ")});
  blocks.push({h:"Ordre du jour et décisions"});
  items.forEach((i,n)=>{ blocks.push({p:`${n+1}. ${i.text}`,bold:true}); if(i.details) blocks.push({p:i.details,indent:14,grey:true}); blocks.push({p:i.decision?`Décision / suite : ${i.decision}`:"(pas de décision notée)",indent:14}); });
  if(m.minutes) blocks.push({rule:true},{h:"Compte rendu"},{p:m.minutes});
  return textPdf(`Procès-verbal — ${m.title}`,[mtWhen(m)+(m.location?` · ${m.location}`:""),`Rédigé le ${new Date().toLocaleString("fr-BE")}`],blocks);
}
// procès-verbal : les changements restent dans un brouillon jusqu'à « Enregistrer » ; « Annuler » les abandonne
function mtDraftOpen(m){ const M=S.mt; M.pvFor=m.id; M.draft={attendees:[...(m.attendees||[])],minutes:m.minutes||"",items:Object.fromEntries(mtItems(m.id).map(i=>[i.id,{discussed:!!i.discussed,decision:i.decision||""}])),add:[]}; }
async function mtPvSave(m,msg){ const D=S.mt.draft; if(!D) return true;
  let r=await sb.from("meetings").update({attendees:D.attendees,minutes:D.minutes.trim()||null,updated_at:new Date().toISOString()}).eq("id",m.id);
  if(r.error){ toast(frError(r.error)); return false; }
  for(const i of mtItems(m.id)){ const d=D.items[i.id]; if(!d) continue; const dec=d.decision.trim()||null;
    if(!!i.discussed!==d.discussed||(i.decision||null)!==dec){ r=await sb.from("meeting_items").update({discussed:d.discussed,decision:dec}).eq("id",i.id); if(r.error){ toast(frError(r.error)); return false; } i.discussed=d.discussed; i.decision=dec; } }
  const add=D.add.filter(a=>a.text.trim());
  if(add.length){ r=await sb.from("meeting_items").insert(add.map((a,k)=>({meeting_id:m.id,author_id:S.me.id,text:a.text.trim().slice(0,300),decision:a.decision.trim()||null,discussed:true,sort_order:(Date.now()+k)%2147483647})));
    if(r.error){ toast(frError(r.error)); return false; } D.add=[]; }
  m.attendees=[...D.attendees]; m.minutes=D.minutes.trim()||null; if(msg) toast(msg); return true; }
function mtPvHTML(m,itemRow){ const D=S.mt.draft, past=!!m.closed_at, its=mtItems(m.id);
  return `<div class="mtpv"><h3>Procès-verbal</h3><p class="fldl">Présents</p><div class="pchips">${activeStaff().map(t=>`<button type="button" class="pchip" data-mtatt="${t.id}" aria-pressed="${D.attendees.includes(t.id)}">${esc(staffName(t.id))}</button>`).join("")}</div>
    ${past?`<p class="fldl">Points abordés</p><ol class="mtlist">${its.map((i,n)=>itemRow(i,n,true)).join("")}${D.add.map((a,k)=>`<li class="mti mtnew"><div class="mtih"><b>${its.length+k+1}.</b><input type="text" data-mtanew="${k}" maxlength="300" value="${esc(a.text)}" placeholder="Point abordé" aria-label="Point abordé"><button type="button" class="linkbtn tdel" data-mtadel="${k}">Retirer</button></div>
      <label class="fld">Décision / suite<textarea data-mtadec="${k}" rows="2" maxlength="2000" placeholder="Ce qui a été décidé, qui s'en occupe">${esc(a.decision)}</textarea></label></li>`).join("")}</ol>
      ${its.length+D.add.length?"":`<p class="hint">Aucun point noté pour cette réunion.</p>`}<button type="button" class="linkbtn" id="mt-addpt">＋ Ajouter un point abordé</button>`:""}
    <label class="fld">Compte rendu<textarea id="mt-min" rows="6" maxlength="20000" placeholder="Résumé des échanges, informations données, prochaines étapes…">${esc(D.minutes)}</textarea></label>
    <div class="btnrow"><button type="button" class="btn ghost" id="mt-pvsave">Enregistrer</button>${past?"":`<button type="button" class="btn" id="mt-close">✓ Clôturer la réunion</button>`}<button type="button" class="btn ghost" id="mt-pdf">📄 PV en PDF</button><button type="button" class="btn ghost" id="mt-pvcancel">Annuler</button></div>
    <p class="hint small">Rien n'est enregistré tant que vous ne touchez pas « Enregistrer »${past?"":", « Clôturer »"} ou « PV en PDF ». « Annuler » abandonne les changements.</p></div>`; }
function mgroupDialog(gid){
  const g=gid&&(S.mgroups||[]).find(x=>x.id===gid), mem=new Set(gid?mgMembers(gid):[S.me.id]);
  const all=activeStaff().sort((a,b)=>staffName(a.id).localeCompare(staffName(b.id)));
  const canDel=g&&(g.created_by===S.me.id||!g.created_by||isAdmin());
  const v=tMsgDialog(g?"Gérer le groupe de réunion":"Nouvelle réunion restreinte",`<label class="fld">Nom du groupe<input id="mg-name" maxlength="80" value="${esc(g?g.name:"")}" placeholder="Ex. Médecins généralistes"></label>
    <div class="fld"><span>Membres <small>(seuls eux verront les réunions, les points et les PV du groupe)</small></span>
     <div class="pclist mglist">${all.map(t=>`<label class="chk2 pcrow"><input type="checkbox" value="${t.id}" ${mem.has(t.id)?"checked":""} ${t.id===S.me.id?"disabled":""}> ${esc(staffName(t.id))}${t.id===S.me.id?" (vous)":""} <small>· ${ROLE_LABEL[t.role]||""}</small></label>`).join("")}</div></div>
    ${g?`<div class="btnrow mgdanger"><button type="button" class="linkbtn" id="mg-leave">Quitter le groupe</button>${canDel?`<button type="button" class="linkbtn tdel" id="mg-del">Supprimer le groupe et ses réunions</button>`:""}</div>`:""}`,g?"Enregistrer":"Créer le groupe","",async()=>{
    const name=v.querySelector("#mg-name").value.trim(); if(name.length<2){ toast("Donnez un nom au groupe."); return false; }
    const ids=[...v.querySelectorAll(".mglist input:checked")].map(i=>i.value).filter(x=>x!==S.me.id);
    const {data,error}=await sb.rpc("mgroup_save",{p_id:gid||null,p_name:name,p_members:ids}); if(error){ toast(frError(error)); return false; }
    toast(g?"Groupe modifié":"Groupe créé"); S.mtGroup=data; await loadOrg(); render(); return true; });
  v.classList.add("casedlg"); v.querySelector("#mg-name").focus();
  const lv=v.querySelector("#mg-leave"); if(lv) lv.onclick=async()=>{ if(!confirmInline(lv,"Quitter ?")) return;
    if(await run(()=>sb.rpc("mgroup_leave",{p_id:gid}),"Vous avez quitté le groupe")){ v.remove(); S.mtGroup=null; await loadOrg(); render(); } };
  const dl=v.querySelector("#mg-del"); if(dl) dl.onclick=async()=>{ if(!confirmInline(dl,"Supprimer définitivement le groupe, ses réunions et ses PV ?")) return;
    if(await run(()=>sb.rpc("mgroup_delete",{p_id:gid}),"Groupe supprimé")){ v.remove(); S.mtGroup=null; await loadOrg(); render(); } }; }
function meetingsHTML(){
  const head=`<div class="chead"><div><h1>Réunions d'équipe</h1><p>Chacun ajoute ses points à l'ordre du jour pendant la semaine. Pendant la réunion, on note les décisions et le procès-verbal, puis on le garde ici (et en PDF).</p></div></div>`;
  if(!S.orgLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(S.orgOk===false) return head+orgMissing();
  const M=S.mt||(S.mt={plan:null,pvFor:null,draft:null,open:null,past:null}), cur=S.mtGroup||null, nx=mtNext(cur), pool=mtItems(null,cur), items=nx?mtItems(nx.id):pool, past=(S.meetings||[]).filter(m=>m.closed_at&&(m.group_id??null)===cur);
  const gtabs=S.mgOk?`<div class="seg mtgroups" role="group" aria-label="Réunions"><button type="button" data-mtg="" aria-pressed="${!cur}">Toute l'équipe</button>${(S.mgroups||[]).map(g=>`<button type="button" data-mtg="${g.id}" aria-pressed="${cur===g.id}">🔒 ${esc(g.name)}</button>`).join("")}<button type="button" id="mtg-new">＋ Réunion restreinte</button></div>
    ${cur?`<p class="mtgbar">🔒 Réservé à : <b>${esc(mgMembers(cur).map(staffName).join(", "))}</b>. Les autres membres de l'équipe ne voient ni les réunions, ni les points, ni les PV de ce groupe. <button type="button" class="linkbtn" id="mtg-edit">Gérer le groupe</button></p>`:""}`:"";
  const P=M.plan;
  const planForm=P?`<section class="card mtform"><h3>${P.id?"Modifier la réunion":"Planifier une réunion"}</h3>
    <label class="fld">Titre<input type="text" id="mt-t" maxlength="120" value="${esc(P.title)}"></label>
    <div class="row2"><label class="fld">Date<input type="date" id="mt-d" value="${esc(P.date)}"></label><label class="fld">Heure<input type="time" id="mt-h" step="900" value="${esc(P.time)}"></label></div>
    <label class="fld">Lieu<input type="text" id="mt-l" maxlength="120" value="${esc(P.loc)}" placeholder="Ex. Salle d'attente après la fermeture"></label>
    ${P.id?"":`<p class="hint">Les points déjà proposés y seront ajoutés. ${cur?`Les membres du groupe « ${esc(mgName(cur))} » reçoivent`:"L'équipe reçoit"} une notification.</p>`}
    <div class="btnrow"><button type="button" class="btn" id="mt-save">${P.id?"Enregistrer":"🗓️ Planifier"}</button><button type="button" class="btn ghost" id="mt-x">Annuler</button>${P.id?`<button type="button" class="linkbtn tdel" id="mt-del">Supprimer la réunion</button>`:""}</div></section>`:"";
  const itemRow=(i,n,pv)=>`<li class="mti${i.discussed?" ok":""}"><div class="mtih"><b>${n+1}. ${esc(i.text)}</b><small>proposé par ${esc(whoS(i.author_id))}</small>${!pv&&(i.author_id===S.me.id||isAdmin())?`<button type="button" class="linkbtn tdel" data-mtidel="${i.id}">Retirer</button>`:""}</div>
    ${i.details?`<p>${esc(i.details)}</p>`:""}
    ${pv?`<label class="chk2"><input type="checkbox" data-mtok="${i.id}" ${(M.draft?.items[i.id]?.discussed??i.discussed)?"checked":""}> Traité</label><label class="fld">Décision / suite<textarea data-mtdec="${i.id}" rows="2" maxlength="2000" placeholder="Ce qui a été décidé, qui s'en occupe">${esc(M.draft?.items[i.id]?.decision??i.decision??"")}</textarea></label>
      <button type="button" class="linkbtn" data-mttask="${i.id}">＋ En faire une tâche</button>`:i.decision?`<p class="mtdec">➜ ${esc(i.decision)}</p>`:""}</li>`;
  return head+gtabs+planForm+`
  <section class="card mtnext">${nx?`<header><div><h3>🗓️ ${esc(nx.title)}</h3><p><b>${esc(mtWhen(nx))}</b>${nx.location?` · ${esc(nx.location)}`:""}</p></div><span>${P?"":`<button type="button" class="linkbtn" id="mt-edit">Modifier</button>`}</span></header>`
    :`<header><div><h3>📝 Points pour la prochaine réunion</h3><p class="hint">Aucune réunion planifiée.</p></div>${P?"":`<button type="button" class="btn" id="mt-new">🗓️ Planifier une réunion</button>`}</header>`}
    <ol class="mtlist">${items.map((i,n)=>itemRow(i,n,!!(nx&&M.pvFor===nx.id&&M.draft))).join("")||`<p class="hint">Aucun point pour l'instant.</p>`}</ol>
    <div class="mtadd"><input type="text" id="mt-it" maxlength="300" placeholder="Ajouter un point à l'ordre du jour…" aria-label="Nouveau point"><input type="text" id="mt-id" maxlength="2000" placeholder="Détails (facultatif)" aria-label="Détails"><button type="button" class="btn" id="mt-iadd">＋ Ajouter</button></div>
    ${nx?`<p class="hint small mtnotif">🔔 ${cur?`Les membres du groupe « ${esc(mgName(cur))} »`:"Les membres de l'équipe"} reçoivent une notification quand un point est ajouté (sans son contenu).</p>`:""}
    ${nx?(M.pvFor===nx.id&&M.draft?mtPvHTML(nx,itemRow):`<div class="btnrow"><button type="button" class="btn" id="mt-pv">📝 Rédiger le procès-verbal</button></div>`):""}
  </section>
  <div class="secth mtpasth"><h3>Réunions précédentes</h3>${M.past?"":`<button type="button" class="btn ghost" id="mt-pastnew">＋ Ajouter une réunion passée</button>`}</div>
  ${M.past?`<section class="card mtform"><h3>Ajouter une réunion qui a déjà eu lieu</h3>
    <label class="fld">Titre<input type="text" id="mp-t" maxlength="120" value="${esc(M.past.title)}"></label>
    <div class="row2"><label class="fld">Date<input type="date" id="mp-d" max="${todayISO()}" value="${esc(M.past.date)}"></label><label class="fld">Heure<input type="time" id="mp-h" step="900" value="${esc(M.past.time)}"></label></div>
    <label class="fld">Lieu <small>(facultatif)</small><input type="text" id="mp-l" maxlength="120" value="${esc(M.past.loc)}"></label>
    <p class="hint">Elle est rangée directement dans les réunions précédentes${cur?` du groupe « ${esc(mgName(cur))} »`:""}, sans notification. Vous pourrez ensuite rédiger son procès-verbal.</p>
    <div class="btnrow"><button type="button" class="btn" id="mp-save">Ajouter et rédiger le PV</button><button type="button" class="btn ghost" id="mp-x">Annuler</button></div></section>`:""}
  ${past.length?past.sort((a,b)=>new Date(b.starts_at)-new Date(a.starts_at)).map(m=>{ const ed=M.pvFor===m.id&&M.draft, o=M.open===m.id||ed, its=mtItems(m.id);
    return `<section class="card mtpast" id="mtp-${m.id}"><header><button type="button" class="linkbtn mtph" data-mtopen="${m.id}" aria-expanded="${o}"><b>${esc(m.title)}</b> · ${esc(mtWhen(m))} ${o?"▴":"▾"}</button><span>${ed?"":`<button type="button" class="linkbtn" data-mtedit="${m.id}">✏️ ${m.minutes||its.length?"Modifier le PV":"Rédiger le PV"}</button>`}<button type="button" class="linkbtn" data-mtpdf="${m.id}">📄 PDF</button></span></header>
      ${ed?mtPvHTML(m,itemRow):o?`${(m.attendees||[]).length?`<p class="hint">Présents : ${esc(m.attendees.map(staffName).join(", "))}</p>`:""}<ol class="mtlist">${its.map((i,n)=>itemRow(i,n,false)).join("")}</ol>${m.minutes?`<div class="mtmin">${esc(m.minutes)}</div>`:""}${!its.length&&!m.minutes?`<p class="hint">Pas encore de procès-verbal.</p>`:""}`:""}</section>`; }).join(""):`<p class="hint">Aucune réunion archivée pour l'instant.</p>`}`;
}
function bindMeetings(){
  if(!S.orgLoaded&&!S.orgLoading){ S.orgLoading=true; loadOrg().catch(e=>{ console.error(e); S.orgOk=false; S.orgLoaded=true; }).finally(()=>{ S.orgLoading=false; softRender("meetings"); }); return; }
  const M=S.mt; if(!M) return; const cur=S.mtGroup||null, nx=mtNext(cur);
  $$("[data-mtg]").forEach(b=>b.onclick=()=>{ S.mtGroup=b.dataset.mtg?+b.dataset.mtg:null; M.plan=null; M.past=null; M.pvFor=null; M.draft=null; M.open=null; render(); });
  const gn=$("#mtg-new"); if(gn) gn.onclick=()=>mgroupDialog(null);
  const ge=$("#mtg-edit"); if(ge) ge.onclick=()=>mgroupDialog(cur);
  const reload=async()=>{ await loadOrg(); render(); };
  const nw=$("#mt-new"); if(nw) nw.onclick=()=>{ const d=addDays(todayISO(),7); M.plan={title:cur?`Réunion ${mgName(cur)}`:"Réunion d'équipe",date:d,time:"13:00",loc:""}; render(); };
  const ed=$("#mt-edit"); if(ed) ed.onclick=()=>{ const dt=new Date(nx.starts_at); M.plan={id:nx.id,title:nx.title,date:`${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,"0")}-${String(dt.getDate()).padStart(2,"0")}`,time:dt.toTimeString().slice(0,5),loc:nx.location||""}; render(); };
  const P=M.plan;
  if(P){ $("#mt-x").onclick=()=>{ M.plan=null; render(); };
    const del=$("#mt-del"); if(del) del.onclick=async()=>{ if(!confirmInline(del,"Supprimer la réunion et ses points ?")) return; if(await run(()=>sb.from("meetings").delete().eq("id",P.id),"Réunion supprimée")){ M.plan=null; await reload(); } };
    $("#mt-save").onclick=async e=>{ const t=$("#mt-t").value.trim()||"Réunion d'équipe", d=$("#mt-d").value, h=$("#mt-h").value; if(!d||!h) return toast("Choisissez la date et l'heure.");
      const row={title:t,starts_at:new Date(`${d}T${h}:00`).toISOString(),location:$("#mt-l").value.trim()||null,updated_at:new Date().toISOString()}; e.target.disabled=true;
      const ok=P.id?await run(()=>sb.from("meetings").update(row).eq("id",P.id),"Réunion modifiée"):await run(()=>sb.from("meetings").insert({...row,created_by:S.me.id,...(cur?{group_id:cur}:{})}),"Réunion planifiée");
      if(ok){ M.plan=null; await reload(); } else e.target.disabled=false; }; }
  $("#mt-iadd").onclick=async e=>{ const t=$("#mt-it").value.trim(); if(!t) return toast("Écrivez le point à ajouter."); e.target.disabled=true;
    if(await run(()=>sb.from("meeting_items").insert({meeting_id:nx?nx.id:null,author_id:S.me.id,text:t,details:$("#mt-id").value.trim()||null,sort_order:Date.now()%2147483647,...(cur?{group_id:cur}:{})}),"Point ajouté")){ await reload(); $("#mt-it")?.focus(); } else e.target.disabled=false; };
  $("#mt-it").onkeydown=e=>{ if(e.key==="Enter") $("#mt-iadd").click(); };
  $$("[data-mtidel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Retirer ?")) return; if(await run(()=>sb.from("meeting_items").delete().eq("id",+b.dataset.mtidel),"Point retiré")) await reload(); });
  const pv=$("#mt-pv"); if(pv) pv.onclick=()=>{ mtDraftOpen(nx); render(); };
  const D=M.draft, pm=M.pvFor&&(S.meetings||[]).find(x=>x.id===M.pvFor);
  $$("[data-mtok]").forEach(c=>c.onchange=()=>{ if(D&&D.items[+c.dataset.mtok]) D.items[+c.dataset.mtok].discussed=c.checked; });
  $$("[data-mtdec]").forEach(t=>t.oninput=()=>{ if(D&&D.items[+t.dataset.mtdec]) D.items[+t.dataset.mtdec].decision=t.value; });
  $$("[data-mtanew]").forEach(t=>t.oninput=()=>{ D.add[+t.dataset.mtanew].text=t.value; });
  $$("[data-mtadec]").forEach(t=>t.oninput=()=>{ D.add[+t.dataset.mtadec].decision=t.value; });
  $$("[data-mtadel]").forEach(b=>b.onclick=()=>{ D.add.splice(+b.dataset.mtadel,1); render(); });
  const ap=$("#mt-addpt"); if(ap) ap.onclick=()=>{ D.add.push({text:"",decision:""}); render(); const l=$$("[data-mtanew]"); l[l.length-1]?.focus(); };
  const mn=$("#mt-min"); if(mn&&D) mn.oninput=()=>{ D.minutes=mn.value; };
  const pc=$("#mt-pvcancel"); if(pc) pc.onclick=()=>{ M.pvFor=null; M.draft=null; render(); };
  $$("[data-mtedit]").forEach(b=>b.onclick=()=>{ const m=S.meetings.find(x=>x.id===+b.dataset.mtedit); mtDraftOpen(m); M.open=m.id; render(); $("#mtp-"+m.id)?.scrollIntoView({block:"start",behavior:"smooth"}); });
  const pn=$("#mt-pastnew"); if(pn) pn.onclick=()=>{ M.past={title:cur?`Réunion ${mgName(cur)}`:"Réunion d'équipe",date:addDays(todayISO(),-7),time:"13:00",loc:""}; render(); $("#mp-t")?.focus(); };
  const px=$("#mp-x"); if(px) px.onclick=()=>{ M.past=null; render(); };
  const ps2=$("#mp-save"); if(ps2) ps2.onclick=async()=>{ const t=$("#mp-t").value.trim()||"Réunion d'équipe", d=$("#mp-d").value, h=$("#mp-h").value||"12:00";
    if(!d) return toast("Choisissez la date de la réunion."); if(d>todayISO()) return toast("Pour une réunion à venir, utilisez « Planifier une réunion ».");
    const at=new Date(`${d}T${h}:00`).toISOString(); ps2.disabled=true;
    const {data,error}=await sb.from("meetings").insert({title:t,starts_at:at,location:$("#mp-l").value.trim()||null,created_by:S.me.id,closed_at:at,updated_at:new Date().toISOString(),...(cur?{group_id:cur}:{})}).select("id").single();
    if(error){ ps2.disabled=false; return toast(frError(error)); }
    toast("Réunion ajoutée"); M.past=null; await loadOrg(); const m=S.meetings.find(x=>x.id===data.id); if(m){ mtDraftOpen(m); M.open=m.id; } render(); $("#mtp-"+data.id)?.scrollIntoView({block:"start",behavior:"smooth"}); };
  $$("[data-mttask]").forEach(b=>b.onclick=()=>{ const i=S.mitems.find(x=>x.id===+b.dataset.mttask); S.tdraft={title:(i.decision||i.text).slice(0,200),notes:`Réunion d'équipe : ${i.text}`,due:"",to:"me",patient:null,q:"",remind:null}; S.tformOpen=true; S.tview="todo"; S.cscreen="tasks"; render(); scrollTo(0,0); });
  $$("[data-mtatt]").forEach(b=>b.onclick=()=>{ if(!D) return; const id=b.dataset.mtatt; D.attendees=D.attendees.includes(id)?D.attendees.filter(x=>x!==id):[...D.attendees,id]; render(); });
  const ps=$("#mt-pvsave"); if(ps) ps.onclick=async()=>{ ps.disabled=true; if(await mtPvSave(pm,"Procès-verbal enregistré")){ await loadOrg(); const m=S.meetings.find(x=>x.id===pm.id); if(m) mtDraftOpen(m); render(); } else ps.disabled=false; };
  const cl=$("#mt-close"); if(cl) cl.onclick=async()=>{ if(!confirmInline(cl,"Clôturer ?")) return; if(!(await mtPvSave(pm))) return;
    if(await run(()=>sb.from("meetings").update({closed_at:new Date().toISOString()}).eq("id",pm.id),"Réunion clôturée, PV archivé")){ M.pvFor=null; M.draft=null; await reload(); } };
  const pdf=async m=>{ try{ const blob=await mtPdf(m); await saveFile(blob,`PV ${m.title} ${new Date(m.starts_at).toISOString().slice(0,10)}.pdf`); }catch(e){ console.error(e); toast("Le PDF n'a pas pu être créé."); } };
  const pd=$("#mt-pdf"); if(pd) pd.onclick=async()=>{ if(!(await mtPvSave(pm,"Procès-verbal enregistré"))) return; pdf(pm); };
  $$("[data-mtpdf]").forEach(b=>b.onclick=()=>pdf(S.meetings.find(x=>x.id===+b.dataset.mtpdf)));
  $$("[data-mtopen]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.mtopen; M.open=M.open===id?null:id; render(); });
}

/* ----- tableau de bord : lignes « organisation » ----- */
function dashOrgHTML(){
  if(!S.orgLoaded||S.orgOk===false) return "";
  const td=todayISO(), out=[];
  for(const r of (S.rooms||[]).filter(x=>x.active)) for(const b of roomDay(r.id,td)) if(b.user_id===S.me.id&&b.type!=="free"&&!b.off) out.push(`<button type="button" class="dline dlink" data-cs="rooms">🚪 Vous êtes au <b>${esc(r.name)}</b> de ${hmT(b.starts)} à ${hmT(b.ends)} ›</button>`);
  for(const t of (S.cltpl||[]).filter(x=>x.active&&x.schedule==="daily")){ const r=clRun(t,td), n=clDone(t,r), m=t.items.length;
    out.push(`<button type="button" class="dline dlink" data-cs="checklists">${n>=m?"✅":"☑️"} ${esc(t.title)} : <b>${n}/${m}</b> ›</button>`); }
  for(const a of clAlerts()) out.push(`<button type="button" class="dline dlink dalert" data-cs="checklists">⚠️ ${esc(a)} ›</button>`);
  for(const g of [null,...(S.mgroups||[]).map(x=>x.id)]){ const nx=mtNext(g); if(nx&&new Date(nx.starts_at)-Date.now()<8*864e5) out.push(`<button type="button" class="dline dlink" data-cs="meetings" data-mtgo="${g||""}">🗓️ ${g?"🔒 ":""}${esc(nx.title)} : ${esc(mtWhen(nx))} · ${mtItems(nx.id).length} point${mtItems(nx.id).length>1?"s":""} ›</button>`); }
  return out.join("");
}
function dashHoHTML(){
  if(!S.orgLoaded||S.orgOk===false) return "";
  const L=hoForMe().filter(h=>h.starts_on<=addDays(todayISO(),3)&&hoActive(h)); if(!L.length) return "";
  return `<section class="card dcard dho"><header><h3>📋 Transmissions</h3><button type="button" class="linkbtn" data-cs="handovers">Tout voir ›</button></header>${L.map(h=>`<button type="button" class="drow${S.hoRead.has(h.id)?"":" hot"}" data-cs="handovers"><span class="dtx"><b>${esc(staffName(h.author_id))}${S.hoRead.has(h.id)?"":" · nouveau"}</b><small>Du ${dShort(h.starts_on)} au ${dShort(h.ends_on)}${(h.patients||[]).length?` · ${h.patients.length} patient${h.patients.length>1?"s":""} à suivre`:""}</small></span></button>`).join("")}</section>`;
}
function orgRt(){ if(!S.me||S.me.role==="patient") return; clearTimeout(orgRt.t); orgRt.t=setTimeout(async()=>{ try{ await loadOrg(); }catch(e){ return; } if(["dash","checklists","meetings","polls"].includes(S.cscreen)&&!isTyping()&&!$(".modal")) render(); },800); }
function renderStaff(a){
  a.className="wrap wide staff";
  if(!S._shareChecked){ S._shareChecked=true; setTimeout(shareTake,800); }
  if(S.cscreen==="binder"){ S.cscreen="directory"; S.dirTab="binder"; }  // le classeur fait partie de l'annuaire
  const sc=S.cscreen;
  const nav=staffNavHTML(sc);
  let body=labBarHTML()+(S.shareFile?`<div class="sharebar">📎 <b>${esc(S.shareFile.name)}</b> sera joint à la prochaine conversation que vous ouvrez.<button type="button" class="linkbtn" id="sh-cancel">Annuler</button></div>`:"");
  if(sc==="dash") body+=dashHTML(); else if(sc==="pfile") body+=pfileHTML(); else if(sc==="visits") body+=visitsHTML(); else if(sc==="handovers") body+=handoversHTML(); else if(sc==="rooms") body+=roomsHTML(); else if(sc==="checklists") body+=checklistsHTML(); else if(sc==="cases") body+=casesHTML(); else if(sc==="meetings") body+=meetingsHTML(); else if(sc==="pause") body+=pauseHTML(); else if(sc==="polls") body+=pollsHTML(); else if(sc==="directory") body+=directoryHTML(); else if(sc==="stats"&&isAdmin()) body+=statsHTML(); else if(sc==="journal"&&isAdmin()) body+=journalHTML(); else if(sc==="compose") body+=composeHTML(); else if(sc==="inventory") body+=inventoryHTML(); else if(sc==="equip") body+=equipHTML(); else if(sc==="labo"&&canLab()) body+=laboHTML(); else if(sc==="tasks") body+=tasksHTML(); else if(sc==="accounts") body+=accountsHTML(); else if(sc==="news") body+=newsAdminHTML(); else if(sc==="team") body+=teamHTML(); else if(sc==="settings") body+=settingsHTML(); else if(sc==="help") body+=staffHelpHTML(); else if(sc==="leaves") body+=leavesHTML(); else if(sc==="patients") body+=patientsHTML(); else if(sc==="messages") body+=teamHTML2(); else if(sc==="templates") body+=templatesHTML(); else if(sc==="binder") body+=binderHTML(); else if(sc==="desk") body+=deskHTML(); else if(sc==="waitlist") body+=waitlistHTML(); else if(sc==="fiches") body+=fichesHTML(); else if(sc==="infos") body+=infosHTML(); else if(sc==="feedback"&&isAdmin()) body+=feedbackHTML(); else if(sc==="annonces"&&isAdmin()) body+=annoncesHTML(); else if(sc==="hours"&&canOffice()) body+=hoursHTML(); else if(sc==="cash"&&canOffice()) body+=cashHTML(); else body+=inboxHTML();
  document.body.classList.add("hasbar","sidenav"); document.body.classList.remove("ddopen");
  a.innerHTML=nav+(sc==="dash"?"":urgBannerHTML()+annBannerHTML())+(sc==="inbox"||sc==="messages"?bdayBannerHTML():"")+body;
  bindAnnBanner();
  $$("[data-bdwrite]").forEach(b=>b.onclick=()=>writeTo(b.dataset.bdwrite));
  if(!S.bdLoaded&&!S.bdLoading){ S.bdLoading=true; loadBirthdays().then(()=>{ S.bdLoading=false; const el=document.activeElement;
    if((S.bdays||[]).some(b=>isBdayOn(b,new Date()))||S.cscreen==="settings"){ if(!(el&&/TEXTAREA|INPUT|SELECT/.test(el.tagName))&&!S.pend&&!$(".modal")) render(); } }).catch(()=>{ S.bdLoading=false; }); }
  $("#logout").onclick=()=>{ closeDD(); logout(); };
  $("#dd-fb").onclick=()=>{ closeDD(); openFeedback(); };
  if(isAdmin()&&!S.fbLoaded&&!S.fbLoading){ S.fbLoading=true; loadFeedback().then(()=>{ S.fbLoading=false; const el=document.activeElement;
    if(fbNew()&&!(el&&/TEXTAREA|INPUT|SELECT/.test(el.tagName))&&!S.pend&&!REC&&!CREC&&!$(".modal")) render(); }).catch(()=>{ S.fbLoading=false; }); }
  $$("[data-urgopen]").forEach(b=>b.onclick=()=>{ const r=S.reqs.find(x=>x.id===+b.dataset.urgopen); if(!r) return;
    S.cscreen="inbox"; S.archive=false; S.itype="all"; S.iq=""; S.short=false; S.sel=r.id;
    S.scope=r.queue==="prestataires"?(r.provider_id===S.me.provider_id?"mine":"prestataires"):r.queue; render(); scrollTo(0,0); });
  $$("[data-avail]").forEach(ab=>ab.onclick=e=>{ e.stopPropagation(); closeDD(); openAvail(); });
  $$("[data-dd]").forEach(b=>b.onclick=e=>{ e.stopPropagation(); openDD(b.dataset.dd); });
  const bk=$(".ddback"); if(bk) bk.onclick=closeDD;
  $$("[data-cs]").forEach(b=>b.onclick=()=>{ closeDD(); if(CREC&&b.dataset.cs!=="compose") composeRecStop(false); if("mtgo" in b.dataset) S.mtGroup=b.dataset.mtgo?+b.dataset.mtgo:null; S.cscreen=b.dataset.cs; render(); window.scrollTo(0,0); });
  const shc=$("#sh-cancel"); if(shc) shc.onclick=()=>{ S.shareFile=null; render(); };
  document.querySelectorAll("[data-labbar]").forEach(b=>b.onclick=()=>labAnswer(b.dataset.labbar,b));
  if(sc==="dash") bindDash(); else if(sc==="pfile") bindPfile(); else if(sc==="visits") bindVisits(); else if(sc==="handovers") bindHandovers(); else if(sc==="rooms") bindRooms(); else if(sc==="checklists") bindChecklists(); else if(sc==="cases") bindCases(); else if(sc==="meetings") bindMeetings(); else if(sc==="pause") bindPause(); else if(sc==="polls") bindPolls(); else if(sc==="directory") bindDirectory(); else if(sc==="stats"&&isAdmin()) bindStats(); else if(sc==="journal"&&isAdmin()) bindJournal(); else if(sc==="compose") bindCompose(); else if(sc==="inventory") bindInventory(); else if(sc==="equip") bindEquip(); else if(sc==="labo"&&canLab()) bindLabo(); else if(sc==="tasks") bindTasks(); else if(sc==="accounts") bindAccounts(); else if(sc==="news") bindNewsAdmin(); else if(sc==="team") bindTeam(); else if(sc==="settings") bindSettings(); else if(sc==="help"||sc==="leaves") {} else if(sc==="patients") bindPatients(); else if(sc==="messages") bindTeam2(); else if(sc==="templates") bindTemplates(); else if(sc==="binder") bindBinder(); else if(sc==="desk") bindDesk(); else if(sc==="waitlist"){ if(S.waitlist) bindWaitlist(); } else if(sc==="fiches") bindFiches(); else if(sc==="infos") bindInfos(); else if(sc==="feedback"&&isAdmin()) bindFeedback(); else if(sc==="annonces"&&isAdmin()) bindAnnonces(); else if(sc==="hours"&&canOffice()) bindHours(); else if(sc==="cash"&&canOffice()) bindCash(); else bindInbox();
}

/* ----- durée estimée des rendez-vous de médecine générale (visible par l'équipe seulement) ----- */
function rdvMinutes(r){ const a=r.answers||{};
  if(r.type!=="rdv"||a.specialite!==GP||!a.motif||!S.durations) return undefined;
  return S.durations[a.motif]??null; }
function durHTML(r){ const m=rdvMinutes(r); if(m===undefined) return "";
  const dep=(r.answers||{}).lieu==="Visite à domicile"?" + déplacement":"";
  return `<span class="durtag ${m!==null&&m<=10?"short":""}" title="Durée estimée de la consultation">⏱ ${m===null?"À évaluer":"~"+m+" min"}${dep}</span>`; }
// accepte le premier disponible de l'équipe (visible par l'équipe seulement)
const teamOK = r => { const a=r.answers||{}; return r.type==="rdv" && (a.medecin==="Peu importe, le premier disponible" || /^Oui/.test(a.equipe||"")); };
function teamOkHTML(r){ return teamOK(r) ? `<span class="durtag team" title="Le patient accepte le premier médecin disponible de l'équipe">👥 Premier dispo OK</span>` : ""; }
const isShort = r => { const m=rdvMinutes(r); return m!=null && m<=10; };

/* ----- boîte de réception ----- */
/* ---------- liste des demandes : vues, recherche, filtres, groupes par action ---------- */
function scopeOpts(){
  const qs=new Set(S.reqs.map(r=>r.queue)), o=[];
  if(S.me.provider_id&&(S.me.role==="provider"||S.me.role==="admin")) o.push(["mine","Les miennes"]);
  if(qs.has("secretariat")) o.push(["secretariat","Secrétariat"]);
  if(qs.has("administration")) o.push(["administration","Administration"]);
  if(qs.has("prestataires")&&!o.some(x=>x[0]==="mine")) o.push(["prestataires","Prestataires"]);
  if(o.length>1) o.push(["all","Tout le centre"]);
  if(!o.length) o.push(["all","Toutes"]);
  return o;
}
function inScope(r){ const sc=S.scope;
  if(sc==="all") return true;
  if(sc==="mine") return r.queue==="prestataires"&&r.provider_id===S.me.provider_id;
  return r.queue===sc; }
const SCOPE_TITLE={mine:"Mes demandes",secretariat:"Demandes du secrétariat",administration:"Demandes de l'administration",prestataires:"Demandes des prestataires",all:"Toutes les demandes"};
const ITYPES=["rdv","question","prescription","rapport","document","resultats"];
const IEMO={rdv:"📅",question:"💬",prescription:"💊",rapport:"📝",document:"📎",resultats:"🧪",centre:"✉️"};
const lastAt = r => { const m=msgsOf(r); return new Date(m.length?m[m.length-1].created_at:r.created_at); };
const isLate = r => awaitingStaff(r)&&r.due_at&&new Date(r.due_at)<new Date();
const reqGroup = r => r.status==="traite"?9:!awaitingStaff(r)?3:(r.priority==="haute"||isLate(r))?0:newPatientMsg(r)?1:2;
function iqMatch(r){ const w=norm(S.iq||"").split(/\s+/).filter(Boolean); if(!w.length) return true;
  const hay=norm(`${reqName(r)} ${r.child_id?patientName(r.patient_id):""}`); return w.every(x=>hay.includes(x)); }
function inboxBase(){ return S.reqs.filter(inScope).filter(iqMatch).filter(r=>S.archive?r.status==="traite":r.status!=="traite"); }
function inboxList(){
  const base=inboxBase().filter(r=>S.itype==="all"||r.type===S.itype).filter(r=>S.archive||!S.short||isShort(r));
  if(S.archive) return base.sort((a,b)=>new Date(b.closed_at||0)-new Date(a.closed_at||0));
  return base.sort((x,y)=>reqGroup(x)-reqGroup(y)||(reqGroup(x)===1?lastAt(y)-lastAt(x):reqGroup(x)===3?lastAt(y)-lastAt(x):new Date(x.due_at||8.64e15)-new Date(y.due_at||8.64e15)));
}
function durShort(ms){ const h=Math.round(ms/3600e3); return h<1?"moins d'1 h":h<48?`${h} h`:`${Math.round(h/24)} j`; }
function dueTagI(r){
  if(r.status==="traite") return `<span class="pill st-${stClass(r)}">${stLabel(r)}</span>`;
  if(!awaitingStaff(r)) return `<span class="ipill wait">attend le patient</span>`;
  if(isLate(r)) return `<span class="ipill late">en retard · ${durShort(Date.now()-new Date(r.due_at))}</span>`;
  if(newPatientMsg(r)) return `<span class="ipill rep">nouveau message</span>`;
  if(r.priority==="haute") return `<span class="ipill hi">avant ${r.due_at?fmtWhen(r.due_at):"—"}</span>`;
  return `<span class="ipill no">${r.priority==="basse"?"pas pressé":"normale"}</span>`; }
function irowHTML(r){ const ms=msgsOf(r), last=ms[ms.length-1];
  const rx=r.type==="prescription"&&(r.request_items||[]).length?(r.request_items||[]).map(i=>i.label+(i.quantity>1?` ×${i.quantity}`:"")).join(", "):"";
  const prev=newPatientMsg(r)&&last?`« ${msgPreview(last)} »`:rx||summaryLine(r.answers);
  return `<button class="row irow${r.status!=="traite"&&awaitingStaff(r)&&(r.priority==="haute"||isLate(r))?" ihot":""}" data-sel="${r.id}" aria-current="${r.id===S.sel}"><div class="ic t-${r.type}" aria-hidden="true">${IEMO[r.type]||IC[r.type]}</div>
   <div class="itx"><b>${esc(reqName(r))}</b>${r.child_id?` <span class="ipill no" title="Compte enfant, géré par ${esc(guardianNames(r.child_id,r.patient_id))}">enfant · géré par parent</span>`:""}<small>${TYPES[r.type].label}${prev?" · "+esc(prev):""}</small>${durHTML(r)}${teamOkHTML(r)}${S.scope==="all"?`<small class="iwho">${esc(reqWho(r))}</small>`:""}</div>
   <div class="iside">${dueTagI(r)}<small>${r.status==="traite"?fmt(r.closed_at):ms.length?fmt(last.created_at):"reçue "+fmt(r.created_at)}</small></div></button>`; }
// regroupement par jour (liste longue) : on touche le jour pour voir ses demandes
const dKey = d => { const x=new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`; };
function dLabel(k){ const t=todayISO(), y=dKey(Date.now()-864e5); if(k===t) return "Aujourd'hui"; if(k===y) return "Hier";
  const d=new Date(k+"T12:00"), o={weekday:"long",day:"numeric",month:"long"}; if(d.getFullYear()!==new Date().getFullYear()) o.year="numeric";
  const s=d.toLocaleDateString(LOC,o); return s.charAt(0).toUpperCase()+s.slice(1); }
S.dayOpen=S.dayOpen||{};
function dayGroupsHTML(L, when, ns){
  const keys=[...new Set(L.map(r=>dKey(when(r))))].sort().reverse();
  return keys.map((k,i)=>{ const its=L.filter(r=>dKey(when(r))===k), id=ns+":"+k, open=S.dayOpen[id]??(i===0||its.some(r=>r.id===S.sel));
    return `<button type="button" class="iday" data-day="${id}" aria-expanded="${open}"><span>${esc(dLabel(k))}</span><span><b>${its.length}</b> ${open?"▾":"▸"}</span></button>${open?its.map(irowHTML).join(""):""}`; }).join("");
}
// demandes prioritaires qui me concernent directement (ma file de travail)
const myQueue = r => r.queue==="prestataires" ? !!S.me.provider_id&&r.provider_id===S.me.provider_id
  : r.queue==="secretariat" ? S.me.role==="secretariat" : r.queue==="administration" ? S.me.role==="gestion" : false;
const myUrgent = () => (S.reqs||[]).filter(r=>r.status!=="traite"&&awaitingStaff(r)&&(r.priority==="haute"||isLate(r))&&myQueue(r))
  .sort((a,b)=>new Date(a.due_at||8.64e15)-new Date(b.due_at||8.64e15));
function urgBannerHTML(){
  const U=myUrgent(); if(!U.length) return "";
  const r=U[0], late=isLate(r), nm=reqName(r).split(/\s+/), who=nm[0]+(nm[1]?" "+nm[1][0]+".":"");
  return `<button type="button" class="urgban" data-urgopen="${r.id}"><span class="ubdot" aria-hidden="true"></span><span><b>${U.length===1?"1 demande prioritaire attend une réponse":U.length+" demandes prioritaires attendent une réponse"}</b>
    <small>${late?"En retard":"À traiter avant "+fmtWhen(r.due_at)} · ${esc(who)} · ${TYPES[r.type]?.label||""}</small></span><span class="ubgo">Voir ›</span></button>`;
}
const IGROUPS=[["g0","🔴 Urgent ou en retard"],["g1","💬 Le patient a répondu"],["g2","🆕 Nouvelles"],["g3","⏳ En attente du patient"]];
// Prescriptions simples (traitement habituel, sans remarque) : à accorder en série
const isSimpleRx = r => r.type==="prescription"&&r.status!=="traite"&&awaitingStaff(r)&&(r.request_items||[]).length>0&&(r.request_items||[]).every(i=>!i.decision)
  &&r.answers?.historique==="Oui, c'est mon traitement habituel"&&!(r.answers?.remarque||"").trim()&&msgsOf(r).length===0;
function rxBatchHTML(){
  if(S.archive) return ""; const L=inboxBase().filter(isSimpleRx); if(L.length<2) return "";
  return `<section class="rxbatch"><h3>💊 Prescriptions en série <span class="ipill no">${L.length}</span></h3>
   <p class="hint">Renouvellements du traitement habituel, sans remarque du patient. <b>Faites d'abord la prescription dans CareConnect</b>, puis « Accorder » : le patient est prévenu et la demande est classée.</p>
   ${L.map(r=>`<div class="rxb"><div><b>${esc(reqName(r))}</b><small>${(r.request_items||[]).map(i=>esc(i.label)+(i.quantity>1?` ×${i.quantity}`:"")).join(" · ")}</small></div><div class="rxbact"><button class="btn small" data-rxok="${r.id}">Accorder</button><button class="btn ghost small" data-sel="${r.id}">Ouvrir</button></div></div>`).join("")}</section>`; }
const greetWord = () => { const h=new Date().getHours(); return h<18?"Bonjour":"Bonsoir"; };
function inboxHTML(){
  const opts=scopeOpts();
  if(!S.scope) S.scope=S.me.role==="gestion"?"administration":S.me.role==="secretariat"?"secretariat":"mine";
  if(!opts.some(o=>o[0]===S.scope)) S.scope=opts[0][0];
  if(!S.itype) S.itype="all";
  const base=inboxBase(), list=inboxList();
  if(!list.find(r=>r.id===S.sel)) S.sel=(list.find(r=>reqGroup(r)!==3)||list[0])?.id??null;
  const todo=S.reqs.filter(inScope).filter(r=>r.status!=="traite"&&awaitingStaff(r)), urg=todo.filter(r=>reqGroup(r)===0).length;
  const now=new Date(), nArch=S.reqs.filter(inScope).filter(r=>r.status==="traite").length;
  const nShort=base.filter(r=>r.status!=="traite"&&isShort(r)).length;
  const cnt=k=>base.filter(r=>r.type===k).length;
  let body="";
  if(!list.length) body=`<div class="empty">${S.iq?"Aucune demande ne correspond à la recherche.":S.archive?"Aucune conversation classée.":`<span class="yay" aria-hidden="true">🎉</span><b>Tout est traité !</b><br>Rien à traiter pour l'instant.`}</div>`;
  else if(S.archive) body=list.length>8?dayGroupsHTML(list,r=>r.closed_at||r.created_at,"a"):list.map(irowHTML).join("");
  else if(list.filter(r=>reqGroup(r)!==3).length>10){
    // beaucoup de demandes : les prioritaires épinglées en haut, le reste rangé par jour
    const U=list.filter(r=>reqGroup(r)===0), R=list.filter(r=>reqGroup(r)===1||reqGroup(r)===2), W=list.filter(r=>reqGroup(r)===3);
    if(U.length) body+=`<div class="igroup g0">📌 ${IGROUPS[0][1].replace("🔴 ","")} <b>${U.length}</b></div>${U.map(irowHTML).join("")}`;
    if(R.length) body+=`<div class="igroup g2">À traiter, par jour <b>${R.length}</b></div>${dayGroupsHTML(R.sort((a,b)=>reqGroup(a)-reqGroup(b)||lastAt(b)-lastAt(a)),lastAt,"o")}`;
    if(W.length) body+=`<button type="button" class="igroup g3 itoggle" id="i-wait" aria-expanded="${!!S.showWait}"><span>${IGROUPS[3][1]} <b>${W.length}</b></span><span>${S.showWait?"masquer ‹":"afficher ›"}</span></button>${S.showWait?W.map(irowHTML).join(""):""}`;
  }
  else { for(let g=0;g<4;g++){ const L=list.filter(r=>reqGroup(r)===g); if(!L.length) continue;
      if(g===3){ body+=`<button type="button" class="igroup g3 itoggle" id="i-wait" aria-expanded="${!!S.showWait}"><span>${IGROUPS[3][1]} <b>${L.length}</b></span><span>${S.showWait?"masquer ‹":"afficher ›"}</span></button>${S.showWait?L.map(irowHTML).join(""):""}`; }
      else body+=`<div class="igroup g${g}">${IGROUPS[g][1]} <b>${L.length}</b></div>${L.map(irowHTML).join("")}`; } }
  return `<div class="chead"><div><p class="greet">${greetWord()} ${esc(S.me.first_name||"")} 👋</p><h1>${SCOPE_TITLE[S.scope]||"Demandes"}</h1>
   <p>${now.toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long"})} · ${isOpen(now)?'<span class="state on">Ouvert</span>':`<span class="state off">Fermé · réouverture ${fmtWhen(nextOpen(now))}</span>`} · ${todo.length?`<b>${todo.length}</b> demande${todo.length>1?"s":""} attend${todo.length>1?"ent":""} une réponse${urg?`, dont <b class="urgtxt">${urg} urgente${urg>1?"s":""}</b>`:""}`:"aucune demande en attente"}</p></div></div>
  <div class="ibar"><input id="i-q" type="search" class="isearch" placeholder="🔎 Rechercher un patient…" value="${esc(S.iq||"")}" aria-label="Rechercher un patient">
   ${opts.length>1?`<div class="seg" role="group" aria-label="Quelles demandes">${opts.map(([k,l])=>`<button data-scope="${k}" aria-pressed="${S.scope===k}">${l}</button>`).join("")}</div>`:""}
   <div class="seg" role="group" aria-label="Filtrer"><button id="f-open" aria-pressed="${!S.archive}">À traiter</button><button id="f-arch" aria-pressed="${!!S.archive}">Classées (${nArch})</button></div></div>
  <div class="ichips" role="group" aria-label="Type de demande"><button class="ichip all" data-itype="all" aria-pressed="${S.itype==="all"}">Toutes <i>${base.length}</i></button>${ITYPES.filter(k=>cnt(k)||S.itype===k).map(k=>`<button class="ichip t-${k}" data-itype="${k}" aria-pressed="${S.itype===k}">${IEMO[k]} ${TYPES[k].label}${k==="question"||k==="rapport"||k==="document"?"s":k==="rdv"?"":k==="prescription"?"s":""} <i>${cnt(k)}</i></button>`).join("")}${!S.archive&&(nShort||S.short)?`<button class="ichip" id="f-short" aria-pressed="${!!S.short}" title="Rendez-vous de médecine générale de 10 minutes ou moins">⏱ Rendez-vous courts <i>${nShort}</i></button>`:""}</div>
  <div class="pane">
   <div class="list inbox">${body}</div>
   <div id="detail">${rxBatchHTML()}${detailHTML()}</div>
  </div>`;
}
// Bandeau coloré : la raison de la demande, en grand, en tête de la fiche
function reasonKind(r){
  const a=r.answers||{};
  if(r.type==="rdv") return (a.urgence==="Le plus tôt possible"||r.priority==="haute")?["rdvu","Rendez-vous urgent"]:["rdv","Rendez-vous"];
  return [r.type,{question:"Question",prescription:"Prescription",rapport:"Rapport médical",resultats:"Résultats",document:"Document",centre:"Message du centre"}[r.type]||TYPES[r.type]?.label||r.type];
}
function reasonBannerHTML(r){
  const [k,label]=reasonKind(r), a=r.answers||{};
  const items=r.type==="prescription"?(r.request_items||[]).map(i=>i.label).filter(Boolean).slice(0,4).join(", "):"";
  const sub=[a.motif||a.raison||(a.destinataire?"Pour "+a.destinataire:"")||a.type_rapport||a.precision||a.texte||items||"",a.urgence&&r.type!=="rdv"?"":a.urgence].filter(Boolean).map(x=>String(x).slice(0,140));
  return `<div class="rbanner rb-${k}"><b>${esc(label)}</b>${sub.length?`<span>${sub.map(esc).join(" · ")}</span>`:""}</div>`;
}
function detailHTML(){
  const r=S.reqs.find(x=>x.id===S.sel); if(!r) return "";
  const p=S.profiles[r.patient_id]||{}, open=r.status!=="traite", items=r.request_items||[];
  const isRx=r.type==="prescription"&&open&&items.some(i=>!i.decision);
  const dec=S.drafts["d"+r.id]||{}; const allDecided=isRx&&items.filter(i=>!i.decision).every(i=>dec[i.id]);
  const draft=S.drafts["s"+r.id]||"";
  const staffWrote=msgsOf(r).some(m=>!m.from_patient&&!/· message automatique$/.test(m.author_label||""));
  const canClose=isRx?allDecided:true;
  const todo=items.filter(i=>!i.decision);
  const closeBtn=!isRx?(staffWrote||draft.trim()?"Clôturer et classer":"Classer sans répondre"):!allDecided?`Décidez pour chaque médicament (${todo.filter(i=>dec[i.id]).length}/${todo.length})`:todo.some(i=>dec[i.id]==="accorde")?"Valider la prescription et classer":"Envoyer le refus et classer";
  const transferOpts=[`<option value="">Secrétariat</option>`,`<option value="__admin" ${r.queue==="administration"?"selected":""}>Administration</option>`,...S.providers.map(pv=>`<option value="${pv.id}" ${pv.id===r.provider_id?"selected":""}>${esc(P.label(pv))}</option>`)].join("");
  return `<div class="detail">
   <div class="dhead">${r.child_id?avatarHTML(null,reqName(r),52):avatarHTML(AV.get(r.patient_id),patientName(r.patient_id),52)}<div><h2>${esc(reqName(r))}</h2>
    ${r.child_id?`<div class="pinfo"><span>Né(e) le <b>${fmtDate(S.children[r.child_id]?.birth_date)}</b></span><span class="kidmgr">👪 Compte enfant, géré par <b>${esc(guardianNames(r.child_id,r.patient_id))}</b></span><span>Tél. parent <b>${esc(p.phone||"—")}</b></span></div>`
    :`<div class="pinfo"><span>Né(e) le <b>${fmtDate(p.birth_date)}</b></span><span>Tél. <b>${esc(p.phone||"—")}</b></span></div>`}
    ${extraContactsHTML(p)}
    <div class="pfline">${r.child_id?pfBtn("c",r.child_id,"Page patient"):pfBtn("p",r.patient_id,"Page patient")}${r.purged_at?"":`<button type="button" class="linkbtn pfbtn" id="spdf" style="margin-left:14px" title="Télécharger la conversation en PDF, par exemple pour la classer dans CareConnect">📄 PDF de la conversation</button>`}</div>${r.child_id?pfPeekHTML("c",r.child_id):pfPeekHTML("p",r.patient_id)}
    <div class="meta" style="margin-top:6px"><span class="tag">${TYPES[r.type].label}</span>${durHTML(r)}${teamOkHTML(r)}<span class="pill st-${stClass(r)}">${stLabel(r)}</span><span>Reçue ${fmt(r.created_at)} · ${esc(reqWho(r))}</span></div></div></div>
   ${open?`<div class="prioedit"><span class="hint">Priorité</span>${["haute","normale","basse"].map(k=>`<button class="dec p-${k}" aria-pressed="${r.priority===k}" data-prio="${k}">${PRIO_LABEL[k]}</button>`).join("")}</div><div>${dueHTML(r)}</div>`:""}
      ${open&&r.type!=="centre"?(canMarkSeen(r)?`<div class="seenrow"><button class="btn ghost seenbtn" id="seen">✓ Vu · prévenir le patient</button><span class="hint">Le patient voit que sa demande est en cours de traitement (notification, sans e-mail).</span></div>`
     :seenSinceLast(r)?`<div class="seenrow"><span class="seenok">✓ Patient prévenu ${fmt(seenSinceLast(r).created_at)}</span></div>`:""):""}
   ${notesHTML(r)}
   ${reasonBannerHTML(r)}
   ${r.purged_at?"":`<dl class="qa">${Object.entries(r.answers||{}).filter(([k,v])=>!HIDDEN_KEYS.has(k)&&!(k==="fichiers"&&!v)).map(([k,v])=>`<div><dt>${esc(LABELS[k]||k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`}
   ${items.some(i=>i.decision)?`<div class="itemlist">${items.filter(i=>i.decision).map(i=>`<div><span>${esc(i.label)}<small class="qty">${qtyText(i.quantity||1)}</small></span><span class="dtag ${i.decision==="accorde"?"ok":"no"}">${i.decision==="accorde"?"Accordé":"Refusé"}</span></div>`).join("")}</div>`:""}
   ${msgsOf(r).length||(r.request_updates||[]).length||r.purged_at||!open?chatHTML(r,"centre"):""}
   ${open?`${isRx?`<div class="rx"><p class="hint" style="margin:0">Décision par médicament</p>${todo.map(it=>`<div class="rxrow"><span>${esc(it.label)}<b class="qty">${qtyText(it.quantity||1)}</b></span><div class="decs"><button class="dec ok" aria-pressed="${dec[it.id]==="accorde"}" data-dec="${it.id}:accorde">Accorder</button><button class="dec no" aria-pressed="${dec[it.id]==="refuse"}" data-dec="${it.id}:refuse">Refuser</button></div></div>`).join("")}</div>`:""}
   ${r.child_id?`<p class="kidnote">👪 Compte enfant : votre réponse sera lue par ${guardianPlural(r.child_id)?"ses parents":"son parent"}, ${esc(guardianNames(r.child_id,r.patient_id))}.</p>`:""}
   ${composerHTML("s"+r.id)}
   ${guidedReq(r)?`<div class="gstaff"><label class="chk2"><input type="checkbox" id="g-allow" ${S.drafts["ga"+r.id]!==false?"checked":""}> Le patient peut répondre à ce message</label>
    <span class="hint">${r.patient_can_reply?"✍️ Le patient peut actuellement écrire (jusqu'à votre prochain message). <button type=\"button\" class=\"linkbtn\" id=\"g-revoke\">Retirer</button>":"🔒 Réponses guidées : le patient ne peut pas écrire. Décochez la case si vous ne voulez pas qu'il réponde."}</span></div>`:""}
   <div class="btnrow"><button class="btn" id="close" ${canClose?"":"disabled"}>${closeBtn}</button></div>
   <p class="hint">Le message écrit ci-dessus est envoyé avec la clôture ; sans message, la demande est simplement classée. <b>Avant de classer, reportez dans CareConnect ce qui doit rester au dossier</b> : la conversation et ses pièces jointes sont effacées ${PURGE_DAYS} jours après la clôture.</p>
   <div class="transfer">${r.status==="nouveau"?'<button class="linkbtn" id="take">Je m\'en occupe</button>':""}<label class="hint" for="tr">Transférer à</label><select id="tr">${transferOpts}</select><button class="linkbtn" id="dotr">Transférer</button>
    <textarea id="trnote" class="trnote" rows="2" maxlength="1000" placeholder="Un mot pour le collègue (facultatif) : visible seulement par l'équipe, jamais par le patient"></textarea>
    ${r.type!=="centre"?`<label class="chk2 trinform"><input type="checkbox" id="trinform" checked> Prévenir le patient que sa demande est transmise</label>`:""}</div>
   <p class="hint">Envoyer garde la conversation ouverte. Pas de diagnostic ni de résultat détaillé par message : pour un problème médical, proposez un rendez-vous.</p>`
   :r.purged_at?`<div class="closed"><b>Contenu effacé le ${fmtDate(r.purged_at)}</b><span>Effacement automatique ${PURGE_DAYS} jours après la clôture.</span></div>`
   :`<div class="closed"><b>Classée ${r.closed_at?fmt(r.closed_at):""}</b><span>Le patient peut la relire mais plus y écrire. Effacement automatique le ${fmtDate(purgeDate(r))}.</span><div class="btnrow"><button class="btn ghost" id="spdf2">${IC.doc} Télécharger en PDF</button><button class="btn ghost" id="reopen">Rouvrir</button></div></div>`}
  </div>`;
}
// Mots laissés lors d'un transfert (visibles seulement par l'équipe)
function notesHTML(r){ const N=(S.notes||[]).filter(n=>n.request_id===r.id); if(!N.length) return "";
  return `<div class="tnotes">${N.map(n=>`<div class="tnote"><span aria-hidden="true">📝</span><div><small>Mot de <b>${esc(teamName(n.author_id))}</b>${n.target?` pour <b>${esc(n.target)}</b>`:""} · ${fmt(n.created_at)} · <i>visible seulement par l'équipe</i></small><p>${esc(n.body)}</p></div></div>`).join("")}</div>`; }
const opened=new Set();
function bindInbox(){
  $$("[data-scope]").forEach(b=>b.onclick=()=>{ S.scope=b.dataset.scope; S.sel=null; render(); });
  $$("[data-itype]").forEach(b=>b.onclick=()=>{ S.itype=b.dataset.itype; S.sel=null; render(); });
  $("#f-open").onclick=()=>{ S.archive=false; S.sel=null; render(); };
  $("#f-arch").onclick=()=>{ S.archive=true; S.sel=null; render(); };
  const fs=$("#f-short"); if(fs) fs.onclick=()=>{ S.short=!S.short; S.sel=null; render(); };
  const w=$("#i-wait"); if(w) w.onclick=()=>{ S.showWait=!S.showWait; render(); };
  $$("[data-day]").forEach(b=>b.onclick=()=>{ S.dayOpen[b.dataset.day]=b.getAttribute("aria-expanded")!=="true"; render(); });
  const q=$("#i-q"); let tm; q.oninput=()=>{ clearTimeout(tm); tm=setTimeout(()=>{ S.iq=q.value; S.sel=null; render(); const n=$("#i-q"); if(n){ n.focus(); n.setSelectionRange(n.value.length,n.value.length); } },250); };
  $$("[data-sel]").forEach(b=>b.onclick=()=>{ clearPend(); S.sel=+b.dataset.sel; render(); if(innerWidth<760) $("#detail").scrollIntoView({behavior:"smooth"}); });
  $$("[data-rxok]").forEach(b=>b.onclick=async()=>{ if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent="Confirmer ?"; return; }
    const r=S.reqs.find(x=>x.id===+b.dataset.rxok); if(!r) return; b.disabled=true;
    const dec={}; (r.request_items||[]).forEach(i=>dec[i.id]="accorde");
    if(await run(()=>sb.rpc("close_request",{p_id:r.id,p_body:null,p_decisions:dec}),`Prescription accordée · ${reqName(r)} prévenu(e)`)) await refresh(); else b.disabled=false; });
  bindDetail();
}
function bindDetail(){
  const r=S.reqs.find(x=>x.id===S.sel); if(!r) return;
  if(!opened.has(r.id)){ opened.add(r.id); sb.rpc("mark_request_opened",{p_id:r.id}).then(()=>{}); }
  ["#spdf","#spdf2"].forEach(sel=>{ const b=$(sel); if(b) b.onclick=()=>staffConvPdf(r,b); });
  const ro=$("#reopen"); if(ro){ ro.onclick=async()=>{ if(await run(()=>sb.rpc("reopen_request",{p_id:r.id}),"Conversation rouverte")){ S.archive=false; await refresh(); } }; return; }
  if(r.status==="traite") return;
  const close=$("#close"), key="s"+r.id;
  const isRx=r.type==="prescription"&&(r.request_items||[]).some(i=>!i.decision);
  const dec=S.drafts["d"+r.id]||(S.drafts["d"+r.id]={});
  bindComposer(key, async (text,pend)=>{
    const allow=guidedReq(r)&&!!$("#g-allow")?.checked;
    const ok = pend ? await uploadAtt(r.id,pend,text) : await run(()=>sendWithReply(key, rp=>sb.rpc("staff_message",rp?{p_id:r.id,p_body:text,p_reply:rp}:{p_id:r.id,p_body:text})),allow?"Message envoyé · le patient peut répondre":"Message envoyé · patient notifié");
    if(!ok) return false;
    if(allow){ const {error}=await sb.rpc("request_allow_reply",{p_id:r.id,p_allow:true}); if(error) toast("Le message est parti, mais l'autorisation de répondre n'a pas pu être donnée : "+frError(error)); }
    delete S.drafts["ga"+r.id]; S.drafts[key]=""; clearPend(); await refresh(); return true;
  }, v=>{ if(!isRx){ close.disabled=false; close.textContent=v.trim()||msgsOf(r).some(m=>!m.from_patient&&!/· message automatique$/.test(m.author_label||""))?"Clôturer et classer":"Classer sans répondre"; } });
  bindTplPicker(r);
  const ga=$("#g-allow"); if(ga) ga.onchange=()=>{ S.drafts["ga"+r.id]=ga.checked; };
  const gr=$("#g-revoke"); if(gr) gr.onclick=async()=>{ if(await run(()=>sb.rpc("request_allow_reply",{p_id:r.id,p_allow:false}),"Le patient ne peut plus écrire")) await refresh(); };
  $$("[data-prio]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.rpc("set_request_priority",{p_id:r.id,p_priority:b.dataset.prio}),`Priorité : ${PRIO_LABEL[b.dataset.prio]}`)) await refresh(); });
  $$("[data-dec]").forEach(b=>b.onclick=()=>{ const [id,d]=b.dataset.dec.split(":"); dec[id]=dec[id]===d?undefined:d; if(!dec[id]) delete dec[id]; render(); });
  close.onclick=async()=>{ const text=($("#c-text")?.value||"").trim();
    const silent=!isRx&&!text&&!msgsOf(r).some(m=>!m.from_patient&&!/· message automatique$/.test(m.author_label||""));
    if(silent&&!close.dataset.ok){ tMsgDialog("Classer sans répondre ?",`<p class="hint" style="margin:0">Le patient verra sa demande comme traitée, sans message de votre part.</p>`,"Classer","",async()=>{ close.dataset.ok="1"; setTimeout(()=>close.click(),0); return true; }); return; }
    close.disabled=true;

    const decisions={}; for(const [k,v] of Object.entries(dec)) decisions[k]=v;
    if(await run(()=>sb.rpc("close_request",{p_id:r.id,p_body:text||null,p_decisions:decisions}),"Conversation classée")){ S.drafts[key]=""; delete S.drafts["d"+r.id]; clearPend(); await refresh(); } else close.disabled=false; };
  const sn=$("#seen"); if(sn) sn.onclick=async()=>{ sn.disabled=true; if(await run(()=>sb.rpc("mark_request_seen",{p_id:r.id}),"Patient prévenu : demande vue")) await refresh(); else sn.disabled=false; };
  const tk=$("#take"); if(tk) tk.onclick=async()=>{ if(await run(()=>sb.rpc("take_request",{p_id:r.id}),"Demande prise en charge")) await refresh(); };
  $("#dotr").onclick=async()=>{ const v=$("#tr").value||null, note=($("#trnote")?.value||"").trim();
    if(note){ const tgt=v==="__admin"?"Administration":v?provName(v):"Secrétariat";
      const {error}=await sb.rpc("add_transfer_note",{p_id:r.id,p_body:note,p_target:tgt}); if(error){ toast("Le mot n'a pas pu être enregistré : "+frError(error)); return; } }
    if($("#trinform")?.checked){ const {error}=await sb.rpc("inform_patient_transfer",{p_id:r.id,p_target:v==="__admin"?"administration":v||"secretariat"});
      if(error) toast("Le patient n'a pas pu être prévenu : "+frError(error)); }
    const ok = v==="__admin" ? await run(()=>sb.rpc("transfer_to_administration",{p_id:r.id}),"Transférée : Administration")
                             : await run(()=>sb.rpc("transfer_request",{p_id:r.id,p_provider:v}),`Transférée : ${v?provName(v):"Secrétariat"}`);
    if(ok){ S.sel=null; await refresh(); } };
}

/* ----- écrire en premier à un patient ----- */
const SUBJECTS=["Résultats","Document ou certificat","Rappel (vaccin, contrôle…)","Information","Autre"];
// Recherche d'un patient (compte validé) ou d'un enfant validé, par nom ou prénom
async function searchPatients(words){
  const w=words[0];
  const [a,b]=await Promise.all([
    sb.from("profiles").select("id,first_name,last_name,birth_date,phone").eq("role","patient").eq("status","active").or(`first_name.ilike.*${w}*,last_name.ilike.*${w}*`).limit(20),
    sb.from("children").select("id,first_name,last_name,birth_date,status,created_by").eq("status","active").is("removed_at",null).or(`first_name.ilike.*${w}*,last_name.ilike.*${w}*`).limit(20)]);
  if(a.error&&b.error) return null;
  const all=[...(a.data||[]),...(b.data||[]).map(c=>({...c,child:true}))];
  return all.filter(p=>words.every(x=>norm(`${p.first_name||""} ${p.last_name||""}`).includes(x))).slice(0,12);
}
const patientPickRow = p => `<button type="button" class="row" data-pick="${p.id}"><div class="ic">${IC.user}</div><div><b>${esc(`${p.first_name||""} ${p.last_name||""}`)}</b><small>Né(e) le ${fmtDate(p.birth_date)} · ${p.child?"Enfant (via ses parents)":p.record?`Fiche sans compte · tél. ${esc(p.phone||"—")}`:`Tél. ${esc(p.phone||"—")}`}</small></div><span></span></button>`;
function composeHTML(){
  const C=S.compose||(S.compose={patient:null,subject:SUBJECTS[0],body:"",files:[],reply:true,q:""}), pt=C.patient;
  const who=S.me.provider_id?provName(S.me.provider_id):isGestion()?"Administration":"Secrétariat";
  return `<div class="chead"><div><h1>Écrire à un patient</h1><p>Pour un patient qui a un compte validé dans l'app. Il reçoit une notification neutre, sans contenu médical. Envoyé au nom de : <b>${esc(who)}</b>.</p></div></div>
  <div class="compose card">
   <h3>1. Destinataire</h3>
   ${pt?`<div class="recipient">${AV.get(pt.id)?avatarHTML(AV.get(pt.id),`${pt.first_name||""} ${pt.last_name||""}`,40):`<div class="ic">${IC.user}</div>`}<div><b>${esc(`${pt.first_name||""} ${pt.last_name||""}`)}</b><small>Né(e) le ${fmtDate(pt.birth_date)} · ${pt.child?"Enfant : le message va à ses parents dans l'app":`Tél. ${esc(pt.phone||"—")}`}</small></div><button type="button" class="linkbtn" id="cp-change">Changer</button></div>
     <p class="hint" style="margin:0">Vérifiez la date de naissance : un message au mauvais patient est une fuite de données.</p>`
   :`<label class="fld" for="cp-q">Nom ou prénom du patient<input id="cp-q" type="text" autocomplete="off" placeholder="Au moins 2 lettres" value="${esc(C.q)}"></label><div id="cp-res"></div>`}
   <h3>2. Message</h3>
   <label class="fld" for="cp-subj">Sujet<select id="cp-subj">${SUBJECTS.map(x=>`<option ${x===C.subject?"selected":""}>${x}</option>`).join("")}</select></label>
   <label class="fld" for="cp-body">Message au patient<textarea id="cp-body" rows="5" maxlength="4000" placeholder="Ex. Vos résultats de prise de sang sont normaux. Vous les trouverez en pièce jointe.">${esc(C.body)}</textarea></label>
   <div class="filelist">${C.files.map((f,i)=>`<div class="fileitem">${f.kind==="image"?`<img src="${f.url}" alt="">`:f.kind==="audio"?IC.mic:IC.doc}<span><b>${esc(f.name)}</b><small>${f.kind==="audio"?dur(f.duration)+" · ":""}${f.pages?f.pages+" page"+(f.pages>1?"s":"")+" · ":""}${kb(f.blob.size)}</small>${f.kind==="audio"?`<audio controls preload="metadata" src="${f.url}"></audio>`:""}</span><button type="button" class="linkbtn" data-cprm="${i}">Retirer</button></div>`).join("")}</div>
   ${CREC?`<div class="cprec" role="status"><span class="recdot" aria-hidden="true"></span><span id="cp-rtime" class="rtime">${dur(Math.floor((Date.now()-CREC.t0)/1000))}</span><span>Enregistrement en cours… (3 min max.)</span><button type="button" class="btn" id="cp-rstop">Terminer</button><button type="button" class="linkbtn" id="cp-rcancel">Annuler</button></div>`:""}
   <input type="file" id="cp-file" accept="image/*,application/pdf" multiple hidden>
   ${C.files.length<5&&!CREC?`<div class="btnrow"><button type="button" class="btn ghost" id="cp-pick">${IC.clip} Joindre un PDF ou une photo</button><button type="button" class="btn ghost" id="cp-scan">${IC.scan} Scanner</button><button type="button" class="btn ghost" id="cp-fiche">📋 Fiche conseil</button>${canRecord()&&!C.files.some(f=>f.kind==="audio")?`<button type="button" class="btn ghost" id="cp-mic">${IC.mic} Message vocal</button>`:""}</div>`:""}
   <p class="hint" style="margin:0">Le texte est facultatif si vous joignez un message vocal ou un document.</p>
   <h3>3. Réponse</h3>
   <label class="chk2"><input type="radio" name="cp-r" value="1" ${C.reply?"checked":""}> Le patient peut répondre</label>
   <label class="chk2"><input type="radio" name="cp-r" value="0" ${C.reply?"":"checked"}> Pour information (classée d'emblée, le patient peut la lire mais pas répondre)</label>
   <div class="btnrow"><button class="btn" id="cp-send" ${pt&&(C.body.trim()||C.files.length)&&!CREC?"":"disabled"}>${pt?`Envoyer à ${esc(`${pt.first_name||""} ${pt.last_name||""}`.trim())}`:"Choisissez d'abord le patient"}</button><button type="button" class="btn ghost" id="cp-reset">Effacer</button></div>
  </div>`;
}
function bindCompose(){
  const C=S.compose;
  const upd=()=>{ const b=$("#cp-send"); if(b) b.disabled=!(C.patient&&(C.body.trim()||C.files.length))||!!CREC; };
  const mic=$("#cp-mic"); if(mic) mic.onclick=()=>composeRecStart();
  const rs=$("#cp-rstop"); if(rs) rs.onclick=()=>composeRecStop(true);
  const rc=$("#cp-rcancel"); if(rc) rc.onclick=()=>composeRecStop(false);
  $("#cp-subj").onchange=e=>C.subject=e.target.value;
  $("#cp-body").oninput=e=>{ C.body=e.target.value; upd(); };
  $$("[name=cp-r]").forEach(r=>r.onchange=()=>C.reply=r.value==="1");
  const ch=$("#cp-change"); if(ch) ch.onclick=()=>{ C.patient=null; render(); $("#cp-q")?.focus(); };
  const q=$("#cp-q");
  if(q){ let t; const search=async()=>{ C.q=q.value; const words=norm(q.value).replace(/[*%,().]/g," ").split(/\s+/).filter(w=>w.length>=2), out=$("#cp-res");
      if(!words.length){ out.innerHTML=""; return; }
      const rows=await searchPatients(words); if(rows===null){ out.innerHTML=`<p class="hint">La recherche n'a pas fonctionné. Réessayez.</p>`; return; }
      out.innerHTML=rows.length?`<div class="list">${rows.map(p=>patientPickRow(p)).join("")}</div>`:`<p class="hint">Aucun patient avec un compte validé ne correspond.</p>`;
      out.querySelectorAll("[data-pick]").forEach(b=>b.onclick=async()=>{ C.patient=rows.find(p=>p.id===b.dataset.pick); if(!C.patient.child) await loadAvatars([C.patient.id]); render(); $("#cp-body")?.focus(); }); };
    q.oninput=()=>{ clearTimeout(t); t=setTimeout(search,300); }; if(C.q) search(); q.focus({preventScroll:true}); }
  const inp=$("#cp-file"), pk=$("#cp-pick"); if(pk) pk.onclick=()=>inp.click();
  const cf=$("#cp-fiche"); if(cf) cf.onclick=()=>pickFiche(p=>{ C.files.push({...p,key:"compose"}); render(); });
  inp.onchange=async()=>{ for(const f of [...inp.files].slice(0,5-C.files.length)){ try{ C.files.push(await prepFile(f,"compose")); }catch(e){ toast(e.message); } } inp.value=""; render(); };
  const sc=$("#cp-scan"); if(sc) sc.onclick=()=>openScanner(pend=>{ C.files.push(pend); render(); });
  $$("[data-cprm]").forEach(b=>b.onclick=()=>{ const f=C.files.splice(+b.dataset.cprm,1)[0]; if(f&&f.url) URL.revokeObjectURL(f.url); render(); });
  $("#cp-reset").onclick=()=>{ if(CREC) composeRecStop(false); C.files.forEach(f=>f.url&&URL.revokeObjectURL(f.url)); S.compose=null; render(); };
  const send=$("#cp-send"); send.onclick=async()=>{ if(CREC) return; send.disabled=true; send.textContent="Envoi…";
    const r=await run(()=>sb.rpc("staff_start_conversation",{p_patient:C.patient.child?null:C.patient.id,p_subject:C.subject,p_body:C.body.trim(),p_child:C.patient.child?C.patient.id:null}));
    if(!r){ send.disabled=false; send.textContent="Réessayer"; return; }
    const id=r.data; let okAll=true;
    for(const f of C.files){ if(!await uploadAtt(id,f,null)){ okAll=false; break; } }
    if(!C.reply) await run(()=>sb.rpc("close_request",{p_id:id,p_body:null}));
    else if(S.guided) await sb.rpc("request_allow_reply",{p_id:id,p_allow:true});
    toast(okAll?"Message envoyé · patient notifié":"Message envoyé, mais une pièce jointe a échoué : ajoutez-la dans la conversation.");
    C.files.forEach(f=>f.url&&URL.revokeObjectURL(f.url)); S.compose=null;
    if(C.patient.child) S.children[C.patient.id]=C.patient; else S.profiles[C.patient.id]=C.patient; S.cscreen="inbox"; S.archive=!C.reply; await refresh();
    const nr=S.reqs.find(x=>x.id===id); if(nr){ S.scope="all"; S.iq=""; S.itype="all"; S.sel=id; render(); } };
}

/* ----- message vocal dans « Écrire à un patient » ----- */
let CREC=null;
async function composeRecStart(){
  if(CREC) return;
  if(!canRecord()) return toast("L'enregistrement vocal n'est pas disponible sur cet appareil.");
  let stream; try{ stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}); }
  catch(e){ return toast("Le micro n'est pas autorisé. Autorisez-le dans les réglages du navigateur."); }
  const type=recType(); let mr;
  try{ mr=new MediaRecorder(stream, type?{mimeType:type,audioBitsPerSecond:32000}:{audioBitsPerSecond:32000}); }
  catch(e){ try{ mr=new MediaRecorder(stream); }catch(e2){ stream.getTracks().forEach(t=>t.stop()); return toast("L'enregistrement vocal n'est pas disponible sur cet appareil."); } }
  const chunks=[], t0=Date.now(); mr.ondataavailable=e=>{ if(e.data&&e.data.size) chunks.push(e.data); };
  CREC={mr,stream,chunks,t0,type,tick:setInterval(()=>{ const s=Math.floor((Date.now()-t0)/1000), el=$("#cp-rtime"); if(el) el.textContent=dur(s); if(s>=180) composeRecStop(true); },250)};
  mr.start(1000); render();
}
function composeRecStop(keep){
  const R=CREC; if(!R) return; CREC=null; clearInterval(R.tick);
  const ms=Date.now()-R.t0;
  R.mr.onstop=async()=>{ R.stream.getTracks().forEach(t=>t.stop());
    if(!keep||!S.compose) return render();
    if(!R.chunks.length) await new Promise(r=>setTimeout(r,400));
    if(!R.chunks.length){ toast("L'enregistrement n'a pas fonctionné sur cet appareil. Réessayez."); return render(); }
    if(ms<800){ toast("Message vocal trop court."); return render(); }
    const mime=((R.mr.mimeType||R.type||"audio/webm").split(";")[0]).replace("audio/x-m4a","audio/mp4").replace("audio/aac","audio/mp4");
    const blob=new Blob(R.chunks,{type:mime});
    S.compose.files.push({key:"compose",kind:"audio",mime,name:"Message vocal",blob,url:URL.createObjectURL(blob),duration:Math.max(1,Math.round(ms/1000))});
    render(); };
  try{ R.mr.stop(); }catch(e){ R.stream.getTracks().forEach(t=>t.stop()); render(); }
}

/* ----- inventaire (équipe) ----- */
const INV_ST={a_commander:"À commander",commande:"Commandé",recu:"Reçu"};
const invOpen = () => (S.inventory||[]).filter(i=>i.status==="a_commander").length;
const INVPH=new Map();
function invPhoto(id){
  if(INVPH.has(id)) return INVPH.get(id);
  const p=(async()=>{ const {data,error}=await sb.rpc("get_inventory_photo",{p_id:id}); if(error||!data||!data[0]) throw error||new Error("photo");
    const d=data[0], bin=atob(d.data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([u8],{type:d.mime})); })();
  INVPH.set(id,p); p.catch(()=>INVPH.delete(id)); return p;
}
async function loadInventory(){
  const [it,ph]=await Promise.all([sb.from("inventory_items").select("*").order("created_at",{ascending:false}).limit(1000),
    sb.from("inventory_photos").select("id,item_id").limit(3000)]);
  if(!it.error) S.inventory=it.data||[]; if(!ph.error) S.invPhotos=ph.data||[];
}
const newInv = () => ({title:"",qty:"",notes:"",urgent:false,photos:[],tab:"a_commander",q:"",sel:[],open:null,more:false,all:false});
// Inventaire compact : une ligne par article, ajout rapide en une ligne, actions groupées
function invSimilar(t){ const w=norm(t||"").split(/\s+/).filter(x=>x.length>2); if(!w.length) return null;
  return (S.inventory||[]).find(i=>i.status!=="recu"&&w.every(x=>norm(i.title).includes(x)))||null; }
function orderHTML(){
  const I=S.inv||(S.inv=newInv()); I.sel=I.sel||[];
  const all=S.inventory||[], n=st=>all.filter(i=>i.status===st).length, since=Date.now()-60*864e5;
  const q=norm(I.q||"").split(/\s+/).filter(Boolean);
  let list=all.filter(i=>i.status===I.tab).filter(i=>!q.length||q.every(x=>norm(`${i.title} ${i.quantity||""} ${i.notes||""}`).includes(x)));
  const hidden=I.tab==="recu"&&!I.all?list.filter(i=>new Date(i.status_at||i.created_at)<since).length:0;
  if(I.tab==="recu"&&!I.all) list=list.filter(i=>new Date(i.status_at||i.created_at)>=since);
  list.sort((a,b)=>I.tab==="recu"?new Date(b.status_at||b.created_at)-new Date(a.status_at||a.created_at):(b.urgent-a.urgent)||new Date(b.created_at)-new Date(a.created_at));
  const phs=id=>(S.invPhotos||[]).filter(p=>p.item_id===id), dup=invSimilar(I.title);
  const next={a_commander:["commande","Commandé"],commande:["recu","Reçu"]}[I.tab];
  const canDel=it=>it.created_by===S.me.id||isDesk()||isGestion();
  const row=it=>{ const ph=phs(it.id), op=I.open===it.id, urg=it.urgent&&it.status!=="recu";
    return `<div class="invrow${urg?" isurg":""}${op?" open":""}">
     ${next?`<label class="invchk"><input type="checkbox" data-invsel="${it.id}" ${I.sel.includes(it.id)?"checked":""} aria-label="Sélectionner ${esc(it.title)}"></label>`:""}
     <button type="button" class="invmain" data-invopen="${it.id}" aria-expanded="${op}"><b>${esc(it.title)}</b>${it.quantity?`<span class="invqty">${esc(it.quantity)}</span>`:""}${urg?`<span class="invtag">Urgent</span>`:""}${ph.length?`<span class="invcam" aria-label="${ph.length} photo${ph.length>1?"s":""}">📷${ph.length>1?ph.length:""}</span>`:""}
      ${it.notes&&!op?`<small class="invnote1">${esc(it.notes)}</small>`:""}</button>
     <small class="invwho">${esc(teamName(it.created_by))} · ${fmt(it.created_at)}${it.status!=="a_commander"&&it.status_at?`<br>${INV_ST[it.status]} ${fmt(it.status_at)}`:""}</small>
     <div class="invacts">${next?`<button type="button" class="mini" data-invst="${next[0]}" data-id="${it.id}">✓ ${next[1]}</button>`:""}</div>
     ${op?`<div class="invdet">${it.notes?`<p class="invnotes">${esc(it.notes)}</p>`:""}
       ${ph.length?`<div class="invphotos">${ph.map(p=>`<button type="button" class="invph" data-invph="${p.id}" aria-label="Agrandir la photo"><img alt=""></button>`).join("")}</div>`:""}
       <small class="invmeta">Demandé par ${esc(teamName(it.created_by))} ${fmt(it.created_at)}${it.status!=="a_commander"&&it.status_at?` · ${INV_ST[it.status]} ${fmt(it.status_at)}${it.status_by?` (${esc(teamName(it.status_by))})`:""}`:""}</small>
       <div class="btnrow">${it.status!=="a_commander"?`<button class="btn ghost" data-invst="a_commander" data-id="${it.id}">Remettre à commander</button>`:""}${canDel(it)?`<button class="linkbtn" data-invdel="${it.id}">Supprimer</button>`:""}</div></div>`:""}
    </div>`; };
  return `<p class="hint invintro">Ce qui manque au centre. Toute l'équipe ajoute ; le secrétariat coche ce qui est commandé puis reçu.</p>
  <div class="inv">
   <section class="card invquick">
    <div class="invline"><input id="inv-title" maxlength="200" autocomplete="off" placeholder="Ce qu'il faut (ex. gel d'échographie)" value="${esc(I.title)}" aria-label="Ce qu'il faut">
     <input id="inv-qty" class="invq" maxlength="60" autocomplete="off" placeholder="Quantité" value="${esc(I.qty)}" aria-label="Quantité (facultatif)">
     <label class="invurgchip"><input type="checkbox" id="inv-urg" ${I.urgent?"checked":""}> Urgent</label>
     <button type="button" class="cbtn" id="inv-pick" title="Ajouter une photo" aria-label="Ajouter une photo" ${I.photos.length>=3?"disabled":""}>${IC.scan}</button>
     <button class="btn" id="inv-add" ${I.title.trim()?"":"disabled"}>Ajouter</button></div>
    ${dup?`<p class="invdup">Déjà dans la liste : <b>${esc(dup.title)}</b>${dup.quantity?` (${esc(dup.quantity)})`:""} · ${INV_ST[dup.status].toLowerCase()}, demandé par ${esc(teamName(dup.created_by))}. Ajoutez seulement si c'est autre chose.</p>`:""}
    ${I.more?`<textarea id="inv-notes" rows="2" maxlength="1000" placeholder="Marque, référence, fournisseur, taille…" aria-label="Précisions">${esc(I.notes)}</textarea>`:`<button type="button" class="linkbtn invmore" id="inv-more">+ Précisions (marque, référence…)</button>`}
    ${I.photos.length?`<div class="invphotos">${I.photos.map((p,i)=>`<div class="invph"><img src="${p.url}" alt="Photo ${i+1}"><button type="button" class="invrm" data-invrm="${i}" aria-label="Retirer la photo">✕</button></div>`).join("")}</div>`:""}
    <input type="file" id="inv-file" accept="image/*" hidden>
   </section>
   <div class="invbar"><div class="tabs">${Object.entries(INV_ST).map(([k,l])=>`<button class="tab" data-invtab="${k}" aria-pressed="${I.tab===k}">${l}${k!=="recu"&&n(k)?`<span class="n">${n(k)}</span>`:""}</button>`).join("")}</div>
    <input id="inv-q" type="search" class="pcq" placeholder="Rechercher…" value="${esc(I.q||"")}" aria-label="Rechercher dans l'inventaire"></div>
   ${I.sel.length&&next?`<div class="invbulk"><b>${I.sel.length} sélectionné${I.sel.length>1?"s":""}</b><button type="button" class="btn" id="inv-bulk">Marquer ${next[1].toLowerCase()}${I.sel.length>1?"s":""}</button><button type="button" class="linkbtn" id="inv-unsel">Annuler</button></div>`:""}
   <div class="list invtable">${list.length?`${next&&list.length>1?`<label class="invall"><input type="checkbox" id="inv-selall" ${list.every(i=>I.sel.includes(i.id))?"checked":""}> Tout sélectionner</label>`:""}${list.map(row).join("")}`
     :`<div class="empty">${q.length?"Rien ne correspond.":I.tab==="a_commander"?"Rien à commander pour l'instant.":I.tab==="commande"?"Aucune commande en cours.":"Rien de reçu ces 60 derniers jours."}</div>`}</div>
   ${hidden?`<button type="button" class="linkbtn" id="inv-all">Afficher l'historique complet (${hidden} plus ancien${hidden>1?"s":""})</button>`:""}
  </div>`;
}
function bindOrder(){
  const I=S.inv, t=$("#inv-title"), add=$("#inv-add");
  let dupT=null; t.oninput=()=>{ I.title=t.value; add.disabled=!I.title.trim(); clearTimeout(dupT); dupT=setTimeout(()=>{ const had=!!$(".invdup"), has=!!invSimilar(I.title); if(had!==has){ render(); const n=$("#inv-title"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); } },400); };
  t.onkeydown=e=>{ if(e.key==="Enter"&&!add.disabled) add.click(); };
  $("#inv-qty").oninput=e=>{ I.qty=e.target.value; };
  $("#inv-qty").onkeydown=e=>{ if(e.key==="Enter"&&!add.disabled) add.click(); };
  const nt=$("#inv-notes"); if(nt) nt.oninput=e=>{ I.notes=e.target.value; };
  const mo=$("#inv-more"); if(mo) mo.onclick=()=>{ I.more=true; render(); $("#inv-notes")?.focus(); };
  $("#inv-urg").onchange=e=>{ I.urgent=e.target.checked; };
  const f=$("#inv-file"), pk=$("#inv-pick"); if(pk) pk.onclick=()=>f.click();
  f.onchange=async()=>{ const x=f.files[0]; f.value=""; if(!x) return;
    try{ const blob=await shrinkImage(x); if(blob.size>3*1048576) throw 0; I.photos.push({blob,url:URL.createObjectURL(blob)}); render(); }
    catch(e){ toast("Cette photo n'a pas pu être lue. Essayez une autre photo."); } };
  $$("[data-invrm]").forEach(b=>b.onclick=()=>{ const ph=I.photos.splice(+b.dataset.invrm,1)[0]; if(ph) URL.revokeObjectURL(ph.url); render(); });
  add.onclick=async()=>{ add.disabled=true; add.textContent="Ajout…";
    const r=await run(()=>sb.rpc("add_inventory_item",{p_title:I.title,p_quantity:I.qty||null,p_notes:I.notes||null,p_urgent:I.urgent}));
    if(!r){ add.disabled=false; add.textContent="Ajouter"; return; }
    let okAll=true;
    for(const ph of I.photos){ const d=await blobToB64(ph.blob); if(!await run(()=>sb.rpc("add_inventory_photo",{p_item:r.data,p_mime:"image/jpeg",p_data:d}))){ okAll=false; break; } }
    I.photos.forEach(ph=>URL.revokeObjectURL(ph.url)); Object.assign(I,{title:"",qty:"",notes:"",urgent:false,photos:[],more:false,tab:"a_commander"});
    toast(okAll?"Ajouté à l'inventaire":"Ajouté, mais une photo n'a pas pu être envoyée."); await loadInventory(); render(); $("#inv-title")?.focus(); };
  $$("[data-invtab]").forEach(b=>b.onclick=()=>{ I.tab=b.dataset.invtab; I.sel=[]; I.open=null; render(); });
  const qi=$("#inv-q"); let qt; qi.oninput=()=>{ clearTimeout(qt); qt=setTimeout(()=>{ I.q=qi.value; render(); const n=$("#inv-q"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },250); };
  $$("[data-invopen]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.invopen; I.open=I.open===id?null:id; render(); });
  $$("[data-invsel]").forEach(c=>c.onchange=()=>{ const id=+c.dataset.invsel; I.sel=c.checked?[...new Set([...I.sel,id])]:I.sel.filter(x=>x!==id); render(); });
  const sa=$("#inv-selall"); if(sa) sa.onchange=()=>{ const ids=[...document.querySelectorAll("[data-invsel]")].map(c=>+c.dataset.invsel); I.sel=sa.checked?ids:[]; render(); };
  const un=$("#inv-unsel"); if(un) un.onclick=()=>{ I.sel=[]; render(); };
  const bk=$("#inv-bulk"); if(bk) bk.onclick=async()=>{ const st=I.tab==="a_commander"?"commande":"recu"; bk.disabled=true; let n=0;
    for(const id of I.sel){ const {error}=await sb.rpc("set_inventory_status",{p_id:id,p_status:st}); if(error){ toast(frError(error)); break; } n++; }
    I.sel=[]; if(n) toast(`${n} article${n>1?"s":""} mis à jour`); await loadInventory(); render(); };
  const al=$("#inv-all"); if(al) al.onclick=()=>{ I.all=true; render(); };
  $$("[data-invst]").forEach(b=>b.onclick=async()=>{ b.disabled=true;
    if(await run(()=>sb.rpc("set_inventory_status",{p_id:+b.dataset.id,p_status:b.dataset.invst}),b.dataset.invst==="commande"?"Marqué commandé":b.dataset.invst==="recu"?"Marqué reçu":"Remis à commander")){ I.sel=I.sel.filter(x=>x!==+b.dataset.id); await loadInventory(); render(); } else b.disabled=false; });
  $$("[data-invdel]").forEach(b=>b.onclick=async()=>{
    if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent="Confirmer la suppression"; return; }
    b.disabled=true; if(await run(()=>sb.rpc("delete_inventory_item",{p_id:+b.dataset.invdel}),"Supprimé")){ I.open=null; await loadInventory(); render(); } else b.disabled=false; });
  $$("[data-invph]").forEach(async b=>{ try{ const u=await invPhoto(+b.dataset.invph); b.querySelector("img").src=u; b.onclick=()=>openViewer(u); }catch(e){ b.classList.add("failed"); } });
}

/* =====================================================================
   INVENTAIRE · STOCK DU CENTRE (tableau par onglets, détail par local et date de péremption)
   ===================================================================== */
const STK_TABS=[["Administratif","🗂️"],["Médicaments","💊"],["Vaccins","💉"],["Matériel médical","🩺"],["Cuisine et alimentaire","☕"],["Entretien et ménage","🧽"],["Salle d'attente","🧸"]];
const STK_SUBS={"Administratif":["Papeterie","Cartouches et toners","Courrier","Accueil","Piles"],"Médicaments":["Injectables","Désinfection et soins"],"Vaccins":[],
  "Matériel médical":["Injections et prélèvements","Pansements et bandes","Petite chirurgie","Examens","Hygiène des soins"],"Cuisine et alimentaire":["Alimentaire","Vaisselle","Équipement"],
  "Entretien et ménage":["Produits d'entretien","Papier","Sacs poubelle"],"Salle d'attente":[]};
const STK_UNITS=["pièces","boîtes","paquets","flacons","rouleaux","doses","ampoules","bidons"];
const STK_LOCS=["Accueil","Anas","Omar","Noura","Farah","Polyvalent","Cuisine","Couloir garage","Frigo"];
const STK_MONTHS=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
const hasLotNo = tab => tab==="Médicaments"||tab==="Vaccins";
async function loadStock(){
  const [it,lo]=await Promise.all([sb.from("stock_items").select("*").order("name").limit(3000),sb.from("stock_lots").select("*").order("id").limit(10000)]);
  S.stockOk=!it.error&&!lo.error; S.stock={items:it.error?[]:(it.data||[]),lots:lo.error?[]:(lo.data||[])}; S.stockLoaded=true;
}
// date de péremption : le 1er du mois = « mois/année », utilisable jusqu'à la fin du mois
const expEnd = s => { if(!s) return null; const d=new Date(s+"T12:00"); return d.getDate()===1?new Date(d.getFullYear(),d.getMonth()+1,0,23,59):d; };
const expTxt = s => { if(!s) return ""; const d=new Date(s+"T12:00"); return d.getDate()===1?`${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`:d.toLocaleDateString("fr-BE"); };
function expState(s){ const e=expEnd(s); if(!e) return ""; const days=(e-Date.now())/864e5; return days<0?"exp":days<=90?"soon":"ok"; }
const stkLots = id => (S.stock?.lots||[]).filter(l=>l.item_id===id);
const nfmt = n => n==null?"":(Math.round(n*100)/100).toLocaleString("fr-BE");
function stkInfo(it){
  const L=stkLots(it.id), known=L.filter(l=>l.qty!=null), total=known.reduce((a,l)=>a+Number(l.qty),0), unknown=L.some(l=>l.qty==null)||!L.length;
  const withQty=L.filter(l=>l.expiry&&Number(l.qty||0)>0), states=withQty.map(l=>expState(l.expiry));
  const first=withQty.slice().sort((a,b)=>a.expiry.localeCompare(b.expiry))[0];
  const expQty=withQty.filter(l=>expState(l.expiry)==="exp").reduce((a,l)=>a+Number(l.qty),0);
  let st=""; if(states.length&&states.every(s=>s==="exp")) st="exp"; else if(states.includes("exp")) st="part"; else if(states.includes("soon")) st="soon";
  const low=it.min_qty!=null&&total<Number(it.min_qty);
  const byloc={}; L.forEach(l=>{ const k=l.location||"?"; byloc[k]=(byloc[k]||0)+Number(l.qty||0); });
  return {L,total,unknown,first,st,expQty,low,byloc};
}
const stkAlert = it => { const i=stkInfo(it); return i.low||i.st==="exp"||i.st==="part"; };
const stkAlertCount = () => (S.stock?.items||[]).filter(stkAlert).length;
const ST_LABEL={exp:"Périmé",part:"En partie périmé",soon:"Périme bientôt"};
function monthYearSel(id,val,cls){
  const d=val?new Date(val+"T12:00"):null, y0=new Date().getFullYear()-2;
  return `<span class="mysel ${cls||""}"><select data-mym="${id}" aria-label="Mois de péremption"><option value="">—</option>${STK_MONTHS.map((m,i)=>`<option value="${i+1}" ${d&&d.getMonth()===i?"selected":""}>${m}</option>`).join("")}</select><select data-myy="${id}" aria-label="Année de péremption"><option value="">—</option>${Array.from({length:14},(_,i)=>y0+i).map(y=>`<option ${d&&d.getFullYear()===y?"selected":""}>${y}</option>`).join("")}</select></span>`; }
function readMY(id){ const m=$(`[data-mym="${id}"]`)?.value, y=$(`[data-myy="${id}"]`)?.value; return m&&y?`${y}-${String(m).padStart(2,"0")}-01`:null; }
function stockHTML(){
  if(!S.stockLoaded) return `<div class="empty">Chargement…</div>`;
  if(!S.stockOk) return `<p class="hint">Le tableau du stock sera disponible après la mise à jour du serveur (migration 061).</p>`;
  const K=S.stk||(S.stk={tab:"Matériel médical",q:"",alert:false,open:null,add:null}), items=S.stock.items;
  const q=norm(K.q||"").split(/\s+/).filter(Boolean);
  let list=items.filter(it=>q.length?q.every(w=>norm(`${it.name} ${it.subcat||""} ${it.supplier||""} ${stkLots(it.id).map(l=>l.location||"").join(" ")}`).includes(w)):it.tab===K.tab);
  if(K.alert) list=list.filter(it=>{ const i=stkInfo(it); return i.low||i.st; });
  const subs=STK_SUBS[K.tab]||[];
  list.sort((a,b)=>(q.length?STK_TABS.findIndex(t=>t[0]===a.tab)-STK_TABS.findIndex(t=>t[0]===b.tab):0)||((subs.indexOf(a.subcat)+1||99)-(subs.indexOf(b.subcat)+1||99))||(a.subcat||"").localeCompare(b.subcat||"")||a.name.localeCompare(b.name,"fr"));
  const tabCount=t=>items.filter(it=>it.tab===t).length, tabAl=t=>items.filter(it=>it.tab===t&&stkAlert(it)).length;
  let rows="", g=null;
  for(const it of list){
    const key=q.length?`${it.tab} · ${it.subcat||""}`:(it.subcat||"Autres");
    if(key!==g){ g=key; rows+=`<div class="stksub">${esc(key)}</div>`; }
    const i=stkInfo(it), op=K.open===it.id;
    const where=Object.entries(i.byloc).map(([k,v])=>Object.keys(i.byloc).length>1?`${esc(k)} ${nfmt(v)}`:esc(k)).join(" · ");
    rows+=`<div class="stkrow${op?" open":""}${i.st==="exp"?" exp":i.st?" warn":""}${i.low?" low":""}" data-stkid="${it.id}">
      <button type="button" class="stkmain" data-stkopen="${it.id}" aria-expanded="${op}">
       <span class="stkname"><b>${esc(it.name)}</b>${it.notes?`<small>${esc(it.notes)}</small>`:""}</span>
       <span class="stktot">${i.unknown&&!i.total?"?":nfmt(i.total)}<small>${esc(it.unit||"")}</small>${i.low?`<em class="stklow">sous le minimum (${nfmt(it.min_qty)})</em>`:""}</span>
       <span class="stkwhere">${where||"—"}</span>
       <span class="stkexp">${i.first?expTxt(i.first.expiry):""}${i.st?`<em class="stkst ${i.st}">${ST_LABEL[i.st]}${i.st==="part"?` (${nfmt(i.expQty)} à jeter)`:""}</em>`:""}</span>
       <span class="stkchev" aria-hidden="true">›</span></button>
      ${op?stkDetailHTML(it,i):""}</div>`;
  }
  const A=K.add;
  return `<div class="stkbar">
    <div class="stktabs" role="tablist">${STK_TABS.map(([t,ic])=>`<button type="button" role="tab" class="stktab" data-stktab="${esc(t)}" aria-selected="${!q.length&&K.tab===t}"><span aria-hidden="true">${ic}</span>${esc(t)} <i>${tabCount(t)}</i>${tabAl(t)?`<b class="stkal" title="${tabAl(t)} alerte(s)">${tabAl(t)}</b>`:""}</button>`).join("")}</div>
    <div class="stktools"><input id="stk-q" type="search" class="pcq" placeholder="Rechercher dans tout le stock…" value="${esc(K.q||"")}" aria-label="Rechercher dans le stock">
     <button type="button" class="tpinbtn" id="stk-alert" aria-pressed="${!!K.alert}">⚠️ <span>Alertes</span></button>
     <button type="button" class="btn ghost" id="stk-xls">${IC.doc} Excel</button>
     <button type="button" class="btn" id="stk-new">+ Ajouter un article</button></div></div>
   ${A?stkAddHTML(A):""}
   <div class="stktable">
    <div class="stkhead"><span>Article</span><span>Total</span><span>Où</span><span>Péremption</span><span></span></div>
    ${rows||`<div class="empty">${q.length?"Rien ne correspond.":K.alert?"Aucune alerte dans cet onglet.":K.tab==="Vaccins"?"Aucun vaccin encore. « + Ajouter un article » pour commencer (avec le n° de lot et la péremption).":"Aucun article dans cet onglet."}</div>`}
   </div>
   <p class="hint">Touchez un article pour le détail par local et par date de péremption, et pour corriger les quantités. Toute l'équipe peut modifier. Rouge : périmé · orange : périme dans les 3 mois ou en partie périmé.</p>`;
}
function stkDetailHTML(it,i){
  const lot=hasLotNo(it.tab), L=i.L.slice().sort((a,b)=>(a.location||"").localeCompare(b.location||"")||(a.expiry||"9").localeCompare(b.expiry||"9"));
  return `<div class="stkdet">
   <div class="stklots">${L.map(l=>{ const es=expState(l.expiry); return `<div class="stklot ${es}" data-lot="${l.id}">
     <label class="fld"><span>Local</span><input data-lotf="location" value="${esc(l.location||"")}" list="stk-locs" maxlength="60"></label>
     <div class="fld"><span>Quantité</span><div class="stkqty"><button type="button" class="cbtn sm" data-adj="-1" aria-label="Retirer 1">−</button><input data-lotf="qty" inputmode="decimal" value="${l.qty==null?"":nfmt(l.qty)}" aria-label="Quantité"><button type="button" class="cbtn sm" data-adj="1" aria-label="Ajouter 1">+</button></div></div>
     <div class="fld"><span>Péremption${es==="exp"?" · <b class=\"stkst exp\">périmé</b>":es==="soon"?" · <b class=\"stkst soon\">bientôt</b>":""}</span>${monthYearSel("l"+l.id,l.expiry)}</div>
     ${lot?`<label class="fld"><span>N° de lot</span><input data-lotf="lot_no" value="${esc(l.lot_no||"")}" maxlength="60"></label>`:""}
     <label class="fld grow"><span>Note</span><input data-lotf="note" value="${esc(l.note||"")}" maxlength="200"></label>
     <button type="button" class="linkbtn stkdel" data-lotdel="${l.id}" aria-label="Supprimer cette ligne">Supprimer</button></div>`; }).join("")||`<p class="hint">Aucune quantité enregistrée.</p>`}
    <button type="button" class="linkbtn" data-lotadd="${it.id}">+ Ajouter un local ou une autre date de péremption</button></div>
   <details class="stkedit"><summary>Modifier l'article (nom, onglet, minimum, fournisseur…)</summary>
    <div class="stkform">
     <label class="fld">Nom<input id="se-name" value="${esc(it.name)}" maxlength="120"></label>
     <label class="fld">Onglet<select id="se-tab">${STK_TABS.map(([t])=>`<option ${t===it.tab?"selected":""}>${esc(t)}</option>`).join("")}</select></label>
     <label class="fld">Sous-catégorie<input id="se-sub" value="${esc(it.subcat||"")}" list="stk-subs-${esc(it.tab).replace(/\W/g,"")}" maxlength="60"></label>
     <label class="fld">Unité<input id="se-unit" value="${esc(it.unit||"")}" list="stk-units" maxlength="30"></label>
     <label class="fld">Stock minimum<input id="se-min" inputmode="decimal" value="${it.min_qty==null?"":nfmt(it.min_qty)}" placeholder="ex. 2"></label>
     <label class="fld">Fournisseur / référence<input id="se-sup" value="${esc(it.supplier||"")}" maxlength="160"></label>
     <label class="fld grow">Remarque<input id="se-notes" value="${esc(it.notes||"")}" maxlength="500"></label>
    </div>
    <div class="btnrow"><button type="button" class="btn ghost" id="se-save">Enregistrer</button><button type="button" class="linkbtn" id="se-del">Supprimer l'article</button></div></details>
   <div class="btnrow"><button type="button" class="btn ghost" data-stkorder="${it.id}">🛒 Ajouter à « À commander »</button>${it.updated_by?`<small class="hint">Modifié par ${esc(teamName(it.updated_by))} ${fmt(it.updated_at)}</small>`:""}</div>
  </div>`;
}
function stkAddHTML(A){
  return `<section class="card stkadd"><h3>Nouvel article</h3>
   <div class="stkform">
    <label class="fld grow">Nom<input id="sa-name" value="${esc(A.name)}" maxlength="120" placeholder="Ex. Compresses stériles 10 × 10 cm" autocomplete="off"></label>
    <label class="fld">Onglet<select id="sa-tab">${STK_TABS.map(([t])=>`<option ${t===A.tab?"selected":""}>${esc(t)}</option>`).join("")}</select></label>
    <label class="fld">Sous-catégorie<input id="sa-sub" value="${esc(A.sub)}" list="stk-subs-${esc(A.tab).replace(/\W/g,"")}" maxlength="60"></label>
    <label class="fld">Unité<input id="sa-unit" value="${esc(A.unit)}" list="stk-units" maxlength="30" placeholder="pièces"></label>
   </div>
   <div class="stkform">
    <label class="fld">Local<input id="sa-loc" value="${esc(A.loc)}" list="stk-locs" maxlength="60"></label>
    <label class="fld">Quantité<input id="sa-qty" inputmode="decimal" value="${esc(A.qty)}"></label>
    <div class="fld">Péremption (facultatif)${monthYearSel("new",A.exp)}</div>
    ${hasLotNo(A.tab)?`<label class="fld">N° de lot<input id="sa-lot" value="${esc(A.lot||"")}" maxlength="60"></label>`:""}
    <label class="fld">Stock minimum<input id="sa-min" inputmode="decimal" value="${esc(A.min)}" placeholder="facultatif"></label>
   </div>
   <div class="btnrow"><button type="button" class="btn" id="sa-save">Ajouter</button><button type="button" class="btn ghost" id="sa-x">Annuler</button></div></section>`;
}
const stkDatalists = () => `<datalist id="stk-locs">${[...new Set([...STK_LOCS,...(S.stock?.lots||[]).map(l=>l.location).filter(Boolean)])].map(x=>`<option value="${esc(x)}">`).join("")}</datalist>
  <datalist id="stk-units">${STK_UNITS.map(x=>`<option value="${x}">`).join("")}</datalist>
  ${STK_TABS.map(([t])=>`<datalist id="stk-subs-${esc(t).replace(/\W/g,"")}">${[...new Set([...(STK_SUBS[t]||[]),...(S.stock?.items||[]).filter(i=>i.tab===t).map(i=>i.subcat).filter(Boolean)])].map(x=>`<option value="${esc(x)}">`).join("")}</datalist>`).join("")}`;
const numIn = v => { const s=String(v??"").trim().replace(",","."); if(!s) return null; const n=Number(s); return isFinite(n)&&n>=0?n:NaN; };
function bindStock(){
  if(!S.stockLoaded){ loadStock().then(()=>{ if(S.cscreen==="inventory") render(); }); return; }
  const K=S.stk; if(!K) return;
  $$("[data-stktab]").forEach(b=>b.onclick=()=>{ K.tab=b.dataset.stktab; K.q=""; K.open=null; render(); });
  const qi=$("#stk-q"); if(qi){ let t; qi.oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ K.q=qi.value; K.open=null; render(); const n=$("#stk-q"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },250); }; }
  const al=$("#stk-alert"); if(al) al.onclick=()=>{ K.alert=!K.alert; render(); };
  const nw=$("#stk-new"); if(nw) nw.onclick=()=>{ K.add={name:K.q||"",tab:K.tab,sub:"",unit:"",loc:"",qty:"",exp:null,min:""}; K.q=""; render(); $("#sa-name")?.focus(); };
  const xl=$("#stk-xls"); if(xl) xl.onclick=()=>stockExport();
  $$("[data-stkopen]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.stkopen; K.open=K.open===id?null:id; render(); });
  // nouvel article
  const A=K.add; if(A){
    const keep=()=>{ A.name=$("#sa-name").value; A.sub=$("#sa-sub").value; A.unit=$("#sa-unit").value; A.loc=$("#sa-loc").value; A.qty=$("#sa-qty").value; A.min=$("#sa-min").value; A.lot=$("#sa-lot")?.value||""; A.exp=readMY("new"); };
    $("#sa-tab").onchange=e=>{ keep(); A.tab=e.target.value; render(); };
    $("#sa-x").onclick=()=>{ K.add=null; render(); };
    $("#sa-save").onclick=async e=>{ keep(); const qty=numIn(A.qty), min=numIn(A.min);
      if(!A.name.trim()) return toast("Donnez un nom à l'article.");
      if(Number.isNaN(qty)||Number.isNaN(min)) return toast("Quantité ou minimum : un nombre, s'il vous plaît.");
      e.target.disabled=true;
      const r=await run(()=>sb.rpc("stock_save_item",{p_id:null,p_tab:A.tab,p_subcat:A.sub,p_name:A.name,p_unit:A.unit,p_min:min,p_supplier:null,p_notes:null}));
      if(!r){ e.target.disabled=false; return; }
      if(A.loc||qty!=null||A.exp) await run(()=>sb.rpc("stock_save_lot",{p_id:null,p_item:r.data,p_location:A.loc,p_qty:qty,p_expiry:A.exp,p_lot_no:A.lot||null,p_note:null}));
      toast("Article ajouté"); K.add=null; K.tab=A.tab; K.open=r.data; await loadStock(); render(); };
  }
  const it=(S.stock.items||[]).find(x=>x.id===K.open); if(!it) return;
  const saveLot=async row=>{ const id=+row.dataset.lot, l=S.stock.lots.find(x=>x.id===id); const f=k=>row.querySelector(`[data-lotf="${k}"]`)?.value;
    const qty=numIn(f("qty")); if(Number.isNaN(qty)){ toast("La quantité doit être un nombre."); return; }
    const exp=readMY("l"+id);
    const ok=await run(()=>sb.rpc("stock_save_lot",{p_id:id,p_item:it.id,p_location:f("location")||null,p_qty:qty,p_expiry:exp,p_lot_no:f("lot_no")??l.lot_no,p_note:f("note")||null}),"Enregistré");
    if(ok){ Object.assign(l,{location:f("location")||null,qty,expiry:exp,lot_no:f("lot_no")??l.lot_no,note:f("note")||null}); render(); } };
  $$(".stklot").forEach(row=>{
    row.querySelectorAll("[data-lotf]").forEach(inp=>inp.onchange=()=>saveLot(row));
    row.querySelectorAll("[data-mym],[data-myy]").forEach(s=>s.onchange=()=>{ const id=row.dataset.lot; const m=$(`[data-mym="l${id}"]`).value, y=$(`[data-myy="l${id}"]`).value; if((m&&y)||(!m&&!y)) saveLot(row); });
    row.querySelectorAll("[data-adj]").forEach(b=>b.onclick=async()=>{ const id=+row.dataset.lot, l=S.stock.lots.find(x=>x.id===id); b.disabled=true;
      const {data,error}=await sb.rpc("stock_adjust",{p_lot:id,p_delta:+b.dataset.adj}); b.disabled=false;
      if(error){ toast(frError(error)); return; } l.qty=data; render(); });
  });
  $$("[data-lotdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return;
    if(await run(()=>sb.rpc("stock_delete_lot",{p_id:+b.dataset.lotdel}),"Ligne supprimée")){ S.stock.lots=S.stock.lots.filter(l=>l.id!==+b.dataset.lotdel); render(); } });
  $$("[data-lotadd]").forEach(b=>b.onclick=async()=>{ b.disabled=true;
    const r=await run(()=>sb.rpc("stock_save_lot",{p_id:null,p_item:it.id,p_location:null,p_qty:0,p_expiry:null,p_lot_no:null,p_note:null}));
    if(r){ await loadStock(); render(); const last=[...document.querySelectorAll(".stklot")].find(x=>+x.dataset.lot===r.data); last?.querySelector('[data-lotf="location"]')?.focus(); } else b.disabled=false; });
  const sv=$("#se-save"); if(sv) sv.onclick=async()=>{ const min=numIn($("#se-min").value); if(Number.isNaN(min)) return toast("Le minimum doit être un nombre.");
    if(await run(()=>sb.rpc("stock_save_item",{p_id:it.id,p_tab:$("#se-tab").value,p_subcat:$("#se-sub").value,p_name:$("#se-name").value,p_unit:$("#se-unit").value,p_min:min,p_supplier:$("#se-sup").value,p_notes:$("#se-notes").value}),"Article modifié")){ K.tab=$("#se-tab").value; await loadStock(); render(); } };
  const dl=$("#se-del"); if(dl) dl.onclick=async()=>{ if(!confirmInline(dl,"Supprimer l'article et tout son stock ?")) return;
    if(await run(()=>sb.rpc("stock_delete_item",{p_id:it.id}),"Article supprimé")){ K.open=null; await loadStock(); render(); } };
  $$("[data-stkorder]").forEach(b=>b.onclick=async()=>{ b.disabled=true; const i=stkInfo(it);
    const qty=it.min_qty!=null&&i.total<it.min_qty?`${nfmt(it.min_qty-i.total)} ${it.unit||""}`.trim():null;
    if(await run(()=>sb.rpc("add_inventory_item",{p_title:it.name,p_quantity:qty,p_notes:it.supplier||null,p_urgent:false}),"Ajouté à la liste « À commander »")) await loadInventory(); else b.disabled=false; });
}
// export Excel : un tableau par onglet, à la suite
function stockExport(){
  const cells=new Map(), set=(r,c,o)=>cells.set(`${r},${c}`,o); let r=0;
  const H=["Onglet","Sous-catégorie","Article","Local","Quantité","Unité","Péremption","État","N° de lot","Stock minimum","Fournisseur","Remarque"];
  set(r,0,{v:`Inventaire du centre – ${new Date().toLocaleDateString("fr-BE")}`,bold:true,size:14}); r+=2;
  H.forEach((h,c)=>set(r,c,{v:h,bold:true,fill:"#e7e6e6",border:true,wrap:true})); r++;
  for(const [t] of STK_TABS){
    const its=S.stock.items.filter(i=>i.tab===t).sort((a,b)=>(a.subcat||"").localeCompare(b.subcat||"")||a.name.localeCompare(b.name,"fr"));
    for(const it of its){ const L=stkLots(it.id); (L.length?L:[{}]).forEach(l=>{ const es=expState(l.expiry), fill=es==="exp"?"#f8d7d3":es==="soon"?"#fce8c8":null;
      [t,it.subcat||"",it.name,l.location||"",l.qty==null?"":Number(l.qty),it.unit||"",expTxt(l.expiry),es==="exp"?"Périmé":es==="soon"?"Bientôt":"",l.lot_no||"",it.min_qty==null?"":Number(it.min_qty),it.supplier||"",[it.notes,l.note].filter(Boolean).join(" ; ")]
        .forEach((v,c)=>set(r,c,{v,border:true,fill:c>=3&&c<=7?fill:null,wrap:c===2||c===11})); r++; }); }
  }
  const blob=buildXlsx("Inventaire",{cells,widths:[20,22,36,16,10,10,12,12,14,12,24,30]});
  saveFile(blob,`inventaire-cmpl-${todayISO()}.xlsx`);
}

// Inventaire : « Stock » (tableau du stock par onglets) et « À commander » (liste de courses)
function inventoryHTML(){
  const m=S.invMode||"stock";
  return `<div class="chead"><div><h1>Inventaire</h1><p>Le stock du centre, et la liste de ce qu'il faut commander.</p></div></div>
  <div class="invmode" role="tablist"><button type="button" role="tab" data-invmode="stock" aria-selected="${m==="stock"}">📦 Stock${S.stockLoaded&&stkAlertCount()?` <b class="stkal">${stkAlertCount()}</b>`:""}</button><button type="button" role="tab" data-invmode="order" aria-selected="${m==="order"}">🛒 À commander${invOpen()?` <i>${invOpen()}</i>`:""}</button></div>
  ${m==="stock"?stockHTML()+stkDatalists():orderHTML()}`;
}
function bindInventory(){
  $$("[data-invmode]").forEach(b=>b.onclick=()=>{ S.invMode=b.dataset.invmode; render(); });
  if((S.invMode||"stock")==="stock"){
    if(S.stockLoaded&&Date.now()-(S.stockAt||0)>60000&&!S.stk?.add){ S.stockAt=Date.now(); loadStock().then(()=>{ const el=document.activeElement; if(S.cscreen==="inventory"&&!(el&&/INPUT|SELECT|TEXTAREA/.test(el.tagName))) render(); }); }
    if(!S.stockAt) S.stockAt=Date.now();
    bindStock();
  } else bindOrder();
}

/* =====================================================================
   INFOS ET DOCUMENTS DE L'ACCUEIL
   Coordonnées du centre · Reçu · Facture · Documents créés · Prestataires · Mots de passe
   ===================================================================== */
const CI_DEFAULT={nom:"Centre Médical Prince de Liège",societe:"ALBINTA SRL",bce:"0756.551.795",iban:"BE37 0689 3982 3428",bic:"",adresse:"21-23 rue du Potaerdenberg",cp_ville:"1070 Anderlecht",telephone:"02 781 18 75",email:"admin@cmpl.be",site:"www.cmpl.be",horaires:"Du lundi au vendredi, de 9 h à 19 h"};
const CI_FIELDS=[["nom","Nom du centre"],["societe","Société"],["bce","Numéro d'entreprise (BCE)"],["iban","IBAN"],["bic","BIC"],["adresse","Adresse"],["cp_ville","Code postal et commune"],["telephone","Téléphone"],["email","E-mail"],["site","Site internet"],["horaires","Heures d'ouverture"]];
const ci = () => ({...CI_DEFAULT,...(S.centerInfo||{})});
const PAY_METHODS=["Espèces","Bancontact","Virement","Payconiq","Autre"];
const RC_KINDS=[["consultation","Consultation"],["visite","Visite à domicile"],["attestation","Attestation"],["certificat","Certificat"],["vaccin","Vaccin"],["autre","Autre"]];
const PI_FIELDS=[["presence","Jours et heures de présence"],["consult","Consultations proposées"],["pas","Ce qu'il/elle ne fait pas, à savoir"],["duree","Durée des rendez-vous"],["tarifs","Tarifs"],["convention","Conventionné(e) ?"],["langues","Langues parlées"],["contact","Contact professionnel"],["autres","Autres informations"]];
const canEditCI = () => isAdmin()||isGestion();
SI.idcard='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6.5 16c.6-1.5 1.5-2 2.5-2s1.9.5 2.5 2M14 10h4M14 13h3"/></svg>';
// montant en toutes lettres (ex. 50,00 → « cinquante euros »)
function eurWords(n){
  const U=["zéro","un","deux","trois","quatre","cinq","six","sept","huit","neuf","dix","onze","douze","treize","quatorze","quinze","seize"];
  const T={20:"vingt",30:"trente",40:"quarante",50:"cinquante",60:"soixante"};
  const lt100=x=>{ if(x<17) return U[x]; if(x<20) return "dix-"+U[x-10]; if(x<70){ const t=Math.floor(x/10)*10,u=x%10; return T[t]+(u===0?"":u===1?" et un":"-"+U[u]); }
    if(x<80) return x===71?"soixante et onze":"soixante-"+lt100(x-60); if(x===80) return "quatre-vingts"; return "quatre-vingt-"+lt100(x-80); };
  const lt1000=x=>{ const c=Math.floor(x/100), r=x%100; let s=c===0?"":c===1?"cent":U[c]+(r===0?" cents":" cent"); if(r) s+=(s?" ":"")+lt100(r); return s||"zéro"; };
  const words=x=>{ if(x<1000) return lt1000(x); const m=Math.floor(x/1000), r=x%1000; return (m===1?"mille":lt1000(m)+" mille")+(r?" "+lt1000(r):""); };
  const e=Math.floor(n+1e-9), c=Math.round((n-e)*100);
  return `${words(e)} euro${e>1?"s":""}${c?` et ${words(c)} centime${c>1?"s":""}`:""}`;
}
let LOGO_PDF=null;
async function logoForPdf(){ if(LOGO_PDF) return LOGO_PDF; try{ LOGO_PDF=await imageForPdf("logo.png"); }catch(e){ LOGO_PDF=null; } return LOGO_PDF; }
// PDF A4 d'une page : reçu ou facture
async function officePdf(doc){
  const C=ci(), d=doc.data||{}, W=595.28, H=841.89, M=50, CW=W-2*M, ops=[];
  const RED="0.439 0.149 0.161", GOLD="0.624 0.510 0.282", GREY="0.43 0.37 0.36", INK="0.17 0.11 0.11", CREAM="0.973 0.953 0.925";
  let y=H-M;
  const T=(t,x,size,{bold=false,color=INK,right=false}={})=>{ const s=winText(t); const xx=right?x-textW(s,size,bold):x; ops.push(`BT /${bold?"F2":"F1"} ${size} Tf ${color} rg ${xx.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(s)} Tj ET`); };
  const P=(t,x,width,size,opt={})=>{ for(const l of wrapText(t,size,width,opt.bold)){ y-=size+3.5; T(l,x,size,opt); } };
  const rect=(x,yy,w,h,fill)=>ops.push(`${fill} rg ${x.toFixed(2)} ${yy.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  const line=(x1,y1,x2,y2,col="0.85 0.80 0.76",w=0.7)=>ops.push(`${col} RG ${w} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  const logo=await logoForPdf();
  // en-tête
  if(logo) ops.push(`q 58 0 0 58 ${M} ${(H-M-58).toFixed(2)} cm /Im0 Do Q`);
  const lx=logo?M+70:M; y=H-M-14;
  T(C.nom,lx,14,{bold:true,color:RED}); y-=14; T(`${C.societe} · BCE ${C.bce}`,lx,9.5,{color:GREY});
  y-=12; T(`${C.adresse}, ${C.cp_ville}`,lx,9.5,{color:GREY}); y-=12; T(`Tél. ${C.telephone} · ${C.email}${C.site?` · ${C.site}`:""}`,lx,9.5,{color:GREY});
  const isR=doc.kind==="recu"; y=H-M-14;
  T(isR?"REÇU":"FACTURE",W-M,22,{bold:true,color:RED,right:true}); y-=18; T(`N° ${doc.number}`,W-M,11,{bold:true,right:true});
  y-=14; T(`Date : ${fmtDate(doc.doc_date+"T12:00")}`,W-M,10,{color:GREY,right:true});
  y=H-M-80; line(M,y,W-M,y,GOLD,1.2); y-=26;
  if(isR){
    T("Reçu de",M,9.5,{color:GREY}); y-=4; P(doc.party,M,CW,13,{bold:true}); if(d.adresse) P(d.adresse,M,CW,10,{color:GREY});
    y-=22; const bh=74; rect(M,y-bh+16,CW,bh,CREAM); y-=8;
    T("Montant reçu",M+16,10,{color:GREY}); y-=24; T(eur(doc.amount),M+16,24,{bold:true,color:RED});
    y-=18; T(`(${eurWords(Number(doc.amount))})`,M+16,10,{color:GREY}); y-=36;
    const rows=[["Objet",[d.objet_label,d.precision].filter(Boolean).join(" · ")||"—"],["Prestataire",d.prestataire||"—"],["Moyen de paiement",doc.method||"—"],["Date du paiement",fmtDate(doc.doc_date+"T12:00")]];
    for(const [k,v] of rows){ T(k,M,10.5,{color:GREY}); T(v,M+150,10.5,{bold:true}); y-=8; line(M,y,W-M,y); y-=16; }
    if(d.remarque){ y-=4; T("Remarque",M,10,{color:GREY}); P(d.remarque,M,CW,10.5); y-=10; }
    y-=18; T("Pour la société,",M,10.5,{color:GREY}); y-=14; T(`Administration du ${C.nom}`,M,10.5,{bold:true});
    T("Signature et cachet",W-M-170,9,{color:GREY}); ops.push(`0.80 0.75 0.70 RG 0.7 w ${W-M-170} ${(y-62).toFixed(2)} 170 56 re S`);
    y-=96; P("Ce reçu atteste du paiement de la somme indiquée ci-dessus. Il ne remplace pas l'attestation de soins (ou l'eAttest) nécessaire au remboursement par la mutuelle.",M,CW,9,{color:GREY});
  } else {
    T("Facturé à",M,9.5,{color:GREY}); const y0=y; y-=4; P(doc.party,M,CW/2,11.5,{bold:true});
    const yAfter=y; y=y0; T("Échéance",W-M-150,9.5,{color:GREY}); y-=16; T(d.echeance?fmtDate(d.echeance+"T12:00"):"À réception",W-M-150,11.5,{bold:true});
    y=Math.min(yAfter,y)-20;
    if(d.objet){ T("Objet : ",M,10.5,{color:GREY}); const ow=textW("Objet : ",10.5); const keep=y; y+=0; T(d.objet,M+ow,10.5,{bold:true}); y=keep-20; }
    rect(M,y-6,CW,22,RED); y+=1; T("Description",M+10,10,{bold:true,color:"1 1 1"}); T("Montant",W-M-10,10,{bold:true,color:"1 1 1",right:true}); y-=24;
    for(const l of (d.lignes||[])){ const lines=wrapText(l.texte||"",10.5,CW-130,false); const top=y;
      lines.forEach((t,i)=>{ T(t,M+10,10.5); if(i===0) T(eur(l.montant),W-M-10,10.5,{right:true}); if(i<lines.length-1) y-=14; });
      y-=10; line(M,y,W-M,y); y-=16; }
    y-=4; rect(W-M-220,y-8,220,26,CREAM); y+=1; T("Total à payer",W-M-210,11,{bold:true}); T(eur(doc.amount),W-M-10,13,{bold:true,color:RED,right:true}); y-=34;
    if(d.tva) { T("Prestations exonérées de TVA (article 44 du Code de la TVA).",M,9.5,{color:GREY}); y-=18; }
    if(d.notes){ P(d.notes,M,CW,10.5); y-=14; }
    y-=6; rect(M,y-50,CW,62,CREAM); y-=2;
    T("Paiement",M+12,10,{bold:true,color:RED}); y-=15;
    T(`Par virement sur le compte ${C.iban}${C.bic?` (BIC ${C.bic})`:""} au nom de ${C.societe}`,M+12,10); y-=14;
    T(`Communication : ${doc.number}`,M+12,10,{bold:true}); y-=14;
    T(`Merci de payer ${d.echeance?"avant le "+fmtDate(d.echeance+"T12:00"):"à réception de la facture"}.`,M+12,10,{color:GREY});
    y-=44; T(`Administration du ${C.nom}`,M,10.5,{bold:true});
  }
  // pied de page
  y=M+10; line(M,M+22,W-M,M+22);
  T(`${C.nom} · ${C.societe} · BCE ${C.bce} · IBAN ${C.iban}`,M,8.5,{color:GREY}); y-=11; T(`${C.adresse}, ${C.cp_ville} · ${C.telephone} · ${C.email}`,M,8.5,{color:GREY});
  // assemblage
  const parts=[], offs=[]; let len=0;
  const bytes=s=>{ const u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i)&255; return u; };
  const push=x=>{ const b=typeof x==="string"?bytes(x):x; parts.push(b); len+=b.length; };
  const obj=(n,body)=>{ offs[n]=len; push(`${n} 0 obj\n`); body(); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const cs=ops.join("\n"), total=logo?8:7;
  obj(1,()=>push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2,()=>push("<< /Type /Pages /Kids [5 0 R] /Count 1 >>"));
  obj(3,()=>push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  obj(4,()=>push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
  obj(5,()=>push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${logo?" /XObject << /Im0 7 0 R >>":""} >> /Contents 6 0 R >>`));
  obj(6,()=>push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
  if(logo) obj(7,()=>{ push(`<< /Type /XObject /Subtype /Image /Width ${logo.w} /Height ${logo.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.data.length} >>\nstream\n`); push(logo.data); push("\nendstream"); });
  const xref=len; let x=`xref\n0 ${total}\n0000000000 65535 f \n`; for(let n=1;n<total;n++) x+=String(offs[n]).padStart(10,"0")+" 00000 n \n";
  push(x+`trailer\n<< /Size ${total} /Root 1 0 R /Info << /Title ${pdfStr(winText((isR?"Reçu ":"Facture ")+doc.number))} /Author ${pdfStr(winText(C.nom))} >> >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts,{type:"application/pdf"});
}
// ouvrir pour imprimer (ordinateur : nouvel onglet ; téléphone : aperçu / partage)
async function openPdf(blob,name){
  if(IS_NATIVE&&SEC()){ try{ await nativePreview(blob,name); return; }catch(e){ console.error(e); } }
  if(matchMedia("(pointer:coarse)").matches) return saveFile(blob,name);
  const u=URL.createObjectURL(blob), w=window.open(u,"_blank","noopener"); if(!w) saveFile(blob,name); setTimeout(()=>URL.revokeObjectURL(u),120000);
}
const docFileName = d => `${d.kind==="recu"?"Recu":"Facture"}-${d.number}.pdf`;
async function loadInfos(){
  const [c,dc,pi,se]=await Promise.all([
    sb.from("center_info").select("data").maybeSingle(),
    Promise.resolve(sb.from("office_docs").select("id,kind,year,seq,number,doc_date,party,amount,method,data,created_by,created_at,cancelled_at,cancelled_by,cancel_reason,paid_at,paid_by,paid_note,reminded_at").order("created_at",{ascending:false}).limit(500))
      .then(r=>{ S.invOk=!r.error; return r.error?sb.from("office_docs").select("id,kind,year,seq,number,doc_date,party,amount,method,data,created_by,created_at,cancelled_at,cancelled_by,cancel_reason").order("created_at",{ascending:false}).limit(500):r; }),
    sb.from("provider_info").select("*"),
    canOffice()?sb.from("office_secrets").select("id,label,url,username,notes,updated_by,updated_at").order("label"):Promise.resolve({data:[]})]);
  S.infoOk=!c.error; if(c.data) S.centerInfo=c.data.data;
  S.offDocs=dc.error?[]:(dc.data||[]); S.provInfo={}; (pi.data||[]).forEach(r=>S.provInfo[r.provider_id]=r);
  S.secrets=se.error?[]:(se.data||[]); S.infoLoaded=true;
}
const INFO_TABS=()=>[["coord","🏥","Coordonnées"],["recu","🧾","Reçu"],["facture","📄","Facture"],["docs","🗂️","Documents"],["prest","👩‍⚕️","Prestataires"],...(canOffice()?[["mdp","🔑","Mots de passe"]]:[])];
function infosHTML(){
  const I=S.inf||(S.inf={tab:"coord"});
  if(!INFO_TABS().some(t=>t[0]===I.tab)) I.tab="coord";
  const head=`<div class="chead"><div><h1>Infos et documents</h1><p>Tout ce qu'il faut à l'accueil : coordonnées du centre, reçus et factures, infos des prestataires${canOffice()?", mots de passe":""}.</p></div></div>
   <div class="stktabs inftabs" role="tablist">${INFO_TABS().map(([k,ic,l])=>`<button type="button" role="tab" class="stktab" data-inftab="${k}" aria-selected="${I.tab===k}"><span aria-hidden="true">${ic}</span>${l}${k==="docs"&&S.offDocs?.length?` <i>${S.offDocs.length}</i>`:""}</button>`).join("")}</div>`;
  if(!S.infoLoaded) return head+`<div class="empty">Chargement…</div>`;
  if(!S.infoOk) return head+`<p class="hint">Cette rubrique sera disponible après la mise à jour du serveur (migration 064).</p>`;
  const body={coord:coordHTML,recu:recuHTML,facture:factureHTML,docs:docsHTML,prest:prestHTML,mdp:mdpHTML}[I.tab]();
  return head+`<div class="infbody">${body}</div>`;
}
/* --- coordonnées --- */
SI.pencil='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
function coordHTML(){
  const C=ci(), I=S.inf, ed=canEditCI();
  if(I.editCI) return `<section class="card"><h3>Modifier les coordonnées</h3><div class="stkform">${CI_FIELDS.map(([k,l])=>`<label class="fld ${k==="horaires"||k==="adresse"?"grow":""}">${l}<input data-ci="${k}" value="${esc(C[k]||"")}" maxlength="160"></label>`).join("")}</div>
    <div class="btnrow"><button class="btn" id="ci-save">Enregistrer</button><button class="btn ghost" id="ci-x">Annuler</button></div>
    <p class="hint">Ces informations apparaissent sur les reçus et les factures créés ensuite (les documents déjà créés ne changent pas).</p></section>`;
  // une ligne : valeur + Copier + crayon (modification rapide d'un seul champ)
  const row=(l,key,mono)=>{ const v=key==="_adr"?`${C.adresse}, ${C.cp_ville}`:C[key];
    if(I.ciField===key) return `<div class="cirow ciedit"><span>${l}</span>${key==="_adr"?`<div class="ciins"><input data-cif="adresse" value="${esc(C.adresse||"")}" maxlength="160" aria-label="Rue et numéro"><input data-cif="cp_ville" value="${esc(C.cp_ville||"")}" maxlength="160" aria-label="Code postal et commune"></div>`:`<input data-cif="${key}" value="${esc(v||"")}" maxlength="160" aria-label="${l}">`}
      <span class="cibtns"><button type="button" class="mini" id="cif-ok">Enregistrer</button><button type="button" class="linkbtn" id="cif-x">Annuler</button></span></div>`;
    if(!v&&!ed) return "";
    return `<div class="cirow"><span>${l}</span>${v?`<b class="${mono?"mono":""}">${esc(v)}</b>`:`<i class="hint">à compléter</i>`}<span class="cibtns">${v?`<button type="button" class="mini ghostmini" data-copy="${esc(v)}">Copier</button>`:""}${ed?`<button type="button" class="cipen" data-cifield="${key}" aria-label="Modifier ${l}" title="Modifier">${SI.pencil}</button>`:""}</span></div>`; };
  const hd=t=>`<div class="cihd"><h3>${t}</h3>${ed?`<button type="button" class="linkbtn cipenall" data-cieditall>${SI.pencil} Tout modifier</button>`:""}</div>`;
  return `<div class="cigrid">
   <section class="card">${hd("Le centre")}${row("Nom","nom")}${row("Adresse","_adr")}${row("Téléphone","telephone")}${row("E-mail","email")}${row("Site","site")}${row("Heures","horaires")}
    <div class="btnrow"><button type="button" class="btn ghost" data-copy="${esc(`${C.nom}\n${C.adresse}\n${C.cp_ville}\nTél. ${C.telephone}\n${C.email}${C.site?"\n"+C.site:""}`)}">Copier l'adresse complète</button></div></section>
   <section class="card">${hd("Société et banque")}${row("Société","societe")}${row("BCE","bce",true)}${row("IBAN","iban",true)}${row("BIC","bic",true)}
    <p class="hint">Le centre n'est pas assujetti à la TVA.</p>
    <div class="btnrow"><button type="button" class="btn" data-copy="${esc(`${C.societe} (${C.nom})\nBCE ${C.bce}\nIBAN ${C.iban}${C.bic?"\nBIC "+C.bic:""}\n${C.adresse}, ${C.cp_ville}`)}">Copier pour un fournisseur ou un patient</button></div></section></div>
   ${ed?`<p class="hint">Touchez le crayon ${SI.pencil} à côté d'une information pour la modifier. Les reçus et factures déjà créés gardent les anciennes coordonnées.</p>`:`<p class="hint">Une information a changé ? Demandez à l'administrateur de la mettre à jour.</p>`}`;
}
/* --- reçu --- */
const newRecu = () => ({party:"",adresse:"",amount:"",method:"Espèces",date:todayISO(),kind:"consultation",precision:"",prov:"",remarque:"",cash:true,q:[]});
function recuHTML(){
  const R=S.inf.recu||(S.inf.recu=newRecu());
  if(S.inf.done) return doneHTML(S.inf.done);
  const provs=(S.providers||[]).filter(p=>p.active!==false);
  return `<section class="card docform"><h3>Nouveau reçu</h3>
   <div class="stkform">
    <label class="fld grow">Nom du patient<input id="rc-party" value="${esc(R.party)}" maxlength="120" autocomplete="off" placeholder="Prénom et nom"></label>
    <label class="fld">Date<input id="rc-date" type="date" value="${esc(R.date)}" max="${todayISO()}"></label></div>
   <div id="rc-sugg" class="rcsugg"></div>
   <label class="fld">Adresse du patient (facultatif)<textarea id="rc-addr" rows="2" maxlength="200">${esc(R.adresse)}</textarea></label>
   <div class="stkform">
    <label class="fld">Montant (€)<input id="rc-amount" inputmode="decimal" value="${esc(R.amount)}" placeholder="0,00" class="bigin"></label>
    <div class="fld grow">Moyen de paiement<div class="pchips">${PAY_METHODS.map(m=>`<button type="button" class="pchip" data-pay="${m}" aria-pressed="${R.method===m}">${m}</button>`).join("")}</div></div></div>
   <div class="stkform">
    <label class="fld">Objet<select id="rc-kind">${RC_KINDS.map(([k,l])=>`<option value="${k}" ${R.kind===k?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="fld grow">Précision (facultatif)<input id="rc-prec" value="${esc(R.precision)}" maxlength="120" placeholder="Ex. consultation du 2 novembre"></label>
    <label class="fld">Prestataire<select id="rc-prov"><option value="">—</option>${provs.map(p=>`<option value="${p.id}" ${R.prov===p.id?"selected":""}>${esc(p.display_name)}</option>`).join("")}</select></label></div>
   <label class="fld">Remarque (facultatif)<input id="rc-rem" value="${esc(R.remarque)}" maxlength="200"></label>
   ${R.method==="Espèces"&&canOffice()?`<label class="chk2"><input type="checkbox" id="rc-cash" ${R.cash?"checked":""}> <span>Ajouter aussi ce paiement à la <b>Caisse</b> du jour</span></label>`:""}
   <div class="btnrow"><button class="btn" id="rc-go">🧾 Créer le reçu (PDF)</button><button type="button" class="linkbtn" id="rc-reset">Effacer</button></div>
   <p class="hint">Le reçu reçoit un numéro (R-${new Date().getFullYear()}-…) et reste dans « Documents ». Il ne remplace pas l'attestation de soins pour la mutuelle.</p></section>`;
}
/* --- facture --- */
const newFact = () => ({party:"",objet:"",date:todayISO(),echeance:addDays(todayISO(),30),lignes:[{texte:"",montant:""}],notes:"",tva:true});
function factureHTML(){
  const F=S.inf.fact||(S.inf.fact=newFact());
  if(S.inf.done) return doneHTML(S.inf.done);
  const tot=F.lignes.reduce((a,l)=>a+(numIn(l.montant)||0),0);
  return `<section class="card docform"><h3>Nouvelle facture</h3>
   <div class="stkform">
    <label class="fld grow">Destinataire (nom, adresse, n° d'entreprise…)<textarea id="fc-party" rows="3" maxlength="300" placeholder="Ex. Mutualité X&#10;Rue …&#10;1000 Bruxelles">${esc(F.party)}</textarea></label>
    <div class="fld"><label class="fld">Date<input id="fc-date" type="date" value="${esc(F.date)}"></label><label class="fld">Échéance<input id="fc-due" type="date" value="${esc(F.echeance)}"></label></div></div>
   <label class="fld">Objet (facultatif)<input id="fc-obj" value="${esc(F.objet)}" maxlength="140" placeholder="Ex. Rapport médical demandé le …"></label>
   <div class="fclines">${F.lignes.map((l,i)=>`<div class="fcline"><input data-fl="${i}" data-k="texte" value="${esc(l.texte)}" maxlength="200" placeholder="Description" aria-label="Description ligne ${i+1}"><input data-fl="${i}" data-k="montant" value="${esc(l.montant)}" inputmode="decimal" placeholder="0,00 €" aria-label="Montant ligne ${i+1}" class="fcamt">${F.lignes.length>1?`<button type="button" class="cbtn sm" data-fldel="${i}" aria-label="Retirer la ligne">✕</button>`:""}</div>`).join("")}
    <div class="fcfoot">${F.lignes.length<12?`<button type="button" class="linkbtn" id="fc-add">+ Ajouter une ligne</button>`:"<span></span>"}<b id="fc-tot">Total : ${eur(tot)}</b></div></div>
   <label class="fld">Texte libre (facultatif)<textarea id="fc-notes" rows="3" maxlength="800" placeholder="Conditions, précisions, référence du dossier…">${esc(F.notes)}</textarea></label>
   <label class="chk2"><input type="checkbox" id="fc-tva" ${F.tva?"checked":""}> <span>Ajouter la mention « exonéré de TVA (article 44 du Code de la TVA) » <small class="hint">(prestations médicales)</small></span></label>
   <div class="btnrow"><button class="btn" id="fc-go">📄 Créer la facture (PDF)</button><button type="button" class="linkbtn" id="fc-reset">Effacer</button></div>
   <p class="hint">La facture reçoit un numéro (F-${new Date().getFullYear()}-…), la communication de paiement et l'IBAN du centre. Elle reste dans « Documents ».</p></section>`;
}
function doneHTML(dc){
  return `<section class="card docdone"><div class="ddicon" aria-hidden="true">✓</div><h3>${dc.kind==="recu"?"Reçu":"Facture"} ${esc(dc.number)} créé${dc.kind==="facture"?"e":""}</h3>
   <p>${esc(dc.party.split("\n")[0])} · <b>${eur(dc.amount)}</b>${dc.method?` · ${esc(dc.method)}`:""}</p>
   <div class="btnrow"><button class="btn" data-docopen="${dc.id}">🖨️ Ouvrir pour imprimer</button><button class="btn ghost" data-docsave="${dc.id}">Enregistrer le PDF</button><button class="btn ghost" id="doc-new">${dc.kind==="recu"?"Nouveau reçu":"Nouvelle facture"}</button></div>
   <p class="hint">Retrouvez-le à tout moment dans l'onglet « Documents ».${dc.cash?" Le paiement a aussi été ajouté à la Caisse.":""}</p></section>`;
}
/* --- documents créés --- */
function docsHTML(){
  const I=S.inf, f=I.dfil||"tout", q=norm(I.dq||"").split(/\s+/).filter(Boolean);
  const U=invUnpaid(), uLate=U.filter(d=>invState(d)==="late").length;
  const L=(S.offDocs||[]).filter(d=>f==="tout"||(f==="impayees"?U.includes(d):d.kind===f)).filter(d=>!q.length||q.every(w=>norm(`${d.number} ${d.party} ${d.method||""} ${eur(d.amount)}`).includes(w)));
  return `<div class="stktools"><input id="doc-q" type="search" class="pcq" placeholder="Rechercher : nom, numéro, montant…" value="${esc(I.dq||"")}" aria-label="Rechercher un document">
    <div class="pchips">${[["tout","Tous"],["recu","Reçus"],["facture","Factures"],...(S.invOk!==false?[["impayees",`Impayées${U.length?` <i>${U.length}</i>`:""}`]]:[])].map(([k,l])=>`<button type="button" class="pchip${k==="impayees"&&uLate?" late":""}" data-dfil="${k}" aria-pressed="${f===k}">${l}</button>`).join("")}</div></div>
   ${f==="impayees"&&U.length?`<p class="invsum">${U.length} facture${U.length>1?"s":""} à encaisser · total <b>${eur(U.reduce((a,d)=>a+(Number(d.amount)||0),0))}</b>${uLate?` · <b class="invst late">${uLate} en retard</b>`:""}</p>`:""}
   <div class="list doclist">${L.map(d=>`<div class="docrow${d.cancelled_at?" cancelled":""}"><div class="dic" aria-hidden="true">${d.kind==="recu"?"🧾":"📄"}</div>
     <div class="dtx"><b>${esc(d.number)} · ${esc(d.party.split("\n")[0])}</b><small>${fmtDate(d.doc_date+"T12:00")} · ${eur(d.amount)}${d.method?` · ${esc(d.method)}`:""} · par ${esc(teamName(d.created_by))}${d.cancelled_at?` · <b class="stkst exp">Annulé</b> ${esc(d.cancel_reason||"")}`:""}${invBadge(d)}</small></div>
     <div class="dacts">${invActs(d)}<button type="button" class="mini" data-docopen="${d.id}">Ouvrir</button>${d.cancelled_at||d.paid_at?"":`<button type="button" class="linkbtn" data-doccancel="${d.id}">Annuler</button>`}</div>
     ${I.pay===d.id?`<div class="doccancel invpay"><label class="hint">Payée le <input type="date" id="ip-date" value="${todayISO()}" max="${todayISO()}"></label><input id="ip-note" maxlength="200" placeholder="Remarque (facultatif) : virement du 3/11, espèces…"><button type="button" class="btn" id="ip-ok">✓ Confirmer</button><button type="button" class="btn ghost" id="ip-x">Annuler</button></div>`:""}
     ${I.cancel===d.id?`<div class="doccancel"><input id="dc-reason" maxlength="300" placeholder="Pourquoi ? (ex. erreur de montant)"><button type="button" class="btn ghost" id="dc-ok">Confirmer l'annulation</button></div>`:""}</div>`).join("")||`<div class="empty">${q.length?"Rien ne correspond.":f==="impayees"?"Aucune facture en attente de paiement 🎉":"Aucun document pour l'instant."}</div>`}</div>
   <p class="hint">Un reçu ou une facture ne s'efface pas : en cas d'erreur, annulez-le (il reste visible, barré) et créez-en un nouveau. Gardés 10 ans.</p>`;
}
/* --- prestataires --- */
function prestHTML(){
  const I=S.inf, provs=(S.providers||[]).filter(p=>p.active!==false).slice().sort((a,b)=>a.sort_order-b.sort_order);
  const p=provs.find(x=>x.id===I.prov)||null, inf=p?(S.provInfo?.[p.id]?.data||{}):{};
  const canEd=p&&(canOffice()||S.me.provider_id===p.id);
  let card="";
  if(p&&I.editProv===p.id) card=`<section class="card"><h3>${esc(p.display_name)} : modifier les infos</h3>${PI_FIELDS.map(([k,l])=>`<label class="fld">${l}<textarea data-pi="${k}" rows="2" maxlength="600">${esc(inf[k]||"")}</textarea></label>`).join("")}
     <div class="btnrow"><button class="btn" id="pi-save">Enregistrer</button><button class="btn ghost" id="pi-x">Annuler</button></div></section>`;
  else if(p){ const abs=typeof soonAbs==="function"?soonAbs(p.id):null, upd=S.provInfo?.[p.id];
    card=`<section class="card provcard"><div class="pchead">${PAV.get(p.id)?avatarHTML(PAV.get(p.id),"",56):`<span class="tav" style="background:${avColor(p.id)};width:56px;height:56px">${esc(initials(p.display_name))}</span>`}
      <div><h3>${esc(p.display_name)}</h3><p class="hint">${esc(p.job)} · ${esc(p.specialty)}</p></div></div>
      <div class="pcflags">${p.direct_contact===false?`<span class="ipill">Les demandes des patients passent par le secrétariat</span>`:`<span class="ipill ok">Les patients peuvent lui écrire directement</span>`}${p.rosa_slug?`<a class="ipill" href="https://rosa.be/fr/org/org-el-mourad/" target="_blank" rel="noopener">Rendez-vous en ligne sur Rosa ↗</a>`:`<span class="ipill">Pas de rendez-vous en ligne (Rosa)</span>`}${abs?`<span class="ipill no">${esc(absSentence(p.display_name,abs))}</span>`:""}</div>
      ${PI_FIELDS.some(([k])=>inf[k])?`<dl class="pidl">${PI_FIELDS.filter(([k])=>inf[k]).map(([k,l])=>`<dt>${l}</dt><dd>${esc(inf[k])}</dd>`).join("")}</dl>`:`<p class="hint">Aucune information encore.${canEd?" Touchez « Modifier » pour la compléter.":""}</p>`}
      <div class="btnrow">${canEd?`<button class="btn ghost" id="pi-edit">Modifier</button>`:""}${upd?`<small class="hint">Mis à jour par ${esc(teamName(upd.updated_by))} ${fmt(upd.updated_at)}</small>`:""}</div></section>`; }
  return `<label class="fld provpick">Choisissez un prestataire<select id="pi-sel"><option value="">— Prestataire —</option>${provs.map(x=>`<option value="${x.id}" ${x.id===I.prov?"selected":""}>${esc(x.display_name)} · ${esc(x.specialty)}</option>`).join("")}</select></label>${card}`;
}
/* --- mots de passe --- */
function mdpHTML(){
  const I=S.inf, E=I.mdpEdit;
  const form=E?`<section class="card"><h3>${E.id?"Modifier":"Ajouter un site"}</h3><div class="stkform">
     <label class="fld grow">Nom (site, logiciel…)<input id="pw-label" value="${esc(E.label||"")}" maxlength="80" placeholder="Ex. Rosa, MyCareNet, Brevo"></label>
     <label class="fld grow">Adresse du site<input id="pw-url" value="${esc(E.url||"")}" maxlength="300" placeholder="https://…" inputmode="url"></label></div>
    <div class="stkform"><label class="fld grow">Identifiant<input id="pw-user" value="${esc(E.username||"")}" maxlength="160" autocomplete="off"></label>
     <label class="fld grow">Mot de passe${E.id?" (laisser vide pour ne pas le changer)":""}<input id="pw-pass" type="password" maxlength="300" autocomplete="new-password"></label></div>
    <label class="fld">Remarque<input id="pw-notes" value="${esc(E.notes||"")}" maxlength="500" placeholder="Ex. code reçu par SMS sur le téléphone de l'accueil"></label>
    <div class="btnrow"><button class="btn" id="pw-save">Enregistrer</button><button class="btn ghost" id="pw-x">Annuler</button></div></section>`:"";
  return `${form}${E?"":`<div class="btnrow"><button class="btn" id="pw-new">+ Ajouter un site</button>${isAdmin()?`<button type="button" class="linkbtn" id="pw-log">Journal des consultations</button>`:""}</div>`}
   <div class="pwlist">${(S.secrets||[]).map(s=>`<section class="card pwcard"><div class="pwhd"><b>${esc(s.label)}</b>${s.url?`<a href="${esc(/^https?:/.test(s.url)?s.url:"https://"+s.url)}" target="_blank" rel="noopener" class="linkbtn">Ouvrir le site ↗</a>`:""}</div>
     ${s.username?`<div class="cirow"><span>Identifiant</span><b class="mono">${esc(s.username)}</b><button type="button" class="mini ghostmini" data-copy="${esc(s.username)}">Copier</button></div>`:""}
     <div class="cirow"><span>Mot de passe</span><b class="mono" data-pwshow="${s.id}">••••••••</b><span class="pwbtns"><button type="button" class="mini ghostmini" data-pwreveal="${s.id}">Afficher</button><button type="button" class="mini ghostmini" data-pwcopy="${s.id}">Copier</button></span></div>
     ${s.notes?`<p class="hint">${esc(s.notes)}</p>`:""}
     <div class="btnrow"><button type="button" class="linkbtn" data-pwedit="${s.id}">Modifier</button><button type="button" class="linkbtn" data-pwdel="${s.id}">Supprimer</button><small class="hint">Modifié par ${esc(teamName(s.updated_by))} ${fmt(s.updated_at)}</small></div></section>`).join("")||(E?"":`<div class="empty">Aucun mot de passe enregistré.</div>`)}</div>
   ${I.log?`<section class="card"><h3>Journal (50 dernières actions)</h3><div class="list">${I.log.map(l=>`<div class="medrow"><div></div><div><b>${esc(l.label||"")}</b><small>${esc(l.action)} par ${esc(teamName(l.user_id))} · ${fmt(l.at)}</small></div><span></span></div>`).join("")||`<p class="hint">Rien pour l'instant.</p>`}</div></section>`:""}
   <p class="hint">Les mots de passe sont chiffrés dans le coffre-fort du serveur et ne sont visibles que par le secrétariat, l'administration et l'administrateur. Chaque affichage est noté. Ne les recopiez pas ailleurs.</p>`;
}
/* --- liaisons --- */
async function copyText(t){ try{ await navigator.clipboard.writeText(t); toast("Copié"); }catch(e){ toast("La copie n'a pas pu être faite."); } }
async function docPdfBlob(d){
  const {data,error}=await sb.rpc("get_office_doc_pdf",{p_id:d.id});
  if(!error&&data){ const bin=atob(data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i); return new Blob([u8],{type:"application/pdf"}); }
  return officePdf(d);   // PDF pas encore enregistré : on le refait à partir des données
}
async function createDoc(kind,doc,extra){
  const {data,error}=await sb.rpc("create_office_doc",{p_kind:kind,p_date:doc.doc_date,p_party:doc.party,p_amount:doc.amount,p_method:doc.method||null,p_data:doc.data});
  if(error){ toast(frError(error)); return null; }
  const row=Array.isArray(data)?data[0]:data, d={...doc,kind,id:row.id,number:row.number,created_by:S.me.id,created_at:new Date().toISOString()};
  try{ const blob=await officePdf(d); d.blob=blob; const b64=await blobToB64(blob); const r=await sb.rpc("set_office_doc_pdf",{p_id:d.id,p_pdf:b64}); if(r.error) console.error(r.error); }
  catch(e){ console.error(e); toast("Le document est créé, mais le PDF n'a pas pu être enregistré. Il sera refait à l'ouverture."); }
  if(extra) await extra(d);
  S.offDocs=[d,...(S.offDocs||[])]; return d;
}
function bindInfos(){
  if(!S.infoLoaded){ loadInfos().then(()=>{ if(S.cscreen==="infos") render(); }); }
  const I=S.inf;
  $$("[data-inftab]").forEach(b=>b.onclick=()=>{ I.tab=b.dataset.inftab; I.done=null; render(); });
  $$("[data-copy]").forEach(b=>b.onclick=()=>copyText(b.dataset.copy));
  $$("[data-docopen],[data-docsave]").forEach(b=>b.onclick=async()=>{ const id=+(b.dataset.docopen||b.dataset.docsave), d=(S.offDocs||[]).find(x=>x.id===id); if(!d) return; b.disabled=true;
    try{ const blob=d.blob||await docPdfBlob(d); if(b.dataset.docsave) await saveFile(blob,docFileName(d)); else await openPdf(blob,docFileName(d)); }catch(e){ toast("Le PDF n'a pas pu être ouvert."); } finally{ b.disabled=false; } });
  const dn=$("#doc-new"); if(dn) dn.onclick=()=>{ I.done=null; if(I.tab==="recu") I.recu=newRecu(); else I.fact=newFact(); render(); };
  if(!S.infoLoaded||!S.infoOk) return;
  // coordonnées
  $$("[data-cieditall]").forEach(b=>b.onclick=()=>{ I.editCI=true; I.ciField=null; render(); });
  $$("[data-cifield]").forEach(b=>b.onclick=()=>{ I.ciField=b.dataset.cifield; render(); const f=$("[data-cif]"); if(f){ f.focus(); f.select(); } });
  const cfx=$("#cif-x"); if(cfx) cfx.onclick=()=>{ I.ciField=null; render(); };
  const cfo=$("#cif-ok"); if(cfo){ const save=async()=>{ const data={...ci()}; $$("[data-cif]").forEach(i=>data[i.dataset.cif]=i.value.trim());
      if(data.iban&&!/^[A-Z]{2}\d{2}[A-Z0-9 ]{10,30}$/i.test(data.iban.replace(/\s+/g," ").trim())) return toast("Cet IBAN ne semble pas valide.");
      cfo.disabled=true; if(await run(()=>sb.rpc("set_center_info",{p_data:data}),"Modifié")){ S.centerInfo=data; I.ciField=null; render(); } else cfo.disabled=false; };
    cfo.onclick=save; $$("[data-cif]").forEach(i=>i.onkeydown=e=>{ if(e.key==="Enter") save(); if(e.key==="Escape"){ I.ciField=null; render(); } }); }
  const cx=$("#ci-x"); if(cx) cx.onclick=()=>{ I.editCI=false; render(); };
  const cs=$("#ci-save"); if(cs) cs.onclick=async()=>{ const data={...ci()}; $$("[data-ci]").forEach(i=>data[i.dataset.ci]=i.value.trim());
    if(await run(()=>sb.rpc("set_center_info",{p_data:data}),"Coordonnées enregistrées")){ S.centerInfo=data; I.editCI=false; render(); } };
  // reçu
  const R=I.recu;
  if(I.tab==="recu"&&R&&!I.done){
    const keep=()=>{ R.party=$("#rc-party").value; R.adresse=$("#rc-addr").value; R.amount=$("#rc-amount").value; R.date=$("#rc-date").value||todayISO(); R.kind=$("#rc-kind").value; R.precision=$("#rc-prec").value; R.prov=$("#rc-prov").value; R.remarque=$("#rc-rem").value; const c=$("#rc-cash"); if(c) R.cash=c.checked; };
    $$("#rc-party,#rc-addr,#rc-amount,#rc-date,#rc-kind,#rc-prec,#rc-prov,#rc-rem,#rc-cash").forEach(el=>el.addEventListener("change",keep));
    $$("[data-pay]").forEach(b=>b.onclick=()=>{ keep(); R.method=b.dataset.pay; render(); });
    const pin=$("#rc-party"); let tm; pin.oninput=()=>{ R.party=pin.value; clearTimeout(tm); tm=setTimeout(async()=>{ const words=norm(pin.value).replace(/[*%,().]/g," ").split(/\s+/).filter(w=>w.length>=2), box=$("#rc-sugg"); if(!box) return;
      if(!words.length){ box.innerHTML=""; return; } const rows=(await searchPatients(words))||[];
      box.innerHTML=rows.slice(0,6).map((p,i)=>`<button type="button" class="pchip" data-sg="${i}">${esc(`${p.first_name||""} ${p.last_name||""}`)}${p.birth_date?` <small>${fmtDate(p.birth_date)}</small>`:""}</button>`).join("");
      box.querySelectorAll("[data-sg]").forEach(b=>b.onclick=()=>{ const p=rows[+b.dataset.sg]; pin.value=R.party=`${p.first_name||""} ${p.last_name||""}`.trim(); box.innerHTML=""; $("#rc-amount").focus(); }); },300); };
    $("#rc-reset").onclick=()=>{ I.recu=newRecu(); render(); };
    $("#rc-go").onclick=async e=>{ keep(); const amt=numIn(R.amount);
      if(!R.party.trim()) return toast("Indiquez le nom du patient.");
      if(amt==null||Number.isNaN(amt)||amt<=0) return toast("Indiquez le montant reçu.");
      const btn=e.target; btn.disabled=true; btn.textContent="Création…";
      const pv=P.byId(R.prov), kl=(RC_KINDS.find(k=>k[0]===R.kind)||[])[1];
      const doc={doc_date:R.date,party:R.party.trim(),amount:amt,method:R.method,data:{adresse:R.adresse.trim(),objet:R.kind,objet_label:kl,precision:R.precision.trim(),prestataire:pv?.display_name||"",provider_id:R.prov||null,remarque:R.remarque.trim(),par:`${S.me.first_name||""} ${S.me.last_name||""}`.trim()}};
      const withCash=R.method==="Espèces"&&canOffice()&&R.cash;
      const d=await createDoc("recu",doc,async d=>{ if(withCash){ const r=await sb.rpc("add_cash",{p_day:R.date,p_amount:amt,p_provider:R.prov||null,p_kind:R.kind,p_note:`Reçu ${d.number}`}); if(r.error) toast("Reçu créé, mais pas ajouté à la Caisse : "+frError(r.error)); else d.cash=true; } });
      if(!d){ btn.disabled=false; btn.textContent="🧾 Créer le reçu (PDF)"; return; }
      I.done=d; I.recu=newRecu(); render(); toast(`Reçu ${d.number} créé`); };
  }
  // facture
  const F=I.fact;
  if(I.tab==="facture"&&F&&!I.done){
    const keep=()=>{ F.party=$("#fc-party").value; F.objet=$("#fc-obj").value; F.date=$("#fc-date").value||todayISO(); F.echeance=$("#fc-due").value; F.notes=$("#fc-notes").value; F.tva=$("#fc-tva").checked;
      $$("[data-fl]").forEach(i=>{ F.lignes[+i.dataset.fl][i.dataset.k]=i.value; }); };
    const tot=()=>{ keep(); const t=F.lignes.reduce((a,l)=>a+(numIn(l.montant)||0),0); $("#fc-tot").textContent="Total : "+eur(t); };
    $$("[data-fl]").forEach(i=>i.oninput=tot);
    $$("#fc-party,#fc-obj,#fc-date,#fc-due,#fc-notes,#fc-tva").forEach(el=>el.addEventListener("change",keep));
    const ad=$("#fc-add"); if(ad) ad.onclick=()=>{ keep(); F.lignes.push({texte:"",montant:""}); render(); const l=$$("[data-k=texte]"); l[l.length-1]?.focus(); };
    $$("[data-fldel]").forEach(b=>b.onclick=()=>{ keep(); F.lignes.splice(+b.dataset.fldel,1); render(); });
    $("#fc-reset").onclick=()=>{ I.fact=newFact(); render(); };
    $("#fc-go").onclick=async e=>{ keep();
      const lignes=F.lignes.map(l=>({texte:l.texte.trim(),montant:numIn(l.montant)})).filter(l=>l.texte||l.montant);
      if(!F.party.trim()) return toast("Indiquez le destinataire de la facture.");
      if(!lignes.length) return toast("Ajoutez au moins une ligne (description et montant).");
      if(lignes.some(l=>l.montant==null||Number.isNaN(l.montant))) return toast("Chaque ligne doit avoir un montant.");
      if(lignes.some(l=>!l.texte)) return toast("Chaque ligne doit avoir une description.");
      const total=Math.round(lignes.reduce((a,l)=>a+l.montant,0)*100)/100;
      const btn=e.target; btn.disabled=true; btn.textContent="Création…";
      const d=await createDoc("facture",{doc_date:F.date,party:F.party.trim(),amount:total,method:"Virement",data:{objet:F.objet.trim(),echeance:F.echeance||null,lignes,notes:F.notes.trim(),tva:F.tva,par:`${S.me.first_name||""} ${S.me.last_name||""}`.trim()}});
      if(!d){ btn.disabled=false; btn.textContent="📄 Créer la facture (PDF)"; return; }
      I.done=d; I.fact=newFact(); render(); toast(`Facture ${d.number} créée`); };
  }
  // documents
  const dq=$("#doc-q"); if(dq){ let t; dq.oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ I.dq=dq.value; render(); const n=$("#doc-q"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },250); }; }
  $$("[data-dfil]").forEach(b=>b.onclick=()=>{ I.dfil=b.dataset.dfil; render(); });
  $$("[data-doccancel]").forEach(b=>b.onclick=()=>{ I.cancel=+b.dataset.doccancel; render(); $("#dc-reason")?.focus(); });
  bindInvoices();
  const dok=$("#dc-ok"); if(dok) dok.onclick=async()=>{ const r=$("#dc-reason").value.trim(); if(!r) return toast("Indiquez pourquoi.");
    if(await run(()=>sb.rpc("cancel_office_doc",{p_id:I.cancel,p_reason:r}),"Document annulé")){ const d=S.offDocs.find(x=>x.id===I.cancel); if(d){ d.cancelled_at=new Date().toISOString(); d.cancel_reason=r; d.cancelled_by=S.me.id; } I.cancel=null; render(); } };
  // prestataires
  const ps=$("#pi-sel"); if(ps) ps.onchange=()=>{ I.prov=ps.value||null; I.editProv=null; render(); };
  const pe=$("#pi-edit"); if(pe) pe.onclick=()=>{ I.editProv=I.prov; render(); };
  const px=$("#pi-x"); if(px) px.onclick=()=>{ I.editProv=null; render(); };
  const pv=$("#pi-save"); if(pv) pv.onclick=async()=>{ const data={}; $$("[data-pi]").forEach(t=>{ if(t.value.trim()) data[t.dataset.pi]=t.value.trim(); });
    if(await run(()=>sb.rpc("set_provider_info",{p_provider:I.prov,p_data:data}),"Infos enregistrées")){ S.provInfo[I.prov]={provider_id:I.prov,data,updated_by:S.me.id,updated_at:new Date().toISOString()}; I.editProv=null; render(); } };
  // mots de passe
  const nw=$("#pw-new"); if(nw) nw.onclick=()=>{ I.mdpEdit={}; render(); $("#pw-label")?.focus(); };
  const pwx=$("#pw-x"); if(pwx) pwx.onclick=()=>{ I.mdpEdit=null; render(); };
  const pws=$("#pw-save"); if(pws) pws.onclick=async()=>{ const E=I.mdpEdit;
    if(!$("#pw-label").value.trim()) return toast("Donnez un nom (ex. le site).");
    if(!E.id&&!$("#pw-pass").value) return toast("Indiquez le mot de passe.");
    if(await run(()=>sb.rpc("save_office_secret",{p_id:E.id||null,p_label:$("#pw-label").value,p_url:$("#pw-url").value,p_username:$("#pw-user").value,p_password:$("#pw-pass").value||null,p_notes:$("#pw-notes").value}),"Enregistré")){ I.mdpEdit=null; await loadInfos(); render(); } };
  $$("[data-pwedit]").forEach(b=>b.onclick=()=>{ I.mdpEdit={...S.secrets.find(s=>s.id===+b.dataset.pwedit)}; render(); scrollTo(0,0); });
  $$("[data-pwdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return; if(await run(()=>sb.rpc("delete_office_secret",{p_id:+b.dataset.pwdel}),"Supprimé")){ S.secrets=S.secrets.filter(s=>s.id!==+b.dataset.pwdel); render(); } });
  const reveal=async id=>{ const {data,error}=await sb.rpc("reveal_office_secret",{p_id:id}); if(error){ toast(frError(error)); return null; } if(data==null){ toast("Aucun mot de passe enregistré."); return null; } return data; };
  $$("[data-pwreveal]").forEach(b=>b.onclick=async()=>{ const id=+b.dataset.pwreveal, el=$(`[data-pwshow="${id}"]`);
    if(b.dataset.on){ el.textContent="••••••••"; delete b.dataset.on; b.textContent="Afficher"; return; }
    const pw=await reveal(id); if(pw==null) return; el.textContent=pw; b.dataset.on="1"; b.textContent="Masquer";
    setTimeout(()=>{ if(document.body.contains(el)&&b.dataset.on){ el.textContent="••••••••"; delete b.dataset.on; b.textContent="Afficher"; } },30000); });
  $$("[data-pwcopy]").forEach(b=>b.onclick=async()=>{ const pw=await reveal(+b.dataset.pwcopy); if(pw!=null) copyText(pw); });
  const lg=$("#pw-log"); if(lg) lg.onclick=async()=>{ const {data}=await sb.from("office_secret_log").select("*").order("at",{ascending:false}).limit(50); I.log=data||[]; render(); };
}

/* ----- fiches patients (sans compte) ----- */
// Identité et coordonnées uniquement : le dossier médical reste dans CareConnect.
const recordsMatching = words => (S.records||[]).filter(r=>words.every(x=>norm(`${r.first_name} ${r.last_name}`).includes(x))).map(r=>({...r,record:true}));
function patientsHTML(){
  const D=S.recDraft||(S.recDraft={first:"",last:"",birth:"",phone:"",email:""}), ed=S.recEdit?(S.records||[]).find(r=>r.id===S.recEdit):null;
  const q=norm(S.recQ||"").split(/\s+/).filter(Boolean), list=(S.records||[]).filter(r=>!q.length||q.every(x=>norm(`${r.first_name} ${r.last_name} ${r.phone||""}`).includes(x)));
  const open=t=>(S.tasks||[]).filter(x=>x.record_id===t&&!x.done_at).length;
  return `<div class="chead"><div><h1>Fiches patients</h1><p>Pour un patient qui n'a pas (encore) de compte dans l'app : lui confier une tâche, en parler entre collègues, l'inviter à s'inscrire. Identité et coordonnées uniquement, jamais de note médicale (le dossier reste dans CareConnect).</p></div></div>
  <div class="taskgrid">
   <section class="card taskform"><h3>${ed?"Modifier la fiche":"Nouvelle fiche"}</h3>
    <div class="row2"><label class="fld">Prénom<input id="rc-first" maxlength="80" autocomplete="off" value="${esc(D.first)}"></label><label class="fld">Nom<input id="rc-last" maxlength="80" autocomplete="off" value="${esc(D.last)}"></label></div>
    <div class="row2"><label class="fld">Date de naissance<input id="rc-birth" type="date" value="${esc(D.birth)}" max="${todayISO()}"></label><label class="fld">Téléphone<input id="rc-phone" type="tel" maxlength="40" value="${esc(D.phone)}"></label></div>
    <label class="fld">E-mail (facultatif, pour l'inviter)<input id="rc-email" type="email" maxlength="160" autocomplete="off" value="${esc(D.email)}"></label>
    <div class="btnrow"><button class="btn" id="rc-save">${ed?"Enregistrer":"Créer la fiche"}</button>${ed||S.recBack?`<button class="btn ghost" id="rc-cancel">Annuler</button>`:""}</div>
    <p class="hint">Quand le patient crée son compte avec les mêmes nom, prénom et date de naissance, l'administrateur relie son compte à la fiche : les tâches suivent. Une fiche inutilisée pendant 12 mois est effacée.</p>
   </section>
   <section>
    <input id="rc-q" class="pcq" type="search" placeholder="Rechercher un patient (nom, prénom, téléphone)" value="${esc(S.recQ||"")}" aria-label="Rechercher une fiche" style="margin-bottom:10px">
    <div id="rc-acc"></div>
    <p class="srg">Fiches sans compte</p>
    <div class="list">${list.length?list.map(r=>`<div class="medrow recrow"><div class="ic">${IC.user}</div><div><b>${esc(r.first_name+" "+r.last_name)}</b>
      <small>Né(e) le ${fmtDate(r.birth_date)} · Tél. ${esc(r.phone||"—")}${r.email?` · ${esc(r.email)}`:""}</small>
      <small>Fiche créée par ${esc(teamName(r.created_by))} ${fmt(r.created_at)}${open(r.id)?` · <b>${open(r.id)} tâche${open(r.id)>1?"s":""} en cours</b>`:""}${r.invited_at?` · invité(e) ${fmt(r.invited_at)}`:""}</small></div>
      <div class="acts recacts"><button type="button" class="mini" data-pfopen="r:${r.id}">👤 Page</button><button class="mini ghostmini" data-rtask="${r.id}">Tâche</button><button class="mini ghostmini" data-rmsg="${r.id}">En parler</button>${r.email?`<button class="mini ghostmini" data-rinv="${r.id}">Inviter</button>`:""}<button class="linkbtn" style="font-size:12px" data-redit="${r.id}">Modifier</button>${r.created_by===S.me.id||isAdmin()?`<button class="linkbtn" style="font-size:12px;color:var(--muted)" data-rdel="${r.id}">Supprimer</button>`:""}</div></div>`).join("")
      :`<div class="empty">${q.length?"Aucune fiche ne correspond.":"Aucune fiche pour l'instant."}</div>`}</div>
   </section></div>`;
}
function bindPatients(){
  const D=S.recDraft; const f={first:"#rc-first",last:"#rc-last",birth:"#rc-birth",phone:"#rc-phone",email:"#rc-email"};
  Object.entries(f).forEach(([k,sel])=>{ const el=$(sel); el.oninput=el.onchange=()=>{ D[k]=el.value; }; });
  const qq=norm(S.recQ||"").split(/\s+/).filter(Boolean);
  const accRow=x=>`<button type="button" class="medrow recrow pfaccrow" data-pfopen="${x.child?"c":"p"}:${x.id}"><div class="ic">${IC.user}</div><div><b>${esc(`${x.first_name||""} ${x.last_name||""}`)}</b><small>Né(e) le ${fmtDate(x.birth_date)}${x.child?" · enfant":""}${x.phone?` · Tél. ${esc(x.phone)}`:""}</small></div><span class="linkbtn">Ouvrir la page ›</span></button>`;
  const keep=ps=>ps.forEach(x=>{ if(x.child) S.children[x.id]={...(S.children[x.id]||{}),...x}; else S.profiles[x.id]={...(S.profiles[x.id]||{}),...x}; });
  if(qq.length&&qq.join("").length>=2) searchPatients(qq).then(ps=>{ const box=$("#rc-acc"); if(!box||!ps||!ps.length) return;
    box.innerHTML=`<p class="srg">Patients avec compte dans l'app</p><div class="list">${ps.map(accRow).join("")}</div>`;
    keep(ps); });
  else if(!qq.length){
    // sans recherche : tous les patients dont le compte est validé, par ordre alphabétique
    const lim=S.accLimit||30;
    sb.from("profiles").select("id,first_name,last_name,birth_date,phone",{count:"exact"}).eq("role","patient").eq("status","active")
      .order("last_name").order("first_name").range(0,lim-1).then(({data,count,error})=>{
        const box=$("#rc-acc"); if(!box||error) return; const ps=data||[];
        box.innerHTML=`<p class="srg">Patients avec compte dans l'app${count!=null?` (${count})`:""}</p>`+(ps.length?`<div class="list">${ps.map(accRow).join("")}</div>`:`<div class="empty">Aucun compte patient validé pour l'instant.</div>`)
          +(count>ps.length?`<div class="btnrow"><button type="button" class="btn ghost" id="rc-more">Afficher plus (${count-ps.length} restants)</button></div>`:"");
        keep(ps);
        const mo=$("#rc-more"); if(mo) mo.onclick=()=>{ S.accLimit=lim+50; render(); };
      });
  }
  const qi=$("#rc-q"); let tm; qi.oninput=()=>{ clearTimeout(tm); tm=setTimeout(()=>{ S.recQ=qi.value; render(); const n=$("#rc-q"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },250); };
  const done=()=>{ S.recDraft=null; S.recEdit=null; };
  const cancel=$("#rc-cancel"); if(cancel) cancel.onclick=()=>{ done(); if(S.recBack){ S.cscreen=S.recBack; S.recBack=null; } render(); };
  $("#rc-save").onclick=async e=>{ const b=e.target; if(!D.first.trim()||!D.last.trim()||!D.birth) return toast("Indiquez le prénom, le nom et la date de naissance.");
    b.disabled=true; const args={p_first:D.first,p_last:D.last,p_birth:D.birth,p_phone:D.phone||null,p_email:D.email||null};
    const r=S.recEdit?await run(()=>sb.rpc("update_patient_record",{p_id:S.recEdit,...args}),"Fiche enregistrée"):await run(()=>sb.rpc("create_patient_record",args),"Fiche créée");
    if(!r){ b.disabled=false; return; }
    const newId=!S.recEdit?r.data:null; done();
    const {data}=await sb.from("patient_records").select("*").order("last_name"); S.records=data||S.records;
    if(S.recBack==="tasks"&&newId){ const rec=S.records.find(x=>x.id===newId); if(S.tdraft&&rec) S.tdraft.patient={...rec,record:true}; S.cscreen="tasks"; S.recBack=null; }
    render(); };
  $$("[data-redit]").forEach(b=>b.onclick=()=>{ const r=S.records.find(x=>x.id===b.dataset.redit); S.recEdit=r.id; S.recDraft={first:r.first_name,last:r.last_name,birth:r.birth_date,phone:r.phone||"",email:r.email||""}; render(); scrollTo(0,0); });
  $$("[data-rdel]").forEach(b=>b.onclick=async()=>{ if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent="Confirmer ?"; b.style.color="var(--danger)"; return; }
    if(await run(()=>sb.rpc("delete_patient_record",{p_id:b.dataset.rdel}),"Fiche supprimée")){ S.records=S.records.filter(x=>x.id!==b.dataset.rdel); render(); } });
  $$("[data-rinv]").forEach(b=>b.onclick=async()=>{ b.disabled=true; if(await run(()=>sb.rpc("invite_patient_record",{p_id:b.dataset.rinv}),"Invitation envoyée par e-mail")){ const r=S.records.find(x=>x.id===b.dataset.rinv); if(r) r.invited_at=new Date().toISOString(); render(); } else b.disabled=false; });
  $$("[data-rtask]").forEach(b=>b.onclick=()=>{ const r=S.records.find(x=>x.id===b.dataset.rtask);
    S.tdraft={title:"",notes:"",due:"",to:"me",patient:{...r,record:true},q:"",remind:null}; S.tformOpen=true; S.tview="todo"; S.cscreen="tasks"; render(); scrollTo(0,0); $("#tk-title")?.focus(); });
  $$("[data-rmsg]").forEach(b=>b.onclick=()=>{ const r=S.records.find(x=>x.id===b.dataset.rmsg);
    pickColleagues("En parler avec…",[],async(ids,name)=>{ const {data,error}=await sb.rpc("team_start",{p_members:ids,p_title:name||null}); if(error){ toast(frError(error)); return false; }
      await loadTeam(); S.tthread=data; S.drafts["t"+data]=`À propos de ${r.first_name} ${r.last_name} (né(e) le ${fmtDate(r.birth_date)}, fiche sans compte) : `; S.cscreen="messages"; render(); const c=$("#c-text"); if(c){ c.focus(); c.setSelectionRange(c.value.length,c.value.length); } return true; },true); });
}

/* ----- tâches (équipe) ----- */
const todayISO = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const teamName = id => { if(id===S.me.id) return "moi"; const t=S.team.find(x=>x.id===id); return t?`${t.first_name||""} ${t.last_name||""}`.trim()||ROLE_LABEL[t.role]:"—"; };
const taskPeople = t => (t.task_people||[]).map(p=>p.user_id);
// « Tâches » = ce qui m'est confié personnellement ; la liste commune du secrétariat est dans « Accueil »
const forMe = t => t.assigned_to===S.me.id || taskPeople(t).includes(S.me.id);
const taskForLabel = t => { const main=t.assigned_group?"secrétariat":teamName(t.assigned_to); const more=taskPeople(t).filter(id=>id!==t.assigned_to).map(teamName);
  return [main,...more].join(", "); };
const myTasks = () => (S.tasks||[]).filter(t=>!t.done_at&&forMe(t));
const byDue = (a,b) => (a.due_date||"9999")<(b.due_date||"9999")?-1:(a.due_date||"9999")>(b.due_date||"9999")?1:new Date(b.created_at)-new Date(a.created_at);
function dueTag(t){ if(!t.due_date||t.done_at) return ""; const td=todayISO();
  const d=new Date(t.due_date+"T12:00").toLocaleDateString(LOC,{weekday:"short",day:"numeric",month:"short"});
  const h=t.due_time?` · vers ${String(t.due_time).slice(0,5).replace(":","h")}`:"";
  return t.due_date<td?`<span class="due late">En retard · ${d}${h}</span>`:t.due_date===td?`<span class="due haute">Aujourd'hui${h}</span>`:`<span class="due">Pour le ${d}${h}</span>`; }
const REMIND={0:"Le jour même",1:"La veille",2:"48 h avant",3:"72 h avant",7:"1 semaine avant"};
const remindOpts = v => Object.entries(REMIND).map(([k,l])=>`<option value="${k}" ${String(v)===k?"selected":""}>${l}</option>`).join("");
// regroupement par urgence (échéance)
function dueGroup(t){ if(!t.due_date) return 4; const td=todayISO(); if(t.due_date<td) return 0; if(t.due_date===td) return 1;
  const w=new Date(); w.setDate(w.getDate()+7); const wk=`${w.getFullYear()}-${String(w.getMonth()+1).padStart(2,"0")}-${String(w.getDate()).padStart(2,"0")}`;
  return t.due_date<=wk?2:3; }
const DUE_GROUPS=["En retard","Aujourd'hui","Dans les 7 jours","Plus tard","Sans échéance"];
const EXAMS=["Prise de sang","Analyse d'urines","Radiographie","Échographie","Scanner","IRM","Mammographie","ECG / Holter","Avis spécialiste","Autre"];
const isExam = t => t.kind==="exam";
const canExam = () => !!S.me.provider_id||isAdmin();
function examRowHTML(t){
  const td=todayISO(), got=!!t.exam_results_at, late=!got&&t.due_date&&t.due_date<td;
  const d=x=>new Date(x+"T12:00").toLocaleDateString(LOC,{day:"numeric",month:"short"});
  return `<div class="taskrow examrow ${t.done_at?"done":""}${late?" late":""}">
   <button class="tcheck" data-tdone="${t.id}" aria-pressed="${!!t.done_at}" aria-label="${t.done_at?"Remettre à suivre":"Patient contacté : terminé"}" title="${t.done_at?"Remettre à suivre":"Patient contacté"}">${t.done_at?"✓":""}</button>
   <div><span class="ipill examtag">🧪 Examen</span> ${taskLinkHTML(t)}
    <div class="exchips">${(t.exam_types||[]).map(x=>`<span>${esc(x)}</span>`).join("")}</div>
    ${t.notes?`<p class="tnotes">${esc(t.notes)}</p>`:""}${tkFilesHTML(t)}
    <div class="exstate">${t.done_at?`<b class="exok">✓ Patient contacté</b> ${fmt(t.done_at)}`
      :got?`<b class="exok">✅ Résultats reçus</b> ${fmt(t.exam_results_at)} · <b>à communiquer au patient</b> <button type="button" class="linkbtn" data-exres="${t.id}" data-on="0">annuler</button>`
      :`<b class="${late?"exlate":"exwait"}">${late?"⚠️ Résultats attendus depuis le "+d(t.due_date):"⏳ En attente des résultats"+(t.due_date?" (vers le "+d(t.due_date)+")":"")}</b> <button type="button" class="mini" data-exres="${t.id}" data-on="1">Résultats reçus</button>`}</div>
    <small>Demandé le ${t.exam_requested?d(t.exam_requested):fmt(t.created_at)} · pour ${esc(taskForLabel(t))}${t.created_by!==S.me.id?` · par ${esc(teamName(t.created_by))}`:""}</small></div>
   ${t.created_by===S.me.id?`<button class="linkbtn tdel" data-tdel="${t.id}">Supprimer</button>`:"<span></span>"}</div>`;
}
function taskRowHTML(t){
  if(isExam(t)) return examRowHTML(t);
  const canRem=!t.done_at&&t.due_date&&t.due_date>=todayISO();
  return `<div class="taskrow ${t.done_at?"done":""}">
     <button class="tcheck" data-tdone="${t.id}" aria-pressed="${!!t.done_at}" aria-label="${t.done_at?"Marquer comme à faire":"Marquer comme faite"}">${t.done_at?"✓":""}</button>
     <div><b>${esc(t.title)}</b>${isPatTask(t)?"":` <span class="ipill orgtag">🏥 Organisation</span>`}${t.notes?`<p class="tnotes">${esc(t.notes)}</p>`:""}${taskLinkHTML(t)}${tkFilesHTML(t)}
      <small>Pour : ${esc(taskForLabel(t))}${t.created_by===S.me.id&&!t.done_at?` <button type="button" class="linkbtn tppl" data-tppl="${t.id}">👥 Personnes</button>`:""} · de ${esc(teamName(t.created_by))} · ${fmt(t.created_at)}${t.done_at?` · faite ${fmt(t.done_at)} par ${esc(teamName(t.done_by))}`:""}</small>${dueTag(t)}
      ${canRem?`<label class="tremind${t.remind_days!=null?" on":""}" title="Rappel par e-mail à 8 h à la personne qui doit faire la tâche"><span aria-hidden="true">🔔</span><select data-trem="${t.id}" aria-label="Rappel par e-mail"><option value="">Pas de rappel</option>${remindOpts(t.remind_days)}</select>${t.reminded_at?`<em>envoyé</em>`:""}</label>`:""}</div>
     ${t.created_by===S.me.id?`<button class="linkbtn tdel" data-tdel="${t.id}">Supprimer</button>`:"<span></span>"}</div>`;
}
function taskListHTML(list,grouped){
  if(!grouped) return list.map(taskRowHTML).join("");
  let out="", g=-1;
  for(const t of list){ const k=dueGroup(t); if(k!==g){ g=k; out+=`<h4 class="tgroup g${k}">${DUE_GROUPS[k]} <span>${list.filter(x=>dueGroup(x)===k).length}</span></h4>`; } out+=taskRowHTML(t); }
  return out;
}
// Tâche « Patients » = liée à un patient (compte, enfant ou fiche) ; sinon « Organisation »
const isPatTask = t => !!(t.patient_id||t.child_id||t.record_id);
const recName = id => { const r=(S.records||[]).find(x=>x.id===id); return r?`${r.first_name} ${r.last_name}`:"Fiche patient"; };
function taskLinkHTML(t){
  if(t.record_id){ const r=(S.records||[]).find(x=>x.id===t.record_id);
    return `<span class="tasklink">${IC.user}<b>${esc(recName(t.record_id))}</b>${r?` · né(e) le ${fmtDate(r.birth_date)}`:""} · <i>fiche sans compte</i>${r&&r.phone?` · tél. ${esc(r.phone)}`:""} ${pfBtn("r",t.record_id)}</span>`; }
  if(!t.patient_id&&!t.child_id) return "";
  const nm=t.child_id?kidName(t.child_id):patientName(t.patient_id), bd=t.child_id?S.children[t.child_id]?.birth_date:S.profiles[t.patient_id]?.birth_date;
  return `<span class="tasklink">${IC.user}<b>${esc(nm)}</b>${bd?` · né(e) le ${fmtDate(bd)}`:""}${t.child_id?" · enfant":""} ${t.child_id?pfBtn("c",t.child_id):pfBtn("p",t.patient_id)}</span>`; }
/* ----- tâches en tableau : priorité, échéance, détails dépliables (067) ----- */
const PRIO={haute:["Haute",0],normale:["Normale",1],basse:["Basse",2]};
const prioOf = t => PRIO[t.priority]?t.priority:"normale";
const byPrio = (a,b) => PRIO[prioOf(a)][1]-PRIO[prioOf(b)][1] || byDue(a,b);
const byDueP = (a,b) => (a.due_date||"9999")<(b.due_date||"9999")?-1:(a.due_date||"9999")>(b.due_date||"9999")?1:PRIO[prioOf(a)][1]-PRIO[prioOf(b)][1]||new Date(b.created_at)-new Date(a.created_at);
const prioPicker = (v,attr) => `<div class="prioseg" role="group" aria-label="Priorité">${Object.entries(PRIO).map(([k,[l]])=>`<button type="button" class="pr-${k}" ${attr}="${k}" aria-pressed="${v===k}">${k==="haute"?"🔴 ":""}${l}</button>`).join("")}</div>`;
function examStateHTML(t){
  const td=todayISO(), got=!!t.exam_results_at, late=!got&&t.due_date&&t.due_date<td, d=x=>new Date(x+"T12:00").toLocaleDateString(LOC,{day:"numeric",month:"short"});
  return `<div class="exstate">${t.done_at?`<b class="exok">✓ Patient contacté</b> ${fmt(t.done_at)}`
    :got?`<b class="exok">✅ Résultats reçus</b> ${fmt(t.exam_results_at)} · <b>à communiquer au patient</b> <button type="button" class="linkbtn" data-exres="${t.id}" data-on="0">annuler</button>`
    :`<b class="${late?"exlate":"exwait"}">${late?"⚠️ Résultats attendus depuis le "+d(t.due_date):"⏳ En attente des résultats"+(t.due_date?" (vers le "+d(t.due_date)+")":"")}</b> <button type="button" class="mini" data-exres="${t.id}" data-on="1">Résultats reçus</button>`}</div>`; }
function taskPatShort(t){ if(t.record_id) return recName(t.record_id); if(t.child_id) return kidName(t.child_id); if(t.patient_id) return patientName(t.patient_id); return ""; }
function taskTRowHTML(t,V){
  const open=!!(S.topen&&S.topen.has(t.id)), ex=isExam(t), p=prioOf(t), td=todayISO();
  const late=!t.done_at&&t.due_date&&t.due_date<td, today=!t.done_at&&t.due_date===td;
  const dd=t.due_date?new Date(t.due_date+"T12:00").toLocaleDateString(LOC,{weekday:"short",day:"numeric",month:"short"}):"";
  const tm=t.due_time?` · ${String(t.due_time).slice(0,5).replace(":","h")}`:"";
  const who=V==="given"?taskForLabel(t):t.created_by===S.me.id?"Moi":teamName(t.created_by);
  const title=ex?"🧪 "+((t.exam_types||[]).join(", ")||"Examen"):t.title;
  const pat=taskPatShort(t), nf=(t.task_files||[]).length;
  const tags=[pat?`👤 ${esc(pat)}`:ex?"":"🏥 Organisation",
    ex?(t.done_at?"✓ patient contacté":t.exam_results_at?"<b class=\"exok\">✅ résultats reçus, à communiquer</b>":"⏳ en attente des résultats"):"",
    nf?`📎 ${nf}`:"", t.notes&&!ex?"🗒️ note":"", t.remind_days!=null&&!t.done_at?"🔔 rappel":"", S.calTasks&&S.calTasks.has(t.id)&&!t.done_at?"📅 calendrier":"", taskPeople(t).filter(id=>id!==t.assigned_to).length?"👥 "+taskPeople(t).filter(id=>id!==t.assigned_to).length:""].filter(Boolean);
  const canRem=!ex&&!t.done_at&&t.due_date&&t.due_date>=td;
  const detail=`<div class="tdetail" role="row"><div>
    ${t.notes?`<p class="tnotes">${esc(t.notes)}</p>`:""}${taskLinkHTML(t)}${ex?examStateHTML(t):""}${tkFilesHTML(t)}
    ${canRem?`<label class="tremind${t.remind_days!=null?" on":""}" title="Rappel par e-mail à 8 h à la personne qui doit faire la tâche"><span aria-hidden="true">🔔</span><select data-trem="${t.id}" aria-label="Rappel par e-mail"><option value="">Pas de rappel avant l'échéance</option>${remindOpts(t.remind_days)}</select>${t.reminded_at?`<em>envoyé</em>`:""}</label>`:""}
    ${calBtnHTML(t)}
    <small>Pour : ${esc(taskForLabel(t))}${t.created_by===S.me.id&&!t.done_at?` <button type="button" class="linkbtn tppl" data-tppl="${t.id}">👥 Personnes</button>`:""} · de ${esc(teamName(t.created_by))} · ${ex&&t.exam_requested?"demandé le "+fmtDate(t.exam_requested+"T12:00"):"créée "+fmt(t.created_at)}${t.done_at?` · faite ${fmt(t.done_at)} par ${esc(teamName(t.done_by))}`:""}</small></div>
    ${t.created_by===S.me.id?`<button class="linkbtn tdel" data-tdel="${t.id}">Supprimer</button>`:""}</div>`;
  return `<div class="ttr pr-${p}${t.done_at?" done":""}${late?" late":""}${open?" open":""}" role="row">
    <span class="tcc" role="cell"><button class="tcheck" data-tdone="${t.id}" aria-pressed="${!!t.done_at}" aria-label="${t.done_at?"Remettre à faire":ex?"Patient contacté : terminé":"Marquer comme faite"}" title="${t.done_at?"Remettre à faire":ex?"Patient contacté : terminé":"Faite"}">${t.done_at?"✓":""}</button></span>
    <span class="tcp" role="cell">${t.done_at?`<span class="tprio pr-${p}">${PRIO[p][0]}</span>`:`<select class="tprio pr-${p}" data-tprio="${t.id}" aria-label="Priorité">${Object.entries(PRIO).map(([k,[l]])=>`<option value="${k}" ${p===k?"selected":""}>${k==="haute"?"🔴 ":""}${l}</option>`).join("")}</select>`}</span>
    <button type="button" class="tct" role="cell" data-topen="${t.id}" aria-expanded="${open}"><b>${esc(title)}</b>${tags.length?`<small>${tags.join(" · ")}</small>`:""}</button>
    <span class="tcw" role="cell"><i>${V==="given"?"Pour":"De"} </i>${esc(who)}</span>
    <span class="tcd${late?" late":today?" today":""}" role="cell">${t.done_at?`<span class="hint">faite ${fmtDate(t.done_at)}</span>`:late?`⚠️ ${dd}${tm}`:today?`Aujourd'hui${tm}`:dd?dd+tm:`<span class="hint">—</span>`}</span>
    <button type="button" class="tcx" data-topen="${t.id}" aria-label="${open?"Masquer les détails":"Voir les détails"}" aria-expanded="${open}">${open?"▴":"▾"}</button>
  </div>${open?detail:""}`;
}
function taskTableHTML(list,V){
  const so=S.tsort||"prio", L=V==="done"?list:[...list].sort(so==="due"?byDueP:byPrio);
  return `${V!=="done"?`<div class="tsort"><span class="hint">Trier par</span><div class="seg" role="group" aria-label="Trier par"><button type="button" data-tsort="prio" aria-pressed="${so==="prio"}">Priorité</button><button type="button" data-tsort="due" aria-pressed="${so==="due"}">Échéance</button></div></div>`:""}
  <div class="ttable" role="table" aria-label="Tâches"><div class="ttr thead" role="row"><span role="columnheader"></span><span role="columnheader">Priorité</span><span role="columnheader">Tâche</span><span role="columnheader">${V==="given"?"Pour":"De"}</span><span role="columnheader">Échéance</span><span></span></div>
  ${L.map(t=>taskTRowHTML(t,V)).join("")}</div>`;
}
// ----- récapitulatif des tâches par e-mail (067) -----
const DIG_DAYS=[[1,"Lun"],[2,"Mar"],[3,"Mer"],[4,"Jeu"],[5,"Ven"],[6,"Sam"],[7,"Dim"]], DIG_HOURS=[7,8,9,12,13,14,17,18,19];
async function loadDigest(){ const {data,error}=await sb.from("task_digest").select("*").eq("user_id",S.me.id).maybeSingle();
  S.tdigOk=!error; S.tdig=data||null; S.tdigLoaded=true; }
function digestLabel(d){ if(!d||!d.enabled) return "désactivé";
  const J=["lundi","mardi","mercredi","jeudi","vendredi","samedi","dimanche"], ds=[...d.days].sort((a,b)=>a-b), run=ds.length>=3&&ds[ds.length-1]-ds[0]===ds.length-1;
  const w=ds.length===7?"tous les jours":run?`du ${J[ds[0]-1]} au ${J[ds[ds.length-1]-1]}`:ds.length===1?`le ${J[ds[0]-1]}`:`le ${ds.slice(0,-1).map(x=>J[x-1]).join(", ")} et le ${J[ds[ds.length-1]-1]}`;
  return `${w} à ${[...d.hours].sort((a,b)=>a-b).map(h=>h+" h").join(" et ")}`; }
function digestHTML(){
  if(!S.tdigLoaded||!S.tdigOk) return "";
  const d=S.tdig, on=!!(d&&d.enabled);
  if(!S.tdigEdit) return `<div class="tdigest${on?" on":""}"><span aria-hidden="true">📧</span><span>Récapitulatif de mes tâches par e-mail : <b>${digestLabel(d)}</b></span><button type="button" class="linkbtn" id="dig-edit">${on?"Modifier":"Activer"}</button></div>`;
  const E=S.tdigEdit;
  return `<div class="tdigest tdedit"><h3>📧 Récapitulatif de mes tâches par e-mail</h3>
    <label class="chk2"><input type="checkbox" id="dig-on" ${E.enabled?"checked":""}> Recevoir par e-mail la liste de mes tâches encore à faire</label>
    ${E.enabled?`<p class="fldl">Quels jours ?</p><div class="pchips">${DIG_DAYS.map(([k,l])=>`<button type="button" class="pchip" data-digd="${k}" aria-pressed="${E.days.includes(k)}">${l}</button>`).join("")}</div>
    <p class="fldl">À quelle heure ? <span class="hint">(une ou plusieurs, 4 au maximum)</span></p><div class="pchips">${DIG_HOURS.map(h=>`<button type="button" class="pchip" data-digh="${h}" aria-pressed="${E.hours.includes(h)}">${h} h</button>`).join("")}</div>`:""}
    <p class="hint">Seulement les tâches qui vous sont confiées (pas la liste de l'Accueil), classées par échéance et par priorité. Rien n'est envoyé s'il n'y a rien à faire. Pas de nom de patient dans l'e-mail : ces tâches y apparaissent comme « Tâche liée à un patient ».</p>
    <div class="btnrow"><button type="button" class="btn" id="dig-save">Enregistrer</button><button type="button" class="btn ghost" id="dig-x">Annuler</button></div></div>`;
}
// ----- mes tâches dans mon calendrier (070) -----
async function loadCal(){ const [st,tc]=await Promise.all([sb.rpc("my_calendar_status"),sb.from("task_calendar").select("task_id").eq("user_id",S.me.id)]);
  S.calOk=!st.error; const r=(st.data||[])[0];
  S.cal={active:!!r,last:r?.last_access||null,meet:r?r.include_meetings!==false:true,visit:r?r.include_visits!==false:true,token:S.cal?.token||null,open:S.cal?.open||false};
  S.calSel=!tc.error; S.calTasks=new Set((tc.data||[]).map(x=>x.task_id)); S.calLoaded=true; }
// bouton sur chaque tâche : l'ajouter (ou la retirer) de mon calendrier
function calBtnHTML(t){
  if(!S.calLoaded||!S.calSel||t.done_at) return "";
  const on=S.calTasks.has(t.id);
  if(!t.due_date&&!on) return `<span class="hint calhint">📅 Ajoutez une échéance pour pouvoir la mettre dans votre calendrier.</span>`;
  return `<button type="button" class="linkbtn calbtn${on?" on":""}" data-tcal="${t.id}" aria-pressed="${on}">${on?"📅 Dans mon calendrier ✓ · retirer":"📅 Ajouter à mon calendrier"}</button>`;
}
async function toggleTaskCal(id,on){
  const {error}=on?await sb.from("task_calendar").insert({task_id:id,user_id:S.me.id}):await sb.from("task_calendar").delete().eq("task_id",id).eq("user_id",S.me.id);
  if(error&&!/duplicate/i.test(error.message||"")){ toast(frError(error)); return false; }
  on?S.calTasks.add(id):S.calTasks.delete(id);
  toast(on?(S.cal?.active?"Ajoutée à votre calendrier (mise à jour dans l'heure)":"Ajoutée. Activez « Mes tâches dans mon calendrier » en haut de la liste pour la voir dans votre calendrier."):"Retirée de votre calendrier");
  return true;
}
const calUrl = t => `${CFG.url}/functions/v1/calendar?t=${t}`;
function calHTML(){
  if(!S.calLoaded||S.calOk===false) return "";
  const C=S.cal;
  if(!C.open) return `<div class="tdigest${C.active?" on":""}"><span aria-hidden="true">📅</span><span>Mes tâches dans mon calendrier : <b>${C.active?"activé":"non activé"}</b>${C.active&&C.last?` <small class="hint">· synchronisé ${fmt(C.last)}</small>`:""}</span><button type="button" class="linkbtn" id="cal-open">${C.active?"Voir le lien":"Activer"}</button></div>`;
  const u=C.token?calUrl(C.token):"", w=u.replace(/^https:/,"webcal:");
  const n=S.calTasks?S.calTasks.size:0;
  return `<div class="tdigest tdedit calpanel"><h3>📅 Mes tâches dans mon calendrier</h3>
    <p>Seulement les tâches que vous choisissez : ouvrez une tâche (avec une échéance) et touchez « 📅 Ajouter à mon calendrier ». Elles apparaissent dans le calendrier de votre téléphone ou ordinateur, avec une alerte, et se mettent à jour toutes seules (environ toutes les heures) ; on les coche toujours dans l'app. <b>${n} tâche${n>1?"s":""} choisie${n>1?"s":""}.</b></p>
    ${C.token?`<label class="chk2"><input type="checkbox" id="cal-meet" ${C.meet?"checked":""}> Ajouter aussi les réunions d'équipe</label>${isGPme()?`<label class="chk2"><input type="checkbox" id="cal-visit" ${C.visit?"checked":""}> Ajouter aussi mes visites à domicile prévues</label>`:""}`:""}
    ${C.token?`<div class="calbtns"><a class="btn" href="${esc(w)}">📱 iPhone / Mac (Calendrier)</a><a class="btn ghost" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(w)}" target="_blank" rel="noopener">Google Agenda</a><button type="button" class="btn ghost" id="cal-copy">Copier le lien</button></div>
      <p class="hint">Outlook : Calendrier → Ajouter un calendrier → « À partir d'Internet » / « S'abonner à partir du web », puis collez le lien. Android : ajoutez-le dans Google Agenda depuis un ordinateur, il apparaîtra sur le téléphone.</p>
      <p class="hint">🔒 Ce lien est personnel : ne le partagez pas. Les tâches liées à un patient y apparaissent sans nom (« Tâche CMPL – patient »).</p>
      <div class="btnrow"><button type="button" class="btn ghost" id="cal-x">Fermer</button><button type="button" class="linkbtn" id="cal-reset">Créer un nouveau lien (l'ancien ne marchera plus)</button><button type="button" class="linkbtn tdel" id="cal-stop">Arrêter</button></div>`
     :`<p class="hint">🔒 Un lien personnel et secret est créé pour vous. Les tâches liées à un patient y apparaissent sans nom.</p><div class="btnrow"><button type="button" class="btn" id="cal-make">Créer mon lien de calendrier</button><button type="button" class="btn ghost" id="cal-x">Annuler</button></div>`}</div>`;
}
function bindCal(){
  if(!S.calLoaded&&!S.calLoading){ S.calLoading=true; loadCal().catch(()=>{ S.calOk=false; S.calLoaded=true; }).finally(()=>{ S.calLoading=false; if(S.cscreen==="tasks"&&!isTyping()) render(); }); return; }
  const C=S.cal; if(!C) return;
  const getTok=async reset=>{ const {data,error}=await sb.rpc("my_calendar_token",{p_reset:!!reset,p_delete:false}); if(error){ toast(frError(error)); return false; } C.token=data; C.active=true; return true; };
  const o=$("#cal-open"); if(o) o.onclick=async()=>{ C.open=true; if(C.active&&!C.token) await getTok(false); render(); };
  const x=$("#cal-x"); if(x) x.onclick=()=>{ C.open=false; render(); };
  const mk=$("#cal-make"); if(mk) mk.onclick=async()=>{ mk.disabled=true; if(await getTok(false)){ toast("Lien créé : ajoutez-le à votre calendrier"); render(); } else mk.disabled=false; };
  const cp=$("#cal-copy"); if(cp) cp.onclick=()=>copyText(calUrl(C.token));
  const opt=async()=>{ C.meet=$("#cal-meet")?.checked??C.meet; C.visit=$("#cal-visit")?.checked??C.visit; await run(()=>sb.rpc("set_calendar_options",{p_meetings:C.meet,p_visits:C.visit}),"Réglage enregistré"); };
  ["#cal-meet","#cal-visit"].forEach(k=>{ const el=$(k); if(el) el.onchange=opt; });
  const rs=$("#cal-reset"); if(rs) rs.onclick=async()=>{ if(!confirmInline(rs,"Nouveau lien ? L'ancien abonnement cessera de marcher.")) return; if(await getTok(true)){ toast("Nouveau lien créé : ajoutez-le à nouveau à votre calendrier"); render(); } };
  const st=$("#cal-stop"); if(st) st.onclick=async()=>{ if(!confirmInline(st,"Arrêter ?")) return; if(await run(()=>sb.rpc("my_calendar_token",{p_reset:false,p_delete:true}),"Calendrier arrêté : le lien ne marche plus")){ S.cal={active:false,last:null,token:null,open:false}; render(); } };
}
function bindDigest(){
  if(!S.tdigLoaded&&!S.tdigLoading){ S.tdigLoading=true; loadDigest().catch(()=>{ S.tdigOk=false; }).finally(()=>{ S.tdigLoading=false; if(S.cscreen==="tasks"&&!(document.activeElement&&/TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName))) render(); }); }
  const ed=$("#dig-edit"); if(ed) ed.onclick=()=>{ const d=S.tdig; S.tdigEdit={enabled:true,days:d?[...d.days]:[1,2,3,4,5],hours:d?[...d.hours]:[8]}; render(); };
  const E=S.tdigEdit; if(!E||!$("#dig-on")) return;
  $("#dig-on").onchange=e=>{ E.enabled=e.target.checked; render(); };
  $$("[data-digd]").forEach(b=>b.onclick=()=>{ const k=+b.dataset.digd; E.days=E.days.includes(k)?E.days.filter(x=>x!==k):[...E.days,k]; render(); });
  $$("[data-digh]").forEach(b=>b.onclick=()=>{ const h=+b.dataset.digh; if(!E.hours.includes(h)&&E.hours.length>=4) return toast("4 envois par jour au maximum.");
    E.hours=E.hours.includes(h)?E.hours.filter(x=>x!==h):[...E.hours,h]; render(); });
  $("#dig-x").onclick=()=>{ S.tdigEdit=null; render(); };
  $("#dig-save").onclick=async e=>{ if(E.enabled&&(!E.days.length||!E.hours.length)) return toast("Choisissez au moins un jour et une heure.");
    e.target.disabled=true;
    if(await run(()=>sb.rpc("set_task_digest",{p_enabled:E.enabled,p_days:E.days,p_hours:E.hours}),E.enabled?"Récapitulatif activé":"Récapitulatif désactivé")){
      S.tdig={...(S.tdig||{}),enabled:E.enabled,days:E.days.length?E.days:[1,2,3,4,5],hours:E.hours.length?E.hours:[8]}; S.tdigEdit=null; render(); } else e.target.disabled=false; };
}

function tasksHTML(){
  const D=S.tdraft||(S.tdraft={title:"",notes:"",due:"",to:"me",patient:null,q:"",remind:null}), V=S.tview||"todo";
  const all=S.tasks||[], todo=myTasks().sort(byDue), given=all.filter(t=>!t.done_at&&t.created_by===S.me.id&&!forMe(t)).sort(byDue),
        done=all.filter(t=>t.done_at).sort((a,b)=>new Date(b.done_at)-new Date(a.done_at));
  const K=S.tkind||"all", listAll=V==="todo"?todo:V==="given"?given:done;
  const nP=listAll.filter(isPatTask).length, nO=listAll.length-nP;
  const nE=listAll.filter(isExam).length;
  const list=K==="pat"?listAll.filter(isPatTask):K==="org"?listAll.filter(t=>!isPatTask(t)):K==="exam"?listAll.filter(isExam):listAll;
  const others=S.team.filter(t=>t.id!==S.me.id&&t.status==="active");
  const pt=D.patient, FO=S.tformOpen||!!(D.title.trim()||D.patient||D.notes.trim()||(D.files||[]).length);
  return `<div class="chead"><div><h1>Tâches</h1><p>Vos tâches et celles que vous confiez. Une tâche pour un collègue n'est visible que par vous et la ou les personnes qui doivent la faire, qui reçoivent une notification. Une tâche pour « Secrétariat » va dans la liste commune de l'Accueil, visible par toute l'équipe.</p></div></div>
  <div class="taskstack">
  ${FO?`<section class="card taskform"><div class="tfhead">${canExam()?`<div class="seg tkmode" role="group" aria-label="Type"><button type="button" data-tkmode="task" aria-pressed="${D.mode!=="exam"}">📝 Tâche</button><button type="button" data-tkmode="exam" aria-pressed="${D.mode==="exam"}">🧪 Examen demandé</button></div>`:`<h3>Nouvelle tâche</h3>`}<button type="button" class="linkbtn" id="tk-close">Fermer</button></div>
  ${D.mode==="exam"?`
   <p class="hint">Notez l'examen demandé au patient : il reste dans vos tâches jusqu'à ce que vous ayez reçu les résultats et contacté le patient. Rappel le jour où les résultats sont attendus.</p>
   <div class="fld">Patient
   ${pt?`<div class="recipient">${`<div class="ic">${IC.user}</div>`}<div><b>${esc(`${pt.first_name||""} ${pt.last_name||""}`)}</b><small>Né(e) le ${fmtDate(pt.birth_date)}${pt.child?" · enfant":""}</small></div><button type="button" class="linkbtn" id="tk-unpick">Retirer</button></div>`
   :`<input id="tk-q" type="text" autocomplete="off" placeholder="Nom ou prénom (au moins 2 lettres)" value="${esc(D.q)}"><div id="tk-res"></div>`}</div>

   <div class="fld">Examens demandés<div class="pchips exampick">${EXAMS.map(x=>`<button type="button" class="pchip" data-exam="${esc(x)}" aria-pressed="${(D.exams||[]).includes(x)}">${esc(x)}</button>`).join("")}</div></div>
   <label class="fld">Précision (facultatif)<textarea id="tk-notes" rows="2" maxlength="2000" placeholder="Ex. bilan thyroïdien, écho abdominale, labo …">${esc(D.notes)}</textarea></label>
   <div class="row2"><label class="fld">Demandé le<input id="ex-req" type="date" value="${esc(D.req||todayISO())}" max="${todayISO()}"></label>
    <label class="fld">Résultats attendus vers<input id="tk-due" type="date" value="${esc(D.due)}"></label></div>
   <div class="pchips exdue">${[["3 jours",3],["1 semaine",7],["2 semaines",14],["1 mois",30]].map(([l,n])=>`<button type="button" class="pchip" data-exdue="${n}">${l}</button>`).join("")}</div>
   <div class="row2"><label class="fld">Pour<select id="tk-to"><option value="me" ${D.to==="me"?"selected":""}>Moi</option><option value="secretariat" ${D.to==="secretariat"?"selected":""}>Secrétariat (liste de l'Accueil)</option>${others.map(t=>`<option value="${t.id}" ${D.to===t.id?"selected":""}>${esc(`${t.first_name||""} ${t.last_name||""}`.trim())} · ${ROLE_LABEL[t.role]}</option>`).join("")}</select></label></div>
   ${TFILES_OK()?`<div class="fld">Demande d'examen ou bon (facultatif : photo, PDF ou scan)${tkPendHTML(D,"tasks")}</div>`:""}
   <div class="fld">Priorité${prioPicker(D.prio||"normale","data-tkprio")}</div>
   <div class="btnrow"><button class="btn" id="tk-add" ${(D.exams||[]).length&&pt?"":"disabled"}>Enregistrer l'examen</button></div>`:`
   <label class="fld">Tâche<input id="tk-title" maxlength="200" autocomplete="off" placeholder="Ex. Changer les filtres de la ventilation" value="${esc(D.title)}"></label>
   <label class="fld">Note (facultatif)<textarea id="tk-notes" rows="3" maxlength="2000" placeholder="Ex. Vérifier sa prise de sang et l'appeler si anomalie">${esc(D.notes)}</textarea></label>
   <div class="row2"><label class="fld">Pour<select id="tk-to"><option value="me" ${D.to==="me"?"selected":""}>Moi</option><option value="secretariat" ${D.to==="secretariat"?"selected":""}>Secrétariat (liste de l'Accueil)</option>${others.map(t=>`<option value="${t.id}" ${D.to===t.id?"selected":""}>${esc(`${t.first_name||""} ${t.last_name||""}`.trim())} · ${ROLE_LABEL[t.role]}</option>`).join("")}</select></label>
   <label class="fld">Échéance (facultatif)<input id="tk-due" type="date" value="${esc(D.due)}"></label></div>
   <div class="tkextra"><span class="hint">Aussi concernés :</span>${(D.extra||[]).map(id=>`<span class="ipill">${esc(teamName(id))}</span>`).join("")||`<span class="hint">personne d'autre</span>`}
    <button type="button" class="linkbtn" id="tk-extra">${(D.extra||[]).length?"Modifier":"+ Ajouter des personnes"}</button></div>
   ${D.due?`<div class="tkrem"><label class="chk2"><input type="checkbox" id="tk-remon" ${D.remind!=null?"checked":""}> Recevoir un rappel par e-mail</label>
    ${D.remind!=null?`<select id="tk-rem" aria-label="Quand envoyer le rappel">${remindOpts(D.remind)}</select><small class="hint">Envoyé à 8 h à ${D.to==="me"?"vous":D.to==="secretariat"?"tout le secrétariat":"la personne choisie"}. L'e-mail ne contient ni le titre de la tâche ni le nom du patient.</small>`:""}</div>`:""}
   <div class="fld">Patient lié (facultatif : sans patient, la tâche est rangée dans « Organisation »)
   ${pt?`<div class="recipient">${`<div class="ic">${IC.user}</div>`}<div><b>${esc(`${pt.first_name||""} ${pt.last_name||""}`)}</b><small>Né(e) le ${fmtDate(pt.birth_date)}${pt.child?" · enfant":""}</small></div><button type="button" class="linkbtn" id="tk-unpick">Retirer</button></div>`
   :`<input id="tk-q" type="text" autocomplete="off" placeholder="Nom ou prénom (au moins 2 lettres)" value="${esc(D.q)}"><div id="tk-res"></div>`}</div>
   ${TFILES_OK()?`<div class="fld">Documents (facultatif : photo, PDF ou scan)${tkPendHTML(D,"tasks")}</div>`:""}
   <div class="fld">Priorité${prioPicker(D.prio||"normale","data-tkprio")}</div>
   ${S.calSel?`<label class="chk2"><input type="checkbox" id="tk-cal" ${D.cal?"checked":""}> 📅 Ajouter à mon calendrier <span class="hint">(si une échéance est choisie)</span></label>`:""}
   <div class="btnrow"><button class="btn" id="tk-add" ${D.title.trim()?"":"disabled"}>Ajouter la tâche</button></div>`}
  </section>`:`<div class="tknew"><button type="button" class="btn" data-tknew="task">＋ Nouvelle tâche</button>${canExam()?`<button type="button" class="btn ghost" data-tknew="exam">🧪 Examen demandé</button>`:""}</div>`}
  <section>
   ${digestHTML()}${calHTML()}
   <div class="seg" role="group" aria-label="Afficher" style="margin-bottom:10px"><button data-tv="todo" aria-pressed="${V==="todo"}">À faire (${todo.length})</button><button data-tv="given" aria-pressed="${V==="given"}">Confiées (${given.length})</button><button data-tv="done" aria-pressed="${V==="done"}">Terminées</button><button data-tv="fu" aria-pressed="${V==="fu"}">🔔 Rappels</button></div>
   ${V==="fu"?fuPanelHTML():`   <div class="ichips tkinds" role="group" aria-label="Type de tâche"><button class="ichip all" data-tk="all" aria-pressed="${K==="all"}">Toutes <i>${listAll.length}</i></button><button class="ichip t-question" data-tk="pat" aria-pressed="${K==="pat"}">👤 Patients <i>${nP}</i></button><button class="ichip t-rapport" data-tk="org" aria-pressed="${K==="org"}">🏥 Organisation <i>${nO}</i></button>${nE||canExam()?`<button class="ichip t-prescription" data-tk="exam" aria-pressed="${K==="exam"}">🧪 Examens <i>${nE}</i></button>`:""}</div>
   ${list.length?taskTableHTML(list,V):`<div class="list tasks"><div class="empty">${V==="todo"?`<span class="yay" aria-hidden="true">✨</span>Rien à faire pour l'instant.`:V==="given"?"Aucune tâche confiée en cours.":"Aucune tâche terminée. Celles qui concernent un patient sont effacées 90 jours après."}</div></div>`}`}
  </section></div>`;
}
function bindTasks(){
  const D=S.tdraft, add=$("#tk-add"), EX=D.mode==="exam";
  bindDigest(); bindCal();
  if(S.tview==="fu") bindFuPanel();
  $$("[data-tknew]").forEach(b=>b.onclick=()=>{ S.tformOpen=true; D.mode=b.dataset.tknew; if(D.mode==="exam"&&!D.due) D.due=addDays(todayISO(),7); render(); (D.mode==="exam"?$("#tk-q"):$("#tk-title"))?.focus(); });
  $$("[data-tsort]").forEach(b=>b.onclick=()=>{ S.tsort=b.dataset.tsort; render(); });
  $$("[data-tcal]").forEach(b=>b.onclick=async()=>{ b.disabled=true; if(await toggleTaskCal(+b.dataset.tcal,b.getAttribute("aria-pressed")!=="true")) render(); else b.disabled=false; });
  $$("[data-topen]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.topen; S.topen=S.topen||new Set(); S.topen.has(id)?S.topen.delete(id):S.topen.add(id); render(); });
  $$("[data-tprio]").forEach(sl=>sl.onchange=async()=>{ const t=S.tasks.find(x=>x.id===+sl.dataset.tprio), v=sl.value;
    const {error}=await sb.rpc("set_task_priority",{p_id:t.id,p_priority:v});
    if(error){ toast(/set_task_priority|function/i.test(JSON.stringify(error))?"La priorité sera disponible après la mise à jour du serveur (migration 067).":frError(error)); render(); return; }
    t.priority=v; toast("Priorité : "+PRIO[v][0].toLowerCase()); render(); });
  if(add){
  $("#tk-close").onclick=()=>{ S.tformOpen=false; S.tdraft=null; render(); };
  const tcal=$("#tk-cal"); if(tcal) tcal.onchange=()=>{ D.cal=tcal.checked; };
  $$("[data-tkprio]").forEach(b=>b.onclick=()=>{ D.prio=b.dataset.tkprio; $$("[data-tkprio]").forEach(x=>x.setAttribute("aria-pressed",x===b)); });
  const setPrio=async id=>{ if(D.prio&&D.prio!=="normale"){ const {error}=await sb.rpc("set_task_priority",{p_id:id,p_priority:D.prio}); if(error) console.error(error); } };
  const upd=()=>{ add.disabled=EX?!((D.exams||[]).length&&D.patient):!D.title.trim(); };
  $$("[data-tkmode]").forEach(b=>b.onclick=()=>{ D.mode=b.dataset.tkmode; if(D.mode==="exam"&&!D.due) D.due=addDays(todayISO(),7); render(); });
  const ti=$("#tk-title"); if(ti) ti.oninput=e=>{ D.title=e.target.value; upd(); };
  $("#tk-notes").oninput=e=>{ D.notes=e.target.value; };
  $("#tk-to").onchange=e=>{ D.to=e.target.value; if(D.due&&D.remind!=null) render(); };
  $$("[data-exam]").forEach(b=>b.onclick=()=>{ const x=b.dataset.exam; D.exams=D.exams||[]; D.exams=D.exams.includes(x)?D.exams.filter(y=>y!==x):[...D.exams,x]; b.setAttribute("aria-pressed",D.exams.includes(x)); upd(); });
  const er=$("#ex-req"); if(er) er.onchange=()=>{ D.req=er.value; };
  $$("[data-exdue]").forEach(b=>b.onclick=()=>{ D.due=addDays(D.req||todayISO(),+b.dataset.exdue); $("#tk-due").value=D.due; });
  const tex=$("#tk-extra"); if(tex) tex.onclick=()=>pickColleagues("Aussi concernés par cette tâche",[],async ids=>{ D.extra=ids; render(); return true; },false,D.extra||[]);
  $("#tk-due").onchange=e=>{ const had=!!D.due; D.due=e.target.value; if(!D.due) D.remind=null; if(had!==!!D.due) render(); };
  const ron=$("#tk-remon"); if(ron) ron.onchange=()=>{ D.remind=ron.checked?1:null; render(); };
  const rs=$("#tk-rem"); if(rs) rs.onchange=()=>{ D.remind=+rs.value; };
  const un=$("#tk-unpick"); if(un) un.onclick=()=>{ D.patient=null; render(); $("#tk-q")?.focus(); };
  const q=$("#tk-q");
  if(q){ let tm; const go=async()=>{ D.q=q.value; const words=norm(q.value).replace(/[*%,().]/g," ").split(/\s+/).filter(w=>w.length>=2), out=$("#tk-res");
      if(!words.length){ out.innerHTML=""; return; }
      let rows=await searchPatients(words); if(rows===null){ out.innerHTML=`<p class="hint">La recherche n'a pas fonctionné.</p>`; return; }
      rows=[...rows,...recordsMatching(words)].slice(0,14);
      out.innerHTML=(rows.length?`<div class="list">${rows.map(patientPickRow).join("")}</div>`:`<p class="hint">Aucun patient ne correspond.</p>`)
        +`<p class="hint">Patient sans compte ? <button type="button" class="linkbtn" id="tk-newrec">Créer une fiche patient</button></p>`;
      out.querySelectorAll("[data-pick]").forEach(b=>b.onclick=()=>{ D.patient=rows.find(p=>p.id===b.dataset.pick); render(); });
      $("#tk-newrec").onclick=()=>{ S.recBack="tasks"; S.recDraft={first:"",last:"",birth:"",phone:"",email:""}; S.cscreen="patients"; render(); scrollTo(0,0); }; };
    q.oninput=()=>{ clearTimeout(tm); tm=setTimeout(go,300); }; if(D.q) go(); }
  if(EX) add.onclick=async()=>{ add.disabled=true; const pt=D.patient; if(!pt){ upd(); return toast("Choisissez le patient."); }
    const title="Examens : "+D.exams.join(", ");
    const r=await run(()=>sb.rpc("create_task",{p_title:title.slice(0,200),p_notes:D.notes.trim()||null,p_due:D.due||null,
      p_assignee:D.to==="me"?S.me.id:D.to==="secretariat"?null:D.to,p_group:D.to==="secretariat"?"secretariat":null,
      p_patient:!pt.child&&!pt.record?pt.id:null,p_child:pt.child?pt.id:null,p_record:pt.record?pt.id:null}));
    if(!r){ upd(); return; }
    const e=await sb.rpc("set_task_exam",{p_id:r.data,p_types:D.exams,p_requested:D.req||todayISO()});
    if(e.error){ toast(/set_task_exam|function/i.test(JSON.stringify(e.error))?"Tâche ajoutée. Le suivi des examens sera complet après la mise à jour du serveur (migration 065).":frError(e.error)); }
    await setPrio(r.data);
    if(D.due) await sb.rpc("set_task_reminder",{p_id:r.data,p_days:0});
    if((D.files||[]).length) await uploadTaskFiles(r.data,D.files);
    if(!pt.record){ if(pt.child) S.children[pt.id]=pt; else S.profiles[pt.id]=pt; }
    toast("Examen enregistré : il reste dans vos tâches jusqu'aux résultats"); S.tformOpen=false; S.tdraft={title:"",notes:"",due:addDays(todayISO(),7),to:"me",patient:null,q:"",remind:null,mode:"exam"}; S.tview=D.to==="me"?"todo":"given"; S.tkind="exam"; await refresh(); };
  else add.onclick=async()=>{ add.disabled=true; const pt=D.patient;
    const r=await run(()=>sb.rpc("create_task",{p_title:D.title.trim(),p_notes:D.notes.trim()||null,p_due:D.due||null,
      p_assignee:D.to==="me"?S.me.id:D.to==="secretariat"?null:D.to,p_group:D.to==="secretariat"?"secretariat":null,
      p_patient:pt&&!pt.child&&!pt.record?pt.id:null,p_child:pt&&pt.child?pt.id:null,p_record:pt&&pt.record?pt.id:null}),D.due&&D.remind!=null?null:"Tâche ajoutée");
    if(!r){ upd(); return; }
    await setPrio(r.data);
    if(D.cal&&D.due&&S.calSel) await toggleTaskCal(r.data,true);
    if((D.extra||[]).length){ const {error}=await sb.rpc("set_task_people",{p_id:r.data,p_users:D.extra}); if(error) toast("Tâche ajoutée, mais les autres personnes n'ont pas pu être ajoutées : "+frError(error)); }
    if(D.due&&D.remind!=null){ const {error}=await sb.rpc("set_task_reminder",{p_id:r.data,p_days:D.remind});
      toast(error?"Tâche ajoutée, mais le rappel n'a pas pu être enregistré : "+frError(error):"Tâche ajoutée · rappel "+REMIND[D.remind].toLowerCase()); }
    if((D.files||[]).length){ toast("Envoi des documents…"); if(await uploadTaskFiles(r.data,D.files)) toast("Tâche ajoutée avec ses documents"); }
    if(pt&&!pt.record){ if(pt.child) S.children[pt.id]=pt; else S.profiles[pt.id]=pt; }
    S.tdraft=null; S.tformOpen=false; S.tview=D.to==="me"?"todo":"given"; await refresh(); };
  }
  $$("[data-tv]").forEach(b=>b.onclick=()=>{ S.tview=b.dataset.tv; render(); });
  $$("[data-tppl]").forEach(b=>b.onclick=()=>{ const t=S.tasks.find(x=>x.id===+b.dataset.tppl);
    pickColleagues("Personnes concernées par cette tâche",t.assigned_to?[t.assigned_to]:[],async ids=>{ if(await run(()=>sb.rpc("set_task_people",{p_id:t.id,p_users:ids}),ids.length?"Personnes mises à jour":"Plus personne en plus")){ t.task_people=ids.map(user_id=>({user_id})); render(); return true; } return false; },false,taskPeople(t)); });
  $$("[data-tk]").forEach(b=>b.onclick=()=>{ S.tkind=b.dataset.tk; render(); });
  $$("[data-exres]").forEach(b=>b.onclick=async()=>{ const t=S.tasks.find(x=>x.id===+b.dataset.exres), on=b.dataset.on==="1"; b.disabled=true;
    if(await run(()=>sb.rpc("set_exam_results",{p_id:t.id,p_received:on}),on?"Résultats reçus : pensez à contacter le patient":"Remis en attente")){ t.exam_results_at=on?new Date().toISOString():null; render(); } else b.disabled=false; });
  $$("[data-trem]").forEach(sl=>sl.onchange=async()=>{ const t=S.tasks.find(x=>x.id===+sl.dataset.trem), v=sl.value===""?null:+sl.value;
    if(await run(()=>sb.rpc("set_task_reminder",{p_id:t.id,p_days:v}),v==null?"Rappel retiré":"Rappel : "+REMIND[v].toLowerCase())){ t.remind_days=v; t.reminded_at=null; render(); } else render(); });
  $$("[data-tdone]").forEach(b=>b.onclick=async()=>{ const t=S.tasks.find(x=>x.id===+b.dataset.tdone), d=!t.done_at;
    if(await run(()=>sb.rpc("set_task_done",{p_id:t.id,p_done:d}),d?"Tâche faite":"Tâche remise à faire")){ t.done_at=d?new Date().toISOString():null; t.done_by=d?S.me.id:null; render(); } });
  $$("[data-tdel]").forEach(b=>b.onclick=async()=>{ if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent="Confirmer ?"; b.style.color="var(--danger)"; return; }
    if(await run(()=>sb.rpc("delete_task",{p_id:+b.dataset.tdel}),"Tâche supprimée")){ S.tasks=S.tasks.filter(x=>x.id!==+b.dataset.tdel); render(); } });
}

/* ----- Accueil : la liste commune du secrétariat (tâches « secrétariat », avec une heure facultative) ----- */
const nowHM = () => { const d=new Date(); return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; };
const hm5 = t => t?String(t).slice(0,5):"";
const deskTasks = () => (S.tasks||[]).filter(t=>t.assigned_group==="secretariat");
const deskLate = t => !t.done_at&&t.due_date&&(t.due_date<todayISO()||(t.due_date===todayISO()&&t.due_time&&hm5(t.due_time)<=nowHM()));
const deskTodayCount = () => deskTasks().filter(t=>!t.done_at&&t.due_date&&t.due_date<=todayISO()).length;
function deskGroup(t){ const td=todayISO(); if(!t.due_date) return 4; if(deskLate(t)) return 0; if(t.due_date===td) return 1;
  const tm=new Date(); tm.setDate(tm.getDate()+1); const tmr=`${tm.getFullYear()}-${String(tm.getMonth()+1).padStart(2,"0")}-${String(tm.getDate()).padStart(2,"0")}`;
  return t.due_date===tmr?2:3; }
const DESK_GROUPS=["À faire maintenant","Aujourd'hui","Demain","Plus tard","Sans date"];
const deskSort = (a,b) => (a.due_date||"9999")<(b.due_date||"9999")?-1:(a.due_date||"9999")>(b.due_date||"9999")?1:(hm5(a.due_time)||"99")<(hm5(b.due_time)||"99")?-1:(hm5(a.due_time)||"99")>(hm5(b.due_time)||"99")?1:new Date(a.created_at)-new Date(b.created_at);
function deskRowHTML(t){
  const d=t.due_date&&t.due_date!==todayISO()?new Date(t.due_date+"T12:00").toLocaleDateString(LOC,{weekday:"short",day:"numeric",month:"short"}):"";
  return `<div class="deskrow ${t.done_at?"done":""} ${deskLate(t)?"late":""}">
    <button class="tcheck" data-ddone="${t.id}" aria-pressed="${!!t.done_at}" aria-label="${t.done_at?"Remettre à faire":"Fait"}">${t.done_at?"✓":""}</button>
    <div class="dtime">${t.due_time?`<b>${hm5(t.due_time).replace(":","h")}</b>`:`<span>—</span>`}${d?`<small>${esc(d)}</small>`:""}</div>
    <div class="dbody"><b>${esc(t.title)}</b>${t.notes?`<p class="tnotes">${esc(t.notes)}</p>`:""}${taskLinkHTML(t)}${tkFilesHTML(t)}
     <small>Ajouté par ${esc(teamName(t.created_by))} · ${fmt(t.created_at)}${t.done_at?` · fait ${fmt(t.done_at)} par ${esc(teamName(t.done_by))}`:""}</small></div>
    <div class="dacts">${t.done_at?"":`<label class="dtimeedit" title="Changer l'heure"><span aria-hidden="true">🕑</span><input type="time" data-dtime="${t.id}" value="${hm5(t.due_time)}" aria-label="Heure"></label>`}
     ${t.created_by===S.me.id||isDesk()?`<button class="linkbtn tdel" data-ddel="${t.id}">Supprimer</button>`:""}</div></div>`;
}
function deskHTML(){
  const D=S.ddraft||(S.ddraft={title:"",notes:"",date:todayISO(),time:""});
  const open=deskTasks().filter(t=>!t.done_at).sort(deskSort), doneToday=deskTasks().filter(t=>t.done_at&&t.done_at.slice(0,10)>=todayISO()).sort((a,b)=>new Date(b.done_at)-new Date(a.done_at));
  let list="", g=-1;
  for(const t of open){ const k=deskGroup(t); if(k!==g){ g=k; list+=`<h4 class="tgroup g${k===0?0:k===1?1:k===2?2:3}">${DESK_GROUPS[k]} <span>${open.filter(x=>deskGroup(x)===k).length}</span></h4>`; } list+=deskRowHTML(t); }
  return `<div class="chead"><div><h1>Accueil</h1><p>La liste commune de l'accueil : appels à passer, choses à ne pas oublier. Toute l'équipe la voit et peut cocher ce qui est fait. À l'heure indiquée, le secrétariat reçoit une notification.</p></div></div>
  <section class="card deskform">
   <div class="deskadd"><label class="fld grow">À faire<input id="dk-title" maxlength="200" autocomplete="off" placeholder="Ex. Rappeler Mme Dupont (0470 12 34 56) pour son rendez-vous" value="${esc(D.title)}"></label>
    <label class="fld">Jour<input id="dk-date" type="date" value="${esc(D.date)}"></label>
    <label class="fld">Vers (heure)<input id="dk-time" type="time" value="${esc(D.time)}"></label>
    <button class="btn" id="dk-add" ${D.title.trim()?"":"disabled"}>Ajouter</button></div>
   <details class="dkmore" ${D.notes||(D.files||[]).length?"open":""}><summary>Ajouter une précision ou un document</summary><textarea id="dk-notes" rows="2" maxlength="2000" placeholder="Facultatif. Pas de détail médical.">${esc(D.notes)}</textarea>${tkPendHTML(D,"desk")}</details>
  </section>
  <div class="desklist">${list||`<div class="empty"><span class="yay" aria-hidden="true">✨</span>Rien à faire à l'accueil pour l'instant.</div>`}</div>
  ${doneToday.length?`<details class="deskdone"><summary>Fait aujourd'hui (${doneToday.length})</summary><div class="desklist">${doneToday.map(deskRowHTML).join("")}</div></details>`:""}`;
}
// documents joints (migration 056), puis personnes en plus (046) : si une mise à jour manque, on charge sans
const TASK_SELS=["*, task_people(user_id), task_files(id,name,mime,size,created_by,created_at)","*, task_people(user_id)","*"];
let TASK_SEL=TASK_SELS[0];
const TFILES_OK = () => TASK_SEL===TASK_SELS[0];
async function loadTasks(){ let r=await sb.from("tasks").select(TASK_SEL).order("created_at",{ascending:false}).limit(500);
  while(r.error&&TASK_SEL!=="*"){ TASK_SEL=TASK_SELS[TASK_SELS.indexOf(TASK_SEL)+1]; r=await sb.from("tasks").select(TASK_SEL).order("created_at",{ascending:false}).limit(500); }
  if(!r.error) S.tasks=r.data||[]; return r; }
/* ----- documents joints aux tâches et à la liste de l'accueil ----- */
function tkFilesHTML(t){
  if(!TFILES_OK()) return "";
  const F=(t.task_files||[]).slice().sort((a,b)=>a.created_at.localeCompare(b.created_at));
  const canDel=f=>f.created_by===S.me.id||t.created_by===S.me.id||isAdmin();
  if(!F.length&&t.done_at) return "";
  return `<div class="tkfiles">${F.map(f=>`<span class="tkfile"><button type="button" data-tkf="${f.id}" title="Ouvrir">${f.mime==="application/pdf"?"📄":"📷"} <span>${esc(f.name)}</span></button>${canDel(f)?`<button type="button" class="tkx" data-tkfdel="${t.id}:${f.id}" aria-label="Retirer ${esc(f.name)}">✕</button>`:""}</span>`).join("")}
    ${t.done_at||F.length>=10?"":`<button type="button" class="linkbtn tkadd" data-tkadd="${t.id}">${IC.clip} Joindre</button><button type="button" class="linkbtn tkadd" data-tkscan="${t.id}">${IC.scan} Scanner</button>`}</div>`; }
// documents choisis dans le formulaire, avant que la tâche existe
function tkPendHTML(D,id){
  if(!TFILES_OK()) return "";
  return `<div class="tkpend">${(D.files||[]).map((f,i)=>`<span class="tkfile">${f.kind==="image"?"📷":"📄"} <span>${esc(f.name)}</span><button type="button" class="tkx" data-tkpx="${id}:${i}" aria-label="Retirer">✕</button></span>`).join("")}
    ${(D.files||[]).length<10?`<button type="button" class="linkbtn tkadd" data-tkpadd="${id}">${IC.clip} Joindre un document</button><button type="button" class="linkbtn tkadd" data-tkpscan="${id}">${IC.scan} Scanner</button>`:""}<small class="hint">Visibles seulement par les personnes de la tâche. Effacés 90 jours après que la tâche est faite.</small></div>`; }
async function uploadTaskFiles(taskId, files){
  let bad=0;
  for(const f of files||[]){
    const {error}=await sb.rpc("add_task_file",{p_task:taskId,p_mime:f.mime,p_name:f.name,p_data:await blobToB64(f.blob)});
    if(error){ bad++; console.error(error); }
    if(f.url) URL.revokeObjectURL(f.url); }
  if(bad) toast(bad>1?`${bad} documents n'ont pas pu être joints.`:"Un document n'a pas pu être joint.");
  return !bad; }
function pickTaskFile(done){
  const inp=document.createElement("input"); inp.type="file"; inp.accept="image/*,application/pdf"; inp.multiple=true;
  inp.onchange=async()=>{ for(const f of [...inp.files]){ try{ done(await prepFile(f,"task")); }catch(e){ toast(e.message); } } };
  inp.click(); }
(function(){
  const draftOf = id => id==="desk"?S.ddraft:S.tdraft;
  const after = async (taskId, pf) => { toast("Envoi…"); if(await uploadTaskFiles(taskId,[pf])){ toast("Document joint"); await loadTasks(); render(); } };
  document.addEventListener("click",async e=>{
    const b=e.target.closest("[data-tkf],[data-tkfdel],[data-tkadd],[data-tkscan],[data-tkpx],[data-tkpadd],[data-tkpscan]"); if(!b) return;
    if(b.dataset.tkf){ b.disabled=true;
      try{ const {data,error}=await sb.rpc("get_task_file",{p_id:+b.dataset.tkf}); if(error||!data||!data[0]) throw error||new Error("absent");
        const d=data[0], bin=atob(d.data), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
        const blob=new Blob([u8],{type:d.mime});
        if(d.mime.startsWith("image/")) openViewer(URL.createObjectURL(blob));
        else if(IS_NATIVE&&SEC()) await nativePreview(blob,d.name);
        else { const u=URL.createObjectURL(blob); window.open(u,"_blank","noopener"); setTimeout(()=>URL.revokeObjectURL(u),60000); }
      }catch(err){ toast("Ce document n'a pas pu être ouvert."); } finally{ b.disabled=false; } return; }
    if(b.dataset.tkfdel){ if(!confirmInline(b,"Retirer ?")) return; const [tid,fid]=b.dataset.tkfdel.split(":").map(Number);
      if(await run(()=>sb.rpc("delete_task_file",{p_id:fid}),"Document retiré")){ const t=S.tasks.find(x=>x.id===tid); if(t) t.task_files=(t.task_files||[]).filter(f=>f.id!==fid); render(); } return; }
    if(b.dataset.tkadd){ const id=+b.dataset.tkadd; pickTaskFile(pf=>after(id,pf)); return; }
    if(b.dataset.tkscan){ const id=+b.dataset.tkscan; openScanner(pf=>after(id,pf)); return; }
    if(b.dataset.tkpx){ const [k,i]=b.dataset.tkpx.split(":"), D=draftOf(k); const f=D.files.splice(+i,1)[0]; if(f&&f.url) URL.revokeObjectURL(f.url); render(); return; }
    if(b.dataset.tkpadd){ const D=draftOf(b.dataset.tkpadd); pickTaskFile(pf=>{ (D.files||(D.files=[])).push(pf); render(); }); return; }
    if(b.dataset.tkpscan){ const D=draftOf(b.dataset.tkpscan); openScanner(pf=>{ (D.files||(D.files=[])).push(pf); render(); }); return; }
  });
})();
let deskTimer=null;
function bindDesk(){
  clearInterval(deskTimer);
  deskTimer=setInterval(async()=>{ if(S.cscreen!=="desk"){ clearInterval(deskTimer); return; }
    const el=document.activeElement; if(el&&(el.tagName==="INPUT"||el.tagName==="TEXTAREA")) return;
    const before=JSON.stringify(S.tasks); const r=await loadTasks();
    if(!r.error&&JSON.stringify(S.tasks)!==before&&S.cscreen==="desk") render(); },45000);
  const D=S.ddraft, add=$("#dk-add"); const upd=()=>{ add.disabled=!D.title.trim(); };
  $("#dk-title").oninput=e=>{ D.title=e.target.value; upd(); };
  $("#dk-title").onkeydown=e=>{ if(e.key==="Enter"&&!add.disabled){ e.preventDefault(); add.click(); } };
  $("#dk-date").onchange=e=>{ D.date=e.target.value; };
  $("#dk-time").onchange=e=>{ D.time=e.target.value; };
  const nt=$("#dk-notes"); if(nt) nt.oninput=e=>{ D.notes=e.target.value; };
  add.onclick=async()=>{ add.disabled=true;
    const r=await run(()=>sb.rpc("create_task",{p_title:D.title.trim(),p_notes:D.notes.trim()||null,p_due:D.date||(D.time?todayISO():null),p_assignee:null,p_group:"secretariat",p_patient:null,p_child:null,p_record:null}),D.time?null:"Ajouté à la liste de l'accueil");
    if(!r){ upd(); return; }
    if(D.time){ const {error}=await sb.rpc("set_task_time",{p_id:r.data,p_time:D.time}); toast(error?"Ajouté, mais l'heure n'a pas pu être enregistrée : "+frError(error):`Ajouté · vers ${D.time.replace(":","h")}`); }
    if((D.files||[]).length){ toast("Envoi des documents…"); if(await uploadTaskFiles(r.data,D.files)) toast("Ajouté avec ses documents"); }
    S.ddraft=null; await refresh(); $("#dk-title")?.focus(); };
  $$("[data-ddone]").forEach(b=>b.onclick=async()=>{ const t=S.tasks.find(x=>x.id===+b.dataset.ddone), d=!t.done_at;
    if(await run(()=>sb.rpc("set_task_done",{p_id:t.id,p_done:d}),d?"Fait":"Remis à faire")){ t.done_at=d?new Date().toISOString():null; t.done_by=d?S.me.id:null; render(); } });
  $$("[data-dtime]").forEach(i=>i.onchange=async()=>{ const t=S.tasks.find(x=>x.id===+i.dataset.dtime), v=i.value||null;
    if(await run(()=>sb.rpc("set_task_time",{p_id:t.id,p_time:v}),v?`Heure : ${v.replace(":","h")}`:"Heure retirée")){ t.due_time=v; if(v&&!t.due_date) t.due_date=todayISO(); t.time_notified_at=null; render(); } });
  $$("[data-ddel]").forEach(b=>b.onclick=async()=>{ if(b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent="Confirmer ?"; b.style.color="var(--danger)"; return; }
    if(await run(()=>sb.rpc("delete_task",{p_id:+b.dataset.ddel}),"Supprimé")){ S.tasks=S.tasks.filter(x=>x.id!==+b.dataset.ddel); render(); } });
}

/* ----- Listes d'attente par prestataire (désistements) ----- */
const WL_SELECT="*, patient:profiles!waitlist_patient_id_fkey(first_name,last_name,birth_date,phone), child:children(first_name,last_name,birth_date,created_by), record:patient_records(first_name,last_name,birth_date,phone)";
async function loadWaitlist(){ const {data,error}=await sb.from("waitlist").select(WL_SELECT).order("created_at"); S.waitlist=error?null:(data||[]); }
const wlOpen = () => (S.waitlist||[]).filter(w=>w.status==="attente");
function wlWho(w){ const p=w.patient||w.child||w.record;
  const name=p?`${p.first_name||""} ${p.last_name||""}`.trim():(w.name||"Patient");
  const phone=w.phone||(w.patient&&w.patient.phone)||(w.record&&w.record.phone)||(w.child&&S.profiles[w.child.created_by]?.phone)||"";
  return {name,phone,birth:p&&p.birth_date,kind:w.child?"enfant":w.record?"fiche sans compte":w.patient?"":"sans compte"}; }
const daysSince = iso => Math.max(0,Math.floor((Date.now()-new Date(iso).getTime())/864e5));
function wlRowHTML(w,showProv){
  const x=wlWho(w), d=daysSince(w.created_at);
  return `<div class="wlrow ${w.urgent?"urgent":""} ${w.status!=="attente"?"closed":""}">
   <div class="wlmain"><b>${esc(x.name)}</b>${w.urgent?` <span class="ipill wlurg">Prioritaire</span>`:""}${showProv?` <span class="ipill">${esc(provName(w.provider_id))}</span>`:""}
    <small>${x.birth?`Né(e) le ${fmtDate(x.birth)} · `:""}${x.kind?esc(x.kind)+" · ":""}${x.phone?`<a href="tel:${esc(x.phone.replace(/\s/g,""))}">📞 ${esc(x.phone)}</a>`:"pas de téléphone"}</small>
    ${w.reason||w.availability?`<p class="wlinfo">${w.reason?`<span><i>Motif</i> ${esc(w.reason)}</span>`:""}${w.availability?`<span><i>Disponible</i> ${esc(w.availability)}</span>`:""}</p>`:""}
    <small class="wlmeta">${w.status==="attente"?`En attente depuis ${d===0?"aujourd'hui":d===1?"hier":d+" jours"}`:w.status==="fixe"?`Rendez-vous fixé ${fmt(w.closed_at)} par ${esc(teamName(w.closed_by))}`:`Retiré ${fmt(w.closed_at)} par ${esc(teamName(w.closed_by))}`} · ajouté par ${esc(teamName(w.created_by))}${w.attempts?` · <b>appelé ${w.attempts}× sans réponse</b> (dernier ${fmt(w.last_attempt_at)})`:""}</small></div>
   <div class="wlacts">${w.status==="attente"?`<button class="btn ghost sm" data-wl="${w.id}:appel">📞 Pas de réponse</button><button class="btn sm" data-wl="${w.id}:fixe">✓ RDV fixé</button>
     <button class="linkbtn" data-wl="${w.id}:${w.urgent?"normal":"urgent"}">${w.urgent?"Plus prioritaire":"Prioritaire"}</button><button class="linkbtn" data-wl="${w.id}:retire">Retirer</button>`
     :`<button class="linkbtn" data-wl="${w.id}:remettre">Remettre dans la liste</button>`}</div></div>`;
}
function waitlistHTML(){
  if(S.waitlist===undefined){ loadWaitlist().then(()=>{ if(S.cscreen==="waitlist") render(); }); return `<div class="chead"><div><h1>Listes d'attente</h1></div></div><p class="hint">Chargement…</p>`; }
  if(S.waitlist===null) return `<div class="chead"><div><h1>Listes d'attente</h1></div></div><div class="empty">Les listes d'attente ne sont pas encore activées (migration 045 à exécuter dans Supabase).</div>`;
  const F=S.wlProv||(S.me.provider_id&&S.providers.some(p=>p.id===S.me.provider_id)?S.me.provider_id:"all"), open=wlOpen();
  const provs=S.providers.filter(p=>open.some(w=>w.provider_id===p.id)||p.id===F);
  const sorted=l=>l.slice().sort((a,b)=>(b.urgent-a.urgent)||new Date(a.created_at)-new Date(b.created_at));
  const shown=sorted(F==="all"?open:open.filter(w=>w.provider_id===F));
  const closed=(S.waitlist||[]).filter(w=>w.status!=="attente"&&(F==="all"||w.provider_id===F)).sort((a,b)=>new Date(b.closed_at)-new Date(a.closed_at));
  const A=S.wlAdd;
  return `<div class="chead"><div><h1>Listes d'attente</h1><p>Les patients à appeler en cas de désistement, par prestataire. Les plus anciens et les prioritaires sont en haut. Identité, téléphone et un motif court seulement : jamais de détail médical.</p></div></div>
  <div class="ichips wlprov" role="group" aria-label="Prestataire"><button class="ichip all" data-wlp="all" aria-pressed="${F==="all"}">Tous <i>${open.length}</i></button>${provs.map(p=>`<button class="ichip" data-wlp="${p.id}" aria-pressed="${F===p.id}">${esc(P.label(p))} <i>${open.filter(w=>w.provider_id===p.id).length}</i></button>`).join("")}
   <button class="ichip" id="wl-pick" aria-label="Choisir un autre prestataire">+ Autre prestataire</button></div>
  ${A?`<section class="card wlform"><h3>Ajouter à la liste d'attente</h3>
    <label class="fld">Prestataire<select id="wl-prov">${S.providers.map(p=>`<option value="${p.id}" ${p.id===A.prov?"selected":""}>${esc(P.label(p))}</option>`).join("")}</select></label>
    <div class="fld">Patient
     ${A.patient?`<div class="recipient"><div class="ic">${IC.user}</div><div><b>${esc(`${A.patient.first_name||""} ${A.patient.last_name||""}`)}</b><small>Né(e) le ${fmtDate(A.patient.birth_date)}${A.patient.child?" · enfant":A.patient.record?" · fiche sans compte":""}</small></div><button type="button" class="linkbtn" id="wl-unpick">Changer</button></div>`
     :A.free?`<div class="row2"><label class="fld">Nom et prénom<input id="wl-name" maxlength="120" value="${esc(A.name||"")}"></label><label class="fld">Téléphone<input id="wl-phone" type="tel" maxlength="40" value="${esc(A.phone||"")}"></label></div><button type="button" class="linkbtn" id="wl-search">Chercher plutôt un patient de l'app</button>`
     :`<input id="wl-q" type="text" autocomplete="off" placeholder="Nom ou prénom (au moins 2 lettres)" value="${esc(A.q||"")}"><div id="wl-res"></div><p class="hint">Patient pas dans l'app ? <button type="button" class="linkbtn" id="wl-free">Écrire son nom et son téléphone</button></p>`}</div>
    ${A.patient?`<label class="fld">Téléphone à appeler (facultatif si déjà connu)<input id="wl-phone2" type="tel" maxlength="40" value="${esc(A.phone||"")}" placeholder="${esc(A.patient.phone||"")}"></label>`:""}
    <div class="row2"><label class="fld">Motif court<input id="wl-reason" maxlength="200" value="${esc(A.reason||"")}" placeholder="Ex. Contrôle, premier rendez-vous (pas de détail médical)"></label>
    <label class="fld">Disponibilités<input id="wl-avail" maxlength="200" value="${esc(A.avail||"")}" placeholder="Ex. matins, pas le mercredi, prévenir 2 h avant"></label></div>
    <label class="chk2"><input type="checkbox" id="wl-urg" ${A.urgent?"checked":""}> Prioritaire (à appeler en premier)</label>
    <div class="btnrow"><button class="btn" id="wl-save">Ajouter</button><button class="btn ghost" id="wl-cancel">Annuler</button></div></section>`
  :`<div class="btnrow"><button class="btn" id="wl-new">+ Ajouter un patient à une liste d'attente</button></div>`}
  <div class="wllist">${shown.length?shown.map(w=>wlRowHTML(w,F==="all")).join(""):`<div class="empty">Personne en attente${F==="all"?"":" pour "+esc(provName(F))}.</div>`}</div>
  ${closed.length?`<details class="deskdone"><summary>Sortis de la liste (${closed.length}, gardés 90 jours)</summary><div class="wllist">${closed.map(w=>wlRowHTML(w,F==="all")).join("")}</div></details>`:""}`;
}
function bindWaitlist(){
  $$("[data-wlp]").forEach(b=>b.onclick=()=>{ S.wlProv=b.dataset.wlp; render(); });
  const pk=$("#wl-pick"); if(pk) pk.onclick=()=>{ const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true");
    v.innerHTML=`<div class="mbox"><h2>Choisir un prestataire</h2><div class="pclist">${S.providers.map(p=>`<button type="button" class="prrow" data-pp="${p.id}"><b>${esc(P.label(p))}</b></button>`).join("")}</div><div class="btnrow"><button class="btn ghost" id="pp-x">Annuler</button></div></div>`;
    document.body.appendChild(v); const close=()=>v.remove(); v.querySelector("#pp-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
    v.querySelectorAll("[data-pp]").forEach(b=>b.onclick=()=>{ close(); S.wlProv=b.dataset.pp; render(); }); };
  const nw=$("#wl-new"); if(nw) nw.onclick=()=>{ S.wlAdd={prov:S.wlProv&&S.wlProv!=="all"?S.wlProv:(S.me.provider_id||S.providers[0]?.id),patient:null,q:""}; render(); $("#wl-q")?.focus(); };
  const A=S.wlAdd;
  if(A){
    const keep=()=>{ const g=id=>$(id)?.value; A.prov=g("#wl-prov")||A.prov; if($("#wl-name")) A.name=g("#wl-name"); if($("#wl-phone")) A.phone=g("#wl-phone"); if($("#wl-phone2")) A.phone=g("#wl-phone2");
      A.reason=g("#wl-reason")||""; A.avail=g("#wl-avail")||""; A.urgent=$("#wl-urg")?.checked||false; };
    $("#wl-cancel").onclick=()=>{ S.wlAdd=null; render(); };
    const un=$("#wl-unpick"); if(un) un.onclick=()=>{ keep(); A.patient=null; render(); $("#wl-q")?.focus(); };
    const fr=$("#wl-free"); if(fr) fr.onclick=()=>{ keep(); A.free=true; render(); $("#wl-name")?.focus(); };
    const se=$("#wl-search"); if(se) se.onclick=()=>{ keep(); A.free=false; render(); $("#wl-q")?.focus(); };
    const q=$("#wl-q");
    if(q){ let tm; const go=async()=>{ A.q=q.value; const words=norm(q.value).replace(/[*%,().]/g," ").split(/\s+/).filter(w=>w.length>=2), out=$("#wl-res");
        if(!words.length){ out.innerHTML=""; return; }
        let rows=await searchPatients(words); if(rows===null){ out.innerHTML=`<p class="hint">La recherche n'a pas fonctionné.</p>`; return; }
        rows=[...rows,...recordsMatching(words)].slice(0,14);
        out.innerHTML=rows.length?`<div class="list">${rows.map(patientPickRow).join("")}</div>`:`<p class="hint">Aucun patient ne correspond.</p>`;
        out.querySelectorAll("[data-pick]").forEach(b=>b.onclick=()=>{ keep(); A.patient=rows.find(p=>p.id===b.dataset.pick); render(); }); };
      q.oninput=()=>{ clearTimeout(tm); tm=setTimeout(go,300); }; if(A.q) go(); }
    $("#wl-save").onclick=async e=>{ keep(); const pt=A.patient, b=e.target; b.disabled=true;
      const ok=await run(()=>sb.rpc("waitlist_add",{p_provider:A.prov,p_patient:pt&&!pt.child&&!pt.record?pt.id:null,p_child:pt&&pt.child?pt.id:null,p_record:pt&&pt.record?pt.id:null,
        p_name:pt?null:(A.name||null),p_phone:A.phone||null,p_reason:A.reason||null,p_availability:A.avail||null,p_urgent:!!A.urgent}),`Ajouté à la liste d'attente de ${provName(A.prov)}`);
      if(!ok){ b.disabled=false; return; }
      S.wlProv=A.prov; S.wlAdd=null; await loadWaitlist(); render(); };
  }
  $$("[data-wl]").forEach(b=>b.onclick=async()=>{ const [id,act]=b.dataset.wl.split(":");
    if((act==="retire"||act==="fixe")&&b.dataset.sure!=="1"){ b.dataset.sure="1"; b.textContent=act==="fixe"?"Confirmer : RDV fixé ?":"Confirmer ?"; return; }
    const msg={appel:"Appel noté : pas de réponse",fixe:"Rendez-vous fixé · retiré de la liste",retire:"Retiré de la liste",remettre:"Remis dans la liste",urgent:"Marqué prioritaire",normal:"Plus prioritaire"}[act];
    b.disabled=true; if(await run(()=>sb.rpc("waitlist_update",{p_id:+id,p_action:act}),msg)){ await loadWaitlist(); render(); } else b.disabled=false; });
}

/* ----- comptes à valider ----- */
function accountsHTML(){
  const K=S.pendingKids||[];
  return `<div class="chead"><div><h1>Comptes à valider</h1><p>Vérifiez que la personne est bien patiente du centre (nom, date de naissance, téléphone) avant de valider.</p></div></div>
  ${K.length?`<h3 class="subh">Enfants ajoutés par un parent</h3><p class="hint">Vérifiez dans le dossier que l'enfant existe et que la personne est bien son parent.</p>
  <div class="list" style="margin-bottom:20px">${K.map(c=>`<div class="medrow"><div class="ic">${IC.user}</div><div><b>${esc(c.first_name+" "+c.last_name)}</b><small>Né(e) le ${fmtDate(c.birth_date)} · ajouté par <b>${esc(patientName(c.created_by))}</b> (né(e) le ${fmtDate(S.profiles[c.created_by]?.birth_date)}, tél. ${esc(S.profiles[c.created_by]?.phone||"—")}) · ${fmt(c.created_at)}</small></div><div class="acts"><button class="mini" data-kok="${c.id}">Valider</button><button class="linkbtn" style="font-size:12px;color:var(--muted)" data-kno="${c.id}">Refuser</button></div></div>`).join("")}</div>
  <h3 class="subh">Comptes de patients</h3>`:""}
  <div class="list">${S.pending.length?S.pending.map(p=>`<div class="medrow"><div class="ic">${IC.user}</div><div><b>${esc((p.first_name||"")+" "+(p.last_name||""))}</b><small>Né(e) le ${fmtDate(p.birth_date)} · Tél. ${esc(p.phone||"—")} · inscrit ${fmt(p.created_at)}</small>${(()=>{ const m=recMatch(p); return m?`<div class="recmatch">📇 Une fiche existe pour ce patient (créée par ${esc(teamName(m.created_by))}, tél. ${esc(m.phone||"—")}). <button class="linkbtn" data-rlink="${m.id}|${p.id}">Relier le compte à la fiche</button></div>`:""; })()}</div><div class="acts"><button class="mini" data-ok="${p.id}">Valider</button><button class="linkbtn" style="font-size:12px;color:var(--muted)" data-no="${p.id}">Refuser</button></div></div>`).join(""):`<div class="empty">Aucun compte en attente.</div>`}</div>`;
}
const recMatch = p => (S.records||[]).find(r=>r.birth_date===p.birth_date&&norm((r.first_name||"").trim())===norm((p.first_name||"").trim())&&norm((r.last_name||"").trim())===norm((p.last_name||"").trim()));
function bindAccounts(){
  $$("[data-rlink]").forEach(b=>b.onclick=async()=>{ const [rid,pid]=b.dataset.rlink.split("|"); b.disabled=true;
    if(await run(()=>sb.rpc("link_patient_record",{p_record:rid,p_profile:pid}),"Compte relié à la fiche · les tâches suivent")) await refresh(); else b.disabled=false; });
  $$("[data-kok]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.rpc("set_child_status",{p_child:b.dataset.kok,p_status:"active"}),"Enfant validé · parents prévenus")) await refresh(); });
  $$("[data-kno]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.rpc("set_child_status",{p_child:b.dataset.kno,p_status:"blocked"}),"Ajout refusé · parents prévenus")) await refresh(); });
  $$("[data-ok]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.rpc("set_patient_status",{p_patient:b.dataset.ok,p_status:"active"}),"Compte validé")) await refresh(); });
  $$("[data-no]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.rpc("set_patient_status",{p_patient:b.dataset.no,p_status:"blocked"}),"Compte refusé")) await refresh(); });
}

/* ----- équipe (administrateur) ----- */
function teamHTML(){
  const provOpts=sel=>`<option value="">— prestataire —</option>`+S.providers.map(p=>`<option value="${p.id}" ${p.id===sel?"selected":""}>${esc(P.label(p))}</option>`).join("");
  const adm=isAdmin();
  return `<div class="chead"><div><h1>Équipe</h1><p>${adm?"Chaque membre de l'équipe crée d'abord son compte dans l'app (« Créer un compte »). Retrouvez-le ensuite ci-dessous et donnez-lui son rôle.":"Les membres de l'équipe du centre et leur rôle. Seul l'administrateur peut ajouter ou retirer quelqu'un."}</p></div></div>
  ${adm?`<section class="card pendov" style="margin-bottom:12px" id="pendov"><h3>⏳ Demandes en attente par prestataire</h3><p class="hint" style="margin:0 0 8px">Anonyme : ni patient, ni type de demande. Seulement qui a des demandes à traiter et depuis quand.</p><div id="pendov-body"><p class="hint">Chargement…</p></div></section>`:""}
  ${adm&&S.guidedOk?`<section class="card gset" style="margin-bottom:12px"><h3>💬 Réponses guidées des patients <small class="tagtest">test</small></h3>
   <label class="chk2"><input type="checkbox" id="g-mode" ${S.guided?"checked":""}> Activer les réponses guidées</label>
   <p class="hint" style="margin:6px 0 0">Les patients remplissent leurs demandes uniquement avec des choix à cocher et ne peuvent plus écrire librement dans la conversation. L'équipe répond comme d'habitude : clôturer, ou cocher « Le patient peut répondre » pour l'autoriser à répondre à ce message. S'applique aux nouvelles demandes ; désactiver rend la messagerie libre comme avant.</p></section>`:""}
  ${adm?`<section class="card" style="margin-bottom:12px"><h3>Donner un rôle à un compte</h3>
   <label class="fld" for="t-search">Nom de la personne inscrite<input id="t-search" type="text" placeholder="Tapez au moins 2 lettres du nom"></label>
   <div id="t-results"></div></section>`:""}
  <div class="list">${S.team.map(t=>`<div class="medrow">${avatarHTML(AV.get(t.id),`${t.first_name||""} ${t.last_name||""}`,32)}<div><b>${esc((t.first_name||"")+" "+(t.last_name||""))}</b><small>${ROLE_LABEL[t.role]}${t.provider_id?" · "+esc(provName(t.provider_id)):""}${t.is_admin&&t.role!=="admin"?" · administrateur":""}</small></div><div class="acts">${adm?`<label class="chk2 admchk" title="${t.id===S.me.id?"Vous ne pouvez pas modifier vos propres droits d'administrateur":"L'administrateur valide les comptes des patients et gère l'équipe"}"><input type="checkbox" data-admin="${t.id}" ${isAdminP(t)?"checked":""} ${t.id===S.me.id?"disabled":""}> Administrateur</label>`:""}${adm&&t.id!==S.me.id?`<button class="linkbtn" style="font-size:12px;color:var(--muted)" data-demote="${t.id}">Retirer de l'équipe</button>`:""}</div></div>`).join("")}</div>
  ${adm?`<p class="hint" style="margin-top:10px">Cochez « Administrateur » pour donner à un membre de l'équipe (secrétariat, prestataire, administration) les droits d'administrateur : valider les comptes des patients et des enfants, gérer l'équipe, recevoir les alertes de sécurité. La personne garde son rôle et tout son travail habituel. Vous ne pouvez pas modifier vos propres droits : demandez à un autre administrateur.</p>`:""}
  <template id="t-row"><div class="person" style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px"><b class="t-name"></b><div class="pgrid"><label>Rôle<select class="t-role"><option value="secretariat">Secrétariat</option><option value="provider">Prestataire</option><option value="gestion">Administration (gestion du centre)</option><option value="admin">Prestataire et administrateur</option></select></label><label>Prestataire<select class="t-prov">${provOpts("")}</select></label></div><div class="btnrow"><button class="btn t-go">Enregistrer</button></div></div></template>`;
}
function fmtWait(ms){ const h=Math.floor(ms/36e5); if(h<1) return "< 1 h"; if(h<48) return h+" h"; return Math.floor(h/24)+" j"; }
async function loadPendingOverview(){
  const box=$("#pendov-body"); if(!box) return;
  const {data,error}=await sb.rpc("admin_pending_overview");
  if(error){ box.innerHTML=`<p class="hint">${/function|does not exist|schema cache/i.test(error.message||"")?"Cette vue nécessite la migration 098 dans Supabase.":"Impossible de charger le tableau : "+esc(frError(error))}</p>`; return; }
  const rows=data||[]; if(!rows.length){ box.innerHTML=`<p class="eqok">✓ Aucune demande en attente dans le centre.</p>`; return; }
  const g={}; rows.forEach(x=>{ (g[x.who]=g[x.who]||[]).push(x); });
  const now=Date.now();
  const order=Object.entries(g).sort((a,b)=>Math.min(...a[1].map(x=>+new Date(x.waiting_since)))-Math.min(...b[1].map(x=>+new Date(x.waiting_since))));
  box.innerHTML=`<table class="pendtab"><thead><tr><th>Prestataire</th><th>En attente</th><th>Depuis</th></tr></thead><tbody>${order.map(([who,list])=>{
    const old=list.filter(x=>now-new Date(x.waiting_since)>864e5).length;
    return `<tr><td><b>${esc(who)}</b></td><td>${list.length}${old?` <span class="pendold">dont ${old} &gt; 24 h</span>`:""}</td><td class="pendchips">${list.map(x=>{ const ms=now-new Date(x.waiting_since); const cls=x.overdue?"late":ms>864e5?"old":"";
      return `<span class="pchip ${cls}" title="${x.overdue?"Délai dépassé":"Dans les délais"}">${fmtWait(ms)}${x.overdue?" ⚠":""}</span>`; }).join("")}</td></tr>`; }).join("")}</tbody></table>
    <p class="hint small" style="margin:8px 0 0">⚠ = délai de réponse dépassé. Le prestataire reçoit chaque matin un rappel automatique pour ses demandes de plus de 24 h.</p>`;
}
function bindTeam(){
  if($("#pendov-body")) loadPendingOverview();
  const gm=$("#g-mode"); if(gm) gm.onchange=async()=>{ const on=gm.checked; gm.disabled=true;
    if(await run(()=>sb.rpc("set_app_setting",{p_key:"guided_patient",p_value:on}),on?"Réponses guidées activées pour les nouvelles demandes":"Réponses guidées désactivées : messagerie libre")){ S.guided=on; render(); }
    else { gm.checked=!on; gm.disabled=false; } };
  const inp=$("#t-search"), out=$("#t-results"); let timer;
  if(!inp) return;
  inp.oninput=()=>{ clearTimeout(timer); timer=setTimeout(async()=>{ const q=inp.value.trim(); out.innerHTML=""; if(q.length<2) return;
    const {data}=await sb.from("profiles").select("id,first_name,last_name,birth_date,role").or(`first_name.ilike.*${q.replace(/[*%,().]/g,"")}*,last_name.ilike.*${q.replace(/[*%,().]/g,"")}*`).limit(10);
    (data||[]).forEach(p=>{ const node=$("#t-row").content.cloneNode(true);
      node.querySelector(".t-name").textContent=`${p.first_name||""} ${p.last_name||""} · né(e) le ${fmtDate(p.birth_date)} · actuellement : ${ROLE_LABEL[p.role]}`;
      const role=node.querySelector(".t-role"), prov=node.querySelector(".t-prov"), go=node.querySelector(".t-go");
      go.onclick=async()=>{ if(await run(()=>sb.rpc("set_staff_role",{p_user:p.id,p_role:role.value,p_provider:prov.value||null}),"Rôle enregistré")) await refresh(); };
      out.appendChild(node); });
    if(!(data||[]).length) out.innerHTML=`<p class="hint">Aucun compte trouvé. La personne doit d'abord s'inscrire dans l'app.</p>`;
  },300); };
  $$("[data-admin]").forEach(c=>c.onchange=async()=>{ const t=S.team.find(x=>x.id===c.dataset.admin), on=c.checked;
    const nm=`${t.first_name||""} ${t.last_name||""}`.trim();
    c.disabled=true;
    if(await run(()=>sb.rpc("set_staff_admin",{p_user:t.id,p_on:on}),on?nm+" est maintenant administrateur":nm+" n'est plus administrateur")) await refresh();
    else { c.checked=!on; c.disabled=false; } });
  $$("[data-demote]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.rpc("set_staff_role",{p_user:b.dataset.demote,p_role:"patient",p_provider:null}),"Retiré de l'équipe")) await refresh(); });
}

/* ----- actualités (secrétariat, administrateur) ----- */
const NEWS_CATS=["Fermeture","Horaires","Prévention","Nouveau au centre","Pratique"];
function newsAdminHTML(){
  const now=new Date(), ed=S.editNews?S.allNews.find(n=>n.id===S.editNews):null;
  const v=ed||{category:NEWS_CATS[0],title:"",body:"",pinned:false,expires_at:null,image_path:null};
  if(S.newsMode==null||S.newsModeFor!==(ed?ed.id:0)){ S.newsMode=ed&&ed.image_path&&!(ed.body||"").trim()?"img":"txt"; S.newsModeFor=ed?ed.id:0; }
  const IM=S.newsMode==="img";
  return `<div class="chead"><div><h1>Actualités</h1><p>Publiées dans l'app des patients. Informations pratiques uniquement, sans donnée personnelle.</p></div></div>
  ${isAdmin()?photosAdminHTML():""}
  <div class="pane">
   <form class="card ${ed?"editing":""}" id="newsform">
    <h3>${ed?"Modifier l'annonce":"Nouvelle annonce"}</h3>
    <div class="seg" role="group" aria-label="Type d'annonce" style="margin-bottom:10px"><button type="button" data-nmode="txt" aria-pressed="${!IM}">📝 Texte</button><button type="button" data-nmode="img" aria-pressed="${IM}">🖼️ Image (affiche)</button></div>
    ${IM?`<p class="hint" style="margin-top:0">Comme une affiche de l'écran de la salle d'attente : l'image est montrée en entier, sans texte à côté. Paysage ou portrait, PNG ou JPG.</p>`:""}
    <label class="fld" for="n-title">${IM?"Titre court (pour la notification et les personnes malvoyantes)":"Titre"}<input type="text" id="n-title" maxlength="80" required value="${esc(v.title)}"></label>
    <label class="fld" for="n-body" ${IM?"hidden":""}>Texte<textarea id="n-body" rows="5" maxlength="800">${esc(v.body)}</textarea></label>
    <div class="pgrid"><label class="fld" for="n-cat">Catégorie<select id="n-cat">${NEWS_CATS.map(c=>`<option ${c===v.category?"selected":""}>${c}</option>`).join("")}</select></label>
    <label class="fld" for="n-exp">Retirer automatiquement le<input type="date" id="n-exp" value="${v.expires_at?esc(new Date(v.expires_at).toLocaleDateString("sv-SE")):""}"></label></div>
    ${ed&&v.image_path?`<div class="curimg"><img src="${esc(v.image_path)}" alt=""><label class="chk2"><input type="checkbox" id="n-noimg"> Retirer cette image</label></div>`:""}
    <label class="fld" for="n-img">${ed&&v.image_path?"Remplacer l'image (facultatif)":IM?"Image de l'affiche":"Image (facultatif)"}<input type="file" id="n-img" accept="image/png,image/jpeg,image/webp"></label>
    <label class="chk2"><input type="checkbox" id="n-pin" ${v.pinned?"checked":""}> Épingler en haut de l'accueil</label>
    ${ed?`<p class="hint">La modification corrige l'annonce affichée ; aucune nouvelle notification n'est envoyée aux patients.</p>`
      :`<label class="chk2"><input type="checkbox" id="n-notif"> Envoyer une notification aux patients qui l'ont accepté${typeof S.audience==="number"?` (${S.audience} patient${S.audience>1?"s":""})`:""} <small class="hint">à réserver aux annonces importantes</small></label>`}
    <div class="btnrow"><button class="btn" type="submit" id="n-pub">${ed?"Enregistrer les modifications":"Publier"}</button>${ed?`<button class="btn ghost" type="button" id="n-cancel">Annuler</button>`:""}</div>
   </form>
   <section class="card"><h3>Annonces</h3>
    <div class="list">${S.allNews.length?S.allNews.map(n=>{const live=!n.expires_at||new Date(n.expires_at)>now;return `<div class="medrow ${n.id===S.editNews?"sel":""}"><div class="ic">${IC.news}</div><div><b>${esc(n.title)}</b><small>${esc(n.category)} · publiée ${fmt(n.published_at)}${n.expires_at?` · ${live?"jusqu'au":"expirée le"} ${fmtDate(n.expires_at)}`:""}${n.pinned?" · épinglée":""}</small></div><div class="acts"><button class="mini" data-edit-news="${n.id}">Modifier</button><button class="mini" data-pin="${n.id}" data-v="${n.pinned?0:1}">${n.pinned?"Désépingler":"Épingler"}</button><button class="linkbtn" style="font-size:12px;color:var(--muted)" data-del="${n.id}">Retirer</button></div></div>`}).join(""):`<div class="empty">Aucune annonce.</div>`}</div>
   </section>
  </div>`;
}
// grande image (affiche en haute définition) : réduite à 1920 px de large et enregistrée en JPEG
async function shrinkPoster(f){
  try{ const bm=await createImageBitmap(f); const sc=Math.min(1,1920/Math.max(bm.width,bm.height));
    if(sc===1&&f.size<=1.5e6) return f;
    const c=document.createElement("canvas"); c.width=Math.round(bm.width*sc); c.height=Math.round(bm.height*sc);
    const x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(bm,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",0.86)); if(!blob) return f;
    return new File([blob],f.name.replace(/\.\w+$/,"")+".jpg",{type:"image/jpeg"}); }catch(e){ return f; } }
async function uploadNewsImage(f){
  f=await shrinkPoster(f);
  if(f.size>3e6) throw new Error("Image trop lourde (3 Mo maximum).");
  const path=`${Date.now()}-${f.name.replace(/[^\w.-]/g,"_")}`;
  const up=await sb.storage.from("announcements").upload(path,f,{contentType:f.type}); if(up.error) throw up.error;
  return sb.storage.from("announcements").getPublicUrl(path).data.publicUrl;
}
function bindNewsAdmin(){
  if(isAdmin()&&S.photos) bindPhotosAdmin();
  const ed=S.editNews?S.allNews.find(n=>n.id===S.editNews):null;
  $("#newsform").onsubmit=async e=>{ e.preventDefault(); const btn=$("#n-pub"); btn.disabled=true;
    try{
      const IM=S.newsMode==="img", title=$("#n-title").value.trim(), body=IM?"":$("#n-body").value.trim();
      const exp=$("#n-exp").value, f=$("#n-img").files[0];
      if(!title) throw new Error(IM?"Donnez un titre court à l'affiche.":"Donnez un titre et un texte.");
      if(!IM&&!body) throw new Error("Donnez un titre et un texte.");
      if(IM&&!f&&!(ed&&ed.image_path&&!$("#n-noimg")?.checked)) throw new Error("Choisissez l'image de l'affiche.");
      const fields={title,body,category:$("#n-cat").value,pinned:$("#n-pin").checked,expires_at:exp?new Date(exp+"T23:59:00").toISOString():null};
      if(ed){
        if(f) fields.image_path=await uploadNewsImage(f); else if($("#n-noimg")?.checked) fields.image_path=null;
        const up=await sb.from("announcements").update(fields).eq("id",ed.id).select("id");
        if(up.error) throw up.error; if(!(up.data||[]).length) throw new Error("Modification refusée.");
        S.editNews=null; toast("Annonce modifiée"); await refresh();
      } else {
        fields.image_path=f?await uploadNewsImage(f):null; fields.notify=$("#n-notif").checked;
        const ins=await sb.from("announcements").insert(fields); if(ins.error) throw ins.error;
        S.newsMode=null; toast("Annonce publiée"); await refresh();
      }
    }catch(err){ toast(frError(err)); btn.disabled=false; } };
  const c=$("#n-cancel"); if(c) c.onclick=()=>{ S.editNews=null; render(); };
  $$("[data-nmode]").forEach(b=>b.onclick=()=>{ S.newsMode=b.dataset.nmode; render(); });
  $$("[data-edit-news]").forEach(b=>b.onclick=()=>{ S.editNews=+b.dataset.editNews; render(); $("#newsform").scrollIntoView({behavior:"smooth",block:"start"}); $("#n-title").focus({preventScroll:true}); });
  $$("[data-pin]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.from("announcements").update({pinned:b.dataset.v==="1"}).eq("id",+b.dataset.pin),"Enregistré")) await refresh(); });
  $$("[data-del]").forEach(b=>b.onclick=async()=>{ if(S.editNews===+b.dataset.del) S.editNews=null; if(await run(()=>sb.from("announcements").delete().eq("id",+b.dataset.del),"Annonce retirée")) await refresh(); });
}

/* ----- mes notifications (équipe) ----- */
const SETOPTS=["Immédiate","2 fois par jour","Résumé du matin","Aucune"];
const RDV_MODES=[["secretariat","Au secrétariat uniquement"],["copie","Au secrétariat, et je suis prévenu(e) en copie"],["direct","Directement chez moi"]];
function settingsHTML(){
  const s=S.settings||{haute:"Immédiate",normale:"2 fois par jour",by_email:false,away:false,forward_to:null};
  const sel=(id,val)=>`<select id="${id}">${SETOPTS.map(o=>`<option ${o===val?"selected":""}>${o}</option>`).join("")}</select>`;
  const others=S.team.filter(t=>t.id!==S.me.id&&t.status==="active");
  return `<div class="chead"><div><h1>Mon profil et mes notifications</h1><p>Quand et comment vous êtes prévenu des nouvelles demandes et des messages de patients. Les notifications ne contiennent jamais de donnée médicale.</p></div></div>
  <div class="settings">
   ${photoCardHTML("Facultatif. Visible par les patients dans les conversations, et par l'équipe.")}
   ${faceIdCardHTML()}
   ${trustCardHTML()}
   ${textSizeHTML()}${themeHTML()}${flairSettingsHTML()}
   ${bdayCardHTML()}
   <section class="card"><h3>Quand me prévenir</h3><div class="pgrid">
    <label class="fld">Haute priorité (à voir en moins de 24 h)${sel("s-haute",s.haute)}</label>
    <label class="fld">Pas pressé (à voir en moins de 72 h)${sel("s-normale",s.normale)}</label></div>
    <p class="hint">« 2 fois par jour » : à 11:00 et à 16:00. « Résumé du matin » : à 9:00.</p>
    <label class="chk2"><input type="checkbox" id="s-after" ${s.after_hours?"checked":""}> <span><b>Patients</b> : me prévenir aussi en dehors des heures d'ouverture (soirs, week-ends, jours de fermeture)</span></label>
    <p class="hint">Décoché : les nouvelles demandes et les messages de patients arrivent à la réouverture.</p>
    <label class="chk2"><input type="checkbox" id="s-teamafter" ${s.team_after_hours!==false?"checked":""}> <span><b>Équipe</b> : recevoir aussi les messages et les tâches de mes collègues en dehors des heures d'ouverture</span></label>
    <p class="hint">Coché par défaut. Décoché : ils arrivent à la réouverture.</p>
    <label class="chk2"><input type="checkbox" id="s-taskmail" ${s.task_email!==false?"checked":""}> <span><b>Tâches</b> : recevoir aussi un e-mail quand un collègue me confie une tâche</span></label>
    <p class="hint">Coché par défaut. L'e-mail dit seulement qui vous a confié la tâche et pour quand, jamais son contenu. Rien pendant vos congés et absences.</p>
    <label class="chk2"><input type="checkbox" id="s-mail" ${s.by_email?"checked":""}> Aussi par e-mail</label>
    ${pushBlockHTML(true)}</section>
   ${S.me.provider_id?`<section class="card"><h3>Contact par les patients</h3>
    <label class="chk2"><input type="checkbox" id="s-direct" ${P.byId(S.me.provider_id)?.direct_contact!==false?"checked":""}> Les patients peuvent m'écrire directement</label>
    <p class="hint">Décoché : les questions, demandes de prescription, de rapport et les documents qui vous sont destinés arrivent d'abord au secrétariat, qui vous les transfère si nécessaire. Dans tous les cas, un patient qui dit ne vous avoir jamais consulté passe par le secrétariat.</p>
    <label class="fld">Demandes de rendez-vous qui me sont adressées<select id="s-rdv">${RDV_MODES.map(([v,t])=>`<option value="${v}" ${(P.byId(S.me.provider_id)?.rdv_mode||"secretariat")===v?"selected":""}>${t}</option>`).join("")}</select></label>
    <p class="hint">Seulement quand le patient dit vous avoir déjà consulté (sinon : toujours au secrétariat). « Directement chez moi » : vous fixez le créneau vous-même, ou vous transférez la demande au secrétariat.</p></section>`:""}
   <section class="card"><h3>Mes congés</h3>
    <p class="hint">Pendant chaque période, vous êtes automatiquement considéré(e) comme absent(e) : vous ne recevez plus aucune notification ni e-mail (sauf alertes de sécurité), les messages de vos collègues vous attendent dans l'app, et les demandes de patients vont au collègue choisi ci-dessous (ou au secrétariat si vous n'en choisissez pas)${S.me.provider_id?" et les patients qui vous écrivent reçoivent une réponse automatique avec votre date de retour":""}. Les patients voient vos dates d'absence, jamais le motif.</p>
    ${(S.leaves||[]).length?`<ul class="leavelist">${S.leaves.map(l=>`<li><span>Du <b>${fmtDate(l.starts+"T12:00")}</b> au <b>${fmtDate(l.ends+"T12:00")}</b> inclus</span><button type="button" class="linkbtn" data-lvdel="${l.id}">Supprimer</button></li>`).join("")}</ul>`:`<p class="hint">Aucun congé programmé.</p>`}
    <div class="pgrid"><label class="fld">Du<input type="date" id="lv-from" min="${todayISO()}"></label><label class="fld">Au (inclus)<input type="date" id="lv-to" min="${todayISO()}"></label></div>
    <div class="btnrow"><button type="button" class="btn ghost" id="lv-add">Ajouter cette période</button></div>
    ${S.me.provider_id?`<label class="chk2"><input type="checkbox" id="s-lvauto" ${s.leave_auto!==false?"checked":""}> Pendant mes congés, répondre automatiquement aux patients qui m'écrivent (avec ma date de retour)</label>`:""}
    <label class="fld">Pendant mes congés et absences, renvoyer mes notifications vers<select id="s-fw"><option value="">Ne pas renvoyer</option>${others.map(t=>`<option value="${t.id}" ${t.id===s.forward_to?"selected":""}>${esc((t.first_name||"")+" "+(t.last_name||""))} · ${ROLE_LABEL[t.role]}</option>`).join("")}</select></label>
   </section>
   <section class="card"><h3>Absence imprévue</h3>
    <label class="chk2"><input type="checkbox" id="s-away" ${s.away?"checked":""}> Je suis absent(e) maintenant (maladie, imprévu…)</label>
    <div id="s-awaybox" class="awaybox" ${s.away?"":"hidden"}>
     <label class="fld">Jusqu'au (inclus) — facultatif : l'absence s'arrête toute seule après cette date<input type="date" id="s-until" value="${s.away_until||""}"></label>
     ${S.me.provider_id?`<label class="chk2"><input type="checkbox" id="s-amsg" ${s.away_message?"checked":""}> Répondre automatiquement aux patients qui m'écrivent</label>
     <textarea id="s-msg" rows="5" maxlength="1000" ${s.away_message?"":"hidden"} aria-label="Message automatique">${esc(s.away_message||"")}</textarea>
     <p class="hint" id="s-msghint" ${s.away_message?"":"hidden"}>Envoyé une seule fois par conversation, signé « ${esc(provName(S.me.provider_id))} · message automatique ». Il ne compte pas comme une réponse : la demande reste à traiter.</p>`:""}
    </div></section>
   <div class="btnrow"><button class="btn" id="s-save">Enregistrer</button></div>
   <p class="hint">« Aussi par e-mail » : un résumé envoyé à votre adresse de connexion, sans nom de patient ni contenu médical.</p>
   ${versionHTML()}
  </div>`;
}
function awayDefaultText(u=$("#s-until")?.value, fwId=$("#s-fw")?.value){
  const fw=S.team.find(t=>t.id===fwId);
  const until=u?` jusqu'au ${new Date(u+"T12:00").toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long"})} inclus`:"";
  return `Bonjour,\nJe suis absent(e)${until}. Votre message a bien été reçu${fw?` et sera traité par ${(fw.first_name||"")+" "+(fw.last_name||"")}`:" et sera traité à mon retour"}.\nPour une question qui ne peut pas attendre, appelez le secrétariat au 02 781 18 75. Urgence vitale : 112.`;
}
function bindSettings(){
  bindPhotoCard(); bindPush(); bindTextSize(); bindTheme(); bindFlairSettings(); bindFaceIdCard(); bindTrustCard(); bindBdayCard();
  const dc=$("#s-direct"); if(dc) dc.onchange=async()=>{ const v=dc.checked;
    if(await run(()=>sb.rpc("set_my_direct_contact",{p_ok:v}),v?"Les patients peuvent vous écrire directement":"Les demandes passeront d'abord par le secrétariat")){ const pr=P.byId(S.me.provider_id); if(pr) pr.direct_contact=v; } else dc.checked=!v; };
  $("#lv-add").onclick=async()=>{ const f=$("#lv-from").value, t=$("#lv-to").value;
    if(!f||!t) return toast("Choisissez les deux dates.");
    if(t<f) return toast("La date de fin doit être après la date de début.");
    if(await run(()=>sb.rpc("add_my_leave",{p_starts:f,p_ends:t}),"Congé ajouté")){ await loadLeaves(); render(); } };
  $$("[data-lvdel]").forEach(b=>b.onclick=async()=>{ if(await run(()=>sb.rpc("delete_my_leave",{p_id:+b.dataset.lvdel}),"Congé supprimé")){ await loadLeaves(); render(); } });
  const rm=$("#s-rdv"); if(rm){ rm.dataset.prev=rm.value; rm.onchange=async()=>{ const v=rm.value;
    if(await run(()=>sb.rpc("set_my_rdv_mode",{p_mode:v}),"Enregistré")){ const pr=P.byId(S.me.provider_id); if(pr) pr.rdv_mode=v; rm.dataset.prev=v; } else rm.value=rm.dataset.prev; }; }
  const away=$("#s-away"), box=$("#s-awaybox"), am=$("#s-amsg"), msg=$("#s-msg"), hint=$("#s-msghint");
  if(msg) msg.dataset.auto=msg.value.trim()?"":"1";
  const fill=()=>{ if(msg&&msg.dataset.auto) msg.value=awayDefaultText(); };
  away.onchange=()=>{ box.hidden=!away.checked; };
  $("#s-until").onchange=fill; $("#s-fw").onchange=fill;
  if(am){ am.onchange=()=>{ msg.hidden=hint.hidden=!am.checked; if(am.checked){ if(!msg.value.trim()){ msg.dataset.auto="1"; fill(); } msg.focus(); } };
    msg.oninput=()=>{ msg.dataset.auto=""; }; }
  $("#s-save").onclick=async()=>{
    const row={user_id:S.me.id,haute:$("#s-haute").value,normale:$("#s-normale").value,by_email:$("#s-mail").checked,after_hours:$("#s-after").checked,...($("#s-lvauto")?{leave_auto:$("#s-lvauto").checked}:{}),
      away:away.checked,away_until:$("#s-until").value||null,forward_to:$("#s-fw").value||null,
      away_message:am&&am.checked&&msg.value.trim()?msg.value.trim():null};
    if(row.away&&!row.forward_to&&!row.away_message) return toast(am?"Choisissez un collègue, ou activez le message automatique.":"Choisissez le collègue qui recevra vos notifications.");
    if(row.away_until&&row.away_until<new Date().toISOString().slice(0,10)) return toast("La date de retour est déjà passée.");
    row.team_after_hours=$("#s-teamafter")?.checked!==false;
    row.task_email=$("#s-taskmail")?.checked!==false;
    let res=await sb.from("staff_settings").upsert(row);
    if(res.error&&/task_email/.test(JSON.stringify(res.error))){ delete row.task_email; res=await sb.from("staff_settings").upsert(row); }   // avant la migration 080
    if(res.error&&/team_after_hours/.test(JSON.stringify(res.error))){ delete row.team_after_hours; res=await sb.from("staff_settings").upsert(row); }   // avant la migration 063
    if(res.error){ toast(frError(res.error)); return; }
    toast("Enregistré"); S.settings={...(S.settings||{}),...row}; render();
  };
}

/* ---------- temps réel : les nouveaux messages arrivent instantanément ---------- */
let RT=null, rtTimer=null; const RTQ=new Set();
/* =====================================================================
   ORGANISATION (version 20261027a)
   Navigation par rubriques · Recherche · Agenda Rosa dans l'app ·
   Dessins de profil · Horaires des accueillantes · Caisse
   ===================================================================== */
const canOffice = () => !!S.me && (isDesk()||isGestion()||isAdmin());
const canManageOffice = () => !!S.me && (isGestion()||isAdmin());
SI.search='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
SI.clock='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
SI.euro='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/></svg>';
SI.more='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';
SI.flag='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>';
SI.dot='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor"/></svg>';
SI.pin='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 6 4 3v2H6v-2l4-3z"/></svg>';

/* ---------- navigation par rubriques ---------- */
/* ===================== Annuaire des correspondants ===================== */
const DIR_CATS=[["specialiste","🩺","Spécialistes"],["hopital","🏥","Hôpitaux"],["labo","🧪","Laboratoires"],["imagerie","🩻","Imagerie"],["kine","🤸","Kinés"],["infirmier","💉","Infirmiers à domicile"],["maison_repos","🏡","Maisons de repos"],["pharmacie","💊","Pharmacies"],["paramedical","🗣️","Paramédicaux"],["social","🤝","Social (CPAS, mutuelles…)"],["autre","📌","Autres"]];
const dirCat=k=>DIR_CATS.find(c=>c[0]===k)||DIR_CATS[DIR_CATS.length-1];
async function loadDirectory(){ const {data,error}=await sb.from("directory").select("*").order("name"); S.dirOk=!error; S.dir=error?[]:(data||[]); S.dirLoaded=true; }
const webHref=u=>/^https?:\/\//i.test(u)?u:"https://"+u;
// coordonnées d'un contact : liste [{k:"tel"|"mail"|"addr"|"fax"|"web", v:valeur, l:entité facultative}]
const DIR_K={tel:["📞","Téléphone",40,"tel"],mail:["✉️","E-mail",160,"email"],addr:["📍","Adresse",300,"text"],fax:["📠","Fax",40,"tel"],web:["🌐","Site internet",300,"url"]};
const DIR_ENT=["Hôpital","Clinique","Polyclinique","Cabinet privé","Secrétariat","Service","GSM","Privé","Domicile","Garde","Consultations"];
function dirCh(d){ if(Array.isArray(d.channels)&&d.channels.length) return d.channels.filter(c=>c&&DIR_K[c.k]&&(c.v||"").trim());
  return [["tel",d.phone],["tel",d.phone2],["fax",d.fax],["mail",d.email],["addr",d.address],["web",d.website]].filter(([,v])=>v&&String(v).trim()).map(([k,v])=>({k,v:String(v).trim(),l:""})); }
const dirChText=c=>`${DIR_K[c.k][1]}${c.l?` (${c.l})`:""} : ${c.v}`;
const dirText=d=>[d.name,[d.specialty,d.org].filter(Boolean).join(" · "),...dirCh(d).map(dirChText),d.note&&("Note : "+d.note)].filter(Boolean).join("\n");
function dirChLink(c){ const v=esc(c.v), l=c.l?`<em class="dirent">${esc(c.l)}</em>`:"";
  if(c.k==="tel") return `<a href="${telHref(c.v)}">📞 ${v}${l}</a>`;
  if(c.k==="mail") return `<a href="mailto:${v}">✉️ ${v}${l}</a>`;
  if(c.k==="addr") return `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.v)}" target="_blank" rel="noopener">📍 ${v}${l}</a>`;
  if(c.k==="web") return `<a href="${esc(webHref(c.v))}" target="_blank" rel="noopener">🌐 ${esc(c.v.replace(/^https?:\/\//i,"").replace(/\/$/,""))}${l}</a>`;
  return `<span>📠 ${v}${l}</span>`; }
function directoryHTML(){
  const tab=S.dirTab||"contacts", nB=(S.binder||[]).length;
  const head=`<div class="chead"><div><h1>📇 Annuaire</h1><p>Les correspondants du centre, les numéros utiles, les procédures et les documents de l'équipe. Visible par toute l'équipe, jamais par les patients.</p></div></div>
   <div class="seg dirtabs" role="group" aria-label="Partie de l'annuaire"><button type="button" data-dirtab="contacts" aria-pressed="${tab==="contacts"}">📇 Contacts${S.dirLoaded&&S.dirOk?` <i>${S.dir.length}</i>`:""}</button><button type="button" data-dirtab="binder" aria-pressed="${tab==="binder"}">📁 Classeur${nB?` <i>${nB}</i>`:""}</button></div>`;
  if(tab==="binder") return head+binderHTML(true);
  if(!S.dirLoaded) return head+`<p class="hint">Chargement…</p>`;
  if(!S.dirOk) return head+`<div class="err">Les contacts seront disponibles après la mise à jour de la base de données (migration 073).</div>`;
  const D=S.dirUi||(S.dirUi={cat:"",q:""}), F=S.dirForm;
  const q=norm(D.q||"").split(/\s+/).filter(Boolean);
  const L=S.dir.filter(d=>!D.cat||(D.cat==="fav"?d.favorite:d.category===D.cat))
    .filter(d=>!q.length||q.every(w=>norm(`${d.name} ${d.specialty||""} ${d.org||""} ${d.note||""} ${dirCh(d).map(c=>c.v+" "+(c.l||"")).join(" ")} ${dirCat(d.category)[2]}`).includes(w)))
    .sort((a,b)=>(b.favorite-a.favorite)||a.name.localeCompare(b.name,"fr"));
  const inB=q.length?(S.binder||[]).filter(b=>q.every(w=>norm(`${b.title} ${b.body||""} ${b.phone||""}`).includes(w))).length:0;
  const cnt=k=>S.dir.filter(d=>d.category===k).length;
  const inp=(id,l,v,ph)=>`<label class="fld">${l}<input type="text" id="${id}" maxlength="160" value="${esc(v||"")}" placeholder="${esc(ph)}"></label>`;
  const chRow=(c,i)=>`<div class="dirchr" data-chi="${i}">
      <select data-chk="${i}" aria-label="Type">${Object.entries(DIR_K).map(([k,[ic,l]])=>`<option value="${k}" ${c.k===k?"selected":""}>${ic} ${l}</option>`).join("")}</select>
      <input type="text" inputmode="${DIR_K[c.k][3]==="tel"?"tel":DIR_K[c.k][3]==="email"?"email":DIR_K[c.k][3]==="url"?"url":"text"}" data-chv="${i}" maxlength="${DIR_K[c.k][2]}" value="${esc(c.v||"")}" placeholder="${c.k==="addr"?"Rue, numéro, code postal, commune":c.k==="mail"?"nom@exemple.be":c.k==="web"?"www.exemple.be":"02 555 00 00"}" aria-label="${DIR_K[c.k][1]}">
      <input type="text" data-chl="${i}" list="dir-ent" maxlength="60" value="${esc(c.l||"")}" placeholder="Entité (facultatif) : hôpital, GSM…" aria-label="Entité">
      <button type="button" class="linkbtn tdel" data-chx="${i}" aria-label="Retirer">✕</button></div>`;
  const form=F?`<section class="card dirform"><h3>${F.id?"Modifier le contact":"Nouveau contact"}</h3>
    <div class="row2">${inp("dr-name","Nom",F.name,"Dr Claire Martin")}<label class="fld">Catégorie<select id="dr-cat">${DIR_CATS.map(([k,i,l])=>`<option value="${k}" ${F.category===k?"selected":""}>${i} ${l}</option>`).join("")}</select></label></div>
    <div class="row2">${inp("dr-spec","Spécialité ou fonction",F.specialty,"Cardiologue")}${inp("dr-org","Hôpital, cabinet, service",F.org,"CHU Saint-Pierre, cardiologie")}</div>
    <p class="fldl">Coordonnées</p>
    <p class="hint">Pour chaque numéro ou adresse, vous pouvez préciser l'entité (facultatif) : l'hôpital, la clinique, le cabinet privé, le GSM privé du prestataire…</p>
    <div class="dirchs">${F.ch.map(chRow).join("")||`<p class="hint">Aucune coordonnée pour l'instant.</p>`}</div>
    <datalist id="dir-ent">${DIR_ENT.map(e=>`<option value="${e}">`).join("")}</datalist>
    ${F.ch.length<20?`<div class="btnrow dirchadd"><button type="button" class="btn ghost" data-chadd="tel">＋ Téléphone</button><button type="button" class="btn ghost" data-chadd="mail">＋ E-mail</button><button type="button" class="btn ghost" data-chadd="addr">＋ Adresse</button><button type="button" class="btn ghost" data-chadd="fax">＋ Fax</button><button type="button" class="btn ghost" data-chadd="web">＋ Site</button></div>`:""}
    <label class="fld">Note (facultatif)<textarea id="dr-note" rows="3" maxlength="1000" placeholder="Ex. délai de rendez-vous 3 semaines, demander Nadia au secrétariat, reçoit via eHealthBox, consultations le mardi…">${esc(F.note||"")}</textarea></label>
    <label class="chk2"><input type="checkbox" id="dr-fav" ${F.favorite?"checked":""}> ⭐ Favori (affiché en premier)</label>
    <p class="hint">Visible par toute l'équipe, jamais par les patients.</p>
    <div class="btnrow"><button type="button" class="btn" id="dr-save">Enregistrer</button><button type="button" class="btn ghost" id="dr-x">Annuler</button></div></section>`:"";
  const card=d=>{ const c=dirCat(d.category); return `<article class="card dircard"><div class="dirh"><span class="dirico" aria-hidden="true">${c[1]}</span>
     <div class="dirt"><h3>${esc(d.name)}</h3><small>${esc([d.specialty,d.org].filter(Boolean).join(" · ")||c[2])}</small></div>
     <button type="button" class="dirstar" data-drfav="${d.id}" aria-pressed="${!!d.favorite}" title="${d.favorite?"Retirer des favoris":"Ajouter aux favoris"}" aria-label="Favori">${d.favorite?"★":"☆"}</button></div>
    <div class="dirl">${dirCh(d).map(dirChLink).join("")}</div>
    ${d.note?`<p class="dirnote">📝 ${esc(d.note)}</p>`:""}
    <div class="dirf"><small class="hint">${esc(c[2])} · modifié par ${esc(teamName(d.updated_by||d.created_by))} · ${fmt(d.updated_at)}</small><span><button type="button" class="linkbtn" data-drcopy="${d.id}">Copier</button><button type="button" class="linkbtn" data-dred="${d.id}">Modifier</button><button type="button" class="linkbtn tdel" data-drdel="${d.id}">Supprimer</button></span></div></article>`; };
  return head+`<div class="stktools"><input id="dr-q" type="search" class="pcq" placeholder="Rechercher : nom, spécialité, hôpital, commune…" value="${esc(D.q||"")}" aria-label="Rechercher dans l'annuaire">
     ${F?"":`<button type="button" class="btn" id="dr-new">＋ Ajouter</button>`}${S.dir.length?`<button type="button" class="btn ghost" id="dr-xlsx">⬇ Excel</button>`:""}</div>
   <div class="pchips dirchips"><button type="button" class="pchip" data-drcat="" aria-pressed="${!D.cat}">Tous <i>${S.dir.length}</i></button>${S.dir.some(d=>d.favorite)?`<button type="button" class="pchip" data-drcat="fav" aria-pressed="${D.cat==="fav"}">⭐ Favoris</button>`:""}${DIR_CATS.filter(([k])=>cnt(k)).map(([k,i,l])=>`<button type="button" class="pchip" data-drcat="${k}" aria-pressed="${D.cat===k}">${i} ${l} <i>${cnt(k)}</i></button>`).join("")}</div>
   ${inB?`<p class="hint dirinb">📁 ${inB} fiche${inB>1?"s":""} du classeur correspond${inB>1?"ent":""} aussi à votre recherche : <button type="button" class="linkbtn" id="dr-tob">voir dans le classeur</button></p>`:""}
   ${form}
   <div class="dirlist">${L.map(card).join("")||`<div class="empty">${q.length||D.cat?"Rien ne correspond.":"Aucun contact pour l'instant. Ajoutez le premier correspondant !"}</div>`}</div>`;
}
function dirXlsx(list=S.dir){
  const H=["Catégorie","Nom","Spécialité","Hôpital / cabinet","Téléphones","E-mails","Adresses","Fax","Sites","Note"];
  const col=(d,k)=>dirCh(d).filter(c=>c.k===k).map(c=>c.v+(c.l?` (${c.l})`:"")).join("\n");
  return xlsxTable("Annuaire",H,(list||[]).map(d=>[dirCat(d.category)[2],d.name,d.specialty,d.org,col(d,"tel"),col(d,"mail"),col(d,"addr"),col(d,"fax"),col(d,"web"),d.note]),[18,26,20,28,30,30,36,18,24,40]);
}
function bindDirectory(){
  $$("[data-dirtab]").forEach(b=>b.onclick=()=>{ S.dirTab=b.dataset.dirtab; if(S.dirTab==="binder"&&S.dirUi&&S.dirUi.q) S.bq=S.dirUi.q; render(); });
  if((S.dirTab||"contacts")==="binder"){ bindBinder(); return; }
  if(!S.dirLoaded){ if(!S.dirLoading){ S.dirLoading=true; loadDirectory().finally(()=>{ S.dirLoading=false; softRender("directory"); }); } return; }
  const D=S.dirUi||(S.dirUi={cat:"",q:""}), reload=async()=>{ await loadDirectory(); render(); };
  const dq=$("#dr-q"); if(dq){ let t; dq.oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ D.q=dq.value; render(); const n=$("#dr-q"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },250); }; }
  const tob=$("#dr-tob"); if(tob) tob.onclick=()=>{ S.dirTab="binder"; S.bq=D.q||""; S.bfilter="tout"; render(); };
  $$("[data-drcat]").forEach(b=>b.onclick=()=>{ D.cat=b.dataset.drcat; render(); });
  const nw=$("#dr-new"); if(nw) nw.onclick=()=>{ S.dirForm={category:D.cat&&D.cat!=="fav"?D.cat:"specialiste",ch:[{k:"tel",v:"",l:""}]}; render(); $("#dr-name")?.focus(); };
  const xl=$("#dr-xlsx"); if(xl) xl.onclick=()=>saveFile(buildXlsxBook([dirXlsx()]),`Annuaire CMPL ${todayISO()}.xlsx`);
  $$("[data-drcopy]").forEach(b=>b.onclick=()=>{ const d=S.dir.find(x=>x.id===+b.dataset.drcopy); if(d) copyText(dirText(d)); });
  $$("[data-dred]").forEach(b=>b.onclick=()=>{ const d=S.dir.find(x=>x.id===+b.dataset.dred); if(!d) return; S.dirForm={...d,ch:dirCh(d).map(c=>({k:c.k,v:c.v,l:c.l||""}))}; render(); scrollTo({top:0,behavior:"smooth"}); $("#dr-name")?.focus(); });
  $$("[data-drdel]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Supprimer ?")) return; if(await run(()=>sb.from("directory").delete().eq("id",+b.dataset.drdel),"Contact supprimé")) await reload(); });
  $$("[data-drfav]").forEach(b=>b.onclick=async()=>{ const d=S.dir.find(x=>x.id===+b.dataset.drfav); if(!d) return;
    const {error}=await sb.from("directory").update({favorite:!d.favorite}).eq("id",d.id); if(error) return toast(frError(error)); d.favorite=!d.favorite; render(); });
  const F=S.dirForm; if(!F) return;
  // garder ce qui est tapé quand la liste des coordonnées change
  const keep=()=>{ const v=id=>$(id)?.value; F.name=v("#dr-name"); F.category=v("#dr-cat"); F.specialty=v("#dr-spec"); F.org=v("#dr-org"); F.note=v("#dr-note"); F.favorite=$("#dr-fav")?.checked;
    F.ch=F.ch.map((c,i)=>({k:$(`[data-chk="${i}"]`)?.value||c.k,v:$(`[data-chv="${i}"]`)?.value??c.v,l:$(`[data-chl="${i}"]`)?.value??c.l})); };
  $$("[data-chadd]").forEach(b=>b.onclick=()=>{ keep(); F.ch.push({k:b.dataset.chadd,v:"",l:""}); render(); const n=$$("[data-chv]"); n[n.length-1]?.focus(); });
  $$("[data-chx]").forEach(b=>b.onclick=()=>{ keep(); F.ch.splice(+b.dataset.chx,1); render(); });
  $$("[data-chk]").forEach(b=>b.onchange=()=>{ keep(); render(); });
  const x=$("#dr-x"); if(x) x.onclick=()=>{ S.dirForm=null; render(); };
  const sv=$("#dr-save"); if(sv) sv.onclick=async()=>{ keep(); const t=v=>(v||"").trim()||null;
    const ch=F.ch.map(c=>({k:c.k,v:(c.v||"").trim().slice(0,DIR_K[c.k][2]),l:(c.l||"").trim().slice(0,60)})).filter(c=>c.v);
    const bad=ch.find(c=>c.k==="mail"&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.v)); if(bad) return toast(`Cet e-mail ne semble pas valide : ${bad.v}`);
    const first=(k,n=0)=>(ch.filter(c=>c.k===k)[n]||{}).v||null;
    // les anciennes colonnes restent remplies (premier numéro, premier e-mail…) pour l'export et la sauvegarde
    const row={name:t(F.name),category:F.category||"autre",specialty:t(F.specialty),org:t(F.org),phone:first("tel"),phone2:first("tel",1),fax:first("fax"),email:first("mail"),address:first("addr"),website:first("web"),note:t(F.note),favorite:!!F.favorite,updated_by:S.me.id,updated_at:new Date().toISOString(),channels:ch};
    if(!row.name) return toast("Indiquez le nom.");
    sv.disabled=true;
    const doSave=r=>F.id?sb.from("directory").update(r).eq("id",F.id):sb.from("directory").insert(r);
    let {error}=await doSave(row);
    if(error&&/channels/i.test(error.message||"")){ const {channels,...legacy}=row; ({error}=await doSave(legacy)); if(!error) toast("Enregistré. Les entités seront gardées après la mise à jour de la base de données (migration 074)."); }
    if(error){ toast(frError(error)); sv.disabled=false; return; }
    toast(F.id?"Contact modifié":"Contact ajouté à l'annuaire"); S.dirForm=null; await reload(); };
}
// feuille Excel simple : une ligne de titres puis les données
function xlsxTable(name, headers, rows, widths){
  const cells=new Map();
  headers.forEach((h,c)=>cells.set(`0,${c}`,{v:h,bold:true,fill:"#F3E7DA",border:true}));
  rows.forEach((r,i)=>r.forEach((v,c)=>cells.set(`${i+1},${c}`,{v:v==null?"":typeof v==="number"?v:String(v),border:true,wrap:typeof v==="string"&&v.length>40})));
  return [name,{cells,widths}];
}

/* ===================== Factures : suivi du paiement ===================== */
const invState=d=>{ if(d.kind!=="facture"||d.cancelled_at) return null; if(d.paid_at) return "paid"; const e=d.data?.echeance; return e&&e<todayISO()?"late":"wait"; };
const invUnpaid=()=>(S.offDocs||[]).filter(d=>{ const s=invState(d); return s==="wait"||s==="late"; });
function invBadge(d){ const s=invState(d); if(!s||S.invOk===false) return "";
  const e=d.data?.echeance, rem=d.reminded_at?` · rappel envoyé le ${fmtDate(d.reminded_at)}`:"";
  if(s==="paid") return ` · <b class="invst ok">✓ Payée le ${fmtDate(d.paid_at+"T12:00")}</b>${d.paid_note?` (${esc(d.paid_note)})`:""}`;
  if(s==="late") return ` · <b class="invst late">En retard · échéance ${fmtDate(e+"T12:00")}</b>${rem}`;
  return ` · <b class="invst wait">À payer${e?` avant le ${fmtDate(e+"T12:00")}`:""}</b>${rem}`; }
function invActs(d){ const s=invState(d); if(!s||S.invOk===false||!canOffice()) return "";
  return s==="paid"?`<button type="button" class="linkbtn" data-invunpay="${d.id}">Annuler le paiement</button>`
    :`<button type="button" class="mini" data-invpay="${d.id}">✓ Payée</button><button type="button" class="linkbtn" data-invrem="${d.id}">📄 Rappel</button>`; }
async function invReminderPdf(d){
  const C=ci(), e=d.data?.echeance, obj=d.data?.objet, today=new Date().toLocaleDateString("fr-BE",{day:"numeric",month:"long",year:"numeric"});
  const blocks=[{h:"Destinataire"},...String(d.party||"").split("\n").filter(Boolean).map(l=>({p:l})),{rule:true},
    {p:"Madame, Monsieur,"},
    {p:`Sauf erreur de notre part, la facture ${d.number} du ${fmtDate(d.doc_date+"T12:00")}${obj?` (${obj})`:""}, d'un montant de ${eur(d.amount)}, ${e?`arrivée à échéance le ${fmtDate(e+"T12:00")}, `:""}n'a pas encore été réglée.`},
    {p:`Nous vous remercions de bien vouloir effectuer le paiement dans les 15 jours, par virement sur le compte ${C.iban}${C.bic?` (BIC ${C.bic})`:""} au nom de ${C.societe}, avec la communication : ${d.number}.`},
    {p:"Si le paiement a été effectué entre-temps, merci de ne pas tenir compte de ce rappel."},
    {p:`Pour toute question : ${C.telephone} · ${C.email}.`},
    {p:"Avec nos salutations distinguées,"},
    {p:`L'administration du ${C.nom}`,bold:true}];
  return textPdf("Rappel de paiement",[`Anderlecht, le ${today}`,`Facture ${d.number} · ${eur(d.amount)}`],blocks,{footer:`${C.nom} · ${C.societe} · BCE ${C.bce} · IBAN ${C.iban}`});
}
function bindInvoices(){
  const I=S.inf;
  $$("[data-invpay]").forEach(b=>b.onclick=()=>{ I.pay=+b.dataset.invpay; render(); $("#ip-note")?.focus(); });
  const ix=$("#ip-x"); if(ix) ix.onclick=()=>{ I.pay=null; render(); };
  const ok=$("#ip-ok"); if(ok) ok.onclick=async()=>{ const day=$("#ip-date").value, note=$("#ip-note").value.trim();
    if(!day) return toast("Indiquez la date du paiement.");
    if(await run(()=>sb.rpc("set_invoice_paid",{p_id:I.pay,p_paid:day,p_note:note||null}),"Facture marquée payée ✓")){ const d=S.offDocs.find(x=>x.id===I.pay); if(d){ d.paid_at=day; d.paid_note=note||null; d.paid_by=S.me.id; } I.pay=null; render(); } };
  $$("[data-invunpay]").forEach(b=>b.onclick=async()=>{ if(!confirmInline(b,"Annuler le paiement ?")) return; const id=+b.dataset.invunpay;
    if(await run(()=>sb.rpc("set_invoice_paid",{p_id:id,p_paid:null,p_note:null}),"Paiement annulé")){ const d=S.offDocs.find(x=>x.id===id); if(d){ d.paid_at=null; d.paid_note=null; } render(); } });
  $$("[data-invrem]").forEach(b=>b.onclick=async()=>{ const d=S.offDocs.find(x=>x.id===+b.dataset.invrem); if(!d) return; b.disabled=true;
    try{ const blob=await invReminderPdf(d); await openPdf(blob,`Rappel ${d.number}.pdf`);
      const {error}=await sb.rpc("set_invoice_reminded",{p_id:d.id}); if(!error){ d.reminded_at=new Date().toISOString(); render(); } }
    catch(e){ console.error(e); toast("Le rappel n'a pas pu être créé."); } finally{ b.disabled=false; } });
}

/* ===================== Statistiques du mois (administrateur) ===================== */
const QUEUE_LABEL={secretariat:"Secrétariat",prestataires:"Prestataires",administration:"Administration"};
const ymOf=d=>d.slice(0,7);
const prevYm=ym=>{ const [y,m]=ym.split("-").map(Number); return m===1?`${y-1}-12`:`${y}-${String(m-1).padStart(2,"0")}`; };
async function loadStats(ym){
  S.stats=S.stats||{};
  const get=async k=>{ if(S.stats[k]) return; const {data,error}=await sb.rpc("month_stats",{p_month:k+"-01"}); S.stats[k]=error?{error:frError(error)}:data; };
  await Promise.all([get(ym),get(prevYm(ym))]);
}
function statsHTML(){
  const ym=S.statYm||(S.statYm=ymOf(todayISO())), cur=S.stats?.[ym], prev=S.stats?.[prevYm(ym)];
  const label=k=>new Date(k+"-15").toLocaleDateString("fr-BE",{month:"long",year:"numeric"});
  const head=`<div class="chead"><div><h1>📈 Statistiques du mois</h1><p>Combien de demandes, en combien de temps on répond, qui reçoit quoi… Des chiffres d'ensemble, sans aucun nom de patient.</p></div></div>
   <div class="stktools"><label class="fld stmonth">Mois<input type="month" id="st-month" value="${ym}" max="${ymOf(todayISO())}"></label>
   <button type="button" class="btn ghost" id="st-prev">‹ ${esc(label(prevYm(ym)))}</button>${ym<ymOf(todayISO())?`<button type="button" class="btn ghost" id="st-next">Mois suivant ›</button>`:""}</div>`;
  if(!cur) return head+`<p class="hint">Chargement…</p>`;
  if(cur.error) return head+`<div class="err">${/month_stats|function/i.test(cur.error)?"Les statistiques seront disponibles après la mise à jour de la base de données (migration 073).":esc(cur.error)}</div>`;
  const p=prev&&!prev.error?prev:null;
  const delta=(a,b,inv)=>{ if(b==null||a==null||!p) return ""; if(!b&&!a) return ""; const d=a-b; if(!d) return `<small class="stdl">= ${esc(label(prevYm(ym)).split(" ")[0])}</small>`;
    const good=inv?d<0:d>0; return `<small class="stdl ${good?"up":"down"}">${d>0?"▲":"▼"} ${Math.abs(d)%1?Math.abs(d).toFixed(1).replace(".",","):Math.abs(d)} vs ${esc(label(prevYm(ym)).split(" ")[0])}</small>`; };
  const pct=(a,b)=>b?Math.round(a/b*100):0;
  const hrs=h=>h==null?"—":h<1?`${Math.round(h*60)} min`:h<48?`${String(h).replace(".",",")} h`:`${Math.round(h/24)} j`;
  const tile=(ic,v,l,dl="")=>`<div class="sttile"><span aria-hidden="true">${ic}</span><b>${v}</b><small>${l}</small>${dl}</div>`;
  const onTime=cur.requests?100-pct(cur.late,cur.requests):null;
  const bars=(obj,lab)=>{ const E=Object.entries(obj||{}).sort((a,b)=>b[1]-a[1]); const mx=Math.max(1,...E.map(e=>e[1]));
    return E.length?E.map(([k,n])=>`<div class="stbar"><span class="stbl">${esc(lab(k))}</span><span class="stbt"><i style="width:${Math.round(n/mx*100)}%"></i></span><b>${n}</b></div>`).join(""):`<p class="hint">Rien ce mois-ci.</p>`; };
  const hours=Array.from({length:24},(_,h)=>cur.hours?.[h]||0), hmx=Math.max(1,...hours);
  const WD=["","Lun","Mar","Mer","Jeu","Ven","Sam","Dim"], wds=[1,2,3,4,5,6,7].map(d=>cur.weekdays?.[d]||0), wmx=Math.max(1,...wds);
  return head+`<div class="sttiles">
     ${tile("📥",cur.requests,"demandes reçues",delta(cur.requests,p?.requests))}
     ${tile("⏱️",hrs(cur.median_hours),"délai de 1re réponse (médiane)",delta(cur.median_hours,p?.median_hours,true))}
     ${tile("✅",onTime==null?"—":onTime+" %","dans le délai annoncé",p&&p.requests?delta(onTime,100-pct(p.late,p.requests)):"")}
     ${tile("👥",cur.patients_active,"patients différents",delta(cur.patients_active,p?.patients_active))}
     ${tile("🆕",cur.new_accounts,"nouveaux comptes patients",delta(cur.new_accounts,p?.new_accounts))}
     ${tile("💬",cur.staff_messages,`messages de l'équipe · ${cur.patient_messages} des patients${cur.staff_started?` · ${cur.staff_started} conversation${cur.staff_started>1?"s":""} ouverte${cur.staff_started>1?"s":""} par l'équipe`:""}`,delta(cur.staff_messages,p?.staff_messages))}
     ${tile("☑️",`${cur.tasks_done}/${cur.tasks_created}`,"tâches faites / créées")}
     ${tile("📄",eur(cur.invoices_total),`${cur.invoices} facture${cur.invoices>1?"s":""} · reçus ${eur(cur.receipts_total)}`)}
   </div>
   <div class="stcols">
     <section class="card"><h3>Par type de demande</h3>${bars(cur.by_type,k=>TYPES[k]?.label||k)}</section>
     <section class="card"><h3>Par destinataire</h3>${bars(Object.fromEntries((cur.by_provider||[]).map(x=>[x.provider,x.n])),k=>k)}
       <h3 style="margin-top:14px">Par file</h3>${bars(cur.by_queue,k=>QUEUE_LABEL[k]||k)}</section>
     <section class="card"><h3>Quand les patients écrivent</h3>
       <div class="sthours" role="img" aria-label="Demandes par heure de la journée">${hours.map((n,h)=>`<span title="${h} h : ${n}"><i style="height:${Math.round(n/hmx*100)}%"></i><small>${h%3===0?h:""}</small></span>`).join("")}</div>
       <div class="stwd">${wds.map((n,i)=>`<div class="stbar"><span class="stbl">${WD[i+1]}</span><span class="stbt"><i style="width:${Math.round(n/wmx*100)}%"></i></span><b>${n}</b></div>`).join("")}</div></section>
   </div>
   <p class="hint">Délai de 1re réponse : temps entre l'envoi de la demande et le premier message écrit par l'équipe (les messages automatiques ne comptent pas). « Dans le délai annoncé » : demandes auxquelles on a répondu avant l'échéance (24 h / 72 h).</p>`;
}
function bindStats(){
  const ym=S.statYm||(S.statYm=ymOf(todayISO()));
  const go=k=>{ if(!k||k>ymOf(todayISO())) return; S.statYm=k; render(); };
  if(!S.stats?.[ym]&&!S.statLoading){ S.statLoading=true; loadStats(ym).finally(()=>{ S.statLoading=false; softRender("stats"); }); }
  const m=$("#st-month"); if(m) m.onchange=()=>go(m.value);
  const pv=$("#st-prev"); if(pv) pv.onclick=()=>go(prevYm(ym));
  const nx=$("#st-next"); if(nx) nx.onclick=()=>{ const [y,mm]=ym.split("-").map(Number); go(mm===12?`${y+1}-01`:`${y}-${String(mm+1).padStart(2,"0")}`); };
}

/* ===================== Journal des accès et sauvegarde (administrateur) ===================== */
const AUDIT_LABEL={lecture:"a ouvert une demande",message:"a écrit dans une conversation",message_initie:"a écrit en premier à un patient",envoi:"a envoyé une demande",cloture:"a classé une demande",reouverture:"a rouvert une demande",reouverture_patient:"a rouvert sa demande",prise_en_charge:"a pris une demande en charge",transfert:"a transféré une demande",patient_prevenu_vu:"a prévenu le patient (demande vue)",patient_prevenu_transfert:"a prévenu le patient d'un transfert",priorite:"a changé une priorité",fiche_creee:"a créé une fiche patient",fiche_reliee:"a relié une fiche à un compte",fiche_supprimee:"a supprimé une fiche patient",fiche_invitation:"a invité un patient à créer son compte",statut_compte:"a changé le statut d'un compte",statut_enfant:"a changé le statut d'un enfant",enfant_ajoute:"a ajouté un enfant",enfant_retire:"a retiré un enfant",invitation_famille:"a invité un membre de la famille",famille_rejointe:"a rejoint une famille",famille_quittee:"a quitté une famille",suppression_compte:"a supprimé un compte",role:"a changé un rôle",administrateur:"a changé des droits administrateur",annonce:"a publié une annonce",pause_notifications:"a mis ses notifications en pause",tache_patient:"a créé une tâche liée à un patient",liste_attente_ajout:"a ajouté un patient en liste d'attente",consentement_annonces:"a changé son choix d'actualités",conservation_automatique:"conservation automatique",effacement_automatique:"effacement automatique"};
const JR_KINDS=[["all","Tout"],["conv","Conversations"],["acc","Comptes et fiches"],["mdp","Mots de passe"],["docs","Reçus et factures"]];
const jrKind=a=>/^(lecture|message|message_initie|envoi|cloture|reouverture|reouverture_patient|prise_en_charge|transfert|patient_prevenu_vu|patient_prevenu_transfert|priorite)$/.test(a)?"conv":"acc";
const UUIDRE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function loadJournal(){
  const since=new Date(Date.now()-90*864e5).toISOString();
  const [a,s,d]=await Promise.all([
    sb.from("audit_log").select("id,actor_id,action,request_id,detail,at").gte("at",since).order("at",{ascending:false}).limit(3000),
    sb.from("office_secret_log").select("secret_id,label,user_id,action,at").gte("at",since).order("at",{ascending:false}).limit(1000),
    S.offDocs?Promise.resolve({data:S.offDocs}):sb.from("office_docs").select("id,kind,number,party,amount,created_by,created_at,cancelled_at,cancelled_by,cancel_reason").order("created_at",{ascending:false}).limit(500)]);
  S.jrOk=!a.error;
  const rows=[];
  for(const r of a.data||[]) rows.push({at:r.at,who:r.actor_id,kind:jrKind(r.action),what:AUDIT_LABEL[r.action]||r.action.replace(/_/g," "),req:r.request_id,detail:r.detail});
  for(const r of s.data||[]) rows.push({at:r.at,who:r.user_id,kind:"mdp",what:`a ${r.action} le mot de passe`,txt:r.label});
  for(const r of d.data||[]){ if(r.created_at&&r.created_at>=since) rows.push({at:r.created_at,who:r.created_by,kind:"docs",what:`a créé ${r.kind==="recu"?"le reçu":"la facture"}`,txt:`${r.number} · ${eur(r.amount)}`});
    if(r.cancelled_at&&r.cancelled_at>=since) rows.push({at:r.cancelled_at,who:r.cancelled_by,kind:"docs",what:`a annulé ${r.kind==="recu"?"le reçu":"la facture"}`,txt:`${r.number}${r.cancel_reason?" · "+r.cancel_reason:""}`}); }
  rows.sort((x,y)=>y.at<x.at?-1:1);
  // noms des personnes qui ne font pas partie de l'équipe (patients)
  const ids=[...new Set(rows.flatMap(r=>[r.who,...Object.values(r.detail||{}).filter(v=>typeof v==="string"&&UUIDRE.test(v))]).filter(id=>id&&!S.team.some(t=>t.id===id)&&!S.profiles[id]))];
  for(let i=0;i<ids.length;i+=100){ const {data}=await sb.from("profiles").select("id,first_name,last_name").in("id",ids.slice(i,i+100)); for(const p of data||[]) S.profiles[p.id]={...(S.profiles[p.id]||{}),...p}; }
  S.journal=rows; S.jrLoaded=true;
}
const jrName=id=>{ if(!id) return "Le système"; if(S.team.some(t=>t.id===id)||id===S.me.id) return teamName(id)==="moi"?`${S.me.first_name||""} ${S.me.last_name||""}`.trim()||"moi":teamName(id); const p=S.profiles[id]; return p?`${p.first_name||""} ${p.last_name||""}`.trim()||"Patient":"Patient"; };
function jrDetail(r){ if(r.txt) return r.txt; const D=r.detail||{}, out=[];
  for(const [k,v] of Object.entries(D)){ if(v==null||v==="") continue; if(typeof v==="string"&&UUIDRE.test(v)){ out.push(jrName(v)); continue; } if(typeof v==="object") continue; out.push(`${k.replace(/_/g," ")} : ${v}`); }
  return out.join(" · "); }
function journalRows(){ const J=S.jrUi||(S.jrUi={kind:"all",who:"",q:""}), q=norm(J.q||"").split(/\s+/).filter(Boolean);
  return (S.journal||[]).filter(r=>J.kind==="all"||r.kind===J.kind).filter(r=>!J.who||r.who===J.who).filter(r=>!q.length||q.every(w=>norm(`${jrName(r.who)} ${r.what} ${jrDetail(r)} ${r.req||""}`).includes(w))); }
function journalHTML(){
  const head=`<div class="chead"><div><h1>🛡️ Journal et sauvegarde</h1><p>Qui a fait quoi ces 3 derniers mois (ouvertures de demandes, messages, comptes, mots de passe, reçus et factures), et la sauvegarde mensuelle des données du centre.</p></div></div>`;
  const backup=`<section class="card jrbk"><h3>💾 Sauvegarde mensuelle</h3>
     <p>Un fichier Excel avec les patients, les enfants, les fiches sans compte, les pages patients (adresses et contacts), l'annuaire, les tâches, les reçus et factures et l'équipe. <b>Les conversations ne sont pas incluses</b> : ce qui doit rester au dossier est déjà reporté dans CareConnect.</p>
     <p class="warn">⚠️ Ce fichier contient des données personnelles de patients. Enregistrez-le uniquement sur un ordinateur du centre protégé par mot de passe (ou une clé USB chiffrée), jamais sur un ordinateur partagé, ni par e-mail. Supprimez les anciennes sauvegardes de plus d'un an.</p>
     <div class="btnrow"><button type="button" class="btn" id="bk-go">⬇ Télécharger la sauvegarde</button>${S.bkLast?`<small class="hint">Dernière sauvegarde sur cet appareil : ${fmt(S.bkLast)}</small>`:""}</div>
     <p class="hint">Un rappel (notification) est envoyé aux administrateurs le 1er de chaque mois.</p></section>`;
  if(!S.jrLoaded) return head+backup+`<p class="hint">Chargement du journal…</p>`;
  if(!S.jrOk) return head+backup+`<div class="err">Le journal n'a pas pu être chargé.</div>`;
  const J=S.jrUi||(S.jrUi={kind:"all",who:"",q:""}), R=journalRows(), shown=R.slice(0,J.more?2000:200);
  const people=[...new Set((S.journal||[]).map(r=>r.who).filter(Boolean))].map(id=>[id,jrName(id)]).sort((a,b)=>a[1].localeCompare(b[1],"fr"));
  let day="";
  return head+backup+`<section class="card jrcard"><h3>📜 Journal des accès <small class="hint">(${R.length} ligne${R.length>1?"s":""})</small></h3>
   <div class="stktools"><input id="jr-q" type="search" class="pcq" placeholder="Rechercher : nom, action, n° de demande…" value="${esc(J.q||"")}" aria-label="Rechercher dans le journal">
     <select id="jr-who" aria-label="Personne"><option value="">Tout le monde</option>${people.map(([id,n])=>`<option value="${id}" ${J.who===id?"selected":""}>${esc(n)}</option>`).join("")}</select>
     <button type="button" class="btn ghost" id="jr-xlsx">⬇ Excel</button></div>
   <div class="pchips">${JR_KINDS.map(([k,l])=>`<button type="button" class="pchip" data-jrk="${k}" aria-pressed="${J.kind===k}">${l}</button>`).join("")}</div>
   <div class="jrlist">${shown.map(r=>{ const d=new Date(r.at).toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long"}); const sep=d!==day?(day=d,`<div class="jrday">${esc(d)}</div>`):"";
     const det=jrDetail(r);
     return sep+`<div class="jrrow jr-${r.kind}"><span class="jrt">${new Date(r.at).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"})}</span><span class="jrx"><b>${esc(jrName(r.who))}</b> ${esc(r.what)}${r.req?` <button type="button" class="linkbtn" data-jrreq="${r.req}">(n° ${r.req})</button>`:""}${det?`<small>${esc(det)}</small>`:""}</span></div>`; }).join("")||`<div class="empty">Rien ne correspond.</div>`}</div>
   ${R.length>shown.length?`<button type="button" class="btn ghost" id="jr-more">Afficher tout (${R.length})</button>`:""}</section>`;
}
async function backupXlsx(){
  const all=async(t,cols,order)=>{ const out=[]; for(let i=0;i<50000;i+=1000){ let q=sb.from(t).select(cols).range(i,i+999); if(order) q=q.order(order); const {data,error}=await q; if(error) return {error}; out.push(...(data||[])); if(!data||data.length<1000) break; } return {data:out}; };
  const [pt,ch,rc,pi,dr,tk,od]=await Promise.all([
    all("profiles","id,first_name,last_name,birth_date,phone,lang,status,created_at,extra_contacts,contact_note","last_name"),
    all("children","id,first_name,last_name,birth_date,status,created_by,created_at,removed_at","last_name"),
    all("patient_records","*","last_name"),
    all("patient_info","*"),
    all("directory","*","name"),
    all("tasks","*","created_at"),
    all("office_docs","id,kind,number,doc_date,party,amount,method,data,created_by,cancelled_at,cancel_reason,paid_at,paid_note","created_at").then(r=>r.error?all("office_docs","id,kind,number,doc_date,party,amount,method,data,created_by,cancelled_at,cancel_reason","created_at"):r)]);
  const pts=(pt.data||[]).filter(p=>!S.team.some(t=>t.id===p.id));
  const pname=id=>{ const p=(pt.data||[]).find(x=>x.id===id); return p?`${p.first_name||""} ${p.last_name||""}`.trim():""; };
  const cname=id=>{ const c=(ch.data||[]).find(x=>x.id===id); return c?`${c.first_name||""} ${c.last_name||""}`.trim():""; };
  const rname=id=>{ const r=(rc.data||[]).find(x=>x.id===id); return r?`${r.first_name||""} ${r.last_name||""}`.trim():""; };
  const d10=v=>v?String(v).slice(0,10):"";
  const contacts=l=>(Array.isArray(l)?l:[]).map(c=>[c.role||c.lien,c.name||c.nom,c.phone||c.tel,c.email,c.note].filter(Boolean).join(" · ")).filter(Boolean).join("\n");
  const sheets=[
    xlsxTable("Patients",["Nom","Prénom","Naissance","Téléphone","Langue","Statut","Inscrit le","Autres contacts","Infos pratiques"],
      pts.map(p=>[p.last_name,p.first_name,d10(p.birth_date),p.phone,p.lang,p.status,d10(p.created_at),contacts(p.extra_contacts),p.contact_note]),[20,18,12,16,8,10,12,36,36]),
    xlsxTable("Enfants",["Nom","Prénom","Naissance","Statut","Parent","Ajouté le"],(ch.data||[]).filter(c=>!c.removed_at).map(c=>[c.last_name,c.first_name,d10(c.birth_date),c.status,pname(c.created_by),d10(c.created_at)]),[20,18,12,10,26,12]),
    ...(rc.error?[]:[xlsxTable("Fiches sans compte",["Nom","Prénom","Naissance","Téléphone","Créée le"],(rc.data||[]).map(r=>[r.last_name,r.first_name,d10(r.birth_date),r.phone,d10(r.created_at)]),[20,18,12,16,12])]),
    ...(pi.error?[]:[xlsxTable("Pages patients",["Patient","Rue","Code postal","Commune","Infos pratiques","Contacts utiles","Modifié le"],
      (pi.data||[]).map(i=>[i.patient_id?pname(i.patient_id):i.child_id?cname(i.child_id):rname(i.record_id),i.street,i.postal_code,i.city,i.note,contacts(i.contacts),d10(i.updated_at)]),[26,30,10,16,40,40,12])]),
    ...(dr.error?[]:[dirXlsx(dr.data)]),
    ...(tk.error?[]:[xlsxTable("Tâches",["Titre","Pour","Échéance","Priorité","Créée le","Faite le","Patient"],
      (tk.data||[]).map(t=>[t.title,t.assigned_to?teamName(t.assigned_to):t.assigned_group||"Tous",d10(t.due_date),t.priority||"",d10(t.created_at),d10(t.done_at),t.patient_id?pname(t.patient_id):t.child_id?cname(t.child_id):t.record_id?rname(t.record_id):""]),[40,18,12,10,12,12,24])]),
    ...(od.error?[]:[xlsxTable("Reçus et factures",["Numéro","Date","Type","Destinataire","Montant","Paiement","Échéance","Payée le","Annulé","Créé par"],
      (od.data||[]).map(d=>[d.number,d.doc_date,d.kind==="recu"?"Reçu":"Facture",String(d.party||"").split("\n")[0],Number(d.amount)||0,d.method||"",d.data?.echeance||"",d.paid_at||"",d.cancelled_at?`Oui · ${d.cancel_reason||""}`:"",teamName(d.created_by)]),[14,12,9,32,10,12,12,12,24,18])]),
    xlsxTable("Équipe",["Nom","Prénom","Rôle","Statut","Admin"],S.team.map(t=>[t.last_name,t.first_name,ROLE_LABEL[t.role]||t.role,t.status,t.is_admin?"oui":""]),[20,18,16,10,8])];
  if(pt.error) throw new Error(frError(pt.error));
  return buildXlsxBook(sheets);
}
function bindJournal(){
  if(!S.jrLoaded&&!S.jrLoading){ S.jrLoading=true; loadJournal().catch(e=>{ console.error(e); S.jrOk=false; S.jrLoaded=true; }).finally(()=>{ S.jrLoading=false; softRender("journal"); }); }
  try{ if(S.bkLast===undefined) S.bkLast=localStorage.getItem("cmpl_backup_at")||null; }catch(e){ S.bkLast=null; }
  const J=S.jrUi||(S.jrUi={kind:"all",who:"",q:""});
  const q=$("#jr-q"); if(q){ let t; q.oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ J.q=q.value; render(); const n=$("#jr-q"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },250); }; }
  const w=$("#jr-who"); if(w) w.onchange=()=>{ J.who=w.value; render(); };
  $$("[data-jrk]").forEach(b=>b.onclick=()=>{ J.kind=b.dataset.jrk; render(); });
  const mo=$("#jr-more"); if(mo) mo.onclick=()=>{ J.more=true; render(); };
  $$("[data-jrreq]").forEach(b=>b.onclick=()=>{ const id=+b.dataset.jrreq; if(!S.reqs.some(r=>r.id===id)) return toast("Cette demande n'est plus dans la liste (classée depuis longtemps ou effacée).");
    const r=S.reqs.find(x=>x.id===id); S.archive=r.status==="traite"; S.sel=id; S.cscreen="inbox"; render(); });
  const x=$("#jr-xlsx"); if(x) x.onclick=()=>{ const R=journalRows();
    saveFile(buildXlsxBook([xlsxTable("Journal",["Date","Heure","Personne","Action","Demande","Détail"],R.map(r=>{ const d=new Date(r.at); return [d.toLocaleDateString(LOC),d.toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"}),jrName(r.who),r.what,r.req||"",jrDetail(r)]; }),[12,8,24,40,10,50])]),`Journal CMPL ${todayISO()}.xlsx`); };
  const bk=$("#bk-go"); if(bk) bk.onclick=async()=>{ bk.disabled=true; const old=bk.textContent; bk.textContent="Préparation…";
    try{ const blob=await backupXlsx(); await saveFile(blob,`Sauvegarde CMPL ${todayISO()}.xlsx`); S.bkLast=new Date().toISOString(); try{ localStorage.setItem("cmpl_backup_at",S.bkLast); }catch(e){} toast("Sauvegarde téléchargée 💾"); render(); }
    catch(e){ console.error(e); toast("La sauvegarde n'a pas pu être préparée : "+(e.message||e)); bk.disabled=false; bk.textContent=old; } };
}

function navGroups(){
  const nIn=S.reqs.filter(awaitingStaff).length;
  const G=[
   {h:"Patients",it:[
     {cs:"dash",ic:SI.dash,t:"Tableau de bord"},
     {cs:"inbox",ic:SI.inbox,t:"Demandes",n:nIn,hot:myUrgent().length},
     {cs:"compose",ic:SI.pen,t:"Écrire à un patient"},
     {cs:"patients",ic:IC.user,t:"Fiches patients"},
     ...(isGPme()?[{cs:"visits",ic:SI.house,t:"Visites à domicile"}]:[]),
     {cs:"waitlist",ic:SI.hourglass,t:"Listes d'attente"},
     ...(isAdmin()?[{cs:"accounts",ic:SI.ucheck,t:"Comptes à valider",n:S.pending.length+(S.pendingKids||[]).length}]:[])]},
   {h:"Équipe",it:[
     {cs:"messages",ic:SI.chat,t:"Messages",n:teamUnread()},
     ...(S.casesOk?[{cs:"cases",ic:SI.handover,t:"Discussions de cas",n:casesUnread()}]:[]),
     {cs:"tasks",ic:SI.tasks,t:"Tâches",n:myTasks().length},
     {cs:"handovers",ic:SI.handover,t:"Transmissions",n:hoUnread().length},
     {cs:"meetings",ic:SI.meet,t:"Réunions"},
     {cs:"polls",ic:SI.poll,t:"Sondages",n:(S.polls||[]).filter(p=>pollOpen(p)&&!S.pvotes[p.id]).length},
     ...(pauseOn()?[{cs:"pause",ic:SI.coffee,t:"Pause café"}]:[]),
     {cs:"leaves",ic:SI.cal,t:"Congés"},
     ...(isAdmin()||isGestion()?[{cs:"team",ic:SI.team,t:"Comptes de l'équipe"}]:[])]},
   {h:"Secrétariat",it:[
     {cs:"desk",ic:SI.phone,t:"Accueil",n:isDesk()?deskTodayCount():0},
     ...(canLab()?[{cs:"labo",ic:SI.tube,t:"Prélèvements",n:labOpen()?labSummary().oui:0}]:[]),
     {cs:"infos",ic:SI.idcard,t:"Infos et documents"},
     {cs:"directory",ic:SI.contacts,t:"Annuaire"},
     {cs:"rooms",ic:SI.door,t:"Locaux"},
     {cs:"checklists",ic:SI.checks,t:"Checklists",n:clAlerts().length},
     ...(canOffice()?[{cs:"hours",ic:SI.clock,t:"Horaires"},{cs:"cash",ic:SI.euro,t:"Caisse"}]:[])]},
   {h:"Le centre",it:[
     ...(canPub()?[{cs:"news",ic:SI.news||IC.news,t:"Actualités"}]:[]),
     {cs:"fiches",ic:IC.doc,t:"Fiches conseils"},
     {cs:"inventory",ic:SI.box,t:"Inventaire",n:invOpen()},
     {cs:"equip",ic:SI.pin,t:"Où est le matériel"},
     ...(isAdmin()?[{cs:"annonces",ic:SI.mega,t:"Annonces"},{cs:"feedback",ic:SI.idea,t:"Suggestions",n:fbNew()},{cs:"stats",ic:SI.stats,t:"Statistiques"},{cs:"journal",ic:SI.shield,t:"Journal et sauvegarde"}]:[])]}];
  return G;
}
const ME_SCREENS=["settings","help","templates"];
function staffNavHTML(sc){
  const G=navGroups();
  const av=AV.get(S.me.id)?avatarHTML(AV.get(S.me.id),"",36):`<span class="avl">${esc((S.me.first_name||"?").slice(0,1).toUpperCase())}</span>`;
  const who=`${esc([S.me.first_name,S.me.last_name].filter(Boolean).join(" ")||"")}`;
  const item=x=>`<button class="sitem" data-cs="${x.cs}" aria-current="${sc===x.cs?"page":"false"}">${x.ic}<span>${x.t}</span>${x.hot?`<span class="sn hot" title="${x.hot} prioritaire${x.hot>1?"s":""}">🔴 ${x.n}</span>`:badge(x.n)}</button>`;
  const ddItem=x=>`<button role="menuitem" class="ddi" data-cs="${x.cs}" aria-current="${sc===x.cs?"page":"false"}">${x.ic}<span>${x.t}</span>${badge(x.n)}</button>`;
  const rosaBtn=cls=>`<button type="button" class="${cls}" data-rosa>${SI.cal}<span>Agenda Rosa</span>${SI.ext}</button>`;
  const meMenu=`<div class="dd ddme" id="dd-me" hidden role="menu" aria-label="Mon compte"><p class="ddwho"><b>${who}</b>${ROLE_LABEL[S.me.role]}${S.me.provider_id?` · ${esc(provName(S.me.provider_id))}`:""}</p>
     <button role="menuitem" class="ddi" data-cs="settings">${IC.bell}<span>Mon profil et notifications</span></button>
     <button role="menuitem" class="ddi" data-cs="templates">${SI.tpl}<span>Mes réponses types</span></button>
     <button role="menuitem" class="ddi" data-cs="help">${IC.help}<span>Aide</span></button>
     <button role="menuitem" class="ddi" id="dd-fb">${SI.idea}<span>Une idée ou un problème ?</span></button>
     <hr><button role="menuitem" class="ddi" id="logout">${SI.out}<span>Se déconnecter</span></button></div>`;
  // « Plus » sur téléphone : tout, rangé par rubriques
  const more=`<div class="dd ddmore" id="dd-more" hidden role="menu" aria-label="Toutes les rubriques">${G.map(g=>`<p class="ddsec">${g.h}</p>${g.it.filter(x=>!["inbox","messages","compose"].includes(x.cs)).map(ddItem).join("")}`).join("")}
     <hr>${rosaBtn("ddi ddrosa")}</div>`;
  const inMore=G.some(g=>g.it.some(x=>x.cs===sc&&!["inbox","messages","compose","tasks"].includes(x.cs)));
  const nMore=G.reduce((t,g)=>t+g.it.filter(x=>!["inbox","messages","compose","tasks"].includes(x.cs)).reduce((u,x)=>u+(x.n||0),0),0);
  return `<aside class="sside" aria-label="Navigation de l'équipe">
    <div class="sshead">${BRAND}</div>
    <div class="ssrow"><button type="button" class="ssearch" data-search>${SI.search}<span>Rechercher</span><kbd>${/Mac/.test(navigator.platform)?"⌘":"Ctrl"} K</kbd></button><button type="button" class="svoice" data-voice aria-label="Commande vocale" title="Commande vocale">${IC.mic}</button></div>
    <nav class="sgroups">${G.map(g=>`<p class="sgh">${g.h}</p>${g.it.map(item).join("")}`).join("")}</nav>
    <div class="sfoot">${rosaBtn("sitem srosa2")}${stripOK()?`<button type="button" class="sitem srosa2" data-strip aria-pressed="${!!STRIP.win}">${SI.inbox}<span>${STRIP.win?"Fermer la bande flottante":"Bande flottante"}</span></button>`:""}${availBtnHTML()}
     <button type="button" class="sme" data-dd="dd-me" aria-current="${ME_SCREENS.includes(sc)?"page":"false"}" aria-haspopup="true">${av}<span><b>${who}</b><small>${ROLE_LABEL[S.me.role]}</small></span></button></div>
   </aside>
   <header class="top stop"><button type="button" class="brandbtn" data-cs="dash" aria-label="Tableau de bord" aria-current="${sc==="dash"?"page":"false"}">${BRAND}</button><div class="sact">
     <button type="button" class="iconbtn" data-voice aria-label="Commande vocale">${IC.mic}</button>
     <button type="button" class="iconbtn" data-search aria-label="Rechercher">${SI.search}</button>
     ${availBtnHTML()}
     <button class="savbtn" data-dd="dd-me" aria-label="Mon compte : ${who}" aria-current="${ME_SCREENS.includes(sc)?"page":"false"}">${av}</button></div>
   </header>
   ${meMenu}${more}
   <nav class="sbar" aria-label="Navigation de l'équipe">
    <button data-cs="inbox" aria-current="${sc==="inbox"?"page":"false"}">${SI.inbox}<span>Demandes</span>${myUrgent().length?`<span class="sn hot">${S.reqs.filter(awaitingStaff).length}</span>`:badge(S.reqs.filter(awaitingStaff).length)}</button>
    <button data-cs="messages" aria-current="${sc==="messages"?"page":"false"}">${SI.chat}<span>Messages</span>${badge(teamUnread())}</button>
    <button class="sfab" data-cs="compose" aria-current="${sc==="compose"?"page":"false"}"><i>${SI.pen}</i><span>Écrire</span></button>
    <button data-cs="tasks" aria-current="${sc==="tasks"?"page":"false"}">${SI.tasks}<span>Tâches</span>${badge(myTasks().length)}</button>
    <button data-dd="dd-more" aria-current="${inMore?"page":"false"}">${SI.more}<span>Plus</span>${badge(nMore)}</button>
   </nav><div class="ddback" hidden></div>`;
}

/* ---------- Agenda Rosa : dans l'app (fenêtre intégrée) ou à côté (ordinateur) ---------- */
let rosaWin=null;
async function openRosa(){
  closeDD();
  if(IS_NATIVE){
    const br=capPlugin("Browser",["open"]);
    if(br){ try{ await Promise.race([br.open({url:ROSA_PRO_URL,presentationStyle:"popover"}),new Promise((_,ko)=>setTimeout(()=>ko(new Error("délai")),2500))]); return; }
      catch(e){ console.warn("Rosa dans l'app indisponible :",e&&e.message); } }
    // ancienne version de l'app (sans le module) : l'app ouvre le site externe dans Safari
    location.href=ROSA_PRO_URL; return;
  }
  if(!ON_PHONE&&!IS_NATIVE){
    // une fenêtre posée à droite de l'écran, réutilisée à chaque clic (pas un nouvel onglet)
    const w=Math.min(1100,Math.round(screen.availWidth*0.55)), h=screen.availHeight-40, l=screen.availWidth-w;
    if(rosaWin&&!rosaWin.closed){ rosaWin.focus(); return; }
    rosaWin=window.open(ROSA_PRO_URL,"cmpl-rosa",`popup=yes,width=${w},height=${h},left=${l},top=0`);
    if(rosaWin) return;
  }
  window.open(ROSA_PRO_URL,"cmpl-rosa","noopener");
}

/* ---------- recherche ---------- */
const SRCH={q:"",n:0};
function snip(text,q){ const t=String(text||"").replace(/\s+/g," "), n=norm(t), i=n.indexOf(norm(q));
  if(i<0) return esc(t.slice(0,90)); const a=Math.max(0,i-35), part=(a?"…":"")+t.slice(a,a+110)+(a+110<t.length?"…":""); return hlite(part,q); }
function matchAll(text,words){ const n=norm(String(text||"")); return words.every(w=>n.includes(w)); }
function staffSearch(q){
  const words=norm(q).split(/\s+/).filter(Boolean), out=[]; if(!words.length) return out;
  const add=(g,ic,title,sub,go)=>out.push({g,ic,title,sub,go});
  for(const r of S.reqs){ const ms=msgsOf(r), base=`${reqName(r)} ${TYPES[r.type]?.label||""} ${Object.values(r.answers||{}).filter(v=>typeof v==="string").join(" ")}`;
    const hit=matchAll(base,words)?null:ms.find(m=>matchAll(m.body,words)); if(!matchAll(base,words)&&!hit) continue;
    add("Demandes",IEMO[r.type]||"📋",`${reqName(r)} · ${TYPES[r.type]?.label||""}`,hit?snip(hit.body,words[0]):esc(summaryLine(r.answers||{})).slice(0,120)+` · ${fmt(r.created_at)}`,
      ()=>{ S.sel=r.id; S.scope="all"; S.iq=""; S.itype="all"; S.archive=r.status==="traite"; S.cscreen="inbox"; }); }
  for(const t of S.team2.threads||[]){ const title=tTitle(t);
    if(matchAll(title,words)) add("Messages de l'équipe","💬",title,"Conversation",()=>{ S.cscreen="messages"; S.tthread=t.id; });
    for(const m of tMsgs(t.id)) if(matchAll(m.body,words)) add("Messages de l'équipe","💬",title,`${esc(staffName(m.author_id))} : ${snip(m.body,words[0])} · ${fmt(m.created_at)}`,()=>{ S.cscreen="messages"; S.tthread=t.id; }); }
  for(const t of S.tasks||[]) if(matchAll(`${t.title} ${t.notes||""} ${taskForLabel?taskForLabel(t):""}`,words))
    add("Tâches",t.done_at?"✅":"☑️",esc(t.title),t.notes?snip(t.notes,words[0]):(t.done_at?"Terminée":"À faire"),()=>{ S.cscreen="tasks"; S.tview=t.done_at?"done":"todo"; S.tkind="all"; });
  for(const r of S.records||[]) if(matchAll(`${r.first_name} ${r.last_name} ${r.phone||""} ${r.email||""}`,words))
    add("Fiches patients","👤",esc(`${r.first_name} ${r.last_name}`),`Né(e) le ${fmtDate(r.birth_date)} · Tél. ${esc(r.phone||"—")}`,()=>{ openPatientFile("r",r.id); return true; });
  for(const w of S.waitlist||[]) if(matchAll(`${wlWho(w)} ${w.reason||""} ${w.phone||""} ${provName(w.provider_id)}`,words))
    add("Listes d'attente","⏳",esc(wlWho(w)),`${esc(provName(w.provider_id))}${w.reason?" · "+esc(w.reason):""}`,()=>{ S.cscreen="waitlist"; });
  for(const i of S.inventory||[]) if(matchAll(`${i.title} ${i.quantity||""} ${i.notes||""}`,words))
    add("Inventaire","📦",esc(i.title),`${INV_ST[i.status]} · ${fmt(i.created_at)}`,()=>{ S.cscreen="inventory"; (S.inv||(S.inv=newInv())).tab=i.status; });
  for(const b of S.binder||[]) if(matchAll(`${b.title} ${b.body||""} ${b.phone||""} ${b.url||""}`,words))
    add("Classeur",(BCAT[b.category]||["","📄"])[1],esc(b.title),b.phone?esc(b.phone):snip(b.body||"",words[0]),()=>{ S.cscreen="binder"; S.bq=q; S.bfilter="tout"; });
  for(const n of S.allNews||[]) if(matchAll(`${n.title} ${n.body||""} ${n.category||""}`,words))
    add("Actualités","📰",esc(n.title),`${esc(n.category||"")} · ${fmt(n.published_at)}`,()=>{ S.cscreen="news"; });
  for(const t of S.tpls||[]) if(matchAll(`${t.title} ${t.body}`,words))
    add("Réponses types","✍️",esc(t.title),snip(t.body,words[0]),()=>{ S.cscreen="templates"; });
  for(const t of S.team||[]) if(t.status==="active"&&matchAll(staffName(t.id)+" "+(t.first_name||"")+" "+(t.last_name||""),words))
    add("Équipe","🧑‍⚕️",esc(staffName(t.id)),ROLE_LABEL[t.role],()=>{ S.cscreen="messages"; S.tthread=null; });
  for(const c of S.cash||[]) if(matchAll(`${eur(c.amount)} ${cashKind(c.kind)} ${c.note||""} ${provName(c.provider_id)}`,words))
    add("Caisse","💶",`${eur(c.amount)} · ${cashKind(c.kind)}`,`${fmtDate(c.paid_on+"T12:00")}${c.note?" · "+esc(c.note):""}`,()=>{ S.cscreen="cash"; S.cashMonth=c.paid_on.slice(0,7); });
  return out;
}
function patientSearch(q){
  const words=norm(q).split(/\s+/).filter(Boolean), out=[]; if(!words.length) return out;
  const add=(g,ic,title,sub,go)=>out.push({g,ic,title,sub,go});
  for(const r of S.reqs){ if(r.purged_at) continue; const ms=msgsOf(r), base=`${reqWho(r)} ${TYPES[r.type]?.label||""} ${Object.values(r.answers||{}).filter(v=>typeof v==="string").join(" ")}`;
    const hit=matchAll(base,words)?null:ms.find(m=>matchAll(m.body,words)); if(!matchAll(base,words)&&!hit) continue;
    add("Mes demandes",IEMO[r.type]||"📋",`${esc(reqWho(r))} · ${TYPES[r.type]?.label||""}`,hit?snip(hit.body,words[0]):`${esc(summaryLine(r.answers||{}))} · ${fmt(r.created_at)}`,()=>{ openRequest(r.id); return true; }); }
  for(const n of S.news||[]) if(matchAll(`${n.title} ${n.body||""} ${n.category||""}`,words))
    add("Actualités","📰",esc(n.title),esc(n.category||""),()=>{ S.screen="news"; S.openNews=n.id; });
  for(const [qq,a] of FAQ) if(matchAll(`${qq} ${a}`,words)) add("Aide","❓",esc(qq),snip(a,words[0]),()=>{ S.screen="help"; });
  for(const p of S.providers||[]) if(matchAll(`${p.display_name} ${p.specialty} ${p.job||""}`,words))
    add("Prestataires du centre","🩺",esc(p.display_name),esc(p.job||p.specialty),()=>{ S.screen="absences"; });
  return out;
}
/* ---------- commande vocale (équipe) ----------
   La voix devient du texte grâce au téléphone ou au navigateur (comme la dictée du clavier).
   Le texte est compris ici, dans l'app : rien n'est envoyé à un autre service.
   Rien ne part sans confirmation : chaque commande montre ce qui va être fait. */
const VC_SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const VC_NUMW = {un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,neuf:9,dix:10,onze:11,douze:12,quinze:15,vingt:20,trente:30,quarante:40,cinquante:50,soixante:60};
const VC_NUM = "\\d{1,3}|" + Object.keys(VC_NUMW).join("|");
const vcN = s => /^\d/.test(s) ? +s : (VC_NUMW[s] || 0);
const VC_DAYS = ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];
const VC_MONTHS = ["janvier","fevrier","mars","avril","mai","juin","juillet","aout","septembre","octobre","novembre","decembre"];
const VC_SCREENS = [
  [/tableau de bord|dashboard|page d'?accueil/,"dash"],[/fiches? conseils?/,"fiches"],[/fiches? patients?|dossiers? patients?/,"patients"],
  [/demandes?/,"inbox"],[/visites?( a domicile)?/,"visits"],[/listes? d'?attente/,"waitlist"],[/comptes? a valider/,"accounts"],
  [/discussions? de cas|cas cliniques?|discussions? cliniques?/,"cases"],[/messages?|messagerie|conversations?/,"messages"],[/taches?/,"tasks"],[/transmissions?/,"handovers"],[/reunions?/,"meetings"],
  [/sondages?/,"polls"],[/pause cafe|jeux|sudoku|mots? meles|citation/,"pause"],[/conges?|absences?/,"leaves"],
  [/annuaire|contacts?|classeur|carnet d'adresses/,"directory"],[/locaux|salles?/,"rooms"],[/checklists?|check-?lists?/,"checklists"],
  [/horaires?/,"hours"],[/caisse/,"cash"],[/actualites?|news/,"news"],[/inventaire|stock|materiel/,"inventory"],[/annonces?/,"annonces"],
  [/suggestions?/,"feedback"],[/statistiques?|stats/,"stats"],[/reponses? types?|modeles?( de reponse)?/,"templates"],
  [/reglages|parametres|mon profil|mes notifications/,"settings"],[/infos? et documents|documents/,"infos"],[/accueil|guichet/,"desk"],
  [/ecrire a un patient|nouveau message patient/,"compose"],[/equipe|comptes? de l'equipe/,"team"]];
const VC_SCREEN_NAME = {equip:"Où est le matériel",dash:"Tableau de bord",fiches:"Fiches conseils",patients:"Fiches patients",inbox:"Demandes",cases:"Discussions de cas",visits:"Visites à domicile",waitlist:"Listes d'attente",accounts:"Comptes à valider",messages:"Messages",tasks:"Tâches",handovers:"Transmissions",meetings:"Réunions",polls:"Sondages",pause:"Pause café",leaves:"Congés",directory:"Annuaire",rooms:"Locaux",checklists:"Checklists",hours:"Horaires",cash:"Caisse",news:"Actualités",inventory:"Inventaire",annonces:"Annonces",feedback:"Suggestions",stats:"Statistiques",templates:"Réponses types",settings:"Mon profil et notifications",infos:"Infos et documents",desk:"Accueil",compose:"Écrire à un patient",team:"Comptes de l'équipe"};

// dates dites à voix haute → liste de {iso, s, e} (positions dans le texte normalisé)
function vcDates(n){
  const out=[], today=todayISO(), d0=new Date(today+"T12:00"), iso=d=>d.toISOString().slice(0,10);
  const plus=k=>addDays(today,k);
  const add=(m,v)=>{ if(v&&!out.some(o=>m.index<o.e&&m.index+m[0].length>o.s)) out.push({iso:v.v||v,day:v.day||null,s:m.index,e:m.index+m[0].length}); };
  const each=(re,f)=>{ for(const m of n.matchAll(re)) add(m,f(m)); };
  each(/\bapres[- ]?demain\b/g,()=>plus(2));
  each(/\b(?:aujourd'?hui|ce matin|ce midi|ce soir|cet apres[- ]?midi|tout de suite)\b/g,()=>today);
  each(/\bdemain(?: matin| midi| soir| apres[- ]?midi)?\b/g,()=>plus(1));
  each(new RegExp(`\\b(?:d'?ici|dans) (${VC_NUM}) (jours?|semaines?|mois)\\b`,"g"),m=>{ const k=vcN(m[1]); if(!k) return null;
    if(/^mois/.test(m[2])){ const d=new Date(d0); d.setMonth(d.getMonth()+k); return iso(d); } return plus(/^sem/.test(m[2])?k*7:k); });
  each(/\b(?:la )?semaine prochaine\b/g,()=>plus(7));
  each(/\b(?:en |a la |d'ici la )?fin (?:de (?:la )?)?semaine\b/g,()=>{ const w=d0.getDay(); return plus(w<=5?5-w:6); });
  each(/\b(?:a la |d'ici la )?fin du mois\b/g,()=>{ const d=new Date(d0); d.setMonth(d.getMonth()+1,0); return iso(d); });
  // « le 20 décembre », « du 3/1 », « au 24 »
  each(new RegExp(`\\b(?:(?:le|du|au|jusqu'au|jusqu'a|a partir du|des le|avant le|pour le) )?(1er|premier|\\d{1,2})(?:er)?(?: (${VC_MONTHS.join("|")})|\\/(\\d{1,2}))(?:[ /](\\d{4}))?\\b`,"g"),m=>{
    const day=/^(1er|premier)$/.test(m[1])?1:+m[1], mon=m[2]?VC_MONTHS.indexOf(m[2]):(+m[3]-1);
    if(day<1||day>31||mon<0||mon>11) return null;
    let y=m[4]?+m[4]:d0.getFullYear(); let d=new Date(y,mon,day,12); if(!m[4]&&iso(d)<today) d=new Date(y+1,mon,day,12); return iso(d); });
  each(/\b(?:le|du|au|jusqu'au|jusqu'a|avant le|pour le) (1er|premier|\d{1,2})(?:er)?\b(?! ?(?:h\b|heures?|minutes?|min\b|jours?|semaines?|mois|ans?|fois|%))/g,m=>{
    const day=/^(1er|premier)$/.test(m[1])?1:+m[1]; if(day<1||day>31) return null;
    let d=new Date(d0.getFullYear(),d0.getMonth(),day,12); if(iso(d)<today) d=new Date(d0.getFullYear(),d0.getMonth()+1,day,12); return {v:iso(d),day}; });
  each(new RegExp(`\\b(?:(?:ce|du|au|jusqu'a|jusqu'au|pour|avant|des) )?(${VC_DAYS.join("|")})(?: (prochain))?\\b`,"g"),m=>{
    const w=VC_DAYS.indexOf(m[1]), now=d0.getDay(); let k=(w-now+7)%7; if(k===0) k=7; return plus(k); });
  return out.sort((a,b)=>a.s-b.s);
}
// collègues cités (prénom, nom ou les deux) → [{id, s, e}]
function vcPeople(n){
  const out=[], team=(S.team||[]).filter(t=>t.status!=="disabled"&&t.id!==S.me.id);
  const keys=[];
  for(const t of team){ const f=norm(t.first_name||"").trim(), l=norm(t.last_name||"").trim();
    if(f&&l) keys.push([f+" "+l,t.id,3],[l+" "+f,t.id,3]); if(f.length>=3) keys.push([f,t.id,1]); if(l.length>=3) keys.push([l,t.id,2]); }
  keys.sort((a,b)=>b[0].length-a[0].length);
  for(const [k,id] of keys){
    const ambiguous=keys.some(x=>x[0]===k&&x[1]!==id);
    const re=new RegExp(`(?:\\b(?:a|au|aux|pour|avec|de|et|docteur|dr|doc)\\s+)*\\b${k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}\\b`,"g");
    for(const m of n.matchAll(re)){ const s=m.index, e=s+m[0].length;
      if(out.some(o=>s<o.e&&e>o.s)) continue;
      out.push({id:ambiguous?null:id,s,e,name:k}); }
  }
  return out.sort((a,b)=>a.s-b.s);
}
const vcCap = s => { s=s.replace(/\s+/g," ").replace(/^[\s,.:;–-]+|[\s,;:–-]+$/g,""); return s?s[0].toUpperCase()+s.slice(1):""; };
// enlève des morceaux (positions du texte normalisé) du texte d'origine
const vcCut = (raw,spans) => { let r=raw; [...spans].sort((a,b)=>b.s-a.s).forEach(o=>{ r=r.slice(0,o.s)+" "+r.slice(o.e); }); return r; };
const vcSpan = (n,re) => { const m=n.match(re); return m?{s:m.index,e:m.index+m[0].length,m}:null; };

function vcParse(raw0){
  const raw=(raw0||"").normalize("NFC").replace(/\s+/g," ").trim(), n=norm(raw).replace(/’/g,"'");
  if(raw.length<2) return null;
  const secr=vcSpan(n,/(?:\b(?:a|au|pour|avec)\s+)?\b(?:le |la )?secr[ée]tariat\b|\bsecr[ée]taires?\b/);
  const prio=/\bpas (?:urgent|presse)|quand (?:tu peux|vous pouvez)|sans urgence\b/.test(n)?"basse":/\b(?:urgent|urgente|urgents|urgentes|urgence|prioritaire|en priorite|tres important|tres importante)\b/.test(n)?"haute":"normale";
  const prioSpan=vcSpan(n,/,?\s*\b(?:c'est |c est )?(?:pas urgent|pas presse|quand (?:tu peux|vous pouvez)|sans urgence|urgent|urgente|urgents|urgentes|en urgence|prioritaire|en priorite|tres importante?)\b/);
  const nav=/^(?:ouvre|ouvrir|ouvrez|va |aller|allez|affiche|afficher|montre|montrer|voir|passe|retour)/.test(n);

  // 1. pause / reprise des notifications
  if(/\b(?:reprend\w*|reactiv\w*|remet\w*|rallum\w*) (?:les |mes )?notifications\b|\bfin de (?:la )?pause\b|\barrete(?:r)? la pause\b/.test(n)) return {k:"resume"};
  if(/\b(?:pause|ne pas deranger|mode silencieux|silence)\b/.test(n)&&!/\bpause cafe\b/.test(n)&&!nav||/\b(?:coupe|couper|desactive|desactiver|arrete|arreter) (?:les |mes )?notifications\b/.test(n)){
    const d=n.match(new RegExp(`\\b(${VC_NUM}|une demi) ?(heures?|h|minutes?|min)\\b`)); let until, label;
    if(/jusqu'(?:a|au) demain|demain matin/.test(n)){ until=tomorrow8(); label="jusqu'à demain 8 h"; }
    else if(/jusqu'a (?:nouvel ordre|ce que)|indefini|sans limite/.test(n)){ until="infinity"; label="jusqu'à ce que vous la retiriez"; }
    else if(d){ const k=d[1]==="une demi"?30:vcN(d[1])*(/^m/.test(d[2])?1:60); const mins=Math.min(Math.max(k,5),24*60); until=new Date(Date.now()+mins*60e3).toISOString(); label=mins<60?`${mins} minutes`:mins%60?`${Math.floor(mins/60)} h ${mins%60}`:`${mins/60} heure${mins>60?"s":""}`; }
    else { until=new Date(Date.now()+3600e3).toISOString(); label="1 heure"; }
    return {k:"pause",until,label};
  }
  // 2. congé
  if(/\b(?:conges?|vacances)\b/.test(n)&&!nav){ const ds=vcDates(n);
    if(ds.length){ let f=ds[0].iso; const t=(ds[1]||ds[0]).iso;
      if(ds[1]&&ds[0].day&&!ds[1].day){ const e=new Date(t+"T12:00"); let d=new Date(e.getFullYear(),e.getMonth(),ds[0].day,12); if(d>e) d=new Date(e.getFullYear(),e.getMonth()-1,ds[0].day,12); f=d.toISOString().slice(0,10); }
      return {k:"leave",from:f<t?f:t,to:f<t?t:f}; }
    if(/\b(?:ajoute|encode|pose|prends|mets|note)\b/.test(n)) return {k:"leave",from:null,to:null}; }
  // 3. absence imprévue
  if(/\bje (?:suis|serai|vais etre) (?:absente?|malade|indisponible|pas la)\b|\bme declarer absente?\b/.test(n)){ const ds=vcDates(n); return {k:"away",until:ds.length?ds[ds.length-1].iso:null}; }
  // 4. navigation et recherche
  if(/\brosa\b/.test(n)&&(nav||n.split(" ").length<=3)) return {k:"rosa"};
  const ann=vcSpan(n,/\b(?:numero|telephone|tel|coordonnees|adresse|mail|e-mail|fax) (?:de |du |des |d'|de la )(.+)$/);
  if(ann&&!/\b(?:tache|message|ecris|transmission)\b/.test(n)) return {k:"dir",q:vcCap(raw.slice(ann.s+ann.m[0].length-ann.m[1].length).replace(/^\s*(?:le|la|les|l'|l’)\s*/i,""))};
  const fic=vcSpan(n,/\b(?:fiche|dossier|page) (?:patient |du patient |de la patiente )?(?:de |du |d')(?:madame |monsieur |mme |m\.? )?(.+)$/);
  if(nav&&fic) return {k:"search",q:vcCap(raw.slice(fic.e-fic.m[1].length))};
  const cherche=vcSpan(n,/^(?:cherche|chercher|recherche|rechercher|trouve|trouver|ou est|ou sont)\b\s*(?:le |la |les |l'|un |une )?/);
  if(cherche) return {k:"search",q:vcCap(raw.slice(cherche.e))};
  if(nav||n.split(" ").length<=3){ const sc=VC_SCREENS.find(([re])=>re.test(n)); if(sc&&!/\b(?:ajoute|cree|nouvelle?|ecris)\b/.test(n)) return {k:"nav",cs:sc[1]}; }

  // 4b. commander du matériel (liste « À commander » de l'inventaire)
  if(!/\b(?:tache|rappel|rappelle)\b/.test(n)){
    const ord=vcSpan(n,/^(?:(?:il faut|faut|on doit|il faudrait|faudrait|peux-tu|pouvez-vous|tu peux|merci de|pense a|penser a)\s+)?(?:commander|commande|commandez|recommander|recommande|racheter|rachete|acheter|achete|reapprovisionner)\b\s*|^(?:on n'a plus|on a plus|on n'a presque plus|il n'y a plus|il y a plus|y a plus|il ne reste plus|plus de stock de|plus de stock|il manque|il nous manque|rupture de stock de|rupture de)\b\s*/);
    const lst=vcSpan(n,/\s*(?:a|dans|sur) la liste (?:de commandes?|des commandes|a commander|de courses|d'achats?|du materiel)\b|\s*(?:a|aux) commandes?\b(?=\s*(?:[,.]|$))/);
    const add=vcSpan(n,/^(?:ajoute|ajouter|ajoutez|mets|mettre|mettez|note|noter|notez|rajoute|rajouter)\s+/);
    if(ord||(add&&lst)){
      const spans=[ord||add]; if(lst) spans.push(lst); if(prioSpan&&prio==="haute") spans.push(prioSpan);
      const ds=vcDates(n); ds.forEach(d=>spans.push(d));
      let item=vcCut(raw,spans).replace(/\s+/g," ").trim().replace(/[.,;:!]+$/,"");
      let qty="";
      const qm=norm(item).match(new RegExp(`^(${VC_NUM}|quelques|plusieurs)\\s+((?:boites?|paquets?|cartons?|rouleaux?|flacons?|bouteilles?|sachets?|packs?|lots?|caisses?|bidons?|tubes?|blocs?|ramettes?|pieces?|unites?|kilos?|kg|litres?|l)\\b)?\\s*(?:de |d'|des |du )?`));
      if(qm){ const k=vcN(qm[1]), at=qm[2]?qm[0].indexOf(qm[2]):-1; qty=((k?String(k):qm[1])+(at>=0?" "+item.slice(at,at+qm[2].length):"")).trim(); item=item.slice(qm[0].length); }
      item=item.replace(/^(?:(?:du|de la|des|de|le|la|les|un|une|encore|aussi)\s+|(?:de l|d|l)['’]\s*)/i,"").replace(/^(?:(?:du|de la|des|de)\s+|d['’]\s*)/i,"");
      return {k:"order",item:vcCap(item),qty,urgent:prio==="haute",when:ds[0]?.iso||null};
    }
  }
  const ppl=vcPeople(n), dates=vcDates(n);
  // 5. message à un collègue (ou au secrétariat)
  const msgv=vcSpan(n,/^(?:(?:envoie|envoyer|envoyez|ecris|ecrire|ecrivez|ecrit|dis|dites|dire|previens|prevenir|previent|demande|demander|transmets) (?:un |le )?(?:message |mot |petit mot )?|(?:un |nouveau )?message )/);
  if(msgv){ const who=ppl.filter(p=>p.s<=msgv.e+30), first=who[0];
    const toSecr=secr&&(!first||secr.s<first.s);
    if(first||toSecr){ const end=toSecr?secr.e:Math.max(...who.filter(p=>p.s-((who[0]||{}).e||0)<12).map(p=>p.e));
      let body=raw.slice(end).replace(/^\s*(?:[:,.-]\s*|(?:pour )?(?:lui |leur )?(?:dire |demander )?(?:que |qu'|si |de |d')?)/i,"");
      const ids=toSecr?(S.team||[]).filter(t=>t.role==="secretariat"&&t.status==="active"&&t.id!==S.me.id).map(t=>t.id):[...new Set(who.map(p=>p.id).filter(Boolean))];
      return {k:"msg",ids,secr:!!toSecr,amb:!toSecr&&who.some(p=>!p.id),body:vcCap(body)}; }
    return {k:"msg",ids:[],secr:false,amb:false,body:vcCap(raw.slice(msgv.e))};
  }
  // 6. transmission
  if(/\btransmission\b/.test(n)){ const start=vcSpan(n,/^(?:(?:fais|faire|ecris|ecrire|cree|creer|nouvelle|ajoute|envoie) )?(?:une |la )?transmission\b/);
    const ids=[...new Set(ppl.map(p=>p.id).filter(Boolean))]; if(secr) (S.team||[]).filter(t=>t.role==="secretariat"&&t.status==="active").forEach(t=>{ if(!ids.includes(t.id)) ids.push(t.id); });
    const spans=[...ppl,...dates,...(secr?[secr]:[])]; if(start) spans.push(start);
    const body=vcCap(vcCut(raw,spans).replace(/^\s*(?:pour|a|au)\b/i,"").replace(/\b(?:pour|a|au|jusqu'au|jusqu'a|du|le)\s*(?=[,.:]|$)/gi," "));
    return {k:"ho",ids,ends:dates.length?dates[dates.length-1].iso:null,body}; }
  // 7. tâche (par défaut quand on parle de tâche, de rappel ou qu'une date est donnée)
  const tv=vcSpan(n,/^(?:(?:ajoute|ajouter|ajoutez|cree|creer|creez|nouvelle|mets|mettre|note|noter|notez|fais|faire)\s+(?:moi\s+)?(?:une |un |la )?)?(?:tache|taches|rappel|todo|chose a faire)\b\s*:?\s*|^(?:rappelle|rappeler|rappelez)(?= (?:a|au) )|^(?:rappelle[- ]moi|rappelez[- ]moi|n'oublie pas|ne pas oublier|penser a|pense a|il faut|a faire)\b\s*(?:de |d'|que |qu')?/);
  if(tv||dates.length||/\b(?:pour (?:moi|le secretariat))\b/.test(n)){
    const spans=[]; if(tv) spans.push(tv);
    let to="me", who=null;
    if(secr){ to="secretariat"; spans.push(secr); }
    else { const p=ppl.find(x=>x.id&&/\b(?:pour|a|au)\s/.test(n.slice(Math.max(0,x.s-6),x.s+6)))||ppl.find(x=>x.id); if(p){ to=p.id; who=p; spans.push(p); } }
    const me=vcSpan(n,/\bpour moi\b/); if(me) spans.push(me);
    if(dates[0]) spans.push(dates[0]);
    if(prioSpan&&prio!=="normale") spans.push(prioSpan);
    // patient cité : « pour madame Dupont », « patient Martin »
    let q=""; const pt=vcSpan(n,/\b(?:(?:pour|de|chez|concernant|a propos de|au sujet de|avec)\s+)?(?:madame|mme|monsieur|mr|m\.|mademoiselle|mlle|le patient|la patiente|patient|patiente|le petit|la petite|l'enfant|bebe|famille)\s+([a-z][a-z'-]+(?:\s+(?!(?:demain|aujourd|apres|ce|cet|dans|le|la|les|du|au|pour|avant|urgent|urgente|et|qui|que|a|de|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b)[a-z][a-z'-]+){0,2})/);
    if(pt) q=raw.slice(pt.e-pt.m[1].length,pt.e);
    let title=vcCap(vcCut(raw,spans).replace(/\s+(?:pour|a|au|de|et|le|la|d'ici)\s*(?=[,.;]|$)/gi," ").replace(/^\s*(?:de|d'|que|qu')\s*/i,""));
    if(q&&!title) title="Concernant "+q;
    return {k:"task",title,to,due:dates[0]?.iso||"",prio,q,amb:ppl.some(p=>!p.id)};
  }
  return {k:"?"};
}

function vcWho(id){ const t=(S.team||[]).find(x=>x.id===id); return t?`${t.first_name||""} ${t.last_name||""}`.trim():"?"; }
function vcPreviewHTML(c,raw){
  if(!c) return `<p class="hint">Parlez ou tapez une commande, puis vérifiez ce que l'app a compris.</p>`;
  const row=(l,v)=>`<div class="vcrow"><span>${l}</span><b>${v}</b></div>`;
  const dd=x=>x?fmtDate(x+"T12:00"):"—";
  switch(c.k){
    case "task": return `<div class="vccard"><h3>☑️ Nouvelle tâche</h3>
      <label class="fld">Titre<input id="vc-title" value="${esc(c.title)}" maxlength="200"></label>
      ${row("Pour",c.to==="me"?"moi":c.to==="secretariat"?"le secrétariat":esc(vcWho(c.to)))}${row("Échéance",c.due?dd(c.due):"aucune")}${row("Priorité",PRIO_LABEL[c.prio])}
      ${c.q?row("Patient",`« ${esc(c.q)} » <small>(à choisir dans la liste)</small>`):""}
      ${c.amb?`<p class="hint small">Plusieurs collègues portent ce prénom : choisissez la bonne personne dans le formulaire.</p>`:""}
      <div class="btnrow">${c.q||c.amb?"":`<button class="btn" id="vc-go">Créer la tâche</button>`}<button class="btn ${c.q||c.amb?"":"ghost"}" id="vc-form">${c.q?"Choisir le patient et vérifier":"Vérifier dans le formulaire"}</button></div></div>`;
    case "msg": return `<div class="vccard"><h3>💬 Message ${c.secr?"au secrétariat":c.ids.length?"à "+esc(c.ids.map(vcWho).join(", ")):""}</h3>
      ${!c.ids.length?`<p class="hint">${c.amb?"Plusieurs collègues portent ce prénom : dites aussi le nom de famille.":"Je n'ai pas reconnu le collègue. Dites par exemple « Message à Fatima : … »."}</p>`:""}
      <label class="fld">Texte<textarea id="vc-body" rows="3" maxlength="4000">${esc(c.body)}</textarea></label>
      ${c.ids.length?`<div class="btnrow"><button class="btn" id="vc-send">Envoyer</button><button class="btn ghost" id="vc-open">Ouvrir la conversation</button></div>`:""}</div>`;
    case "order": return `<div class="vccard"><h3>🛒 À commander</h3>
      <label class="fld">Article<input id="vc-item" value="${esc(c.item)}" maxlength="200"></label>
      <label class="fld">Quantité <small>(facultatif)</small><input id="vc-qty" value="${esc(c.qty)}" maxlength="60"></label>
      <label class="vcchk"><input type="checkbox" id="vc-urg" ${c.urgent?"checked":""}> Urgent</label>
      ${c.when?`<p class="hint small">Pour le ${dd(c.when)} : la date sera notée dans la remarque.</p>`:""}
      <div class="btnrow"><button class="btn" id="vc-order">Ajouter à « À commander »</button><button class="btn ghost" id="vc-inv">Ouvrir l'inventaire</button></div></div>`;
    case "ho": return `<div class="vccard"><h3>📋 Transmission</h3>${row("Pour",c.ids.length?esc(c.ids.map(vcWho).join(", ")):"à choisir")}${row("Jusqu'au",c.ends?dd(c.ends):"dans 7 jours")}
      ${c.body?row("Texte",esc(c.body)):""}<div class="btnrow"><button class="btn" id="vc-ho">Ouvrir et vérifier</button></div></div>`;
    case "leave": return `<div class="vccard"><h3>🌴 Congé</h3>${c.from?row("Du",dd(c.from))+row("Au (inclus)",dd(c.to)):`<p class="hint">Dites les dates, par exemple « congé du 22 au 26 décembre ».</p>`}
      <p class="hint small">Pendant le congé : plus de notification, les demandes des patients vont au collègue choisi dans vos réglages.</p>
      <div class="btnrow">${c.from?`<button class="btn" id="vc-leave">Ajouter ce congé</button>`:""}<button class="btn ghost" data-vcnav="settings">Mes congés</button></div></div>`;
    case "away": return `<div class="vccard"><h3>🤒 Je suis absent(e)</h3>${row("Jusqu'au",c.until?dd(c.until):"non précisé")}<div class="btnrow"><button class="btn" id="vc-away">Ouvrir « Je suis absent(e) »</button></div></div>`;
    case "pause": return `<div class="vccard"><h3>🔕 Pause des notifications</h3>${row("Durée",esc(c.label))}<div class="btnrow"><button class="btn" id="vc-pause">Mettre en pause</button></div></div>`;
    case "resume": return `<div class="vccard"><h3>🔔 Reprendre les notifications</h3><div class="btnrow"><button class="btn" id="vc-resume">Reprendre</button></div></div>`;
    case "nav": return `<div class="vccard"><h3>➡️ Ouvrir « ${esc(VC_SCREEN_NAME[c.cs]||c.cs)} »</h3><div class="btnrow"><button class="btn" data-vcnav="${c.cs}">Ouvrir</button></div></div>`;
    case "rosa": return `<div class="vccard"><h3>📅 Ouvrir Rosa</h3><div class="btnrow"><button class="btn" id="vc-rosa">Ouvrir</button></div></div>`;
    case "search": return `<div class="vccard"><h3>🔎 Rechercher « ${esc(c.q)} »</h3><div class="btnrow"><button class="btn" id="vc-search">Rechercher</button></div></div>`;
    case "dir": return `<div class="vccard"><h3>📇 Annuaire : « ${esc(c.q)} »</h3><div class="btnrow"><button class="btn" id="vc-dir">Ouvrir l'annuaire</button></div></div>`;
    default: return `<div class="vccard"><h3>🤔 Je n'ai pas compris</h3><p class="hint">Reformulez avec un des exemples, ou :</p>
      <div class="btnrow"><button class="btn ghost" id="vc-astask">En faire une tâche</button><button class="btn ghost" id="vc-assearch">Rechercher ce texte</button></div></div>`;
  }
}
const VC_EX = [
  ["Tâches","« Tâche pour Fatima : rappeler le labo demain, urgent »","« Rappelle-moi d'appeler madame Dupont vendredi »","« Ajoute une tâche pour le secrétariat : commander des gants dans 3 jours »"],
  ["Messages","« Message à Karim : je serai en retard de 10 minutes »","« Dis au secrétariat que la salle 2 est libre »"],
  ["Commander du matériel","« Commander 3 boîtes de gants taille M, urgent »","« On n'a plus de papier pour la table d'examen »","« Ajoute des seringues 5 ml à la liste de commande »"],
  ["Transmissions","« Transmission pour Sarah jusqu'à vendredi : surveiller les résultats de monsieur Martin »"],
  ["Congés et notifications","« Congé du 22 au 26 décembre »","« Je suis absent jusqu'à mercredi »","« Pause des notifications 2 heures »","« Reprends les notifications »"],
  ["Ouvrir et chercher","« Ouvre les demandes »","« Ouvre Rosa »","« Cherche Dupont »","« Numéro de la clinique Saint-Jean »"]];

function openVoice(){
  closeDD(); if($(".vcmodal")) return;
  const v=document.createElement("div"); v.className="modal vcmodal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-label","Commande vocale");
  v.innerHTML=`<div class="mbox vcbox"><div class="vchead"><h2>🎤 Commande vocale</h2><button type="button" class="iconbtn" id="vc-x" aria-label="Fermer">✕</button></div>
    ${VC_SR?`<button type="button" class="vcmic" id="vc-mic" aria-label="Parler">${IC.mic}<span id="vc-state">Touchez et parlez</span></button>`:""}
    <textarea id="vc-text" rows="2" placeholder="${VC_SR?"Ce que vous dites s'écrit ici (vous pouvez corriger)":"Touchez le micro 🎙 de votre clavier et parlez, ou tapez"}" aria-label="Commande"></textarea>
    <div id="vc-prev" aria-live="polite"></div>
    <details class="vcex"><summary>Exemples de commandes</summary>${VC_EX.map(([h,...l])=>`<p class="srg">${h}</p>${l.map(x=>`<button type="button" class="vcexi">${esc(x)}</button>`).join("")}`).join("")}</details>
    <p class="hint small">La voix est transcrite par votre téléphone ou votre navigateur, comme la dictée du clavier. Le texte est compris dans l'app et rien n'est fait sans votre confirmation.</p></div>`;
  document.body.appendChild(v);
  const ta=v.querySelector("#vc-text"), prev=v.querySelector("#vc-prev"), micB=v.querySelector("#vc-mic"), st=v.querySelector("#vc-state");
  let rec=null, cmd=null, listening=false;
  const close=()=>{ try{ rec&&rec.abort(); }catch(e){} v.remove(); removeEventListener("keydown",key); };
  const key=e=>{ if(e.key==="Escape") close(); }; addEventListener("keydown",key);
  v.querySelector("#vc-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  const go=cs=>{ close(); S.cscreen=cs; if(cs==="inbox"){ S.archive=false; S.itype="all"; S.iq=""; } render(); scrollTo(0,0); };
  const draw=(auto)=>{ cmd=vcParse(ta.value); prev.innerHTML=vcPreviewHTML(cmd,ta.value); bind(); if(auto&&cmd&&cmd.k==="nav") setTimeout(()=>{ if(document.body.contains(v)) go(cmd.cs); },700); };
  const taskDraft=()=>({title:(v.querySelector("#vc-title")?.value||cmd.title||"").trim(),notes:"",due:cmd.due||"",to:cmd.to||"me",patient:null,q:cmd.q||"",remind:null,prio:cmd.prio||"normale"});
  async function bind(){
    const $v=s=>v.querySelector(s);
    v.querySelectorAll("[data-vcnav]").forEach(b=>b.onclick=()=>go(b.dataset.vcnav));
    const f=$v("#vc-form"); if(f) f.onclick=()=>{ const D=taskDraft(); close(); S.tdraft=D; S.tformOpen=true; S.tview="todo"; S.tkind="all"; S.cscreen="tasks"; render(); scrollTo(0,0); };
    const g=$v("#vc-go"); if(g) g.onclick=async()=>{ const D=taskDraft(); if(!D.title) return toast("Dites ou tapez le titre de la tâche."); g.disabled=true;
      const r=await run(()=>sb.rpc("create_task",{p_title:D.title.slice(0,200),p_notes:null,p_due:D.due||null,p_assignee:D.to==="me"?S.me.id:D.to==="secretariat"?null:D.to,p_group:D.to==="secretariat"?"secretariat":null,p_patient:null,p_child:null,p_record:null}),"Tâche ajoutée");
      if(!r){ g.disabled=false; return; }
      if(D.prio!=="normale"){ const {error}=await sb.rpc("set_task_priority",{p_id:r.data,p_priority:D.prio}); if(error) console.error(error); }
      close(); await refresh(); };
    const thread=async()=>{ const ids=cmd.ids; let t=null;
      if(cmd.secr) t=(S.team2.threads||[]).find(x=>x.kind==="group"&&/secr/i.test(norm(x.title||"")));
      else if(ids.length===1) t=(S.team2.threads||[]).find(x=>x.kind==="direct"&&tMembers(x.id).some(m=>m.user_id===ids[0]));
      if(t) return t.id;
      const {data,error}=await sb.rpc("team_start",{p_members:ids,p_title:cmd.secr?"Secrétariat":null}); if(error){ toast(frError(error)); return null; } await loadTeam(); return data; };
    const sd=$v("#vc-send"); if(sd) sd.onclick=async()=>{ const body=$v("#vc-body").value.trim(); if(!body) return toast("Le message est vide."); sd.disabled=true;
      const id=await thread(); if(!id){ sd.disabled=false; return; }
      if(await run(()=>sb.rpc("team_send",{p_thread:id,p_body:body}),"Message envoyé")){ close(); await loadTeam(); render(); } else sd.disabled=false; };
    const op=$v("#vc-open"); if(op) op.onclick=async()=>{ const body=$v("#vc-body").value; const id=await thread(); if(!id) return; close(); S.tthread=id; S.drafts["t"+id]=body; S.cscreen="messages"; render(); scrollTo(0,0); };
    const od=$v("#vc-order"); if(od) od.onclick=async()=>{ const t=$v("#vc-item").value.trim(); if(!t) return toast("Dites ou tapez l'article à commander."); od.disabled=true;
      if(await run(()=>sb.rpc("add_inventory_item",{p_title:t.slice(0,200),p_quantity:$v("#vc-qty").value.trim()||null,p_notes:cmd.when?"Pour le "+fmtDate(cmd.when+"T12:00"):null,p_urgent:$v("#vc-urg").checked}),"Ajouté à « À commander »")){ close(); await loadInventory(); render(); } else od.disabled=false; };
    const iv=$v("#vc-inv"); if(iv) iv.onclick=()=>{ close(); S.invMode="order"; S.cscreen="inventory"; render(); scrollTo(0,0); };
    const ho=$v("#vc-ho"); if(ho) ho.onclick=()=>{ close(); const E=newHo(); E.rec=[...cmd.ids]; if(cmd.ends&&cmd.ends>=E.starts) E.ends=cmd.ends; E.body=cmd.body||""; S.hoEdit=E; S.cscreen="handovers"; render(); scrollTo(0,0); };
    const lv=$v("#vc-leave"); if(lv) lv.onclick=async()=>{ lv.disabled=true; if(await run(()=>sb.rpc("add_my_leave",{p_starts:cmd.from,p_ends:cmd.to}),"Congé ajouté")){ close(); await loadLeaves(); render(); } else lv.disabled=false; };
    const aw=$v("#vc-away"); if(aw) aw.onclick=()=>{ const u=cmd.until; close(); openAvail(); setTimeout(()=>{ const d=$(".avaway"); if(d) d.open=true; const i=$("#av-until"); if(i&&u){ i.value=u; i.dispatchEvent(new Event("change")); } },50); };
    const setP=async u=>{ const r=await run(()=>sb.rpc("set_my_pause",{p_until:u}),u?"Notifications en pause "+pauseText(u):"Notifications reprises"); if(r){ S.settings={...(S.settings||{user_id:S.me.id}),pause_until:u}; close(); render(); } };
    const pz=$v("#vc-pause"); if(pz) pz.onclick=()=>setP(cmd.until);
    const rs=$v("#vc-resume"); if(rs) rs.onclick=()=>setP(null);
    const ro=$v("#vc-rosa"); if(ro) ro.onclick=()=>{ close(); openRosa(); };
    const se=$v("#vc-search"); if(se) se.onclick=()=>{ close(); SRCH.q=cmd.q; openSearch(); };
    const di=$v("#vc-dir"); if(di) di.onclick=()=>{ close(); S.dirTab="contacts"; S.dirUi={cat:"",q:cmd.q}; S.cscreen="directory"; render(); scrollTo(0,0); };
    const at=$v("#vc-astask"); if(at) at.onclick=()=>{ ta.value="Tâche : "+ta.value; draw(); };
    const as=$v("#vc-assearch"); if(as) as.onclick=()=>{ const q=ta.value.trim(); close(); SRCH.q=q; openSearch(); };
  }
  let tm; ta.oninput=()=>{ clearTimeout(tm); tm=setTimeout(()=>draw(false),250); };
  v.querySelectorAll(".vcexi").forEach(b=>b.onclick=()=>{ ta.value=b.textContent.replace(/^«\s*|\s*»$/g,""); draw(false); });
  const fallback=msg=>{ if(micB) micB.remove(); ta.placeholder="Touchez le micro 🎙 de votre clavier et parlez, ou tapez"; if(msg) toast(msg); ta.focus(); };
  const start=()=>{
    if(listening){ try{ rec.stop(); }catch(e){} return; }
    try{ rec=new VC_SR(); }catch(e){ return fallback(); }
    rec.lang="fr-FR"; rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=1;
    let base=""; rec.onstart=()=>{ listening=true; micB.classList.add("on"); st.textContent="J'écoute… touchez pour arrêter"; base=""; ta.value=""; };
    rec.onresult=e=>{ let s=""; for(const r of e.results) s+=r[0].transcript; ta.value=(base+s).trim(); };
    rec.onerror=e=>{ listening=false; micB.classList.remove("on"); st.textContent="Touchez et parlez";
      if(e.error==="not-allowed"||e.error==="service-not-allowed") fallback(e.error==="not-allowed"?"Autorisez le micro pour l'app, ou utilisez le micro du clavier.":"La reconnaissance vocale n'est pas disponible ici : utilisez le micro du clavier.");
      else if(e.error==="no-speech") st.textContent="Je n'ai rien entendu. Touchez et parlez";
      else if(e.error!=="aborted") st.textContent="Réessayez"; };
    rec.onend=()=>{ const was=listening; listening=false; if(micB){ micB.classList.remove("on"); st.textContent="Touchez et parlez"; } if(was&&ta.value.trim()) draw(true); };
    try{ rec.start(); }catch(e){ fallback(); }
  };
  if(micB){ micB.onclick=start; start(); } else ta.focus();
  draw(false);
}

function openSearch(){
  closeDD(); if($(".srch")) return;
  const staff=S.me&&S.me.role!=="patient";
  const v=document.createElement("div"); v.className="modal srch"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-label","Rechercher");
  v.innerHTML=`<div class="mbox srchbox"><div class="srchin">${SI.search}<input id="sr-q" type="search" autocomplete="off" enterkeyhint="search" placeholder="${staff?"Patient, demande, message, tâche, inventaire…":"Rechercher dans mes demandes, les actualités, l'aide…"}" value="${esc(SRCH.q)}"><button type="button" class="cbtn" id="sr-x" aria-label="Fermer">✕</button></div>
    <div id="sr-res" class="srchres" aria-live="polite"></div></div>`;
  document.body.appendChild(v);
  const inp=v.querySelector("#sr-q"), res=v.querySelector("#sr-res");
  const close=()=>{ v.remove(); removeEventListener("keydown",key); };
  const key=e=>{ if(e.key==="Escape") close(); }; addEventListener("keydown",key);
  v.querySelector("#sr-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  let items=[], remoteT=null;
  const draw_=()=>{ const q=inp.value.trim(); SRCH.q=q;
    if(q.length<2){ res.innerHTML=`<p class="hint center">${staff?"Tapez au moins 2 lettres : nom d'un patient, mot d'un message, matériel, numéro…":"Tapez au moins 2 lettres."}</p>`; return; }
    items=staff?staffSearch(q):patientSearch(q);
    const groups=[...new Set(items.map(x=>x.g))];
    res.innerHTML=items.length?groups.map(g=>{ const its=items.map((x,i)=>[x,i]).filter(([x])=>x.g===g); return `<p class="srg">${esc(g)} <span>${its.length}</span></p>${its.slice(0,8).map(([x,i])=>`<button type="button" class="srow" data-sr="${i}"><span class="sric" aria-hidden="true">${x.ic}</span><span><b>${x.title}</b><small>${x.sub||""}</small></span></button>`).join("")}${its.length>8?`<p class="hint small">… et ${its.length-8} autre${its.length-8>1?"s":""} : précisez la recherche.</p>`:""}`; }).join("")
      :`<p class="hint center">Rien trouvé pour « ${esc(q)} ».</p>`;
    if(staff) res.insertAdjacentHTML("beforeend",`<div id="sr-pat"></div>`);
    res.querySelectorAll("[data-sr]").forEach(b=>b.onclick=()=>{ const it=items[+b.dataset.sr]; close(); const done=it.go(); if(done!==true){ render(); scrollTo(0,0); } });
    if(staff){ clearTimeout(remoteT); remoteT=setTimeout(async()=>{ const words=norm(q).split(/\s+/).filter(Boolean); const ps=await searchPatients(words); const box=v.querySelector("#sr-pat"); if(!box||!ps||!ps.length||inp.value.trim()!==q) return;
      box.innerHTML=`<p class="srg">Patients inscrits dans l'app <span>${ps.length}</span></p>`+ps.map((p,i)=>`<button type="button" class="srow" data-srp="${i}"><span class="sric" aria-hidden="true">${p.child?"🧒":"👤"}</span><span><b>${esc(`${p.first_name||""} ${p.last_name||""}`)}</b><small>Né(e) le ${fmtDate(p.birth_date)} · ${p.child?"enfant":"Tél. "+esc(p.phone||"—")} · lui écrire</small></span></button>`).join("");
      box.querySelectorAll("[data-srp]").forEach(b=>b.onclick=()=>{ const p=ps[+b.dataset.srp]; close(); openPatientFile(p.child?"c":"p",p.id,p); }); },300); }
  };
  let t=null; inp.oninput=()=>{ clearTimeout(t); t=setTimeout(draw_,120); };
  inp.onkeydown=e=>{ if(e.key==="Enter"){ const f=res.querySelector("[data-sr],[data-srp]"); if(f) f.click(); } };
  draw_(); inp.focus(); inp.select();
}
document.addEventListener("keydown",e=>{ if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&S.me&&S.me.status==="active"){ e.preventDefault(); openSearch(); } });
document.addEventListener("click",e=>{ if(e.target.closest("[data-cs-help]")){ S.screen="help"; render(); scrollTo(0,0); return; } const b=e.target.closest("[data-search]"); if(b){ e.preventDefault(); openSearch(); return; } const vb=e.target.closest("[data-voice]"); if(vb&&S.me&&S.me.role!=="patient"){ e.preventDefault(); openVoice(); return; }
  const r=e.target.closest("[data-rosa]"); if(r){ e.preventDefault(); openRosa(); return; }
  if(e.target.closest("[data-strip]")){ e.preventDefault(); if(STRIP.win&&!STRIP.win.closed){ stripClose(); render(); } else stripOpen(); } });

/* ---------- dessins de profil ---------- */
const AVD_TONES={clair:["#f3d5c0","#e5bba0"],mat:["#d9a67e","#c38d65"],fonce:["#8e5b3e","#774a31"]};
const AVD_KINDS=[
 ["femme","Femme","#efe2d6"],["homme","Homme","#dde5ec"],["voilee","Femme voilée","#e9dfe6"],["barbe","Homme barbu","#e3e6dc"],
 ["dame","Dame","#efe6d4"],["monsieur","Monsieur","#e2e2e8"],["fille","Fille","#f3dfdd"],["garcon","Garçon","#dbe7e6"],
 ["bebe","Bébé","#f2ead9"],["medf","Médecin (femme)","#dbe4ee"],["medh","Médecin (homme)","#dfe8e1"],["accueil","Accueil","#efe0e1"]];
function avdSVG(kind,tone){
  const [sk,sk2]=AVD_TONES[tone]||AVD_TONES.clair, bg=(AVD_KINDS.find(k=>k[0]===kind)||AVD_KINDS[0])[2];
  const hair=tone==="clair"?"#4a3226":"#241a17", grey="#cfc9c3", ink="#3a2622";
  const kid=["fille","garcon","bebe"].includes(kind), baby=kind==="bebe";
  // proportions : les enfants ont une tête plus grande et des épaules plus étroites
  const hy=baby?56:kid?52:49, hrx=baby?23:kid?21:19, hry=baby?23:kid?22.5:22.5;
  const cloth={femme:"#702629",homme:"#2f3e52",voilee:"#5b4a63",barbe:"#4d5b45",dame:"#8a6d33",monsieur:"#4b4f5c",fille:"#c8706d",garcon:"#3f7a78",bebe:"#e9c98f",medf:"#ffffff",medh:"#ffffff",accueil:"#702629"}[kind];
  let back="", front="", body="", extra="";
  const shoulders=(c,w=46,top=84)=>`<path d="M${60-w} 122 C${60-w} ${top+10} ${60-w*0.55} ${top} 60 ${top} C${60+w*0.55} ${top} ${60+w} ${top+10} ${60+w} 122 Z" fill="${c}"/>`;
  const neck=`<path d="M52 ${hy+14} h16 v${baby?10:16} a8 6 0 0 1 -16 0 Z" fill="${sk2}"/>`;
  const ears=baby?"":`<ellipse cx="${60-hrx}" cy="${hy+2}" rx="3.2" ry="4.6" fill="${sk2}"/><ellipse cx="${60+hrx}" cy="${hy+2}" rx="3.2" ry="4.6" fill="${sk2}"/>`;
  const head=`<ellipse cx="60" cy="${hy}" rx="${hrx}" ry="${hry}" fill="${sk}"/>`;
  const ey=hy+3, face=`<g fill="${ink}"><ellipse cx="${60-7.5}" cy="${ey}" rx="1.7" ry="2.1"/><ellipse cx="${60+7.5}" cy="${ey}" rx="1.7" ry="2.1"/></g>
    <path d="M55.5 ${ey+9} q4.5 3.4 9 0" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <g fill="#e48f84" opacity=".28"><ellipse cx="${60-12}" cy="${ey+6}" rx="3.6" ry="2.4"/><ellipse cx="${60+12}" cy="${ey+6}" rx="3.6" ry="2.4"/></g>`;
  const glasses=`<g stroke="${ink}" stroke-width="1.5" fill="none"><circle cx="52.5" cy="${ey}" r="5.2"/><circle cx="67.5" cy="${ey}" r="5.2"/><path d="M57.7 ${ey} h4.6"/></g>`;
  const coat=`${shoulders("#ffffff")}<path d="M60 84 L49 122 H44 C44 104 48 92 60 84 Z M60 84 L71 122 H76 C76 104 72 92 60 84 Z" fill="#e8ecef"/>
    <path d="M52 86 L60 100 L68 86" fill="#9fb7c9"/><path d="M47 90 c-3 9 2 14 8 14 M73 90 c3 9 -2 14 -8 14" stroke="#3b4b5a" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="55" cy="105" r="3.2" fill="#3b4b5a"/><circle cx="65" cy="105" r="3" fill="#ffffff" stroke="#3b4b5a" stroke-width="2"/>`;
  switch(kind){
    case "femme":
      back=`<path d="M38 ${hy-2} C36 ${hy-30} 84 ${hy-30} 82 ${hy-2} C84 ${hy+22} 86 ${hy+40} 80 ${hy+46} H40 C34 ${hy+40} 36 ${hy+22} 38 ${hy-2} Z" fill="${hair}"/>`;
      front=`<path d="M40 ${hy-4} C42 ${hy-26} 78 ${hy-28} 80 ${hy-6} C72 ${hy-14} 58 ${hy-16} 48 ${hy-8} C45 ${hy-6} 42 ${hy-4} 40 ${hy+4} Z" fill="${hair}"/>`;
      body=shoulders(cloth); extra=`<path d="M50 85 Q60 96 70 85" fill="none" stroke="#f3e2c8" stroke-width="2"/>`; break;
    case "homme":
      front=`<path d="M40 ${hy-2} C38 ${hy-26} 82 ${hy-30} 80 ${hy-4} C80 ${hy-8} 76 ${hy-13} 70 ${hy-14} C62 ${hy-11} 52 ${hy-13} 44 ${hy-10} C42 ${hy-8} 41 ${hy-5} 40 ${hy-2} Z" fill="${hair}"/>`;
      body=shoulders(cloth)+`<path d="M53 84 L60 94 L67 84 Z" fill="#f4f1ec"/>`; break;
    case "barbe":
      front=`<path d="M40 ${hy-2} C38 ${hy-27} 82 ${hy-30} 80 ${hy-4} C79 ${hy-10} 74 ${hy-14} 66 ${hy-13} C58 ${hy-15} 48 ${hy-12} 42 ${hy-6} Z" fill="${hair}"/>
        <path d="M41 ${hy+2} C41 ${hy+22} 50 ${hy+26} 60 ${hy+26} C70 ${hy+26} 79 ${hy+22} 79 ${hy+2} C76 ${hy+12} 70 ${hy+14} 60 ${hy+11} C50 ${hy+14} 44 ${hy+12} 41 ${hy+2} Z" fill="${hair}"/>
        <path d="M54 ${ey+9} q6 3 12 0" stroke="${sk}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
      body=shoulders(cloth); break;
    case "voilee":
      back=`<path d="M34 ${hy+2} C32 ${hy-34} 88 ${hy-34} 86 ${hy+2} C88 ${hy+22} 92 ${hy+30} 98 ${hy+40} C84 ${hy+36} 36 ${hy+36} 22 ${hy+40} C28 ${hy+30} 32 ${hy+22} 34 ${hy+2} Z" fill="${cloth}"/>`;
      front=`<path d="M38 ${hy+4} C36 ${hy-28} 84 ${hy-28} 82 ${hy+4} C82 ${hy+20} 74 ${hy+30} 60 ${hy+30} C46 ${hy+30} 38 ${hy+20} 38 ${hy+4} Z M60 ${hy-20} C48 ${hy-20} 42 ${hy-10} 42 ${hy+2} C42 ${hy+16} 50 ${hy+24} 60 ${hy+24} C70 ${hy+24} 78 ${hy+16} 78 ${hy+2} C78 ${hy-10} 72 ${hy-20} 60 ${hy-20} Z" fill="${cloth}" fill-rule="evenodd"/>
        <path d="M42 ${hy-2} C46 ${hy-16} 74 ${hy-16} 78 ${hy-2}" stroke="#ffffff" stroke-opacity=".18" stroke-width="2" fill="none"/>`;
      body=shoulders(cloth,48,80); break;
    case "dame":
      back=`<circle cx="60" cy="${hy-24}" r="9" fill="${grey}"/>`;
      front=`<path d="M40 ${hy+2} C37 ${hy-28} 83 ${hy-28} 80 ${hy+2} C78 ${hy-8} 72 ${hy-14} 60 ${hy-13} C48 ${hy-14} 42 ${hy-8} 40 ${hy+2} Z" fill="${grey}"/>`+glasses;
      body=shoulders(cloth)+`<g fill="#f6efe2"><circle cx="52" cy="88" r="1.8"/><circle cx="56" cy="90.5" r="1.8"/><circle cx="60" cy="91.3" r="1.8"/><circle cx="64" cy="90.5" r="1.8"/><circle cx="68" cy="88" r="1.8"/></g>`; break;
    case "monsieur":
      front=`<path d="M40 ${hy+4} C38 ${hy-6} 40 ${hy-12} 44 ${hy-14} C44 ${hy-6} 43 ${hy} 43 ${hy+6} Z M80 ${hy+4} C82 ${hy-6} 80 ${hy-12} 76 ${hy-14} C76 ${hy-6} 77 ${hy} 77 ${hy+6} Z" fill="${grey}"/>
        <path d="M51 ${ey+8} q9 -3 18 0 q-9 4 -18 0 Z" fill="${grey}"/>`+glasses;
      body=shoulders(cloth)+`<path d="M53 84 L60 96 L67 84 Z" fill="#f4f1ec"/><path d="M58.5 88 h3 l1.5 12 -3 4 -3 -4 Z" fill="#702629"/>`; break;
    case "fille":
      back=`<circle cx="${60-hrx-6}" cy="${hy-6}" r="8" fill="${hair}"/><circle cx="${60+hrx+6}" cy="${hy-6}" r="8" fill="${hair}"/><circle cx="${60-hrx-1}" cy="${hy-11}" r="2.6" fill="#f2b8b2"/><circle cx="${60+hrx+1}" cy="${hy-11}" r="2.6" fill="#f2b8b2"/>`;
      front=`<path d="M39 ${hy+2} C37 ${hy-30} 83 ${hy-30} 81 ${hy+2} C76 ${hy-10} 66 ${hy-12} 60 ${hy-18} C54 ${hy-12} 44 ${hy-10} 39 ${hy+2} Z" fill="${hair}"/>`;
      body=shoulders(cloth,36,86)+`<path d="M52 86 Q60 92 68 86" fill="none" stroke="#ffffff" stroke-opacity=".6" stroke-width="2"/>`; break;
    case "garcon":
      front=`<path d="M39 ${hy} C36 ${hy-26} 84 ${hy-32} 81 ${hy-2} C80 ${hy-10} 76 ${hy-12} 72 ${hy-12} L70 ${hy-16} L66 ${hy-11} L60 ${hy-17} L56 ${hy-11} L50 ${hy-15} L48 ${hy-9} C44 ${hy-8} 41 ${hy-5} 39 ${hy} Z" fill="${hair}"/>`;
      body=shoulders(cloth,36,86)+`<path d="M24 112 h72" stroke="#ffffff" stroke-opacity=".35" stroke-width="4"/>`; break;
    case "bebe":
      front=`<path d="M60 ${hy-23} c-6 -6 2 -12 6 -7 c2 3 -2 6 -4 3" stroke="${hair}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
      body=shoulders(cloth,32,90)+`<path d="M48 92 Q60 102 72 92" fill="#ffffff" fill-opacity=".7"/>`; break;
    case "medf":
      back=`<circle cx="60" cy="${hy-24}" r="8.5" fill="${hair}"/>`;
      front=`<path d="M40 ${hy+2} C37 ${hy-28} 83 ${hy-28} 80 ${hy+2} C76 ${hy-10} 68 ${hy-14} 58 ${hy-12} C50 ${hy-11} 43 ${hy-6} 40 ${hy+2} Z" fill="${hair}"/>`;
      body=coat; break;
    case "medh":
      front=`<path d="M40 ${hy-2} C38 ${hy-26} 82 ${hy-30} 80 ${hy-4} C80 ${hy-8} 76 ${hy-13} 70 ${hy-14} C62 ${hy-11} 52 ${hy-13} 44 ${hy-10} C42 ${hy-8} 41 ${hy-5} 40 ${hy-2} Z" fill="${hair}"/>`+glasses;
      body=coat; break;
    case "accueil":
      back=`<path d="M38 ${hy-2} C36 ${hy-30} 84 ${hy-30} 82 ${hy-2} C83 ${hy+12} 84 ${hy+22} 80 ${hy+26} H40 C36 ${hy+22} 37 ${hy+12} 38 ${hy-2} Z" fill="${hair}"/>`;
      front=`<path d="M40 ${hy-2} C42 ${hy-26} 78 ${hy-28} 80 ${hy-4} C70 ${hy-12} 54 ${hy-16} 46 ${hy-6} C44 ${hy-4} 42 ${hy-3} 40 ${hy+2} Z" fill="${hair}"/>
        <path d="M37 ${hy+2} C35 ${hy-30} 85 ${hy-30} 83 ${hy+2}" stroke="${ink}" stroke-width="2.6" fill="none"/><rect x="33" y="${hy-4}" width="7" height="12" rx="3" fill="${ink}"/><rect x="80" y="${hy-4}" width="7" height="12" rx="3" fill="${ink}"/>
        <path d="M37 ${hy+8} C38 ${hy+20} 46 ${hy+22} 52 ${hy+20}" stroke="${ink}" stroke-width="1.8" fill="none"/><circle cx="53" cy="${hy+20}" r="2.2" fill="${ink}"/>`;
      body=shoulders(cloth)+`<path d="M50 85 Q60 96 70 85" fill="none" stroke="#d8bb80" stroke-width="2"/>`; break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><clipPath id="avc"><circle cx="60" cy="60" r="60"/></clipPath></defs>
   <g clip-path="url(#avc)"><rect width="120" height="120" fill="${bg}"/><g transform="translate(60 66) scale(1.1) translate(-60 -62)">${back}${neck}${body}${extra}${ears}${head}${face}${front}</g></g></svg>`;
}
// dessin → image PNG 256 px (envoyée comme une photo de profil)
async function avdPng(kind,tone){
  const url="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(avdSVG(kind,tone));
  const img=await new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=url; });
  const c=document.createElement("canvas"); c.width=c.height=256; c.getContext("2d").drawImage(img,0,0,256,256);
  return await new Promise(ok=>c.toBlob(ok,"image/png"));
}
function openAvatarPicker(){
  const kids=S.me.role==="patient";
  let tone=(()=>{ try{ return localStorage.getItem("cmpl_avtone")||"clair"; }catch(e){ return "clair"; } })(), pick=null;
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-labelledby","avp-t");
  const kinds=AVD_KINDS.filter(k=>kids?!["medf","medh","accueil"].includes(k[0]):true);
  const drawGrid=()=>v.querySelector(".avgrid").innerHTML=kinds.map(([k,l])=>`<button type="button" class="avopt" data-avk="${k}" aria-pressed="${pick===k}" aria-label="${esc(l)}"><span>${avdSVG(k,tone).replace(/avc/g,"avc-"+k)}</span><small>${esc(l)}</small></button>`).join("");
  v.innerHTML=`<div class="mbox avbox"><h2 id="avp-t">Choisir un dessin</h2><p class="hint">Si vous préférez ne pas mettre de photo. Vous pourrez le changer quand vous voulez.</p>
    <div class="seg avtones" role="group" aria-label="Teinte de peau">${[["clair","Clair"],["mat","Mat"],["fonce","Foncé"]].map(([k,l])=>`<button type="button" data-tone="${k}" aria-pressed="${tone===k}"><i style="background:${AVD_TONES[k][0]}"></i>${l}</button>`).join("")}</div>
    <div class="avgrid"></div>
    <div class="btnrow"><button class="btn" id="avp-ok" disabled>Utiliser ce dessin</button><button class="btn ghost" id="avp-x">Annuler</button></div></div>`;
  document.body.appendChild(v); drawGrid();
  const close=()=>v.remove(); v.querySelector("#avp-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  v.querySelectorAll("[data-tone]").forEach(b=>b.onclick=()=>{ tone=b.dataset.tone; try{ localStorage.setItem("cmpl_avtone",tone); }catch(e){} v.querySelectorAll("[data-tone]").forEach(x=>x.setAttribute("aria-pressed",x===b)); drawGrid(); });
  v.querySelector(".avgrid").onclick=e=>{ const b=e.target.closest("[data-avk]"); if(!b) return; pick=b.dataset.avk; v.querySelectorAll("[data-avk]").forEach(x=>x.setAttribute("aria-pressed",x===b)); v.querySelector("#avp-ok").disabled=false; };
  v.querySelector("#avp-ok").onclick=async()=>{ if(!pick) return; const ok=v.querySelector("#avp-ok"); ok.disabled=true;
    try{ const blob=await avdPng(pick,tone), data=await blobToB64(blob);
      if(await run(()=>sb.rpc("set_my_avatar",{p_data:data}),"Dessin enregistré")){ const old=AV.get(S.me.id); if(old) URL.revokeObjectURL(old); AV.set(S.me.id,URL.createObjectURL(blob)); close(); render(); } else ok.disabled=false; }
    catch(e){ ok.disabled=false; toast("Le dessin n'a pas pu être préparé. Réessayez."); } };
}

/* ---------- messagerie : épingles, classement, « concerne des patients » ---------- */
const tPinned = t => !!tMembers(t.id).find(m=>m.user_id===S.me.id)?.pinned_at;
const TFILTERS=[["all","Toutes"],["unread","Non lues"],["flag","Prioritaires"],["group","Groupes"],["direct","À deux"],["pat","Patients"]];
function tFilterOk(t,f){ return f==="all"||(f==="unread"&&tUnread(t)>0)||(f==="flag"&&tFlagged(t))||(f==="group"&&t.kind!=="direct")||(f==="direct"&&t.kind==="direct")||(f==="pat"&&t.patient_related); }
async function loadOlder(t){
  const first=tMsgs(t.id)[0], before=first?first.created_at:new Date().toISOString();
  const {data,error}=await sb.from("team_messages").select("id,thread_id,author_id,body,request_id,file_mime,file_name,file_size,created_at"+(S.team2.rxOk?",reply_to":"")+(S.tEditOk?",edited_at,deleted_at":"")).eq("thread_id",t.id).lt("created_at",before).order("created_at",{ascending:false}).limit(100);
  if(error){ toast(frError(error)); return; }
  const have=new Set(S.team2.msgs.map(m=>m.id)), add=(data||[]).filter(m=>!have.has(m.id));
  S.team2.msgs=[...add,...S.team2.msgs].sort((a,b)=>a.created_at.localeCompare(b.created_at));
  (S.team2.older||(S.team2.older={}))[t.id]=(data||[]).length<100?"fin":"plus";
  render();
}

/* ---------- horaires des accueillantes ---------- */
const HK={travail:["Travail",""],conge:["Congé","CO"],maladie:["Maladie","MA"],ferie:["Férié","FE"],formation:["Formation","FO"],recup:["Récupération","RE"],autre:["Autre","AU"]};
const DOWS=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
const isoD = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
function mondayOf(iso){ const d=new Date(iso+"T12:00"); d.setDate(d.getDate()-((d.getDay()+6)%7)); return isoD(d); }
const hm2min = t => { if(!t) return 0; const [h,m]=t.split(":").map(Number); return h*60+m; };
const minTxt = m => { const s=m<0?"-":""; m=Math.abs(Math.round(m)); return `${s}${Math.floor(m/60)} h ${String(m%60).padStart(2,"0")}`; };
const hoursOf = r => r&&r.kind==="travail" ? Math.max(0,hm2min(r.end_t)-hm2min(r.start_t)-(r.break_min||0)) : 0;
const t5 = t => (t||"").slice(0,5);
function officePeople(from,to){
  const ids=new Set((S.team||[]).filter(t=>t.status==="active"&&t.role==="secretariat").map(t=>t.id));
  (S.hours2||[]).filter(h=>h.day>=from&&h.day<=to).forEach(h=>ids.add(h.user_id));
  (S.hoursExtra||[]).forEach(id=>ids.add(id));
  if(S.me.role==="secretariat") ids.add(S.me.id);
  return [...ids].sort((a,b)=>(a===S.me.id?-1:b===S.me.id?1:staffName(a).localeCompare(staffName(b))));
}
async function loadHours(fromISO,toISO){
  const [h,w]=await Promise.all([sb.from("staff_hours").select("*").gte("day",fromISO).lte("day",toISO).order("day"),
    sb.from("staff_hours_weeks").select("*").gte("week_start",addDays(fromISO,-6)).lte("week_start",toISO)]);
  if(h.error){ S.hours2=[]; S.hoursErr=frError(h.error); return; }
  S.hoursErr=null;
  if(S.hcolorsOk!==false){ const hc=await sb.from("staff_hours_colors").select("user_id,color"); if(hc.error) S.hcolorsOk=false; else { S.hcolorsOk=true; S.hcolors=hc.data||[]; } }
  const keep=(S.hours2||[]).filter(x=>x.day<fromISO||x.day>toISO); S.hours2=[...keep,...(h.data||[])];
  if(S.hnotesOk!==false){ const nt=await sb.from("staff_hours_notes").select("*").gte("week_start",addDays(fromISO,-6)).lte("week_start",toISO);
    if(nt.error) S.hnotesOk=false; else { S.hnotesOk=true; const ks=new Set((nt.data||[]).map(x=>x.week_start)); S.hnotes=[...(S.hnotes||[]).filter(x=>!ks.has(x.week_start)),...(nt.data||[])]; } }
  const keepW=(S.hweeks||[]).filter(x=>!(w.data||[]).some(y=>y.user_id===x.user_id&&y.week_start===x.week_start)); S.hweeks=[...keepW,...(w.data||[])];
}
const hourRow = (uid,day) => (S.hours2||[]).find(h=>h.user_id===uid&&h.day===day);
const weekOk = (uid,wk) => !!(S.hweeks||[]).find(w=>w.user_id===uid&&w.week_start===wk&&w.validated_at);
function hoursHTML(){
  const H=S.hv||(S.hv={week:mondayOf(todayISO()),mode:"week",month:todayISO().slice(0,7)});
  const tabs=`<div class="seg" role="group" aria-label="Affichage"><button data-hmode="week" aria-pressed="${H.mode==="week"}">Semaine</button><button data-hmode="month" aria-pressed="${H.mode==="month"}">Mois (secrétariat social)</button></div>`;
  const head=`<div class="chead"><div><h1>Horaires de l'accueil</h1><p>Les accueillantes encodent et corrigent les heures de toute l'équipe de l'accueil ; l'administration vérifie et valide chaque semaine. Les totaux se calculent tout seuls.</p></div>${tabs}</div>`;
  if(S.hoursLoaded!==`${H.mode}:${H.mode==="week"?H.week:H.month}`) return head+`<div class="empty">Chargement…</div>`;
  if(S.hoursErr) return head+`<div class="empty">Les horaires ne sont pas encore disponibles (${esc(S.hoursErr)}). La mise à jour du serveur (migration 049) est-elle faite ?</div>`;
  return head+(H.mode==="week"?hoursWeekHTML(H):hoursMonthHTML(H));
}
// accueillantes : elles encodent pour toute l'équipe de l'accueil ; l'administration pour tout le monde
const canEditHours = uid => canManageOffice() || uid===S.me.id || (S.team||[]).some(t=>t.id===uid&&t.role==="secretariat");
function hoursNoteHTML(wk){
  if(S.hnotesOk===false) return "";
  const n=(S.hnotes||[]).find(x=>x.week_start===wk), d=S.hnoteDraft&&S.hnoteDraft.wk===wk?S.hnoteDraft.body:(n?.body||"");
  return `<section class="card hnote"><label class="fld" for="hn-body"><b>Désidératas et indisponibilités de la semaine</b>
    <textarea id="hn-body" rows="4" maxlength="4000" placeholder="Ex. Leïla : pas disponible jeudi après-midi. Fatima : souhaite finir à 17 h mercredi.">${esc(d)}</textarea></label>
    <div class="btnrow"><button type="button" class="btn" id="hn-save" ${S.hnoteDraft&&S.hnoteDraft.wk===wk?"":"disabled"}>Enregistrer</button><small class="hint">${n?`Modifié par ${esc(teamName(n.updated_by))} ${fmt(n.updated_at)}`:"Visible par le secrétariat et l'administration."}</small></div></section>`;
}
const hDot = uid => `<button type="button" class="hdot" data-hcolor="${uid}" style="background:${hoursColor(uid)}" title="Changer la couleur" aria-label="Couleur de ${esc(staffName(uid))}"></button>`;
function bindHoursNote(wk){
  const t=$("#hn-body"), b=$("#hn-save"); if(!t) return;
  t.oninput=()=>{ S.hnoteDraft={wk,body:t.value}; b.disabled=false; };
  b.onclick=async()=>{ b.disabled=true; const body=t.value;
    if(await run(()=>sb.rpc("set_hours_note",{p_week:wk,p_body:body}),"Enregistré")){ S.hnotes=(S.hnotes||[]).filter(x=>x.week_start!==wk); if(body.trim()) S.hnotes.push({week_start:wk,body,updated_by:S.me.id,updated_at:new Date().toISOString()}); S.hnoteDraft=null; render(); } else b.disabled=false; };
}
function hoursWeekHTML(H){
  const days=[...Array(6)].map((_,i)=>addDays(H.week,i)), wkEnd=addDays(H.week,6), people=officePeople(H.week,wkEnd), mgr=canManageOffice();
  const cell=(uid,day,tag)=>{ const r=hourRow(uid,day), can=mgr||(canEditHours(uid)&&!weekOk(uid,H.week));
    const inner=!r?`<span class="hz">—</span>`:r.kind==="travail"?`<b>${t5(r.start_t)}–${t5(r.end_t)}</b><small>${r.break_min?`pause ${r.break_min} min · `:""}${minTxt(hoursOf(r))}</small>`:`<b class="hk hk-${r.kind}">${HK[r.kind][0]}</b>${r.note?`<small>${esc(r.note)}</small>`:""}`;
    const tint=r&&r.kind==="travail"?` hasc" style="--hc:${hoursColor(uid)}`:"";
    const btn=can?`<button type="button" class="hcell${tint}" data-hc="${uid}|${day}" aria-label="${esc(staffName(uid))}, ${fmtDate(day+"T12:00")}">${inner}</button>`:`<div class="hcell ro${tint}">${inner}</div>`;
    return tag==="li"?`<li class="${day===todayISO()?"today":""}"><span class="hday">${DOWS[(new Date(day+"T12:00").getDay()+6)%7]} ${day.slice(8)}/${day.slice(5,7)}</span>${btn}</li>`:`<td class="${day===todayISO()?"today":""}">${btn}</td>`; };
  const tot=uid=>days.reduce((t,d)=>t+hoursOf(hourRow(uid,d)),0), abs=uid=>days.filter(d=>{ const r=hourRow(uid,d); return r&&r.kind!=="travail"; }).length;
  return `<div class="hweek">
   <div class="hnav"><button type="button" class="btn ghost" data-hw="-7" aria-label="Semaine précédente">‹</button><b>Semaine du ${H.week.slice(8)}/${H.week.slice(5,7)} au ${addDays(H.week,5).slice(8)}/${addDays(H.week,5).slice(5,7)}</b><button type="button" class="btn ghost" data-hw="7" aria-label="Semaine suivante">›</button>${H.week!==mondayOf(todayISO())?`<button type="button" class="linkbtn" data-hw="0">Cette semaine</button>`:""}</div>
   <div class="htable-wrap"><table class="htable"><thead><tr><th>Accueillante</th>${days.map(d=>`<th class="${d===todayISO()?"today":""}">${DOWS[new Date(d+"T12:00").getDay()===0?6:new Date(d+"T12:00").getDay()-1]} ${d.slice(8)}/${d.slice(5,7)}</th>`).join("")}<th>Total</th></tr></thead>
   <tbody>${people.length?people.map(uid=>{ const ok=weekOk(uid,H.week); return `<tr><th scope="row"><span class="hname">${hDot(uid)}${esc(staffName(uid))}${uid===S.me.id?" <small>(moi)</small>":""}</span>${ok?`<span class="pill st-traite">Validée</span>`:""}</th>${days.map(d=>cell(uid,d)).join("")}
     <td class="htot"><b>${minTxt(tot(uid))}</b>${abs(uid)?`<small>${abs(uid)} j. d'absence</small>`:""}${mgr?`<button type="button" class="mini ${ok?"ghostmini":""}" data-hval="${uid}" data-ok="${ok?0:1}">${ok?"Rouvrir":"Valider"}</button>`:""}</td></tr>`; }).join("")
     :`<tr><td colspan="8"><div class="empty">Aucune accueillante. Les comptes avec le rôle « Secrétariat » apparaissent ici.</div></td></tr>`}</tbody></table></div>
   <div class="hcards">${people.map(uid=>{ const ok=weekOk(uid,H.week); return `<section class="hcard"><header>${hDot(uid)}<b>${esc(staffName(uid))}${uid===S.me.id?" <small>(moi)</small>":""}</b>${ok?`<span class="pill st-traite">Validée</span>`:""}<span class="htot2">${minTxt(tot(uid))}</span></header><ul>${days.map(d=>cell(uid,d,"li")).join("")}</ul>${mgr?`<button type="button" class="mini ${ok?"ghostmini":""}" data-hval="${uid}" data-ok="${ok?0:1}">${ok?"Rouvrir la semaine":"Valider la semaine"}</button>`:""}</section>`; }).join("")}</div>
   <div class="btnrow">${mgr?`<button type="button" class="btn ghost" id="h-addp">+ Ajouter une personne au tableau</button>`:""}<button type="button" class="btn ghost" id="h-copy">Copier la semaine précédente (cases vides)</button><button type="button" class="btn ghost" data-hxlsx="${H.week.slice(0,7)}">Planning Excel du mois</button></div>
   <p class="hint">Touchez une case pour encoder l'heure d'arrivée, de départ et la pause. Une semaine validée ne peut plus être changée que par l'administration. Gardé 5 ans.</p>
   ${hoursNoteHTML(H.week)}</div>`;
}
function monthDays(ym){ const [y,m]=ym.split("-").map(Number), n=new Date(y,m,0).getDate(); return [...Array(n)].map((_,i)=>`${ym}-${String(i+1).padStart(2,"0")}`); }
function hoursMonthHTML(H){
  const days=monthDays(H.month), people=officePeople(days[0],days[days.length-1]);
  const label=new Date(H.month+"-15").toLocaleDateString("fr-BE",{month:"long",year:"numeric"});
  const row=uid=>{ const rs=days.map(d=>hourRow(uid,d)).filter(Boolean), work=rs.filter(r=>r.kind==="travail");
    const cnt=k=>rs.filter(r=>r.kind===k).length, weeks=[...new Set(days.map(mondayOf))], nv=weeks.filter(w=>rs.some(r=>mondayOf(r.day)===w)&&!weekOk(uid,w)).length;
    return `<tr><th scope="row">${esc(staffName(uid))}</th><td><b>${minTxt(work.reduce((t,r)=>t+hoursOf(r),0))}</b></td><td>${work.length}</td>${["conge","maladie","ferie","formation","recup","autre"].map(k=>`<td>${cnt(k)||""}</td>`).join("")}<td>${nv?`<span class="pill st-wait">${nv} à valider</span>`:rs.length?`<span class="pill st-traite">OK</span>`:""}</td></tr>`; };
  return `<div class="hweek"><div class="hnav"><button type="button" class="btn ghost" data-hm="-1" aria-label="Mois précédent">‹</button><b class="cap">${label}</b><button type="button" class="btn ghost" data-hm="1" aria-label="Mois suivant">›</button></div>
   <div class="htable-wrap hm"><table class="htable hmonth"><thead><tr><th>Accueillante</th><th>Heures prestées</th><th>Jours</th>${["conge","maladie","ferie","formation","recup","autre"].map(k=>`<th>${HK[k][0]}</th>`).join("")}<th>Semaines</th></tr></thead>
   <tbody>${people.map(row).join("")||`<tr><td colspan="10"><div class="empty">Rien d'encodé ce mois-ci.</div></td></tr>`}</tbody></table></div>
   <div class="btnrow"><button type="button" class="btn" data-hxlsx="${H.month}">Télécharger le planning Excel</button><button type="button" class="linkbtn" id="h-csv">Détail jour par jour (CSV)</button></div>
   <p class="hint">Le planning Excel reprend le tableau du secrétariat : les heures de la journée, une couleur par accueillante, les désidératas de chaque semaine et le total du mois (pour le secrétariat social). Le détail CSV donne une ligne par jour et par personne.</p></div>`;
}
function csvDownload(name,rows){
  const txt="﻿"+rows.map(r=>r.map(c=>{ const s=String(c??""); return /[;"\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s; }).join(";")).join("\r\n");
  const blob=new Blob([txt],{type:"text/csv;charset=utf-8"});
  saveFile(blob,name).catch(()=>toast("Le fichier n'a pas pu être enregistré."));
}
async function hoursEnsure(){ const H=S.hv; const k=`${H.mode}:${H.mode==="week"?H.week:H.month}`; if(S.hoursLoaded===k) return;
  if(H.mode==="week") await loadHours(addDays(H.week,-7),addDays(H.week,6)); else { const d=monthDays(H.month); await loadHours(mondayOf(d[0]),d[d.length-1]); }
  S.hoursLoaded=k; if(S.cscreen==="hours") render(); }
function editHourCell(uid,day){
  const r=hourRow(uid,day)||{kind:"travail",start_t:null,end_t:null,break_min:0,note:""};
  const prev=(S.hours2||[]).filter(h=>h.user_id===uid&&h.kind==="travail"&&h.day<day).sort((a,b)=>b.day.localeCompare(a.day))[0];
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); v.setAttribute("aria-labelledby","hc-t");
  v.innerHTML=`<div class="mbox"><h2 id="hc-t">${esc(staffName(uid))}</h2><p class="hint capp">${new Date(day+"T12:00").toLocaleDateString("fr-BE",{weekday:"long",day:"numeric",month:"long"})}</p>
    <label class="fld">Type<select id="hc-k">${Object.entries(HK).map(([k,[l]])=>`<option value="${k}" ${r.kind===k?"selected":""}>${l}</option>`).join("")}</select></label>
    <div id="hc-times" class="row3"><label class="fld">Arrivée<input id="hc-s" type="time" step="300" value="${t5(r.start_t)||t5(prev?.start_t)||"09:00"}"></label><label class="fld">Départ<input id="hc-e" type="time" step="300" value="${t5(r.end_t)||t5(prev?.end_t)||"17:00"}"></label><label class="fld">Pause (min)<input id="hc-b" type="number" min="0" max="600" step="5" inputmode="numeric" value="${r.kind==="travail"?(r.break_min||0):(prev?.break_min??30)}"></label></div>
    <p class="hint" id="hc-tot"></p>
    <label class="fld">Remarque (facultatif)<input id="hc-n" maxlength="80" value="${esc(r.note||"")}" placeholder="Ex. remplacement de Fatima"></label>
    <div class="btnrow"><button class="btn" id="hc-ok">Enregistrer</button>${hourRow(uid,day)?`<button class="btn ghost" id="hc-del">Vider la case</button>`:""}<button class="btn ghost" id="hc-x">Annuler</button></div></div>`;
  document.body.appendChild(v);
  const k=v.querySelector("#hc-k"), s=v.querySelector("#hc-s"), e=v.querySelector("#hc-e"), b=v.querySelector("#hc-b");
  const upd=()=>{ v.querySelector("#hc-times").hidden=k.value!=="travail"; const m=hm2min(e.value)-hm2min(s.value)-(+b.value||0);
    v.querySelector("#hc-tot").textContent=k.value!=="travail"?"Pas d'heures comptées : le jour est noté comme absence.":m>0?`Heures prestées : ${minTxt(m)}`:"Vérifiez les heures (le départ doit être après l'arrivée)."; };
  [k,s,e,b].forEach(x=>x.oninput=x.onchange=upd); upd();
  const close=()=>v.remove(); v.querySelector("#hc-x").onclick=close; v.onclick=ev=>{ if(ev.target===v) close(); };
  const save=async(kind)=>{ const args={p_user:uid,p_day:day,p_kind:kind,p_start:kind==="travail"?s.value:null,p_end:kind==="travail"?e.value:null,p_break:kind==="travail"?(+b.value||0):0,p_note:v.querySelector("#hc-n").value};
    if(await run(()=>sb.rpc("set_hours",args),kind?"Enregistré":"Case vidée")){ S.hours2=(S.hours2||[]).filter(h=>!(h.user_id===uid&&h.day===day));
      if(kind) S.hours2.push({user_id:uid,day,kind,start_t:args.p_start,end_t:args.p_end,break_min:args.p_break,note:args.p_note.trim()||null}); close(); render(); } };
  v.querySelector("#hc-ok").onclick=()=>save(k.value);
  const d=v.querySelector("#hc-del"); if(d) d.onclick=()=>save("");
  k.focus();
}
function bindHours(){
  const H=S.hv; hoursEnsure();
  $$("[data-hmode]").forEach(b=>b.onclick=()=>{ H.mode=b.dataset.hmode; render(); });
  $$("[data-hw]").forEach(b=>b.onclick=()=>{ const n=+b.dataset.hw; H.week=n?addDays(H.week,n):mondayOf(todayISO()); render(); });
  $$("[data-hm]").forEach(b=>b.onclick=()=>{ const [y,m]=H.month.split("-").map(Number), d=new Date(y,m-1+(+b.dataset.hm),15); H.month=isoD(d).slice(0,7); render(); });
  $$("[data-hc]").forEach(b=>b.onclick=()=>{ const [u,d]=b.dataset.hc.split("|"); editHourCell(u,d); });
  $$("[data-hval]").forEach(b=>b.onclick=async()=>{ const ok=b.dataset.ok==="1";
    if(await run(()=>sb.rpc("validate_hours_week",{p_user:b.dataset.hval,p_week:H.week,p_ok:ok}),ok?"Semaine validée":"Semaine rouverte")){
      S.hweeks=(S.hweeks||[]).filter(w=>!(w.user_id===b.dataset.hval&&w.week_start===H.week)); S.hweeks.push({user_id:b.dataset.hval,week_start:H.week,validated_at:ok?new Date().toISOString():null}); render(); } });
  const ap=$("#h-addp"); if(ap) ap.onclick=()=>pickColleagues("Ajouter au tableau",officePeople(H.week,addDays(H.week,6)),async ids=>{ S.hoursExtra=[...new Set([...(S.hoursExtra||[]),...ids])]; render(); return true; });
  bindHoursNote(H.week);
  $$("[data-hcolor]").forEach(b=>b.onclick=e=>{ e.stopPropagation(); pickHoursColor(b.dataset.hcolor); });
  $$("[data-hxlsx]").forEach(b=>b.onclick=async()=>{ const ym=b.dataset.hxlsx, d=monthDays(ym); b.disabled=true;
    try{ await loadHours(mondayOf(d[0]),d[d.length-1]); if(!(S.hours2||[]).some(h=>h.day>=d[0]&&h.day<=d[d.length-1])){ toast("Rien d'encodé ce mois-là."); return; }
      await saveFile(hoursPlanningXlsx(ym),`horaires-accueil-${ym}.xlsx`); }
    catch(e){ console.error(e); toast("Le fichier n'a pas pu être préparé."); } finally{ b.disabled=false; } });
  const cp=$("#h-copy"); if(cp) cp.onclick=async()=>{ const who=officePeople(H.week,addDays(H.week,6)).filter(canEditHours); let n=0;
    for(const uid of who){ if(!canManageOffice()&&weekOk(uid,H.week)) continue;
      for(let i=0;i<6;i++){ const d=addDays(H.week,i), src=hourRow(uid,addDays(d,-7)); if(!src||hourRow(uid,d)) continue;
        const {error}=await sb.rpc("set_hours",{p_user:uid,p_day:d,p_kind:src.kind,p_start:src.start_t,p_end:src.end_t,p_break:src.break_min,p_note:src.note});
        if(error){ toast(frError(error)); break; } n++; } }
    S.hoursLoaded=null; toast(n?`${n} case${n>1?"s":""} recopiée${n>1?"s":""}`:"Rien à recopier (cases déjà remplies, ou semaine précédente vide)"); render(); };
  const csv=$("#h-csv"); if(csv) csv.onclick=()=>{ const days=monthDays(H.month), people=officePeople(days[0],days[days.length-1]), rows=[["Nom","Date","Jour","Type","Arrivée","Départ","Pause (min)","Heures","Heures (décimal)","Remarque","Semaine validée"]];
    for(const uid of people) for(const d of days){ const r=hourRow(uid,d); if(!r) continue; const m=hoursOf(r);
      rows.push([staffName(uid),`${d.slice(8)}/${d.slice(5,7)}/${d.slice(0,4)}`,DOWS[(new Date(d+"T12:00").getDay()+6)%7],HK[r.kind][0],t5(r.start_t),t5(r.end_t),r.kind==="travail"?r.break_min:"",r.kind==="travail"?minTxt(m):"",r.kind==="travail"?(m/60).toFixed(2).replace(".",","):"",r.note||"",weekOk(uid,mondayOf(d))?"oui":"non"]); }
    if(rows.length<2) return toast("Rien d'encodé ce mois-ci.");
    csvDownload(`horaires-accueil-${H.month}.csv`,rows); };
}

/* ---------- caisse (paiements en espèces) ---------- */
const CASH_KINDS={consultation:"Consultation",visite:"Visite à domicile",attestation:"Attestation",certificat:"Certificat",vaccin:"Vaccin",autre:"Autre"};
const cashKind = k => CASH_KINDS[k]||"Autre";
const eur = v => (Number(v)||0).toLocaleString("fr-BE",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
async function loadCash(ym){
  const d=monthDays(ym);
  const [c,r,to]=await Promise.all([sb.from("cash_payments").select("*").gte("paid_on",d[0]).lte("paid_on",d[d.length-1]).order("paid_on",{ascending:false}).order("id",{ascending:false}),
    sb.from("cash_reports").select("*").order("month",{ascending:false}).limit(24), S.cashTo===undefined?sb.rpc("get_cash_report_to"):Promise.resolve({data:S.cashTo})]);
  if(c.error){ S.cashErr=frError(c.error); S.cash=[]; } else { S.cashErr=null; S.cash=c.data||[]; }
  S.cashReports=r.data||[]; if(!to.error) S.cashTo=to.data||"admin@cmpl.be"; S.cashLoaded=ym; if(S.cscreen==="cash") render();
}
function cashHTML(){
  const ym=S.cashMonth||(S.cashMonth=todayISO().slice(0,7)), D=S.cashDraft||(S.cashDraft={day:todayISO(),amount:"",prov:S.me.provider_id||"",kind:"consultation",note:""});
  const label=new Date(ym+"-15").toLocaleDateString("fr-BE",{month:"long",year:"numeric"});
  const head=`<div class="chead"><div><h1>Caisse</h1><p>Les paiements en espèces, sans nom de patient. Rien ne s'efface : une erreur s'annule avec un motif. Le 1er de chaque mois, le résumé du mois précédent part par e-mail à <b>${esc(S.cashTo||"admin@cmpl.be")}</b>.</p></div></div>`;
  if(S.cashLoaded!==ym) return head+`<div class="empty">Chargement…</div>`;
  if(S.cashErr) return head+`<div class="empty">La caisse n'est pas encore disponible (${esc(S.cashErr)}). La mise à jour du serveur (migration 049) est-elle faite ?</div>`;
  const ok=(S.cash||[]).filter(c=>!c.cancelled_at), total=ok.reduce((t,c)=>t+Number(c.amount),0), today=ok.filter(c=>c.paid_on===todayISO()).reduce((t,c)=>t+Number(c.amount),0);
  const byProv={}; ok.forEach(c=>{ const k=c.provider_id||""; byProv[k]=(byProv[k]||0)+Number(c.amount); });
  const sent=(S.cashReports||[]).find(r=>r.month===ym+"-01");
  const days=[...new Set((S.cash||[]).map(c=>c.paid_on))];
  const canCancel=c=>!c.cancelled_at&&(canManageOffice()||(c.created_by===S.me.id&&Date.now()-new Date(c.created_at)<864e5));
  return head+`<div class="taskgrid cashgrid">
   <section class="card taskform"><h3>Nouveau paiement</h3>
    <div class="row2"><label class="fld">Montant (€)<input id="ca-amt" type="text" inputmode="decimal" autocomplete="off" placeholder="Ex. 25" value="${esc(D.amount)}"></label>
     <label class="fld">Date<input id="ca-day" type="date" value="${esc(D.day)}" max="${todayISO()}"></label></div>
    <div class="cachips" role="group" aria-label="Montant rapide">${[3,4,6,11].map(v=>`<button type="button" class="mini ghostmini" data-camt="${v}">${v} €</button>`).join("")}</div>
    <div class="row2"><label class="fld">Prestataire<select id="ca-prov"><option value="">— (aucun)</option>${P.list().map(p=>`<option value="${p.id}" ${D.prov===p.id?"selected":""}>${esc(p.display_name)}</option>`).join("")}</select></label>
     <label class="fld">Prestation<select id="ca-kind">${Object.entries(CASH_KINDS).map(([k,l])=>`<option value="${k}" ${D.kind===k?"selected":""}>${l}</option>`).join("")}</select></label></div>
    <label class="fld">Remarque (facultatif, jamais de nom de patient)<input id="ca-note" maxlength="80" value="${esc(D.note)}" placeholder="Ex. 2 certificats"></label>
    <div class="btnrow"><button class="btn" id="ca-add">Encoder le paiement</button></div>
   </section>
   <section>
    <div class="hnav"><button type="button" class="btn ghost" data-cm="-1" aria-label="Mois précédent">‹</button><b class="cap">${label}</b><button type="button" class="btn ghost" data-cm="1" aria-label="Mois suivant" ${ym>=todayISO().slice(0,7)?"disabled":""}>›</button></div>
    <div class="cashsum"><div><small>Total du mois</small><b>${eur(total)}</b><small>${ok.length} paiement${ok.length>1?"s":""}</small></div>${ym===todayISO().slice(0,7)?`<div><small>Aujourd'hui</small><b>${eur(today)}</b></div>`:""}
     <div class="cashprov">${Object.entries(byProv).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<span>${esc(provName(k)||"Sans prestataire")} <b>${eur(v)}</b></span>`).join("")}</div></div>
    <div class="list cashlist">${days.length?days.map(d=>{ const its=(S.cash||[]).filter(c=>c.paid_on===d), st=its.filter(c=>!c.cancelled_at).reduce((t,c)=>t+Number(c.amount),0);
      return `<p class="cashday"><span class="cap">${new Date(d+"T12:00").toLocaleDateString("fr-BE",{weekday:"long",day:"numeric",month:"long"})}</span><b>${eur(st)}</b></p>`+its.map(c=>`<div class="cashrow ${c.cancelled_at?"off":""}"><b class="camt">${eur(c.amount)}</b><span><b>${cashKind(c.kind)}</b>${c.provider_id?` · ${esc(provName(c.provider_id))}`:""}${c.note?`<small>${esc(c.note)}</small>`:""}<small>Encodé par ${esc(teamName(c.created_by))} à ${new Date(c.created_at).toLocaleTimeString("fr-BE",{hour:"2-digit",minute:"2-digit"})}${c.cancelled_at?` · <b>annulé</b> par ${esc(teamName(c.cancelled_by))} : ${esc(c.cancel_reason||"")}`:""}</small></span>${canCancel(c)?`<button type="button" class="linkbtn" data-cacx="${c.id}">Annuler</button>`:""}</div>`).join(""); }).join("")
      :`<div class="empty">Aucun paiement en espèces ce mois-ci.</div>`}</div>
    <div class="btnrow"><button type="button" class="btn ghost" id="ca-csv" ${(S.cash||[]).length?"":"disabled"}>Télécharger pour Excel</button>${canManageOffice()?`<button type="button" class="btn ghost" id="ca-send">Envoyer le résumé de ce mois maintenant</button>`:""}${isAdmin()?`<button type="button" class="linkbtn" id="ca-to">Changer l'adresse du résumé</button>`:""}</div>
    <p class="hint">${sent?`Résumé de ce mois envoyé le ${fmtDate(sent.sent_at)} à ${esc(sent.sent_to||"")}.`:"Résumé de ce mois : pas encore envoyé."} Gardé 10 ans (documents comptables).</p>
   </section></div>`;
}
function bindCash(){
  const ym=S.cashMonth, D=S.cashDraft; if(S.cashLoaded!==ym){ loadCash(ym); return; }
  const f={amount:"#ca-amt",day:"#ca-day",prov:"#ca-prov",kind:"#ca-kind",note:"#ca-note"};
  Object.entries(f).forEach(([k,s])=>{ const el=$(s); if(el) el.oninput=el.onchange=()=>{ D[k]=el.value; }; });
  $$("[data-camt]").forEach(b=>b.onclick=()=>{ D.amount=b.dataset.camt; $("#ca-amt").value=D.amount; });
  $$("[data-cm]").forEach(b=>b.onclick=()=>{ const [y,m]=ym.split("-").map(Number); S.cashMonth=isoD(new Date(y,m-1+(+b.dataset.cm),15)).slice(0,7); render(); });
  $("#ca-add").onclick=async()=>{ const amt=parseFloat(String(D.amount).replace(",",".").replace(/[^\d.]/g,""));
    if(!(amt>0)) return toast("Indiquez le montant.");
    const btn=$("#ca-add"); btn.disabled=true;
    if(await run(()=>sb.rpc("add_cash",{p_day:D.day||null,p_amount:amt,p_provider:D.prov||null,p_kind:D.kind,p_note:D.note}),`${eur(amt)} encodé`)){
      S.cashDraft={...D,amount:"",note:""}; S.cashMonth=(D.day||todayISO()).slice(0,7); S.cashLoaded=null; render(); } else btn.disabled=false; };
  $$("[data-cacx]").forEach(b=>b.onclick=()=>{
    const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true");
    v.innerHTML=`<div class="mbox"><h2>Annuler ce paiement</h2><p class="hint">Il restera visible, barré, avec le motif. Il ne sera plus compté.</p><label class="fld">Motif<input id="cx-r" maxlength="120" placeholder="Ex. erreur de montant, encodé deux fois"></label>
      <div class="btnrow"><button class="btn" id="cx-ok">Annuler le paiement</button><button class="btn ghost" id="cx-x">Retour</button></div></div>`;
    document.body.appendChild(v); const close=()=>v.remove(); v.querySelector("#cx-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
    v.querySelector("#cx-ok").onclick=async()=>{ if(await run(()=>sb.rpc("cancel_cash",{p_id:+b.dataset.cacx,p_reason:v.querySelector("#cx-r").value}),"Paiement annulé")){ close(); S.cashLoaded=null; render(); } };
    v.querySelector("#cx-r").focus(); });
  const csv=$("#ca-csv"); if(csv) csv.onclick=()=>{ const rows=[["Date","Montant","Prestataire","Prestation","Remarque","Encodé par","Annulé","Motif annulation"]];
    (S.cash||[]).slice().reverse().forEach(c=>rows.push([`${c.paid_on.slice(8)}/${c.paid_on.slice(5,7)}/${c.paid_on.slice(0,4)}`,Number(c.amount).toFixed(2).replace(".",","),provName(c.provider_id),cashKind(c.kind),c.note||"",teamName(c.created_by),c.cancelled_at?"oui":"",c.cancel_reason||""]));
    csvDownload(`caisse-${ym}.csv`,rows); };
  const snd=$("#ca-send"); if(snd) snd.onclick=async()=>{ if(!confirmInline(snd,"Envoyer le résumé ?")) return; snd.disabled=true;
    const {data,error}=await sb.rpc("send_cash_report",{p_month:ym+"-01"}); snd.disabled=false; if(error) return toast(frError(error)); toast(data||"Envoyé"); S.cashLoaded=null; render(); };
  const to=$("#ca-to"); if(to) to.onclick=()=>{ const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true");
    v.innerHTML=`<div class="mbox"><h2>Adresse du résumé mensuel</h2><label class="fld">E-mail<input id="ct-e" type="email" value="${esc(S.cashTo||"admin@cmpl.be")}"></label><div class="btnrow"><button class="btn" id="ct-ok">Enregistrer</button><button class="btn ghost" id="ct-x">Annuler</button></div></div>`;
    document.body.appendChild(v); const close=()=>v.remove(); v.querySelector("#ct-x").onclick=close;
    v.querySelector("#ct-ok").onclick=async()=>{ const e=v.querySelector("#ct-e").value.trim(); if(await run(()=>sb.rpc("set_cash_report_to",{p_email:e}),"Adresse enregistrée")){ S.cashTo=e.toLowerCase(); close(); render(); } }; };
}

/* ---------- couleurs des accueillantes + fichier Excel « planning » (20261028a) ---------- */
const HCOLORS=[["#e9dc6e","Jaune"],["#8eb4e3","Bleu"],["#e0453f","Rouge"],["#e5b3e8","Rose"],["#9bd38b","Vert"],["#f2a65a","Orange"],["#7fd1c9","Turquoise"],["#c9c9c9","Gris"]];
function hoursColor(uid){
  const c=(S.hcolors||[]).find(x=>x.user_id===uid); if(c) return c.color;
  const ids=[...new Set([...(S.team||[]).filter(t=>t.role==="secretariat").map(t=>t.id),...(S.hours2||[]).map(h=>h.user_id)])].sort((a,b)=>staffName(a).localeCompare(staffName(b)));
  const used=new Set((S.hcolors||[]).map(x=>x.color)), free=HCOLORS.map(x=>x[0]).filter(x=>!used.has(x));
  const i=ids.filter(id=>!(S.hcolors||[]).some(x=>x.user_id===id)).indexOf(uid);
  return (free.length?free:HCOLORS.map(x=>x[0]))[Math.max(0,i)%(free.length||HCOLORS.length)];
}
function pickHoursColor(uid){
  const v=document.createElement("div"); v.className="modal"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true");
  const cur=hoursColor(uid);
  v.innerHTML=`<div class="mbox"><h2>Couleur de ${esc(staffName(uid))}</h2><p class="hint">La même couleur dans le tableau et dans le fichier Excel.</p>
    <div class="hcpick">${HCOLORS.map(([c,l])=>`<button type="button" data-hcol="${c}" aria-pressed="${c===cur}" aria-label="${l}"><i style="background:${c}"></i>${l}</button>`).join("")}</div>
    <div class="btnrow"><button class="btn ghost" id="hcp-x">Fermer</button></div></div>`;
  document.body.appendChild(v); const close=()=>v.remove(); v.querySelector("#hcp-x").onclick=close; v.onclick=e=>{ if(e.target===v) close(); };
  v.querySelectorAll("[data-hcol]").forEach(b=>b.onclick=async()=>{ const c=b.dataset.hcol;
    if(await run(()=>sb.rpc("set_hours_color",{p_user:uid,p_color:c}),"Couleur enregistrée")){ S.hcolors=[...(S.hcolors||[]).filter(x=>x.user_id!==uid),{user_id:uid,color:c}]; close(); render(); } });
}
// --- petit écrivain de fichiers .xlsx (sans bibliothèque externe) ---
const CRC_T=(()=>{ const t=new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
function crc32(u8){ let c=0xFFFFFFFF; for(let i=0;i<u8.length;i++) c=CRC_T[(c^u8[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
function zipStore(files){ // files: [[name, string]]
  const enc=new TextEncoder(), parts=[], central=[]; let off=0;
  const u16=n=>[n&255,(n>>>8)&255], u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
  for(const [name,str] of files){ const nm=enc.encode(name), data=enc.encode(str), crc=crc32(data);
    const head=[...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(data.length),...u32(data.length),...u16(nm.length),...u16(0)];
    parts.push(new Uint8Array(head),nm,data);
    central.push([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(data.length),...u32(data.length),...u16(nm.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)],nm);
    off+=head.length+nm.length+data.length; }
  let csize=0; const cparts=[]; for(let i=0;i<central.length;i+=2){ const h=new Uint8Array(central[i]); cparts.push(h,central[i+1]); csize+=h.length+central[i+1].length; }
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(csize),...u32(off),...u16(0)]);
  return new Blob([...parts,...cparts,end],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
const xesc = s => String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"");
const colName = n => { let s=""; n++; while(n>0){ const m=(n-1)%26; s=String.fromCharCode(65+m)+s; n=Math.floor((n-1)/26); } return s; };
// feuille : cells = Map("r,c" -> {v, fill, bold, border, align, wrap, italic, size}), merges=[[r1,c1,r2,c2]], widths=[...], heights={r:h}
function buildXlsx(sheetName, sh){ return buildXlsxBook([[sheetName,sh]]); }
// classeur de plusieurs feuilles : list = [[nom, feuille], …]
function buildXlsxBook(list){
  const fills=["none","gray125"], xfs=[], xfKey=new Map(), fontsL=[`<font><sz val="11"/><name val="Calibri"/></font>`];
  const fontIdx=(b,i,sz)=>{ const k=`<font>${b?"<b/>":""}${i?"<i/>":""}<sz val="${sz||11}"/><name val="Calibri"/></font>`; let ix=fontsL.indexOf(k); if(ix<0){ fontsL.push(k); ix=fontsL.length-1; } return ix; };
  const fillIdx=c=>{ if(!c) return 0; const k=c.replace("#","").toUpperCase(); let ix=fills.indexOf(k); if(ix<0){ fills.push(k); ix=fills.length-1; } return ix; };
  const style=c=>{ const f=fontIdx(c.bold,c.italic,c.size), fi=fillIdx(c.fill), b=c.border?1:0, al=c.align||"", w=c.wrap?1:0;
    const k=`${f}|${fi}|${b}|${al}|${w}`; if(!xfKey.has(k)){ xfs.push({f,fi,b,al,w}); xfKey.set(k,xfs.length); } return xfKey.get(k); };
  const sheets=list.map(([sheetName,sh])=>{
  const rows=new Map(); for(const [key,c] of sh.cells){ const [r,cc]=key.split(",").map(Number); if(!rows.has(r)) rows.set(r,[]); rows.get(r).push([cc,c]); }
  let sd=""; [...rows.keys()].sort((a,b)=>a-b).forEach(r=>{ const cs=rows.get(r).sort((a,b)=>a[0]-b[0]);
    sd+=`<row r="${r+1}"${sh.heights&&sh.heights[r]?` ht="${sh.heights[r]}" customHeight="1"`:""}>`+cs.map(([cc,c])=>{ const ref=colName(cc)+(r+1), s=style(c);
      return c.v===undefined||c.v===""?`<c r="${ref}" s="${s}"/>`:typeof c.v==="number"?`<c r="${ref}" s="${s}"><v>${c.v}</v></c>`:`<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xesc(c.v)}</t></is></c>`; }).join("")+`</row>`; });
  const cols=(sh.widths||[]).map((w,i)=>w?`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`:"").join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="1"/></sheetViews><sheetFormatPr defaultRowHeight="18"/>${cols?`<cols>${cols}</cols>`:""}<sheetData>${sd}</sheetData>${sh.merges&&sh.merges.length?`<mergeCells count="${sh.merges.length}">${sh.merges.map(([r1,c1,r2,c2])=>`<mergeCell ref="${colName(c1)}${r1+1}:${colName(c2)}${r2+1}"/>`).join("")}</mergeCells>`:""}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  });
  const thin=`<left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${fontsL.length}">${fontsL.join("")}</fonts><fills count="${fills.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.slice(2).map(c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${thin}</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length+1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfs.map(x=>`<xf numFmtId="0" fontId="${x.f}" fillId="${x.fi}" borderId="${x.b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${x.al?` horizontal="${x.al}"`:""}${x.w?` wrapText="1"`:""}/></xf>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const used=new Set(), nms=list.map(([n],i)=>{ let x=String(n).replace(/[\[\]:*?\/\\]/g," ").slice(0,31)||("Feuille "+(i+1)); while(used.has(x)) x=x.slice(0,28)+" "+i; used.add(x); return xesc(x); });
  return zipStore([
    ["[Content_Types].xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nms.map((n,i)=>`<sheet name="${n}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml",styles],...sheets.map((x,i)=>[`xl/worksheets/sheet${i+1}.xml`,x])]);
}
// --- le planning du mois, au format du tableau du secrétariat ---
const hTxt = t => { if(!t) return ""; const [h,m]=t.split(":").map(Number); return m?`${h}h${String(m).padStart(2,"0")}`:`${h}h`; };
const SLOTS=[9,10,11,12,13,14,15,16,17,18];
function hoursPlanningXlsx(ym){
  const days=monthDays(ym), label=new Date(ym+"-15").toLocaleDateString("fr-BE",{month:"long",year:"numeric"});
  const people=officePeople(days[0],days[days.length-1]);
  const hasSat=days.some(d=>new Date(d+"T12:00").getDay()===6&&(S.hours2||[]).some(h=>h.day===d));
  const work=days.filter(d=>{ const g=new Date(d+"T12:00").getDay(); return g>=1&&g<=5||(g===6&&hasSat); });
  const weeks=[]; work.forEach(d=>{ const w=mondayOf(d); let x=weeks.find(y=>y.w===w); if(!x){ x={w,days:[]}; weeks.push(x); } x.days.push(d); });
  const cells=new Map(), merges=[], widths=[11], heights={}; const set=(r,c,o)=>cells.set(`${r},${c}`,o);
  const slotOf=t=>{ const [h,m]=t.split(":").map(Number); return Math.min(9,Math.max(0,h-9)); };
  const endSlot=t=>{ const [h,m]=t.split(":").map(Number); const x=h*60+m-1; return Math.min(9,Math.max(0,Math.floor(x/60)-9)); };
  let r=0;
  set(r,0,{v:`Horaires de l'accueil – ${label}`,bold:true,size:14}); heights[r]=24; r+=2;
  for(const wk of weeks){
    // colonnes : une ou plusieurs « voies » par jour (horaires qui se chevauchent)
    let c=1; const top=r;
    set(r,0,{v:"Heure",bold:true,border:true,align:"center",fill:"#e7e6e6"});
    for(const d of wk.days){
      const shifts=people.map(u=>hourRow(u,d)).filter(x=>x&&x.kind==="travail").sort((a,b)=>a.start_t.localeCompare(b.start_t));
      const lanes=[]; shifts.forEach(s=>{ let i=lanes.findIndex(l=>l[l.length-1].end_t<=s.start_t); if(i<0){ lanes.push([s]); } else lanes[i].push(s); });
      const n=Math.max(2,lanes.length);
      set(r,c,{v:new Date(d+"T12:00").toLocaleDateString("fr-BE",{weekday:"long",day:"numeric",month:"long",year:"numeric"}),bold:true,border:true,align:"center",fill:"#e7e6e6"});
      for(let k=1;k<n;k++) set(r,c+k,{border:true,fill:"#e7e6e6"});
      merges.push([r,c,r,c+n-1]);
      SLOTS.forEach((h,si)=>{ for(let k=0;k<n;k++) set(r+1+si,c+k,{border:true,align:"center"}); });
      lanes.forEach((ln,k)=>ln.forEach(s=>{ const a=slotOf(s.start_t), b=endSlot(s.end_t), col=hoursColor(s.user_id);
        for(let si=a;si<=b;si++) set(r+1+si,c+k,{border:true,align:"center",fill:col,v:si===a&&si===b?`${hTxt(s.start_t)}–${hTxt(s.end_t)}`:si===a?hTxt(s.start_t):si===b?hTxt(s.end_t):""}); }));
      for(let k=0;k<n;k++) widths[c+k]=n>2?9:12;
      c+=n;
    }
    SLOTS.forEach((h,si)=>set(r+1+si,0,{v:`${h}-${h+1}h`,border:true,align:"center"}));
    r+=1+SLOTS.length+1;
    // sous le tableau : heures de la semaine, absences, désidératas
    const tot=people.map(u=>[u,wk.days.reduce((t,d)=>t+hoursOf(hourRow(u,d)),0)]).filter(x=>x[1]>0);
    if(tot.length){ set(r,0,{v:"Heures de la semaine : "+tot.map(([u,m])=>`${staffName(u)} ${minTxt(m)}`).join(" · "),italic:true}); r++; }
    const abs=[]; wk.days.forEach(d=>people.forEach(u=>{ const x=hourRow(u,d); if(x&&x.kind!=="travail") abs.push(`${staffName(u)} : ${HK[x.kind][0].toLowerCase()} le ${new Date(d+"T12:00").toLocaleDateString("fr-BE",{weekday:"long",day:"numeric"})}${x.note?` (${x.note})`:""}`); }));
    if(abs.length){ set(r,0,{v:"Absences : "+abs.join(" · "),italic:true}); r++; }
    const note=(S.hnotes||[]).find(x=>x.week_start===wk.w);
    if(note&&note.body.trim()){ const lines=note.body.split("\n").length; set(r,0,{v:"Désidératas et indisponibilités :",bold:true}); r++;
      set(r,0,{v:note.body,wrap:true,border:true,fill:"#fff8e1"}); merges.push([r,0,r,Math.max(6,c-1)]); heights[r]=Math.min(400,18*Math.max(2,lines+Math.ceil(note.body.length/140))); r++; }
    r+=2;
  }
  // légende des couleurs + total du mois (pour le secrétariat social)
  set(r,0,{v:"Légende",bold:true}); r++;
  people.forEach(u=>{ set(r,0,{v:staffName(u),fill:hoursColor(u),border:true}); merges.push([r,0,r,1]); set(r,1,{border:true,fill:hoursColor(u)}); r++; });
  r++; const kinds=["conge","maladie","ferie","formation","recup","autre"];
  ["Accueillante","Heures prestées","Heures (décimal)","Jours travaillés",...kinds.map(k=>HK[k][0])].forEach((h,i)=>set(r,i,{v:h,bold:true,border:true,fill:"#e7e6e6",align:"center",wrap:true})); heights[r]=30; r++;
  people.forEach(u=>{ const rs=days.map(d=>hourRow(u,d)).filter(Boolean), wm=rs.filter(x=>x.kind==="travail").reduce((t,x)=>t+hoursOf(x),0);
    set(r,0,{v:staffName(u),border:true,fill:hoursColor(u)}); set(r,1,{v:minTxt(wm),border:true,align:"center"}); set(r,2,{v:Math.round(wm/60*100)/100,border:true,align:"center"});
    set(r,3,{v:rs.filter(x=>x.kind==="travail").length,border:true,align:"center"}); kinds.forEach((k,i)=>{ const n=rs.filter(x=>x.kind===k).length; set(r,4+i,{v:n||"",border:true,align:"center"}); }); r++; });
  for(let i=0;i<10;i++) widths[i]=Math.max(widths[i]||0,i===0?18:12);
  return buildXlsx(label.replace(/^./,x=>x.toUpperCase()),{cells,merges,widths,heights});
}

function startRealtime(){
  if(RT||!sb.channel||!S.session||!S.me||S.me.status!=="active") return;
  try{
    RT=sb.channel("cmpl-"+S.me.id)
      .on("postgres_changes",{event:"*",schema:"public",table:"messages"},p=>rtQueue((p.new&&p.new.request_id)||(p.old&&p.old.request_id)))
      .on("postgres_changes",{event:"*",schema:"public",table:"requests"},p=>rtQueue(p.new&&p.new.id))
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"request_updates"},p=>rtQueue(p.new&&p.new.request_id))
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications"},()=>rtQueue(null))
      .on("postgres_changes",{event:"*",schema:"public",table:"team_messages"},()=>teamRt())
      .on("postgres_changes",{event:"*",schema:"public",table:"message_reactions"},p=>rtQueue((p.new&&p.new.request_id)||(p.old&&p.old.request_id)))
      .on("postgres_changes",{event:"*",schema:"public",table:"team_message_reactions"},()=>teamRt())
      .on("postgres_changes",{event:"*",schema:"public",table:"broadcasts"},()=>annRt())
      .on("postgres_changes",{event:"*",schema:"public",table:"checklist_runs"},()=>orgRt())
      .on("postgres_changes",{event:"*",schema:"public",table:"meeting_items"},()=>orgRt())
      .on("postgres_changes",{event:"*",schema:"public",table:"kudos"},()=>orgRt())
      .on("postgres_changes",{event:"*",schema:"public",table:"lab_rounds"},()=>{ if(S.me.role!=="patient") labRt(); })
      .on("postgres_changes",{event:"*",schema:"public",table:"lab_round_answers"},()=>{ if(S.me.role!=="patient") labRt(); })
      .subscribe();
  }catch(e){ console.error(e); RT=null; }
}
function stopRealtime(){ if(RT){ try{ sb.removeChannel(RT); }catch(e){} RT=null; } if(CASE_RT){ try{ sb.removeChannel(CASE_RT); }catch(e){} CASE_RT=null; } }
function rtQueue(id){ if(id) RTQ.add(id); clearTimeout(rtTimer); rtTimer=setTimeout(rtFlush,400); }
async function rtFlush(){
  if(!S.me) return; const ids=[...RTQ]; RTQ.clear(); const pat=S.me.role==="patient";
  try{
    if(ids.length){ const {data,error}=await reqQuery(sel=>sb.from("requests").select(sel).in("id",ids)); if(error) throw error;
      for(const r of data||[]){ const i=S.reqs.findIndex(x=>x.id===r.id); if(i>=0) S.reqs[i]=r; else S.reqs.unshift(r); } }
    if(pat){ const {data}=await sb.from("notifications").select("*").eq("user_id",S.me.id).order("created_at",{ascending:false}).limit(50); if(data) S.notifs=data; }
  }catch(e){ console.error(e); return; }
  const openId = pat ? (S.screen==="req"?S.openReq:null) : (S.cscreen==="inbox"?S.sel:null);
  if(audioPlaying()){ updateBadges(); setTimeout(()=>rtQueue(null),3000); return; }   // ne pas couper un message vocal en cours d'écoute
  const el=document.activeElement, typing=!!(el&&(el.tagName==="TEXTAREA"||el.tagName==="INPUT"||el.tagName==="SELECT"));
  const busy = S.screen==="flow" || S.editNews || (!pat && ["compose","settings","tasks","inventory"].includes(S.cscreen));
  if(typing||REC||CREC||S.pend||document.querySelector(".viewer,.scanner,.tour")){
    // en pleine saisie : on ne met à jour que le fil de la conversation ouverte (le texte en cours reste intact)
    const chat=$("#chat"), r=openId&&ids.includes(openId)&&S.reqs.find(x=>x.id===openId);
    if(chat&&r){ const t=document.createElement("div"); t.innerHTML=chatHTML(r,pat?"patient":"centre"); chat.replaceWith(t.firstElementChild); hydrateAtt(); scrollChat(); }
    updateBadges();
  } else if(!busy) render(); else updateBadges();
  if(pat&&openId&&ids.includes(openId)){ const unread=S.notifs.filter(n=>n.request_id===openId&&!n.read_at);
    if(unread.length){ const now=new Date().toISOString(); await sb.from("notifications").update({read_at:now}).in("id",unread.map(n=>n.id)); unread.forEach(n=>n.read_at=now); updateBadges(); } }
}

/* =====================================================================
   INTERVENANT EXTERNE : page d'une discussion de cas ouverte avec un lien personnel (?cas=…)
   Sans compte : tout passe par guest_case_view / guest_case_send (migration 082).
   ===================================================================== */
const GUEST=(()=>{ try{ const t=new URL(location.href).searchParams.get("cas"); return t&&/^[0-9a-f]{64}$/.test(t)?t:null; }catch(e){ return null; } })();
const G={data:null,err:null,draft:"",timer:null};
function guestShell(inner){ return `<div class="wrap gwrap"><header class="ghead"><img src="logo.png" alt="" width="44" height="44"><div><b>Centre Médical Prince de Liège</b><small>Discussion de cas · accès intervenant externe</small></div></header>${inner}
  <p class="hint small gfoot">Centre Médical Prince de Liège · 21-23 rue du Potaerdenberg, 1070 Anderlecht · 02 781 18 75. Ce lien est personnel : merci de ne pas le transférer. Les informations partagées ici sont couvertes par le secret médical.</p></div>`; }
function guestHTML(){
  const d=G.data;
  if(G.err) return guestShell(`<section class="card"><p class="err">${esc(G.err)}</p><button type="button" class="btn" id="g-retry">Réessayer</button></section>`);
  if(!d) return guestShell(`<section class="card"><p class="hint">Chargement de la discussion…</p></section>`);
  if(d.status!=="ok") return guestShell(`<section class="card"><h2>${d.status==="closed"?"Discussion clôturée":d.status==="revoked"?"Accès retiré":"Lien non valable"}</h2>
    <p>${d.status==="closed"?"Cette discussion de cas a été clôturée par l'équipe : le lien n'est plus actif. Merci pour votre participation.":d.status==="revoked"?"L'équipe a retiré votre accès à cette discussion.":"Ce lien n'est pas (ou plus) valable. Vérifiez que vous avez copié l'adresse complète depuis l'e-mail."}</p>
    <p class="hint">Pour toute question : 02 781 18 75.</p></section>`);
  const c=d.case, p=c.patient, ms=d.messages||[];
  let last=""; const msgs=ms.map(m=>{ const day=new Date(m.created_at).toDateString(), sep=day!==last?`<div class="day"><span>${esc(dayLabel(m.created_at))}</span></div>`:""; last=day;
    if(m.kind==="system") return sep+`<p class="casesys">${esc(m.body)} · ${esc(hm(m.created_at))}</p>`;
    const mine=m.kind==="me";
    return sep+`<div class="tmw ${mine?"me":""}"><div class="bubw"><div class="tm ${mine?"me":m.kind==="guest"?"tguest":""}">${mine?"":`<span class="who">${esc(m.who||"Membre de l'équipe")}${m.kind==="guest"?` <i class="extag">externe</i>`:""}</span>`}${m.body?`<p dir="auto">${esc(m.body)}</p>`:""}${caseFileHTML(m)}<small>${esc(hm(m.created_at))}</small></div></div></div>`; }).join("");
  return guestShell(`<div class="chead"><div><p class="hint">Bonjour ${esc(d.me.name)}, vous êtes invité(e) à cette discussion par l'équipe du centre.</p><h1>${esc(c.title)}</h1>
      <p>${p?`👤 <b>${esc(`${p.first_name||""} ${p.last_name||""}`.trim())}</b>${p.birth_date?`, né(e) le ${esc(fmtDate(p.birth_date))}`:""} · `:""}Ouverte par ${esc(c.opened_by||"l'équipe")} le ${esc(fmtDate(c.created_at))}</p></div></div>
    <div class="casegrid"><div class="casemain">
      <section class="card casenote"><h3>📋 Situation et question</h3><p class="casenotetx" dir="auto">${c.note?esc(c.note):`<span class="hint">Pas de note.</span>`}</p></section>
      <section class="card casechat"><div class="tmsgs casemsgs" id="g-msgs">${msgs||`<p class="hint casehint">Pas encore de message.</p>`}</div>
        ${G.file?`<div class="attprev">${G.file.kind==="image"?`<img src="${G.file.url}" alt="">`:"📄"}<span><b>${esc(G.file.name)}</b><small>${kb(G.file.blob.size)} · prêt à envoyer</small></span><button type="button" class="cbtn sm" id="g-unatt" aria-label="Retirer la pièce jointe">✕</button></div>`:""}
        <div class="casecomp"><button type="button" class="cbtn" id="g-att" aria-label="Joindre une photo ou un PDF" title="Photo ou PDF">${IC.clip}</button><input type="file" id="g-file" accept="image/*,application/pdf" hidden>
          <textarea id="g-text" rows="3" maxlength="4000" placeholder="Votre avis, vos questions…" dir="auto">${esc(G.draft)}</textarea><button type="button" class="btn" id="g-send">Envoyer</button></div>
        <p class="hint small">Vos messages sont visibles par tous les participants de cette discussion.</p></section>
    </div><aside class="card caseside"><h3>Participants</h3><ul class="casemem">${(d.members||[]).map(x=>`<li>${esc(x)}</li>`).join("")}</ul></aside></div>`); }
async function guestLoad(){
  try{ const {data,error}=await sb.rpc("guest_case_view",{p_token:GUEST}); if(error) throw error; G.data=data; G.err=null; }
  catch(e){ console.error(e); if(!G.data) G.err="Impossible de charger la discussion pour l'instant. Vérifiez votre connexion internet puis réessayez."; } }
function guestRender(){
  const ta=document.activeElement&&document.activeElement.id==="g-text";
  app().innerHTML=guestHTML(); document.title="Discussion de cas · CMPL";
  const b=$("#g-msgs"); if(b) b.scrollTop=b.scrollHeight; hydrateCase(true);
  const r=$("#g-retry"); if(r) r.onclick=async()=>{ G.err=null; guestRender(); await guestLoad(); guestRender(); };
  const t=$("#g-text"); if(!t) return; if(ta) t.focus();
  t.oninput=()=>{ G.draft=t.value; };
  const gf=$("#g-file"); $("#g-att").onclick=()=>gf.click();
  gf.onchange=async()=>{ const f=gf.files[0]; gf.value=""; if(!f) return; try{ if(G.file&&G.file.url) URL.revokeObjectURL(G.file.url); G.file=await prepFile(f,"g"); guestRender(); }catch(e){ toast(e.message); } };
  const ua=$("#g-unatt"); if(ua) ua.onclick=()=>{ if(G.file&&G.file.url) URL.revokeObjectURL(G.file.url); G.file=null; guestRender(); };
  const send=async()=>{ const body=t.value.trim(); if(!body&&!G.file) return; const sb2=$("#g-send"); sb2.disabled=true;
    const args={p_token:GUEST,p_body:body,p_mime:null,p_name:null,p_data:null};
    if(G.file){ toast("Envoi…"); args.p_mime=G.file.mime; args.p_name=G.file.name; args.p_data=await blobToB64(G.file.blob); }
    const {error}=await sb.rpc("guest_case_send",args); sb2.disabled=false;
    if(error){ toast(frError(error)); return; } G.draft=""; if(G.file&&G.file.url) URL.revokeObjectURL(G.file.url); G.file=null; await guestLoad(); guestRender(); toast("Message envoyé"); };
  $("#g-send").onclick=send; t.onkeydown=e=>{ if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); send(); } }; }
async function guestBoot(){
  applyLang("fr"); guestRender(); await guestLoad(); guestRender();
  // nouveaux messages : toutes les 20 secondes, sans déranger la frappe
  G.timer=setInterval(async()=>{ if(document.hidden||G.file) return; const el=document.activeElement; if(el&&el.id==="g-text"&&el.value) return;
    const before=JSON.stringify(G.data&&G.data.messages); await guestLoad(); if(JSON.stringify(G.data&&G.data.messages)!==before) guestRender(); },20000); }

/* =====================================================================
   DÉMARRAGE
   ===================================================================== */
sb.auth.onAuthStateChange((event, session)=>{
  if(GUEST) return;
  S.session=session;
  if(event==="PASSWORD_RECOVERY"){ S.recovery=true; render(); return; }
  if(event==="SIGNED_IN"||event==="SIGNED_OUT"||event==="USER_UPDATED") setTimeout(refresh,0);
});
(async()=>{
  if(GUEST){ guestBoot(); return; }
  applyLang(L);
  try{ const {data}=await sb.auth.getSession(); S.session=data.session; await refresh(); }
  catch(e){ console.error(e); app().innerHTML=`<div class="wrap"><div class="err" style="margin-top:20px">Impossible de joindre le centre pour l'instant. Vérifiez votre connexion internet puis rechargez la page.</div></div>`; return; }
  S.loading=false; render();
})();
// Actualisation automatique (toutes les 60 s, et au retour sur l'app), sans perdre ce qui est en cours d'écriture
let busy=false;
async function autoRefresh(){ if(GUEST||busy||!S.session||S.loading||document.hidden||S.mfa) return; const el=document.activeElement;
  if(el&&(el.tagName==="TEXTAREA"||el.tagName==="INPUT"||el.tagName==="SELECT")) return;
  if(S.screen==="flow"||S.rec||S.pend||S.editNews||S.cscreen==="compose"||S.cscreen==="settings"||S.cscreen==="tasks"||S.cscreen==="inventory"&&S.inv&&(S.inv.title||S.inv.photos.length)||CREC||document.querySelector(".viewer,.scanner,.tour")) return; busy=true; try{ await refresh(); } finally{ busy=false; } }
setInterval(autoRefresh, 60000);
document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) autoRefresh(); });
if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
/* ----- nouvelle version publiée : proposer de recharger l'app ----- */
// version.json (publié avec chaque mise à jour) contient le numéro de la dernière version.
const UPD={shown:false,later:0,loadedAt:Date.now()};
try{ const u=new URL(location.href); if(u.searchParams.has("maj")){ u.searchParams.delete("maj"); history.replaceState(null,"",u.pathname+(u.search||"")+u.hash); } }catch(e){}
async function checkUpdate(){
  if(UPD.shown||Date.now()<UPD.later||document.hidden||!navigator.onLine) return;
  let v; try{ const r=await fetch("version.json?t="+Date.now(),{cache:"no-store"}); if(!r.ok) return; v=String((await r.json()).v||""); }catch(e){ return; }
  if(!/^\d{8}[a-z]?$/.test(v)||v<=APP_VERSION) return;
  showUpdate(v);
}
function showUpdate(v){
  if(UPD.shown||$(".updbox")) return; UPD.shown=true;
  const el=document.activeElement, typing=el&&/TEXTAREA|INPUT/.test(el.tagName)&&el.value;
  const box=document.createElement("div"); box.className="updbox"+(typing?"":" big"); box.setAttribute("role","alertdialog"); box.setAttribute("aria-labelledby","upd-t");
  box.innerHTML=`<div class="updin"><span class="updic" aria-hidden="true">🔄</span><div><b id="upd-t">Nouvelle version disponible</b><p>Mettez l'app à jour pour profiter des dernières améliorations.</p>${typing?`<p class="updwarn">Envoyez d'abord le message que vous êtes en train d'écrire.</p>`:""}</div></div>
    <div class="btnrow"><button type="button" class="btn" id="upd-go">Mettre à jour</button><button type="button" class="btn ghost" id="upd-later">Plus tard</button></div>`;
  document.body.appendChild(box);
  box.querySelector("#upd-go").onclick=()=>{ box.querySelector("#upd-go").disabled=true; const u=new URL(location.href); u.searchParams.set("maj",v); location.replace(u.toString()); };
  box.querySelector("#upd-later").onclick=()=>{ box.remove(); UPD.shown=false; UPD.later=Date.now()+30*60e3; };
  if(!typing) box.querySelector("#upd-go").focus();
}
setTimeout(checkUpdate,4000);
setInterval(checkUpdate,10*60e3);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(checkUpdate,1500); });
console.log("CMPL app version "+APP_VERSION);
})();
