import {createTVAccess} from './tv-access.mjs';
const config=window.KAMUSARI_ACCOUNTS;
const client=window.supabase.createClient(config.url,config.publishableKey,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true,storageKey:'kamusari-onepiece-account'}});
window.TVAccess=createTVAccess(client,()=>window.RankingSource.load(true));
let accountId;
client.auth.onAuthStateChange((event,session)=>{
  const changed=accountId!==undefined&&accountId!==session?.user?.id;
  accountId=session?.user?.id;
  if(event==='SIGNED_OUT'||changed){
    window.TVAccess.invalidate();
    window.dispatchEvent(new Event('tv-access-denied'));
  }
});
await import('./tv.js?v=20261202-official');
