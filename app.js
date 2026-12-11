{
/* =========================================================
   Claro — moteur de l'appli (sans IA, hors ligne, multi-langues)
   ========================================================= */
const COURSES=window.COURSE||{};
const LANGS=["es","it","sv"].filter(k=>COURSES[k]);
const LEVELS={A1:"Débutant",A2:"Élémentaire",B1:"Intermédiaire",B2:"Avancé",C1:"Autonome"};
const KIND={mc:"Choisis la bonne réponse",gap:"Complète la phrase",tr:"Traduis",ord:"Reconstitue la phrase",err:"Trouve l'erreur, puis corrige-la",dic:"Dictée : écoute et écris",ltr:"Écoute et traduis en français",rep:"Écoute et répète à voix haute",say:"Dis-le à voix haute",pairs:"Associe les paires"};
const ORAL=["dic","ltr","rep","say"];
const FLAGS={es:'<svg viewBox="0 0 3 2"><rect width="3" height="2" fill="#c60b1e"/><rect y=".5" width="3" height="1" fill="#ffc400"/></svg>',it:'<svg viewBox="0 0 3 2"><rect width="1" height="2" fill="#009246"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#ce2b37"/></svg>',sv:'<svg viewBox="0 0 16 10"><rect width="16" height="10" fill="#006aa7"/><rect x="5" width="2" height="10" fill="#fecc00"/><rect y="4" width="16" height="2" fill="#fecc00"/></svg>'};

LANGS.forEach(l=>COURSES[l].units.forEach(u=>u.q.forEach((x,k)=>{x.id=u.id+"-"+k;x.uid=u.id})));

/* ---------- outils ---------- */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const strip=s=>s.normalize("NFD").replace(/[̀-ͯ]/g,"");
const norm=s=>String(s).toLowerCase().replace(/[’`´]/g,"'").replace(/[¿¡.,;:!?«»"“”()\-–—…]/g," ").replace(/\s+/g," ").trim();
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const clean=w=>w.replace(/[.,!?¿¡:;]/g,"");
function match(ans,list){const n=norm(ans);for(const a of list)if(norm(a)===n)return"ok";for(const a of list)if(strip(norm(a))===strip(n))return{acc:a};return null}
function sim(a,b){const x=strip(norm(a)).split(" ").filter(Boolean),y=strip(norm(b)).split(" ").filter(Boolean);if(!x.length||!y.length)return 0;const d=Array(y.length+1).fill(0);for(let i=1;i<=x.length;i++){let p=0;for(let j=1;j<=y.length;j++){const t=d[j];d[j]=x[i-1]===y[j-1]?p+1:Math.max(d[j],d[j-1]);p=t}}return 2*d[y.length]/(x.length+y.length)}
const best=(ans,list)=>list.reduce((m,a)=>{const s=sim(ans,a);return s>m.s?{s,a}:m},{s:-1,a:list[0]});
const dstr=d=>d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
const today=()=>dstr(new Date());
const yest=()=>{const d=new Date();d.setDate(d.getDate()-1);return dstr(d)};
const I=(p,f)=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="${f?"currentColor":"none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC={play:I('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),mic:I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),back:I('<path d="M15 18l-6-6 6-6"/>'),x:I('<path d="M18 6 6 18M6 6l12 12"/>'),flame:I('<path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 0-6 0-9z"/>',1),map:I('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'),rev:I('<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>'),user:I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),go:I('<path d="M8 5l8 7-8 7z"/>',1)};
const starsH=(n,cls="stars")=>`<span class="${cls}" aria-label="${n} étoiles sur 3">${[0,1,2].map(i=>`<span class="${i<n?"":"e"}">★</span>`).join("")}</span>`;
function toast(m){$$(".toast").forEach(t=>t.remove());const t=document.createElement("div");t.className="toast";t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3200)}

/* ---------- sauvegarde ---------- */
const KEY="claro.v2";
const defL=()=>({xp:0,units:{},miss:[]});
const def=()=>({lang:LANGS[0],streak:0,last:"",day:"",dayXp:0,goal:50,L:{},cur:null,ts:0});
function load(){try{const p=Object.assign(def(),JSON.parse(localStorage.getItem(KEY))||{});if(!LANGS.includes(p.lang))p.lang=LANGS[0];return p}catch(e){return def()}}
let P=load();
const LP=()=>P.L[P.lang]||(P.L[P.lang]=defL());
function save(){P.ts=Date.now();try{localStorage.setItem(KEY,JSON.stringify(P))}catch(e){toast("Sauvegarde impossible sur cet appareil")}}
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
const CO=()=>COURSES[P.lang];
const unitIdx=id=>CO().units.findIndex(u=>u.id===id);
const BYID=()=>{const m={};CO().units.forEach(u=>u.q.forEach(x=>m[x.id]=x));return m};

/* ---------- voix ---------- */
let VOICES=[];const warned={};
function loadV(){try{VOICES=speechSynthesis.getVoices()}catch(e){}}
if("speechSynthesis" in window){loadV();speechSynthesis.onvoiceschanged=loadV}
const voiceFor=tag=>{const t=tag.toLowerCase(),p=t.slice(0,2);return VOICES.find(v=>v.lang.toLowerCase().replace("_","-")===t)||VOICES.find(v=>v.lang.toLowerCase().startsWith(p))};
function speak(t,slow){if(!("speechSynthesis" in window)){toast("Audio indisponible sur ce navigateur");return}
  const s=speechSynthesis;s.cancel();const u=new SpeechSynthesisUtterance(t);u.lang=CO().tts;u.rate=slow?0.65:0.92;
  loadV();const v=voiceFor(CO().tts);if(v)u.voice=v;else if(VOICES.length&&!warned[P.lang]){warned[P.lang]=1;toast(`Pas de voix ${CO().name.toLowerCase()} installée : va dans Profil pour voir comment l'ajouter.`)}
  s.speak(u)}
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let rec=null,recOn=false;
if(SR)document.body.classList.add("has-mic");
function setMic(on){$$(".mic").forEach(b=>{b.classList.toggle("on",on);const l=b.querySelector("span");if(l)l.textContent=on?"Stop":(b.dataset.l||"Parler")})}
function stopMic(){if(rec&&recOn)try{rec.stop()}catch(e){}}
function mic(el){if(!SR||!el)return;if(recOn){stopMic();return}
  try{speechSynthesis.cancel()}catch(e){}
  rec=new SR();rec.lang=CO().tts;rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1;
  const base=el.value.trim()?el.value.trim()+" ":"";
  rec.onresult=e=>{let t="";for(const r of e.results)t+=r[0].transcript;el.value=base+t;el.dispatchEvent(new Event("input",{bubbles:true}))};
  rec.onstart=()=>{recOn=true;setMic(true)};rec.onend=()=>{recOn=false;setMic(false)};
  rec.onerror=e=>{recOn=false;setMic(false);const m={"not-allowed":"Autorise le micro pour Claro dans les réglages de Chrome.","no-speech":"Je n'ai rien entendu, réessaie.","network":"La reconnaissance vocale a besoin d'internet.","language-not-supported":"Langue non prise en charge par la reconnaissance vocale de ce téléphone."}[e.error];if(m)toast(m)};
  try{rec.start()}catch(e){toast("Le micro n'a pas démarré")}}

/* ---------- état d'écran ---------- */
const app=$("#app");
let view="home",tab="path",U=null,S=null,CUR=null,lastField=null,resetArm=false;
function theme(){const c=CO();document.documentElement.style.setProperty("--red",c.color);document.documentElement.style.setProperty("--redd",c.colord);const m=$('meta[name=theme-color]');if(m)m.content=c.color}
const nextUnit=()=>CO().units.findIndex(u=>!((LP().units[u.id]||{}).stars));

function header(){const st=(P.last===today()||P.last===yest())?P.streak:0,dx=P.day===today()?P.dayXp:0,lp=LP(),done=CO().units.filter(u=>(lp.units[u.id]||{}).stars).length;
  return`<header class="top"><svg class="deco" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 2 62 38 98 50 62 62 50 98 38 62 2 50 38 38Z" fill="#fff"/></svg>
<div class="brand"><h1>Claro</h1><div class="lsw" role="tablist" aria-label="Langue">${LANGS.map(l=>`<button class="${l===P.lang?"on":""}" data-act="lang" data-v="${l}">${COURSES[l].short}</button>`).join("")}</div></div>
<div class="stats"><span class="st">${IC.flame} ${st} jour${st>1?"s":""}</span><span class="st">${lp.xp} XP</span><span class="st">${done}/${CO().units.length} unités</span></div>
<div class="goal">Objectif du jour : ${Math.min(dx,P.goal)}/${P.goal} XP<div class="gbar"><i style="width:${Math.min(100,dx/P.goal*100)}%"></i></div></div></header>`}
function navH(){return`<nav class="nav"><div>${[["path","Parcours",IC.map],["rev","Révisions",IC.rev],["me","Profil",IC.user]].map(([k,l,i])=>`<button class="${tab===k?"on":""}" data-act="tab" data-v="${k}">${i}${l}</button>`).join("")}</div></nav>`}
function resumeH(){const c=P.cur;
  if(c&&c.lang===P.lang&&c.i<c.q.length)return`<button class="resume" data-act="resume"><span class="ic">${IC.go}</span><span><b>Reprendre : ${esc(c.title)}</b><small>Exercice ${c.i+1} sur ${c.q.length} · là où tu t'étais arrêté</small></span></button>`;
  const n=nextUnit();if(n<0)return`<div class="resume"><span class="ic">${IC.flame}</span><span><b>Parcours terminé !</b><small>Refais les unités pour viser 3 étoiles, ou passe par les révisions.</small></span></div>`;
  const u=CO().units[n];return`<button class="resume" data-act="unit" data-u="${n}"><span class="ic">${IC.go}</span><span><b>Continuer : ${esc(u.t)}</b><small>Unité ${n+1} · niveau ${u.lv} · ${u.q.length} exercices</small></span></button>`}
function homePath(){const nx=nextUnit(),lp=LP();let lv="",k=0;
  return`<section class="sec">${resumeH()}<div class="path">${CO().units.map((u,i)=>{const s=(lp.units[u.id]||{}).stars||0;let h="";
    if(u.lv!==lv){lv=u.lv;k=0;h=`<div class="lvl"><b>${u.lv}</b><span>${LEVELS[u.lv]}</span></div>`}
    return h+`<button class="unit o${(k++)%4}" data-act="unit" data-u="${i}"><span class="med ${i===nx?"next":""}"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="34" fill="${s?"url(#az)":"var(--sf)"}" stroke="var(--blue)" stroke-width="3"/>${s?'<circle cx="36" cy="36" r="16" fill="#fff"/>':""}</svg><span class="n" style="${s?"color:#1b1630":""}">${i+1}</span></span><span class="ut"><b>${esc(u.t)}</b><small>${esc(u.s)}</small>${starsH(s)}</span></button>`}).join("")}</div></section>`}
function homeRev(){const n=LP().miss.length,anyDone=Object.keys(LP().units).length;
  return`<section class="sec"><h2>Révisions</h2><p class="lead">Les exercices ratés reviennent ici jusqu'à ce que tu les réussisses. Les entraînements piochent dans les unités que tu as déjà faites.</p>
<div class="card"><h3>Mes erreurs à revoir</h3><p>${n?`${n} exercice${n>1?"s":""} en attente.`:"Aucune erreur en attente."}</p><button class="cta" data-act="rev" data-m="miss" ${n?"":"disabled"}>Réviser mes erreurs</button></div>
<div class="card"><h3>Entraînement mixte</h3><p>12 exercices écrits tirés des unités déjà vues.</p><button class="cta alt" data-act="rev" data-m="mix" ${anyDone?"":"disabled"}>Lancer</button></div>
<div class="card"><h3>Oral intensif</h3><p>10 exercices d'écoute et d'expression : dictées, compréhension, répétition, phrases à dire.</p><button class="cta alt" data-act="rev" data-m="oral" ${anyDone?"":"disabled"}>Lancer</button></div>
${anyDone?"":`<p class="note">Termine au moins une unité pour débloquer les entraînements.</p>`}</section>`}
function homeMe(){const v="speechSynthesis" in window?voiceFor(CO().tts):null;
  return`<section class="sec"><h2>Profil</h2><p class="lead">Ta progression est enregistrée automatiquement sur ce téléphone, langue par langue.</p>
${LANGS.map(l=>{const c=COURSES[l],lp=P.L[l]||defL(),d=c.units.filter(u=>(lp.units[u.id]||{}).stars).length;return`<button class="lcard ${l===P.lang?"on":""}" data-act="lang" data-v="${l}"><span class="fl">${FLAGS[l]}</span><span><b>${c.name}</b><span>${d}/${c.units.length} unités · ${lp.xp} XP</span></span></button>`}).join("")}
<div class="card" style="margin-top:18px"><h3>Objectif quotidien</h3><div class="seg">${[20,50,100].map(g=>`<button class="${P.goal===g?"on":""}" data-act="goal" data-v="${g}">${g} XP</button>`).join("")}</div></div>
<div class="card"><h3>Voix et micro</h3><p>Voix ${CO().name.toLowerCase()} : <b>${v?"installée":"introuvable"}</b>. Micro intégré : <b>${SR?"disponible":"indisponible"}</b>.</p>${v?"":`<p>Pour l'ajouter sur Android : Paramètres → Système → Langues → Synthèse vocale → Moteur Google → Installer les données vocales → ${CO().name}.</p>`}${SR?"":`<p>Sans micro intégré, utilise le micro de ton clavier dans les exercices oraux.</p>`}<button class="ghost" data-act="play" data-t="${esc(CO().sample)}">Tester la voix</button></div>
<div class="card"><h3>Sauvegarde</h3><p>Copie ce code pour garder ta progression en lieu sûr ou la transférer sur un autre appareil.</p><div class="row"><button class="ghost" data-act="export">Copier mon code</button></div><div style="height:10px"></div><textarea id="imp" class="mini" placeholder="Colle un code de sauvegarde ici…"></textarea><div style="height:8px"></div><button class="ghost" data-act="import">Restaurer</button></div>
<button class="skip" data-act="reset">${resetArm?`Confirmer : effacer ma progression en ${CO().name.toLowerCase()}`:`Réinitialiser la progression en ${CO().name.toLowerCase()}`}</button></section>`}
function lessonH(){const u=CO().units[U];
  return`<div class="bar"><button class="ib" data-act="home" aria-label="Retour">${IC.back}</button><b>Unité ${U+1} · ${u.lv}</b></div>
<section class="sec lesson"><h2>${u.t}</h2><p class="intro">${u.intro}</p>
${u.rules.map(([h,t])=>`<div class="rule"><h3>${h}</h3><p>${t}</p></div>`).join("")}
${u.traps&&u.traps.length?`<div class="trap"><h3>Pièges pour francophones</h3><ul>${u.traps.map(t=>`<li>${t}</li>`).join("")}</ul></div>`:""}
<h3 class="ser" style="font-size:20px;margin-bottom:6px">Écoute les exemples</h3>
<ul class="exs">${u.ex.map(([e,f])=>`<li><button class="pb" data-act="play" data-t="${esc(e)}" aria-label="Écouter">${IC.play}</button><div><div class="es">${e}</div><div class="fr">${f}</div></div></li>`).join("")}</ul>
<button class="cta" data-act="start">Commencer · ${u.q.length} exercices</button></section>`}

/* ---------- exercices ---------- */
const keysH=()=>`<div class="keys" aria-label="Caractères spéciaux">${CO().keys.map(k=>`<button data-act="key" data-k="${k}" tabindex="-1">${k}</button>`).join("")}</div>`;
const micH=(id,l="Parler",big)=>`<button class="mic ${big?"big":""}" data-act="mic" data-for="${id}" data-l="${l}">${IC.mic}<span>${l}</span></button>`;
const listenH=t=>`<div class="listen"><button class="bigplay" data-act="play" data-t="${esc(t)}" aria-label="Écouter">${IC.play}</button><button class="slow" data-act="play" data-s="1" data-t="${esc(t)}">${IC.play}Lent</button></div>`;
const NOMIC=`<p class="nomic">Astuce : touche le micro de ton clavier pour dicter dans la case ci-dessous.</p>`;
function build(x){const ui={x,v:()=>null},L=CO().name.toLowerCase();
  if(x.t==="mc"){const ord=shuffle(x.o.map((o,i)=>i));ui.h=`<p class="q">${esc(x.q)}</p><div class="opts">${ord.map(i=>`<button class="opt" data-i="${i}">${esc(x.o[i])}</button>`).join("")}</div>`;
    ui.init=r=>{$$(".opt",r).forEach(b=>b.onclick=()=>{$$(".opt",r).forEach(o=>o.classList.remove("sel"));b.classList.add("sel");ui.sel=+b.dataset.i;upd()})};
    ui.v=()=>ui.sel??null;ui.g=v=>({ok:v===x.a,sol:x.o[x.a],solT:!x.fr})}
  else if(x.t==="gap"){const [a,b]=x.s.split("___");ui.h=`<p class="gaps">${esc(a)}<input id="f" class="gapin" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Réponse">${esc(b||"")}</p>${x.h?`<p class="hint">Indice : ${esc(x.h)}</p>`:""}${keysH()}`;
    ui.v=()=>$("#f").value.trim()||null;ui.g=v=>{const m=match(v,x.a),sol=x.s.replace("___",x.a[0]);if(m==="ok")return{ok:1,sol,solT:1};if(m)return{ok:0,sol,solT:1,note:`Presque : on écrit « ${m.acc} ». Ici, l'accent compte.`};return{ok:0,sol,solT:1}}}
  else if(x.t==="tr"||x.t==="say"){const sp=x.t==="say";ui.h=`<div class="prompt">${esc(x.fr)}</div>${sp?`<div class="row">${micH("f","Parler",1)}</div>${NOMIC}<div style="height:12px"></div>`:""}<textarea id="f" class="ta" placeholder="${sp?"Ta phrase apparaît ici…":"Écris en "+L+"…"}" autocapitalize="off" spellcheck="false"></textarea>${sp?"":`<div class="row" style="margin-top:10px">${micH("f","Dicter")}</div>`}${keysH()}`;
    ui.v=()=>$("#f").value.trim()||null;ui.g=v=>{const m=match(v,x.a);if(m==="ok")return{ok:1,sol:x.a[0],solT:1,alts:x.a};if(m)return{ok:1,warn:1,sol:m.acc,solT:1,note:"Juste, mais attention aux accents."};
      const b=best(v,x.a);if(b.s>=(sp?.88:.93))return{ok:1,warn:1,sol:b.a,solT:1,note:"Presque mot pour mot : compare avec la version de référence."};
      return{ok:0,sol:b.a,solT:1,canSelf:1,note:x.a.length>1?"Autres versions acceptées : "+x.a.filter(a=>a!==b.a).slice(0,3).join(" · "):""}}}
  else if(x.t==="ord"){const words=x.w.split(" ");ui.tiles=shuffle(words.concat(x.d||[]));ui.pk=[];
    ui.h=`<div class="prompt">${esc(x.fr)}</div><div class="tiles ans" id="ans" aria-label="Ta phrase"></div><div class="tiles" id="bank">${ui.tiles.map((w,i)=>`<button class="tile" data-k="${i}">${esc(w)}</button>`).join("")}</div>`;
    const draw=()=>{$("#ans").innerHTML=ui.pk.map(k=>`<button class="tile" data-k="${k}">${esc(ui.tiles[k])}</button>`).join("");$$("#bank .tile").forEach(b=>b.classList.toggle("used",ui.pk.includes(+b.dataset.k)));upd()};
    ui.init=()=>{$("#bank").onclick=e=>{const b=e.target.closest(".tile");if(!b||b.classList.contains("used"))return;ui.pk.push(+b.dataset.k);draw()};$("#ans").onclick=e=>{const b=e.target.closest(".tile");if(!b)return;ui.pk=ui.pk.filter(k=>k!==+b.dataset.k);draw()}};
    ui.v=()=>ui.pk.length?ui.pk.map(k=>ui.tiles[k]).join(" "):null;ui.g=v=>({ok:!!match(v,[x.w].concat(x.alt||[])),sol:x.w,solT:1})}
  else if(x.t==="err"){const w=x.s.split(" ");ui.h=`<p class="q" style="font-size:17px;font-weight:500;color:var(--mut)">Touche le mot fautif.</p><div class="chips">${w.map((t,i)=>`<button class="chip" data-i="${i}">${esc(t)}</button>`).join("")}</div><div class="fixbox" id="fb" hidden><label for="f">Remplace « <span id="fw"></span> » par :</label><input id="f" class="ta" autocomplete="off" autocapitalize="off" spellcheck="false">${keysH()}</div>`;
    ui.init=r=>{$$(".chip",r).forEach(b=>b.onclick=()=>{$$(".chip",r).forEach(c=>c.classList.remove("sel"));b.classList.add("sel");ui.sel=+b.dataset.i;$("#fb").hidden=false;$("#fw").textContent=clean(w[ui.sel]);upd()})};
    ui.v=()=>ui.sel!=null&&$("#f").value.trim()?{i:ui.sel,f:$("#f").value.trim()}:null;
    ui.g=v=>{const sol=w.map((t,i)=>i===x.w?t.replace(clean(t),x.fix[0]):t).join(" ");if(v.i!==x.w)return{ok:0,sol,solT:1,note:`L'erreur était sur « ${clean(w[x.w])} ».`};const m=match(v.f,x.fix);return m==="ok"?{ok:1,sol,solT:1}:{ok:0,sol,solT:1,note:m?"Bon mot, mais attention à l'accent.":"Tu as trouvé l'erreur, mais pas la bonne correction."}}}
  else if(x.t==="dic"){ui.h=listenH(x.s)+`<textarea id="f" class="ta" placeholder="Écris ce que tu entends…" autocapitalize="off" spellcheck="false"></textarea>${keysH()}`;ui.auto=x.s;
    ui.v=()=>$("#f").value.trim()||null;ui.g=v=>{const m=match(v,[x.s]);if(m==="ok")return{ok:1,sol:x.s,solT:1};if(m)return{ok:1,warn:1,sol:x.s,solT:1,note:"Tous les mots y sont, mais vérifie les accents."};const s=sim(v,x.s);return s>=.88?{ok:1,warn:1,sol:x.s,solT:1,note:"Presque parfait : compare avec le texte exact."}:{ok:0,sol:x.s,solT:1,note:`Tu as retrouvé environ ${Math.round(Math.max(0,s)*100)} % des mots.`}}}
  else if(x.t==="ltr"){ui.h=listenH(x.s)+`<textarea id="f" class="ta" placeholder="Écris la traduction en français…"></textarea>`;ui.auto=x.s;
    ui.v=()=>$("#f").value.trim()||null;ui.g=v=>{const b=best(v,x.a);if(b.s>=.8)return{ok:1,sol:b.a,heard:x.s};return{self:1,sol:b.a,heard:x.s}}}
  else if(x.t==="rep"){ui.h=listenH(x.s)+`<p class="spoken">${esc(x.s)}</p>${x.fr?`<p class="hint" style="margin:-8px 0 16px">${esc(x.fr)}</p>`:""}<div class="row">${micH("f","Répéter",1)}</div>${NOMIC}<div style="height:12px"></div><input id="f" class="ta" placeholder="Ce que tu as dit…" autocapitalize="off" spellcheck="false">`;ui.auto=x.s;
    ui.v=()=>$("#f").value.trim()||null;ui.g=v=>{const s=sim(v,x.s),p=Math.round(Math.max(0,s)*100);return s>=.8?{ok:1,sol:x.s,solT:1,note:`Reconnu à ${p} %.`}:{ok:0,sol:x.s,solT:1,canSelf:1,note:`Reconnu à ${p} % seulement. Réécoute en mode lent et articule chaque syllabe.`}}}
  else if(x.t==="pairs"){const L1=shuffle(x.p.map((p,i)=>i)),R=shuffle(x.p.map((p,i)=>i));ui.err=0;ui.done=0;
    ui.h=`<p class="q" style="font-size:17px;font-weight:500;color:var(--mut)">Touche un mot, puis sa traduction.</p><div class="pairs"><div class="col">${L1.map(i=>`<button class="pr" data-s="l" data-i="${i}">${esc(x.p[i][0])}</button>`).join("")}</div><div class="col">${R.map(i=>`<button class="pr" data-s="r" data-i="${i}">${esc(x.p[i][1])}</button>`).join("")}</div></div>`;
    ui.init=r=>{let sel=null;$$(".pr",r).forEach(b=>b.onclick=()=>{if(b.classList.contains("done"))return;if(b.dataset.s==="l")speak(x.p[+b.dataset.i][0]);
      if(!sel||sel.dataset.s===b.dataset.s){if(sel)sel.classList.remove("sel");sel=b;b.classList.add("sel");return}
      if(sel.dataset.i===b.dataset.i){[sel,b].forEach(e=>{e.classList.remove("sel");e.classList.add("done")});ui.done++;sel=null;upd()}
      else{ui.err++;const a=sel;[a,b].forEach(e=>e.classList.add("no"));setTimeout(()=>[a,b].forEach(e=>e.classList.remove("no","sel")),350);sel=null}})};
    ui.v=()=>ui.done===x.p.length?1:null;ui.g=()=>ui.err<=1?{ok:1,note:ui.err?"Une petite confusion, mais c'est bon.":""}:{ok:0,note:`${ui.err} confusions. Ces mots reviendront en révision.`,sol:x.p.map(p=>p[0]+" = "+p[1]).join(" · ")}}
  return ui}
function exH(){const x=S.q[S.i];CUR=build(x);const pct=Math.round(S.i/S.q.length*100),uu=CO().units[unitIdx(x.uid)];
  return`<div class="bar"><button class="ib" data-act="home" aria-label="Quitter">${IC.x}</button><div class="prog"><i style="width:${pct}%"></i></div><span class="note">${S.i+1}/${S.q.length}</span></div>
<section class="ex"><p class="kind">${KIND[x.t]}${x.t==="tr"?" en "+CO().name.toLowerCase():""}${x.retry?" · deuxième chance":""}${S.mix&&uu?" · "+esc(uu.t):""}</p>${CUR.h}${ORAL.includes(x.t)?`<div><button class="skip" data-act="skip">Pas possible maintenant (passer sans pénalité)</button></div>`:""}</section>
<div class="foot"><div><button id="chk" class="cta" data-act="chk" disabled>Vérifier</button></div></div><div id="sheet"></div>`}
window.__cur=()=>S&&S.q[S.i]?JSON.parse(JSON.stringify(S.q[S.i])):null;
function upd(){const b=$("#chk");if(b&&CUR)b.disabled=CUR.v()==null}
function check(){const v=CUR.v();if(v==null)return;stopMic();$$(".ex input,.ex textarea,.ex button").forEach(e=>e.disabled=true);let r;try{r=CUR.g(v)}catch(e){r={ok:0,note:"Erreur de correction."}}sheet(r)}
function sheet(r){const x=S.q[S.i],el=$("#sheet");$(".foot").hidden=true;
  const solH=r.sol?`<p class="sol">${r.solT?`<button class="pb" data-act="play" data-t="${esc(r.sol)}" aria-label="Écouter">${IC.play}</button>`:""}<span>${esc(r.sol)}</span></p>`:"";
  const heard=r.heard?`<p class="sol"><button class="pb" data-act="play" data-t="${esc(r.heard)}" aria-label="Réécouter">${IC.play}</button><span>${esc(r.heard)}</span></p>`:"";
  if(r.self){el.innerHTML=`<div class="sheet neu"><div><p class="t">Compare avec la référence</p>${heard}<p>Traduction possible :</p><p class="sol"><span>${esc(r.sol)}</span></p>${x.why?`<p class="why">${x.why}</p>`:""}<div class="two"><button class="ghost" data-act="grade" data-v="0">Je me suis trompé</button><button class="cta" data-act="grade" data-v="1">J'avais bon</button></div></div></div>`;return}
  el.innerHTML=`<div class="sheet ${r.ok?"ok":"bad"}"><div><p class="t">${r.ok?(r.warn?"Correct, mais…":pick(CO().cheers)):"Pas tout à fait"}</p>${heard}${solH}
${r.note?`<p>${esc(r.note)}</p>`:""}${x.why?`<p class="why">${x.why}</p>`:""}
${r.canSelf?`<div class="two"><button class="ghost" data-act="grade" data-v="1">Ma réponse était juste aussi</button><button class="cta" data-act="next">Continuer</button></div>`:`<button class="cta" data-act="next">Continuer</button>`}</div></div>`;S.res=r.ok?1:0;const n=$("[data-act=next]");if(n)n.focus()}
function record(ok){const x=S.q[S.i],lp=LP();
  if(ok){if(!x.retry){S.first++;S.xp+=10}else S.xp+=5;lp.miss=lp.miss.filter(i=>i!==x.id)}
  else{if(!x.retry)S.q.push({...x,retry:1});if(!lp.miss.includes(x.id))lp.miss.push(x.id)}}
function persistCur(){P.cur=S?{lang:P.lang,uid:S.uid,mix:S.mix,title:S.title,q:S.q.map(x=>({id:x.id,retry:x.retry?1:0})),i:S.i,first:S.first,n:S.n,skip:S.skip,xp:S.xp}:null;save()}
function advance(){S.i++;if(S.i>=S.q.length)finish();else{persistCur();render()}}
function startSession(list,o){S={q:list.map(x=>({...x})),i:0,first:0,n:list.length,skip:0,xp:0,uid:o.uid,mix:o.mix,title:o.title};persistCur();view="ex";render()}
function resume(){const c=P.cur,m=BYID();const q=c.q.map(e=>m[e.id]?{...m[e.id],retry:e.retry}:null).filter(Boolean);if(!q.length){P.cur=null;save();render();return}
  S={q,i:Math.min(c.i,q.length-1),first:c.first,n:c.n,skip:c.skip,xp:c.xp,uid:c.uid,mix:c.mix,title:c.title};view="ex";render()}
function finish(){const den=S.n-S.skip,acc=den?S.first/den:1,stars=acc>=.9?3:acc>=.7?2:1,t=today(),lp=LP();
  lp.xp+=S.xp;if(P.day!==t){P.day=t;P.dayXp=0}P.dayXp+=S.xp;if(P.last!==t){P.streak=P.last===yest()?P.streak+1:1;P.last=t}
  if(S.uid){const u=lp.units[S.uid]||{stars:0,runs:0};u.stars=Math.max(u.stars,stars);u.runs++;lp.units[S.uid]=u}
  P.cur=null;save();S.acc=acc;S.stars=stars;view="result";render()}
function resultH(){const p=Math.round(S.acc*100),i=S.uid?unitIdx(S.uid):-1,nx=i>=0&&i<CO().units.length-1;
  return`<section class="res">${starsH(S.stars,"bigstars")}<h2>${S.stars===3?pick(CO().cheers):S.stars===2?"Bien joué !":"Continue comme ça !"}</h2><p class="note" style="font-size:16px">${esc(S.title)}</p>
<div class="kpis"><div class="kpi"><b>${p} %</b><span>du premier coup</span></div><div class="kpi"><b>+${S.xp}</b><span>XP</span></div><div class="kpi"><b>${LP().miss.length}</b><span>à réviser</span></div></div>
${nx?`<button class="cta" data-act="unit" data-u="${i+1}">Unité suivante</button><div style="height:12px"></div>`:""}
${i>=0?`<button class="ghost" style="width:100%" data-act="redo" data-u="${i}">Refaire cette unité</button><div style="height:8px"></div>`:""}<button class="skip" data-act="home">Retour au parcours</button></section>`}

/* ---------- rendu & événements ---------- */
function render(){theme();
  if(view==="home")app.innerHTML=header()+(tab==="path"?homePath():tab==="rev"?homeRev():homeMe())+navH();
  else if(view==="lesson")app.innerHTML=lessonH();
  else if(view==="ex"){app.innerHTML=exH();CUR.init&&CUR.init(app);if(CUR.auto)setTimeout(()=>speak(CUR.auto),300);const f=$("#f");if(f){f.addEventListener("input",upd);if(!matchMedia("(pointer:coarse)").matches&&S.q[S.i].t!=="err")f.focus()}}
  else if(view==="result")app.innerHTML=resultH();
  if(view!=="ex")window.scrollTo(0,0)}
function goHome(){stopMic();try{speechSynthesis.cancel()}catch(e){}view="home";render()}
document.addEventListener("focusin",e=>{if(e.target.matches("input,textarea"))lastField=e.target});
document.addEventListener("pointerdown",e=>{if(e.target.closest("[data-act=key]"))e.preventDefault()});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&view==="ex"){const n=$("[data-act=next]");if(n){e.preventDefault();n.click()}else if(e.target.matches("input,textarea")&&$("#chk")&&!$("#chk").disabled){e.preventDefault();check()}}});
window.addEventListener("popstate",()=>{if(view!=="home"){goHome();history.pushState(null,"")}});
history.pushState(null,"");
app.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b)return;const a=b.dataset.act;
  if(a==="tab"){tab=b.dataset.v;resetArm=false;render()}
  else if(a==="lang"){P.lang=b.dataset.v;resetArm=false;save();render()}
  else if(a==="home")goHome();
  else if(a==="unit"){U=+b.dataset.u;view="lesson";render()}
  else if(a==="start"||a==="redo"){if(a==="redo")U=+b.dataset.u;const u=CO().units[U];startSession(shuffle(u.q),{uid:u.id,title:"Unité "+(U+1)+" · "+u.t})}
  else if(a==="resume")resume();
  else if(a==="play")speak(b.dataset.t,!!b.dataset.s);
  else if(a==="key"){const f=lastField&&document.body.contains(lastField)?lastField:$("#f");if(!f||f.disabled)return;const s=f.selectionStart??f.value.length,en=f.selectionEnd??s;f.value=f.value.slice(0,s)+b.dataset.k+f.value.slice(en);f.focus();f.setSelectionRange(s+1,s+1);f.dispatchEvent(new Event("input",{bubbles:true}))}
  else if(a==="mic")mic($("#"+b.dataset.for));
  else if(a==="chk")check();
  else if(a==="next"){record(S.res);advance()}
  else if(a==="grade"){record(b.dataset.v==="1");advance()}
  else if(a==="skip"){if(!S.q[S.i].retry)S.skip++;advance()}
  else if(a==="rev"){const m=b.dataset.m,lp=LP(),seen=CO().units.filter(u=>lp.units[u.id]).flatMap(u=>u.q),M=BYID();let l;
    if(m==="miss")l=shuffle(lp.miss.map(i=>M[i]).filter(Boolean)).slice(0,12);
    else if(m==="mix")l=shuffle(seen.filter(x=>!ORAL.includes(x.t))).slice(0,12);
    else l=shuffle(seen.filter(x=>ORAL.includes(x.t))).slice(0,10);
    if(l.length)startSession(l,{mix:1,title:m==="miss"?"Révision des erreurs":m==="mix"?"Entraînement mixte":"Oral intensif"});else toast("Rien à réviser pour l'instant")}
  else if(a==="goal"){P.goal=+b.dataset.v;save();render()}
  else if(a==="export"){const code=btoa(unescape(encodeURIComponent(JSON.stringify(P))));(navigator.clipboard?navigator.clipboard.writeText(code):Promise.reject()).then(()=>toast("Code copié : colle-le dans tes notes")).catch(()=>{const t=$("#imp");t.value=code;t.select();toast("Copie le code affiché")})}
  else if(a==="import"){try{const o=JSON.parse(decodeURIComponent(escape(atob($("#imp").value.trim()))));if(!o||!o.L)throw 0;P=Object.assign(def(),o);save();toast("Progression restaurée");render()}catch(e){toast("Code invalide")}}
  else if(a==="reset"){if(!resetArm){resetArm=true;render();return}P.L[P.lang]=defL();if(P.cur&&P.cur.lang===P.lang)P.cur=null;save();resetArm=false;toast("Progression effacée");render()}
});
document.addEventListener("visibilitychange",()=>{if(document.hidden){stopMic();if(view==="ex")persistCur()}});
if(P.cur&&P.cur.lang!==P.lang&&COURSES[P.cur.lang]){/* reprise affichée dans la bonne langue */}
render();
if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
}
