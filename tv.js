/* Official presentation. TVAccess verifies the signed-in administrator on the server. */
'use strict';
const el=id=>document.getElementById(id),config=window.KAMUSARI_ACCOUNTS;
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'฿ '+Number(n).toLocaleString('pt-BR',{maximumFractionDigits:0});
let snapshot=null,profiles=new Map(),crews=[],slides=[],index=0,playing=false,paused=false,startedAt=0,elapsed=0,timer=null,idle=null,wake=null,loading=false,updatedAt=0;
let preferences=TVData.options();try{preferences=TVData.options(JSON.parse(localStorage.getItem('kamusari-tv')||'{}'))}catch{}
el('seconds').value=String(preferences.seconds);document.querySelectorAll('[name=topic]').forEach(i=>i.checked=preferences.topics.includes(i.value));
const selected=()=>TVData.options({seconds:el('seconds').value,topics:[...document.querySelectorAll('[name=topic]:checked')].map(i=>i.value)});
const playerProfile=p=>ProfileData.get(profiles,p.name);
const playerName=p=>playerProfile(p)?.displayName||p.name;
const photo=p=>ProfileData.avatarURL(config.url,playerProfile(p)?.avatarPath)||'op-chopper.jpg';
const avatar=(p,cls='avatar')=>`<img class="${cls}" src="${escapeHTML(photo(p))}" alt="" data-fallback="op-chopper.jpg">`;
function crewLabel(p){const key=p.key||CareerData.identity(p.name).key,c=crews.find(c=>c.members?.some(m=>m.player_key===key));if(!c)return '';const image=CrewData.imageURL(config.url,c.image_path);return `<span class="crew-label">${image?`<img src="${escapeHTML(image)}" alt="">`:''}${escapeHTML(c.name)}</span>`;}
function showSlide(){
 if(!slides.length)return;const s=slides[index];let content='';
 if(s.type==='ranking'){const [first,...rest]=s.players;content=`<div class="rank-layout"><article class="leader">${avatar(first,'leader-photo')}<div><span class="rank-number">01 · MAIOR RECOMPENSA</span><h3>${escapeHTML(playerName(first))}</h3><div class="reward">${money(first.bounty)}</div>${crewLabel(first)}<p class="faction">${playerProfile(first)?.faction==='marine'?'⚓ MARINHA':'☠ PIRATA'}</p></div></article><div class="runner-list">${rest.map((p,i)=>`<article class="runner"><span class="rank-number">${String(i+2).padStart(2,'0')}</span>${avatar(p)}<div><h3>${escapeHTML(playerName(p))}</h3>${crewLabel(p)}</div><strong class="reward">${money(p.bounty)}</strong></article>`).join('')}</div></div>`;}
 if(s.type==='titles')content=`<div class="cards" style="--count:${Math.min(s.players.length,4)}">${s.players.map(p=>`<article class="honor-card">${avatar(p)}<h3>${escapeHTML(playerName(p))}</h3><div class="reward">${money(p.bounty)}</div>${crewLabel(p)}</article>`).join('')}</div>`;
 if(s.type==='crews')content=`<div class="cards" style="--count:${s.crews.length}">${s.crews.map((c,i)=>{const image=CrewData.imageURL(config.url,c.image_path);return `<article class="crew-card"><span class="rank-number">${String(i+1).padStart(2,'0')}</span>${image?`<img src="${escapeHTML(image)}" alt="">`:'<span class="crew-mark">☠</span>'}<h3>${escapeHTML(c.name)}</h3><div class="reward">${money(c.bounty)}</div><p>${c.members.map(m=>escapeHTML(playerName(m.player||{name:m.player_name||m.player_key}))).join('<br>')}</p></article>`;}).join('')}</div>`;
 el('slide').innerHTML=`<div class="slide-heading"><p class="eyebrow">${escapeHTML(s.scope)}</p><h2>${escapeHTML(s.title)}</h2><p>${escapeHTML(s.subtitle)}</p></div>${content}`;
 el('position').textContent=`${index+1} / ${slides.length}`;
 el('slide').querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{if(img.dataset.fallback){img.src=img.dataset.fallback;delete img.dataset.fallback}else img.hidden=true},{once:true}));
}
async function publicRPC(name){if(!['ranking_public_profiles_v2','ranking_public_crews'].includes(name))throw Error('Consulta não permitida.');const r=await fetch(config.url+'/rest/v1/rpc/'+name,{method:'GET',headers:{apikey:config.publishableKey},credentials:'omit',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Perfis indisponíveis');return r.json();}
async function refresh(){
 if(loading)return;loading=true;
 try{
  const {publication,revision}=await window.TVAccess.load();
  const seasons=publication.seasons.map(s=>({...s,data:RankingData.parseSheet(publication.csv[s.id],s.year,{weeklyBest:RankingData.usesWeeklyBest(s.code),events:s.events,allowEmpty:true})}));
  const career=CareerData.aggregate(seasons);
  const extra=await Promise.allSettled([publicRPC('ranking_public_profiles_v2'),publicRPC('ranking_public_crews')]);
  window.TVAccess.assertCurrent(revision);
  if(extra[0].status==='fulfilled')profiles=ProfileData.index(extra[0].value);
  if(extra[1].status==='fulfilled')crews=extra[1].value;
  snapshot={seasons,career};updatedAt=Date.now();rebuild();
  el('tv-gate').hidden=true;if(!playing)el('setup').hidden=false;
  el('setup-status').textContent=`Pronto para exibir. ${slides.length} telas disponíveis.${extra.some(r=>r.status==='rejected')?' Fotos ou bandos temporariamente sem atualização.':''}`;
  el('sync-status').textContent='Atualizado às '+new Date(updatedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
 }catch(error){
  if(error.access)await denyAccess(error.message);
  if(!snapshot)el('gate-status').textContent=error.message;
  el('setup-status').textContent=error.message;
  el('sync-status').textContent=updatedAt?'Sem conexão · dados de '+new Date(updatedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'Aguardando conexão';
 }finally{loading=false;}
}
async function denyAccess(message='Sua sessão foi encerrada. Entre novamente para usar o modo TV.'){
 snapshot=null;slides=[];profiles=new Map();crews=[];
 const stopped=stop();el('setup').hidden=true;el('tv-gate').hidden=false;
 el('slide').replaceChildren();el('start').disabled=true;el('gate-status').textContent=message;
 await stopped;
}
function rebuild(){const key=slides[index]?.key;slides=snapshot?TVData.build(snapshot.seasons,snapshot.career,crews,selected()):[];index=Math.max(0,slides.findIndex(s=>s.key===key));el('start').disabled=!slides.length;el('start').textContent='Iniciar apresentação';if(!slides.length&&snapshot)el('setup-status').textContent='Selecione um conteúdo que tenha recompensas registradas.';if(playing&&slides.length)showSlide();}
function controls(){el('stage').classList.remove('controls-idle');clearTimeout(idle);idle=setTimeout(()=>{if(playing&&!paused)el('stage').classList.add('controls-idle')},4500);}
function move(delta){index=TVData.next(index,slides.length,delta);elapsed=0;startedAt=performance.now();showSlide();}
function pause(){paused=!paused;el('pause').textContent=paused?'Continuar':'Pausar';startedAt=performance.now();controls();}
async function keepAwake(){try{if(playing&&!document.hidden&&'wakeLock'in navigator)wake=await navigator.wakeLock.request('screen')}catch{}}
async function fullscreen(){try{if(!document.fullscreenElement)await el('stage').requestFullscreen();else await document.exitFullscreen()}catch{el('sync-status').textContent='Use F11 para ampliar o navegador.';}}
async function stop(){playing=false;clearInterval(timer);clearTimeout(idle);el('stage').hidden=true;el('setup').hidden=false;document.body.classList.remove('playing');if(wake){await wake.release().catch(()=>{});wake=null}if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});el('start').focus();}
el('tv-form').addEventListener('submit',event=>{event.preventDefault();rebuild();if(!slides.length)return;preferences=selected();try{localStorage.setItem('kamusari-tv',JSON.stringify(preferences))}catch{}playing=true;paused=false;index=0;elapsed=0;startedAt=performance.now();el('pause').textContent='Pausar';el('setup').hidden=true;el('stage').hidden=false;document.body.classList.add('playing');showSlide();fullscreen();keepAwake();controls();timer=setInterval(()=>{const now=performance.now();if(!paused&&!document.hidden){elapsed+=now-startedAt;if(elapsed>=preferences.seconds*1000)move(1)}startedAt=now;el('progress').firstElementChild.style.width=Math.min(100,elapsed/(preferences.seconds*10))+'%';el('clock').textContent=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});},200);});
el('tv-form').addEventListener('change',rebuild);el('previous').onclick=()=>move(-1);el('next').onclick=()=>move(1);el('pause').onclick=pause;el('fullscreen').onclick=fullscreen;el('exit').onclick=stop;
document.addEventListener('keydown',e=>{if(!playing)return;if(['Escape',' ','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();if(e.key==='Escape')stop();else if(e.key===' ')pause();else move(e.key==='ArrowLeft'?-1:1);controls();}});
el('stage').addEventListener('pointermove',controls);el('stage').addEventListener('pointerdown',controls);el('controls').addEventListener('focusin',controls);
document.addEventListener('visibilitychange',()=>{startedAt=performance.now();if(!document.hidden){keepAwake();refresh()}});
document.addEventListener('fullscreenchange',()=>{el('fullscreen').textContent=document.fullscreenElement?'Sair da tela cheia':'Tela cheia';controls();});
window.addEventListener('tv-access-denied',()=>denyAccess());
el('retry-access').onclick=()=>{el('gate-status').textContent='Conferindo seu acesso…';refresh()};
refresh();setInterval(()=>{if(!document.hidden)refresh()},60000);
