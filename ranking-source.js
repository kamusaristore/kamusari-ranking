(function(){
 'use strict';
 let snapshot=null,pending=null,loadedAt=0;
 window.RankingSource={async load(force=false){
   if(pending)return pending;
   if(snapshot&&!force&&Date.now()-loadedAt<60000)return snapshot;
   const config=window.KAMUSARI_ACCOUNTS;
   pending=(async()=>{
     const r=await fetch(config.url+'/rest/v1/rpc/ranking_public_state',{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(20000)});
     if(!r.ok)throw Error('Não foi possível consultar o ranking.');
     const next=await r.json();
     if(!next?.seasons?.length||!next.csv)throw Error('Ranking indisponível.');
     snapshot=next;loadedAt=Date.now();return snapshot;
   })();
   try{return await pending;}finally{pending=null;}
 }};
})();
