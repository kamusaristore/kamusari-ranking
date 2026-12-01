(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=value=>'฿ '+Number(value).toLocaleString('pt-BR',{maximumFractionDigits:0});
  let api,rows=null,mine=null,publicError=false,busy=false,revision=0,publicRevision=0,players=null,context='';
  const box=$('crew-dialog'),content=$('crew-content');
  function image(c,cls=''){const src=CrewData.imageURL(window.KAMUSARI_ACCOUNTS.url,c.image_path);return src?`<img class="crew-emblem ${cls}" src="${esc(src)}" alt="" width="48" height="48" loading="lazy">`:'<span class="crew-emblem crew-emblem-fallback" aria-hidden="true">☠</span>';}
  function name(m){return window.PlayerAccount?.forPlayer(m.canonical_name)?.name||m.canonical_name;}
  function badge(playerName){const key=CareerData.identity(playerName).key,c=rows?.find(c=>c.members.some(m=>m.player_key===key));return c?`<a class="crew-chip" href="#bando-${esc(c.id)}" data-crew-jump="${esc(c.id)}" aria-label="Ver bando ${esc(c.name)}">${image(c)}<span>${esc(c.name)}</span></a>`:'';}
  function renderRanking(nextPlayers,label){
    if(nextPlayers){players=nextPlayers;context=label;}
    $('crews-context').textContent=context||'Selecione uma temporada';
    const target=$('crew-ranking');
    if(rows===null){target.innerHTML=publicError?'<p class="empty">Não foi possível carregar os bandos. <button class="small-button" data-crew-refresh>Atualizar bandos</button></p>':'<p class="empty">Reunindo os bandos…</p>';return;}
    if(!players){target.innerHTML='<p class="empty">Aguardando as recompensas do ranking…</p>';return;}
    const ranked=CrewData.rank(rows,players);
    target.innerHTML=ranked.length?ranked.map((c,i)=>`<article class="crew-card" id="bando-${esc(c.id)}"><header><span class="crew-rank">#${i+1}</span>${image(c)}<div><h3>${esc(c.name)}</h3><span>${c.members.length}/3 integrantes</span></div></header><div class="crew-total"><span>RECOMPENSA DO BANDO</span><strong>${money(c.bounty)}</strong></div><ul>${c.members.map(m=>`<li><div>${m.player?`<button class="name-button" data-player="${esc(m.player.name)}">${esc(name(m))}</button>`:`<span>${esc(name(m))}</span>`}${m.player_key===c.captain_key?'<small>Criador</small>':''}</div><span>${money(m.player?.bounty||0)}</span></li>`).join('')}${Array.from({length:Math.max(0,3-c.members.length)},()=>'<li class="crew-empty-slot">Vaga para mais um integrante</li>').join('')}</ul></article>`).join(''):'<div class="crew-empty"><strong>A próxima grande tripulação começa aqui.</strong><p>Crie um bando, convide até dois jogadores e juntem suas recompensas.</p><button class="button primary" data-open-crew> Criar meu bando</button></div>';
    $('crew-public-status').textContent=publicError?'Não foi possível atualizar. Mostrando a última consulta.':'';
  }
  async function refresh(){
    if(!api)return;
    const run=++publicRevision;
    try{const result=await api.rpc('ranking_public_crews');if(run!==publicRevision)return;rows=result||[];publicError=false;}
    catch{if(run!==publicRevision)return;publicError=true;}
    renderRanking();window.dispatchEvent(new Event('crews-changed'));
  }
  function message(text,error=false){$('crew-status').textContent=text;$('crew-status').classList.toggle('error',error);}
  function notification(){
    const count=mine?.invitations?.length||0,button=$('crew-invite-notice');
    button.hidden=!count;button.textContent=`Convites de bando (${count})`;
    $('my-crew-button').textContent=count?`Meu bando · ${count} convite${count===1?'':'s'}`:'Meu bando';
  }
  async function loadMine(){
    const run=++revision;
    if(!api.currentUser()){mine=null;notification();return;}
    const result=await api.rpc('ranking_my_crew');
    if(run!==revision)return;
    mine=result;notification();
  }
  async function sessionChanged(){
    if(busy)return;
    try{await loadMine();if(box.open&&!content.querySelector('form'))renderMine();}catch{mine=null;notification();}
  }
  function crewForm(c){return `<form id="crew-edit-form"><label class="account-field">Nome do bando<input name="name" minlength="2" maxlength="40" required value="${esc(c?.name||'')}" placeholder="Nome da sua tripulação"></label><label class="account-field">${c?'Trocar imagem do bando':'Imagem do bando'}<input name="image" type="file" accept="image/jpeg,image/png,image/webp" ${c?'':'required'}><small>A imagem e o nome ficarão públicos no ranking.</small></label><button class="button primary" type="submit">${c?'Salvar bando':'Criar bando'}</button></form>`;}
  function renderMine(){
    if(!api?.currentUser()){content.innerHTML='<div class="crew-empty"><h3>Monte sua tripulação</h3><p>Entre com sua conta para criar um bando ou responder aos convites.</p><button class="button primary" data-crew-login>Entrar com Google</button></div>';return;}
    if(!mine?.approved){content.innerHTML='<p>Vincule sua conta ao jogador e aguarde a aprovação da loja para participar de um bando.</p><button class="button primary" data-crew-login>Abrir minha conta</button>';return;}
    const c=mine.crew,captain=c?.captain_key===mine.player_key;
    const invitations=(mine.invitations||[]).map(inv=>`<article class="crew-invitation">${image(inv)}<div><strong>${esc(inv.name)}</strong><p>Você foi convidado para este bando.</p></div><div class="crew-actions"><button class="button primary" data-crew-action="accept" data-id="${esc(inv.id)}">Aceitar convite</button><button class="small-button" data-crew-action="decline" data-id="${esc(inv.id)}">Recusar</button></div></article>`).join('');
    content.innerHTML=`${invitations?'<section class="crew-invitations"><h3>Seus convites</h3>'+invitations+'</section>':''}`+(c?`<header class="my-crew-heading">${image(c)}<div><h3>${esc(c.name)}</h3><p>${c.slots.filter(s=>s.status==='accepted').length}/3 integrantes${captain?' · Você é o criador':''}</p></div></header><ul class="crew-roster">${c.slots.map(m=>`<li><div><strong>${esc(name(m))}</strong><small>${m.status==='invited'?'Convite pendente · vaga reservada':m.player_key===c.captain_key?'Criador':'Integrante'}</small></div>${captain&&m.player_key!==mine.player_key?`<button class="small-button" data-crew-action="remove" data-key="${esc(m.player_key)}">${m.status==='invited'?'Cancelar convite':'Remover'}</button>`:''}</li>`).join('')}</ul>${captain?`${c.slots.length<3?'<section class="crew-search"><label class="account-field">Convidar jogador<input id="crew-player-search" type="search" placeholder="Busque nome ou apelido" autocomplete="off"></label><div id="crew-player-results"></div><p class="account-fine">Apenas jogadores com cadastro aprovado podem receber convites. Cada convite reserva uma vaga.</p></section>':'<p class="account-fine">As 3 vagas estão ocupadas, contando os convites pendentes.</p>'}<details class="crew-edit"><summary>Editar nome e imagem</summary>${crewForm(c)}</details><button class="small-button danger" data-crew-action="disband">Encerrar bando</button>`:'<button class="small-button danger" data-crew-action="leave">Sair do bando</button>'}`:`<div class="crew-create-intro"><h3>Crie seu bando</h3><p>Você e mais dois jogadores. Cada pessoa só participa de um bando por vez.</p></div>${crewForm(null)}`);
    searchPlayers('');
  }
  function searchPlayers(query){
    const target=$('crew-player-results');if(!target)return;
    const normalized=RankingData.normalize(query);
    const matches=(mine?.available_players||[]).filter(m=>RankingData.normalize(name(m)+' '+m.canonical_name).includes(normalized));
    target.innerHTML=matches.slice(0,8).map(m=>`<button class="account-player-choice" data-crew-action="invite" data-key="${esc(m.player_key)}"><strong>${esc(name(m))}</strong><span>Convidar</span></button>`).join('')||'<p class="account-fine">Nenhum jogador disponível. Ele precisa ter o cadastro aprovado e estar sem bando.</p>';
  }
  async function open(){
    if(busy)return;if(!box.open)box.showModal();content.innerHTML='';message('Carregando seu bando…');
    try{await loadMine();renderMine();message('');}catch{content.innerHTML='<button class="small-button" data-open-crew>Tentar novamente</button>';message('Não foi possível carregar seu bando. Tente novamente.',true);}
  }
  async function action(args,file){
    if(busy)return;busy=true;message('Salvando…');content.querySelectorAll('button,input').forEach(el=>el.disabled=true);
    try{
      if(file)args.p_image_path=await api.upload(file);
      await api.rpc('ranking_crew_action',args);
      await Promise.all([loadMine(),refresh()]);renderMine();
      message(({create:'Bando criado! Convide seus integrantes.',invite:'Convite enviado. Aguardando o jogador aceitar.',accept:'Você entrou no bando!',decline:'Convite recusado.',remove:'Vaga liberada.',leave:'Você saiu do bando.',disband:'Bando encerrado.',update:'Bando atualizado.'})[args.p_action]);
    }catch(error){const text=error.message||'';message(/^(Vincule|Use um|Envie|Você|Já existe|Bando|Somente|Esse jogador|O bando|Convite|Saia|Escolha|A imagem)/.test(text)?text:'Não foi possível confirmar a alteração. Atualize seu bando antes de tentar novamente.',true);}
    finally{busy=false;content.querySelectorAll('button,input').forEach(el=>el.disabled=false);}
  }
  content.addEventListener('input',event=>{if(event.target.id==='crew-player-search')searchPlayers(event.target.value);});
  content.addEventListener('submit',event=>{
    if(event.target.id!=='crew-edit-form')return;event.preventDefault();
    const form=event.target;
    action({p_action:mine.crew?'update':'create',p_crew_id:mine.crew?.id||null,p_name:form.elements.name.value.trim()},form.elements.image.files[0]);
  });
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-open-crew]'))open();
    if(event.target.closest('[data-crew-refresh]'))refresh();
    const jump=event.target.closest('[data-crew-jump]');if(jump){document.querySelector('#profile-dialog[open] #close-profile')?.click();}
    if(event.target.closest('[data-crew-login]')){box.close();api.openAccount();}
    const button=event.target.closest('[data-crew-action]');if(!button||busy)return;
    const verb=button.dataset.crewAction;
    const confirms={disband:'Encerrar este bando? Todos os integrantes ficarão livres e os convites serão cancelados.',leave:'Sair deste bando? Suas recompensas individuais continuam intactas.',remove:'Remover este integrante ou cancelar o convite? A vaga será liberada.'};
    if(confirms[verb]&&!confirm(confirms[verb]))return;
    action({p_action:verb,p_crew_id:button.dataset.id||mine?.crew?.id,p_player_key:button.dataset.key||null});
  });
  $('close-crew').addEventListener('click',()=>box.close());
  document.addEventListener('error',event=>{if(event.target.classList?.contains('crew-emblem')){event.target.replaceWith(Object.assign(document.createElement('span'),{className:'crew-emblem crew-emblem-fallback',textContent:'☠'}));}},true);
  window.Crews={badge,renderRanking,open,sessionChanged,refresh,connect(bridge){api=bridge;refresh();}};
  setInterval(()=>{if(!document.hidden){refresh();sessionChanged();}},60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();sessionChanged();}});
})();
