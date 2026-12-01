(function () {
  'use strict';
  const config = window.KAMUSARI_ACCOUNTS;
  if (!config?.enabled) return;
  const el = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const box = el('account-dialog'), content = el('account-content'), status = el('account-status');
  let client, user = null, own = null, catalog = [], profiles = new Map(), busy = false, loadedAt = 0;
  let revision = 0, accountRevision = 0, accountError = '';
  let accountView = 'profile', claimsFilter = 'pending', claimsRows = null, claimsError = false, claimsRevision = 0;
  const approvalShortcut = el('approval-shortcut'), approvalButton = el('open-approvals');
  const accountButton = el('open-account');
  accountButton.hidden = false;
  window.PlayerAccount = {
    forPlayer(name) {
      const p = ProfileData.get(profiles, name);
      return p ? {name:p.displayName,avatar:ProfileData.avatarURL(config.url,p.avatarPath),faction:p.faction} : null;
    },
    refresh: () => refreshPublic(true)
  };
  function message(text, error = false) { status.textContent = text; status.classList.toggle('error', error); }
  function changed() { window.dispatchEvent(new Event('player-profiles-changed')); }
  function nameFor(key) { return catalog.find(p => p.player_key === key)?.canonical_name || key; }
  function factionChoices(value) {
    const selected=value==='marine'?'marine':'pirate';
    return '<fieldset class="faction-choice"><legend>Seu lado nos mares</legend><div>'+[['pirate','☠','Pirata','Vermelho e dourado'],['marine','⚓','Marinha','Azul e branco']].map(([key,icon,label,detail])=>'<label class="faction-option faction-'+key+'"><input type="radio" name="faction" value="'+key+'" '+(key===selected?'checked':'')+'><span class="faction-option-icon" aria-hidden="true">'+icon+'</span><span><strong>'+label+'</strong><small>'+detail+'</small></span></label>').join('')+'</div><p class="account-fine">A escolha aparece no ranking e pode ser alterada quando quiser.</p></fieldset>';
  }
  async function rpc(name, args) {
    const {data,error} = await client.rpc(name,args);
    if (error) throw error;
    return data;
  }
  async function refreshPublic(force = false) {
    if (!client || (!force && Date.now()-loadedAt<60000)) return;
    try { profiles = ProfileData.index(await rpc('ranking_public_profiles_v2')); loadedAt=Date.now(); changed(); }
    catch { /* Public ranking remains available using the last successful profile read. */ }
  }
  async function loadAccount() {
    const run = ++accountRevision;
    const {data,error} = await client.auth.getUser();
    if (run !== accountRevision) return;
    // A missing session is expected for visitors, other failures must not masquerade as logout.
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    const previousUser = user?.id;
    user = data.user; own = null; accountError = '';
    if (previousUser !== user?.id) { claimsRows = null; claimsError = false; ++claimsRevision; }
    approvalShortcut.hidden = true;
    if (user) {
      const [account,roster] = await Promise.all([rpc('ranking_my_account'),client.from('ranking_players').select('player_key,canonical_name,aliases').order('canonical_name')]);
      if (run !== accountRevision) return;
      if (roster.error) throw roster.error;
      own=account; catalog=roster.data;
    }
    accountButton.textContent = user ? 'Minha conta' : 'Entrar';
    updateApprovalShortcut();
    if (own?.is_admin) await loadClaims();
    else { claimsRows = null; claimsError = false; ++claimsRevision; }
    window.Crews?.sessionChanged();
  }
  function updateApprovalShortcut() {
    approvalShortcut.hidden = !own?.is_admin || !!accountError;
    if (approvalShortcut.hidden) return;
    const count = claimsRows?.filter(r => r.status === 'pending').length;
    el('approval-count').textContent = claimsError ? '—' : count ?? '…';
    el('approval-summary').textContent = claimsError ? 'Atualize para consultar os pedidos de vínculo.' : count == null ? 'Consultando solicitações…' : count ? `${count} ${count === 1 ? 'jogador aguardando sua aprovação' : 'jogadores aguardando sua aprovação'}` : 'Nenhum vínculo pendente no momento.';
    approvalShortcut.classList.toggle('has-pending', !claimsError && count > 0);
    approvalButton.setAttribute('aria-label', 'Aprovações de vínculo' + (count != null && !claimsError ? `: ${count} pendentes` : ''));
  }
  function render() {
    const reviewing = accountView === 'approvals' && own?.is_admin;
    el('account-title').textContent = reviewing ? 'Aprovações de vínculo' : 'Minha conta';
    el('close-account').setAttribute('aria-label', reviewing ? 'Fechar aprovações' : 'Fechar minha conta');
    if (!client) {
      content.innerHTML='<p>Não foi possível carregar o cadastro agora. Atualize a página para tentar novamente.</p>';
      return;
    }
    if (accountError) {
      content.innerHTML='<p>Não foi possível consultar sua conta. Seu perfil salvo permanece protegido.</p><button class="button primary" data-account-action="reload">Tentar novamente</button>';
      return;
    }
    if (!user) {
      content.innerHTML='<div class="account-intro"><span class="eyebrow">SEU LUGAR NA TRIPULAÇÃO</span><h3>Um cartaz com a sua cara.</h3><p>Entre, encontre seu nome no ranking e peça à loja para vincular o perfil. Depois, escolha a foto e o apelido que todos vão ver.</p><button type="button" class="google-signin" data-account-action="login"><span aria-hidden="true" class="google-letter">G</span>Entrar com Google</button><p class="account-fine">O ranking é público. Seu e-mail fica privado e será usado pela organização para conferir o cadastro. <a href="privacidade.html" target="_blank" rel="noopener">Privacidade do cadastro</a>.</p></div>';
      return;
    }
    if (reviewing) {
      content.innerHTML='<section class="approvals-panel"><div class="account-admin-heading"><p>Confira quem solicitou cada perfil e aprove o vínculo.</p><button type="button" class="small-button" data-account-action="admin-refresh">Atualizar</button></div><div class="approval-filters" role="group" aria-label="Filtrar solicitações"><button type="button" data-claims-filter="pending">Pendentes</button><button type="button" data-claims-filter="approved">Aprovados</button><button type="button" data-claims-filter="all">Todos</button></div><div id="account-claims" aria-live="polite"></div></section>';
      renderClaims();
      return;
    }
    const approved=!!own?.player_key;
    const claim=own?.claim;
    const current=own?.profile;
    const avatar=ProfileData.avatarURL(config.url,current?.avatar_path);
    const heading='<div class="account-session"><div><strong>'+escape(user.user_metadata?.full_name || 'Sua conta Google')+'</strong><span>'+escape(user.email)+'</span></div><button type="button" class="small-button" data-account-action="logout">Sair</button></div>';
    let body;
    if (approved) {
      body='<div class="account-verified"><span class="badge">Perfil vinculado</span><p>Histórico de <strong>'+escape(nameFor(own.player_key))+'</strong></p></div><form id="account-profile-form"><div class="avatar-editor">'+(avatar?'<img src="'+escape(avatar)+'" alt="Sua foto pública" width="96" height="96">':'<img src="op-chopper.jpg" alt="Chopper, foto padrão" width="96" height="96">')+'<label>Foto do perfil<input id="account-photo" type="file" accept="image/jpeg,image/png,image/webp"><small>JPEG, PNG ou WebP. Sua foto ficará pública.</small></label></div><label class="account-field">Apelido no ranking<input id="account-display-name" type="text" minlength="2" maxlength="30" required value="'+escape(current?.display_name)+'" autocomplete="nickname"></label>'+factionChoices(current?.faction)+'<label class="account-check"><input id="account-remove-photo" type="checkbox">Usar Chopper como foto</label><p class="account-fine">Você continua com o mesmo histórico em todas as temporadas.</p><button class="button primary" type="submit">Salvar perfil</button></form>';
    } else {
      const note=claim?.status==='pending'?'<div class="account-pending"><strong>Aguardando a loja</strong><p>Sua solicitação para <b>'+escape(nameFor(claim.player_key))+'</b> foi enviada. A organização vai conferir se o perfil é seu.</p><button type="button" class="small-button" data-account-action="reload">Verificar aprovação</button></div>':claim?.status==='rejected'?'<div class="account-pending"><strong>Confira o nome do jogador</strong><p>O vínculo não foi aprovado ou foi removido. Fale com a organização se precisar de ajuda.</p></div>':'';
      body=note+'<form id="account-claim-form"><label class="account-field">'+(claim?'Solicitar outro perfil':'Qual é o seu nome no ranking?')+'<input id="account-player-search" type="search" placeholder="Busque seu nome ou apelido" autocomplete="off"></label><div id="account-player-results" class="account-player-results" aria-label="Escolher jogador"></div><p class="account-fine">Não encontrou seu nome? Fale com a organização para conferir seu cadastro.</p></form>';
    }
    content.innerHTML=heading+(approved?'<button type="button" class="account-admin-link small-button" data-open-crew>Meu bando e convites</button>':'')+(own?.is_admin?'<button type="button" class="account-admin-link small-button" data-account-action="open-approvals">Abrir aprovações de vínculo</button>':'')+body;
    if (!approved) renderPlayerChoices('');
  }
  function renderPlayerChoices(query) {
    const target=el('account-player-results'); if (!target) return;
    const norm=RankingData.normalize(query);
    const matches=catalog.filter(p=>[p.canonical_name,...(p.aliases||[])].some(n=>RankingData.normalize(n).includes(norm)));
    target.innerHTML=matches.slice(0,8).map(p=>'<button class="account-player-choice" type="button" data-claim-player="'+escape(p.player_key)+'"><strong>'+escape(p.canonical_name)+'</strong><span>Este sou eu</span></button>').join('') || '<p>Nenhum nome encontrado.</p>';
    if (matches.length>8) target.insertAdjacentHTML('beforeend','<p class="account-fine">Digite mais para encontrar seu nome entre '+matches.length+' jogadores.</p>');
  }
  function renderClaims() {
    const target=el('account-claims'); if (!target) return;
    content.querySelectorAll('[data-claims-filter]').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.claimsFilter === claimsFilter)));
    if (claimsError) { target.innerHTML='<p class="approval-empty">Não foi possível consultar as solicitações. Clique em Atualizar para tentar novamente.</p>'; return; }
    if (!claimsRows) { target.textContent='Carregando solicitações…'; return; }
    const rows=claimsRows.filter(r=>claimsFilter==='all'||r.status===claimsFilter);
    target.innerHTML=rows.length?rows.map(r=>'<article class="account-claim '+(r.status==='pending'?'claim-pending':'')+'"><span class="badge">'+({pending:'Pendente',approved:'Aprovado',rejected:'Recusado / removido'}[r.status]||'')+'</span><strong>'+escape(r.canonical_name)+'</strong><p>'+escape(r.account_name)+'<br>'+escape(r.email)+'</p><div class="account-claim-actions">'+(r.status==='pending'?'<button class="small-button approve-link" data-review="approve" data-user-id="'+escape(r.user_id)+'" data-player-key="'+escape(r.player_key)+'">Aprovar vínculo</button><button class="small-button" data-review="reject" data-user-id="'+escape(r.user_id)+'" data-player-key="'+escape(r.player_key)+'">Recusar</button>':r.status==='approved'?'<button class="small-button" data-revoke="'+escape(r.player_key)+'">Remover vínculo</button>':'')+'</div></article>').join(''):'<div class="approval-empty"><strong>'+({pending:'Tudo em dia!',approved:'Nenhum vínculo aprovado.',all:'Nenhuma solicitação por enquanto.'}[claimsFilter])+'</strong><p>'+ (claimsFilter==='pending'?'Não há jogadores aguardando aprovação. As próximas solicitações aparecerão aqui.':'Os cadastros aparecerão aqui conforme forem recebidos e conferidos.')+'</p></div>';
  }
  async function loadClaims() {
    if (!own?.is_admin) return;
    const run=++claimsRevision, accountId=user.id;
    try {
      const rows=await rpc('ranking_admin_claims');
      if (run!==claimsRevision || user?.id!==accountId || !own?.is_admin) return;
      claimsRows=rows; claimsError=false;
    } catch {
      if (run!==claimsRevision || user?.id!==accountId || !own?.is_admin) return;
      claimsError=true;
    }
    updateApprovalShortcut();
    renderClaims();
  }
  async function action(work, success) {
    if (busy) return;
    busy=true; message('Aguarde…');
    content.querySelectorAll('button,input').forEach(b=>b.disabled=true);
    try { await work(); await loadAccount(); await refreshPublic(true); render(); message(success||''); }
    catch(error) {
      const text=error.message||'';
      message(/^(Entre com|Jogador não|Seu perfil|Esse jogador|Aguarde a|Use um apelido|Escolha uma|A solicitação|Acesso restrito|Vínculo não)/.test(text)?text:'Não foi possível concluir agora. Verifique sua conexão e tente novamente.',true);
    } finally { busy=false; content.querySelectorAll('button,input').forEach(b=>b.disabled=false); }
  }
  async function preparePhoto(file) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>10*1024*1024) throw new Error('Escolha uma imagem JPEG, PNG ou WebP de até 10 MB.');
    const bitmap=await createImageBitmap(file);
    try {
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512);
      const side=Math.min(bitmap.width,bitmap.height);
      ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,512,512);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));
      if (!blob || blob.size>2097152) throw new Error('Escolha uma imagem menor.');
      return blob;
    } finally { bitmap.close(); }
  }
  content.addEventListener('input',event=>{if(event.target.id==='account-player-search')renderPlayerChoices(event.target.value);});
  content.addEventListener('submit',event=>{
    event.preventDefault();
    if(event.target.id!=='account-profile-form')return;
    const displayName=el('account-display-name').value.trim(),file=el('account-photo').files[0],remove=el('account-remove-photo').checked;
    const faction=event.target.elements.faction.value;
    action(async()=>{
      const old=own.profile?.avatar_path;
      let path=remove?null:old;
      if(file&&!remove){
        const blob=await preparePhoto(file);path=user.id+'/'+crypto.randomUUID()+'.jpg';
        const {error}=await client.storage.from('ranking-avatars').upload(path,blob,{contentType:'image/jpeg',upsert:false,cacheControl:'3600'});if(error)throw error;
      }
      await rpc('ranking_save_profile_details',{p_display_name:displayName,p_avatar_path:path,p_faction:faction});
      // Clean up only after the server has confirmed the new profile; an ambiguous failure must not delete its photo.
      if(old&&old!==path)await client.storage.from('ranking-avatars').remove([old]);
    },'Perfil salvo. Seu apelido, foto e facção já aparecem no ranking.');
  });
  content.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button||busy)return;
    if (button.dataset.claimsFilter && own?.is_admin) { claimsFilter=button.dataset.claimsFilter; renderClaims(); return; }
    if(button.dataset.claimPlayer){
      const key=button.dataset.claimPlayer;
      if(!window.confirm('Solicitar o perfil de '+nameFor(key)+' como seu? A loja vai conferir.'))return;
      action(()=>rpc('ranking_request_claim',{p_player_key:key}),'Solicitação enviada para a loja.');return;
    }
    if(button.dataset.review){
      const key=button.dataset.playerKey,approve=button.dataset.review==='approve';
      if(!window.confirm((approve?'Aprovar':'Recusar')+' o vínculo solicitado para '+nameFor(key)+'?'))return;
      action(()=>rpc('ranking_review_claim',{p_user_id:button.dataset.userId,p_player_key:key,p_approve:approve}),approve?'Vínculo aprovado.':'Solicitação recusada.');return;
    }
    if(button.dataset.revoke){
      const key=button.dataset.revoke;if(!window.confirm('Remover o vínculo de '+nameFor(key)+'? O histórico permanece no ranking.'))return;
      action(()=>rpc('ranking_revoke_link',{p_player_key:key}),'Vínculo removido.');return;
    }
    switch(button.dataset.accountAction){
      case 'login':
        busy=true;button.disabled=true;message('Abrindo o Google…');
        try {
          const redirect=new URL('./',location.href);redirect.search='';redirect.hash='';
          const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:redirect.href,queryParams:{prompt:'select_account'}}});if(error)throw error;
        }catch{busy=false;button.disabled=false;message('Não foi possível iniciar o login. Tente novamente.',true);}break;
      case 'logout':action(async()=>{const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;},'Você saiu da conta neste aparelho.');break;
      case 'reload':action(async()=>{},'Conta atualizada.');break;
      case 'admin-refresh':loadClaims();break;
      case 'open-approvals':openAccount('approvals');break;
    }
  });
  async function openAccount(view = 'profile') {
    if (busy) return;
    accountView=view;
    if (view==='approvals') claimsFilter='pending';
    el('account-title').textContent=view==='approvals'?'Aprovações de vínculo':'Minha conta';
    message('Carregando…');content.innerHTML='';if(!box.open)box.showModal();
    try {await loadAccount();render();message('');}catch{accountError='unavailable';updateApprovalShortcut();render();message('Não foi possível carregar sua conta.',true);}
  }
  accountButton.addEventListener('click',()=>openAccount());
  approvalButton.addEventListener('click',()=>openAccount('approvals'));
  el('close-account').addEventListener('click',()=>box.close());
  box.addEventListener('click',event=>{if(event.target===box){const r=box.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)box.close();}});
  try {
    client=window.supabase.createClient(config.url,config.publishableKey,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true,storageKey:'kamusari-onepiece-account'}});
    window.Crews?.connect({
      rpc, currentUser:()=>user, openAccount,
      async upload(file) {
        if(!user)throw new Error('Vincule seu perfil primeiro.');
        const blob=await preparePhoto(file),path=user.id+'/'+crypto.randomUUID()+'.jpg';
        const {error}=await client.storage.from('ranking-crews').upload(path,blob,{contentType:'image/jpeg',upsert:false,cacheControl:'3600'});
        if(error)throw error;
        return path;
      }
    });
    client.auth.onAuthStateChange((event)=>{
      const run=++revision;
      // Keep async Supabase calls outside the auth event's lock.
      setTimeout(async()=>{
        if(run!==revision||busy)return;
        try {await loadAccount();if(box.open)render();if(event==='SIGNED_IN')await refreshPublic(true);}catch{accountError='unavailable';updateApprovalShortcut();if(box.open)render();}
      },0);
    });
    const params=new URL(location.href).searchParams;
    const returned=params.has('code')||params.has('error');
    client.auth.getSession().then(({error})=>{
      if(returned){
        const url=new URL(location.href);['code','error','error_description','error_code'].forEach(key=>url.searchParams.delete(key));history.replaceState({},'',url);
        openAccount().then(()=>{if(error||params.has('error'))message('O login não foi concluído. Tente entrar com Google novamente.',true);});
      }
    }).catch(()=>{});
    refreshPublic();
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshPublic();if(!busy)loadClaims();}});
    setInterval(()=>{if(!document.hidden&&!busy)loadClaims();},60000);
  }catch{client=null;}
})();
