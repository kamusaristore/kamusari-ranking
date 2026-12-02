(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./title-data.js'),require('./crew-data.js'));else root.TVData=factory(root.TitleData,root.CrewData);})(typeof globalThis==='object'?globalThis:this,function(T,C){
 'use strict';
 const TOPICS=['season','eternal','crews','titles'];
 function options(input={}){return {seconds:[10,15,20,30,45,60].includes(Number(input.seconds))?Number(input.seconds):20,topics:TOPICS.filter(t=>(Array.isArray(input.topics)?input.topics:TOPICS).includes(t))};}
 function build(seasons,career,crews=[],config={}){
  const current=seasons.find(s=>s.status==='active')||seasons[0],topics=options(config).topics,slides=[];
  const top=players=>(players||[]).filter(p=>Number.isFinite(p.bounty)&&p.bounty>0).slice(0,5);
  if(topics.includes('season')&&top(current?.data?.players).length)slides.push({key:'season',type:'ranking',title:'Os mais procurados',subtitle:current.name+' · '+current.code,scope:'Recompensas da temporada',players:top(current.data.players)});
  if(topics.includes('eternal')&&top(career?.players).length)slides.push({key:'eternal',type:'ranking',title:'Lendas de todos os mares',subtitle:'Uma história construída em todas as temporadas',scope:'Recompensas eternas',players:top(career.players)});
  if(topics.includes('crews')&&current){const ranked=C.rank(crews,current.data.players).filter(c=>c.bounty>0).slice(0,3);if(ranked.length)slides.push({key:'crews',type:'crews',title:'A força dos bandos',subtitle:current.name+' · '+current.code,scope:'Recompensas dos membros somadas',crews:ranked});}
  if(topics.includes('titles')){const previous=T.latestCompleted(seasons);for(const title of T.TITLES){const players=T.holders(previous,title);if(!players.length)continue;for(let i=0;i<players.length;i+=4)slides.push({key:'title-'+title+'-'+i,type:'titles',title,subtitle:previous.name+' · '+previous.code,scope:'Títulos da última temporada encerrada',players:players.slice(i,i+4)});}}
  return slides;
 }
 function next(index,length,delta=1){return length?((index+delta)%length+length)%length:0;}
 return {options,build,next};
});
