const config=window.KAMUSARI_ACCOUNTS;
const client=window.supabase.createClient(config.url,config.publishableKey,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true,storageKey:'kamusari-onepiece-account'}});
const gate=document.getElementById('admin-gate'),workspace=document.getElementById('admin-workspace');
let started=false;
window.AdminTransport={async request(path,body){
 const {data,error}=await client.auth.getSession();
 if(error||!data.session)throw Error('Sua sessão expirou. Entre novamente.');
 const operation=path.split('/').pop();
 const r=await fetch(config.url+'/functions/v1/ranking-admin',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({operation,...body}),signal:AbortSignal.timeout(30000)});
 const value=await r.json().catch(()=>({error:'Não foi possível acessar o servidor.'}));
 if(!r.ok){if(r.status===401||r.status===403){workspace.hidden=true;gate.hidden=false;document.getElementById('gate-status').textContent=value.error;}throw Error(value.error||'Não foi possível salvar.');}
 return value;
}};
async function authorize(){
 try{
   const {data,error}=await client.auth.getUser();
   if(error||!data.user)throw Error('Entre com a conta Google autorizada para administrar a liga.');
   const result=await client.rpc('ranking_is_admin');
   if(result.error||result.data!==true)throw Error('Esta área é exclusiva dos administradores da liga.');
   gate.hidden=true;workspace.hidden=false;
   if(!started){started=true;await import('./admin-ui.mjs?v=20261201-official');}
 }catch(e){workspace.hidden=true;gate.hidden=false;document.getElementById('gate-status').textContent=e.message;}
}
client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){workspace.hidden=true;gate.hidden=false;document.getElementById('gate-status').textContent='Você saiu da conta.';}else if(event==='SIGNED_IN')setTimeout(authorize,0);});
await authorize();
