(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory(require('./career-data.js'));
  else root.CrewData=factory(root.CareerData);
})(typeof globalThis==='object'?globalThis:this,function(career){
  'use strict';
  function imageURL(base,path){
    if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path||''))return null;
    try{const u=new URL(base);return u.protocol==='https:'&&u.hostname.endsWith('.supabase.co')?u.origin+'/storage/v1/object/public/ranking-crews/'+path:null;}catch{return null;}
  }
  function rank(crews,players){
    const byKey=new Map(players.map(p=>[p.key||career.identity(p.name).key,p]));
    return crews.map(c=>{
      const keys=new Set();
      const members=(c.members||[]).filter(m=>!keys.has(m.player_key)&&keys.add(m.player_key)).map(m=>({...m,player:byKey.get(m.player_key)||null}));
      return {...c,members,bounty:members.reduce((sum,m)=>sum+(Number.isFinite(m.player?.bounty)?m.player.bounty:0),0)};
    }).sort((a,b)=>b.bounty-a.bounty||a.name.localeCompare(b.name,'pt-BR'));
  }
  return {imageURL,rank};
});
