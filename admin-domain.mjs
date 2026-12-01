// Shared, deterministic tournament rules. No browser storage or external writes.
export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
export const clone = s => JSON.parse(JSON.stringify(s));
export const MIN_PLAYERS = 7;
export const eligible = (event, season) => event.status !== 'cancelled' && event.results.length >= (season.rules.minPlayers || MIN_PLAYERS);
const knownName = n => ['bernardo','bernardo arinston','bernardo ariston'].includes(norm(n)) ? 'BERNARDO ARINSTON' : n;
const money = v => Number(String(v).replace(/[^0-9.-]/g, ''));
export function csvRows(text) {
  const rows=[]; let row=[], cell='', quoted=false;
  text=String(text).replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++) { const c=text[i];
    if(quoted) { if(c==='"'&&text[i+1]==='"'){cell+='"';i++;} else if(c==='"')quoted=false; else cell+=c; }
    else if(c==='"')quoted=true; else if(c===','){row.push(cell);cell='';}
    else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell='';} else if(c!=='\r')cell+=c;
  }
  if(quoted)throw Error('O CSV está incompleto. Exporte o arquivo novamente.');
  if(cell||row.length){row.push(cell);rows.push(row);} return rows;
}
export function validDate(date) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date)throw Error('Informe uma data válida para o torneio.'); return date;
}
export function weekOf(date) { const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+4)%7);return d.toISOString().slice(0,10); }
export function makeSeed(source) {
  const state={schema:1,capturedAt:source.capturedAt,players:[],seasons:[],events:[],sourceArchive:source.sheets};
  // Start with the current season, so known Bandai IDs follow historical aliases.
  for(const sheet of source.sheets.filter(s=>/\(OP\d+\)/.test(s.name))) {
    const code=sheet.name.match(/\((OP\d+)\)/)[1],id=code.toLowerCase(),h=sheet.rows[0], bi=h.indexOf('Bandai'), pi=h.indexOf('Vitórias totais');
    const s={id,code,name:sheet.name.replace(/\s*\(OP\d+\)/,''),year:2026,status:code==='OP18'?'active':'archived',rules:{winBounty:1000000,championBounty:100000,minPlayers:7},totals:{},titles:{}};
    state.seasons.push(s);
    const events=h.map((v,i)=>({label:v,index:i})).filter(c=>/^\d{2}\/\d{2}$/.test(c.label)).map(c=>{const [dd,mm]=c.label.split('/');return {...c,id:id+'-'+mm+'-'+dd,seasonId:id,date:`2026-${mm}-${dd}`,status:'published',source:'Cópia da planilha',results:[]};});
    for(const row of sheet.rows.slice(1).filter(r=>r[0])) {
      const name=knownName(row[0]), bandai=bi<0?'':row[bi]||'';
      let p=state.players.find(p=>bandai&&p.bandai===bandai)||state.players.find(p=>norm(p.name)===norm(name));
      if(!p){p={id:'legacy-'+norm(name),name,bandai,aliases:[row[0]]};state.players.push(p);}
      else {if(bandai&&!p.bandai)p.bandai=bandai;if(!p.aliases.includes(row[0]))p.aliases.push(row[0]);}
      s.totals[p.id]={bounty:money(row[h.indexOf('Recompensa Atual')]),units:Math.round(Number(row[pi]||0)*10)};
      s.titles[p.id]=row[h.indexOf('Título')]||'';
      for(const e of events) {const raw=(row[e.index]||'').trim();if(!raw)continue;const units=Math.round(Number(raw.replace(',','.'))*10);e.results.push({playerId:p.id,wins:Number.isFinite(units)?Math.floor(units/10):null,champion:Number.isFinite(units)&&units%10>0,carry:Number.isFinite(units)?units%10:0,legacy:raw,rank:null});}
    }
    state.events.push(...events.map(({index,label,...e})=>e));
  }
  // Sheet .2 values can carry two champion bonuses. When both dated champions
  // exist, represent each once so editing one day cannot leave a stale bonus.
  const weeks=new Map();
  for(const e of state.events.filter(e=>state.seasons.find(s=>s.id===e.seasonId)?.status==='active'))for(const r of e.results){const key=r.playerId+'|'+weekOf(e.date);if(!weeks.has(key))weeks.set(key,[]);weeks.get(key).push(r);}
  for(const rs of weeks.values())if(rs.filter(r=>r.champion).length>=Math.max(...rs.map(r=>r.carry||0)))for(const r of rs)r.carry=0;
  return state;
}
export function seasonTotals(state,seasonId) {
  const s=state.seasons.find(s=>s.id===seasonId);if(!s)throw Error('Temporada não encontrada.');
  if(s.status==='archived')return clone(s.totals);
  const weeks=new Map(),out={};
  for(const e of state.events.filter(e=>e.seasonId===s.id&&eligible(e,s))) {
    for(const r of e.results) {if(r.wins===null)continue; const key=r.playerId+'|'+weekOf(e.date);if(!weeks.has(key))weeks.set(key,[]);weeks.get(key).push(r);}
  }
  for(const rs of weeks.values()) {const id=rs[0].playerId,wins=Math.max(...rs.map(r=>r.wins)),bonuses=Math.max(rs.filter(r=>r.champion).length,...rs.map(r=>r.carry||0));out[id]??={bounty:0,units:0};out[id].bounty+=wins*s.rules.winBounty+bonuses*s.rules.championBounty;out[id].units+=wins*10+bonuses;}
  return out;
}
export function readImport(state,text) {
  if(typeof text!=='string'||text.length>500000)throw Error('Envie um CSV de até 500 KB.');
  const rows=csvRows(text), h=rows.shift()?.map(norm)||[];
  const col=n=>{const i=h.indexOf(n);if(i<0)throw Error('Coluna ausente no CSV: '+n);return i;};
  const idc=col('membership number'), nc=col('user name'), pc=col('win points'), rc=col('ranking');
  const ids=new Set();
  const parsed=rows.filter(r=>r.some(v=>v.trim())).map((r,i)=>{
    const bandai=r[idc]?.trim(),name=r[nc]?.trim(),points=Number(r[pc]),rank=Number(r[rc]);
    if(!/^\d{10}$/.test(bandai||'')||!name||name.length>120||!r[pc]?.trim()||!Number.isInteger(points)||points<0||points>90||!Number.isInteger(rank)||rank<1)throw Error('Confira o número Bandai, nome e pontuação na linha '+(i+2)+'.');
    if(ids.has(bandai))throw Error('Número Bandai repetido no arquivo: '+bandai);ids.add(bandai);
    const byId=state.players.find(p=>p.bandai===bandai);
    const candidates=state.players.filter(p=>[p.name,...p.aliases].some(a=>norm(a)===norm(name))&&(!p.bandai||p.bandai===bandai));
    const match=byId||(candidates.length===1?candidates[0]:null);
    return {bandai,name,points,rank,wins:points%3===0?points/3:null,champion:rank===1,playerId:match?.id||'',match:byId?'Bandai':match?'Conferir nome':'Novo jogador',omw:r[h.indexOf('omw %')]||'',oomw:r[h.indexOf('oomw %')]||''};
  });
  if(!parsed.length||parsed.length>500)throw Error('O arquivo deve ter entre 1 e 500 jogadores.');
  if(parsed.filter(r=>r.champion).length!==1)throw Error('O CSV deve identificar exatamente um campeão na posição 1.');
  return parsed;
}
function editableSeason(state,id) { const s=state.seasons.find(s=>s.id===id);if(!s||s.status==='archived')throw Error('Esta temporada está arquivada. Os resultados históricos estão preservados.');return s; }
function wins(value) {if(!Number.isInteger(value)||value<0||value>30)throw Error('Vitórias precisam ser um número inteiro entre 0 e 30.');return value;}
function text(value,label,max=120) {const s=String(value??'').trim();if(!s||s.length>max)throw Error(label+' inválido.');return s;}
export function applyAction(original,action) {
  const state=clone(original);let description='';
  if(action.type==='import') {
    const s=editableSeason(state,action.seasonId),date=validDate(action.date);
    if(Number(date.slice(0,4))!==s.year)throw Error('A data precisa estar no ano da temporada.');
    const parsed=readImport(state,action.csv);
    if(!Array.isArray(action.rows)||action.rows.length!==parsed.length)throw Error('Revise todos os jogadores antes de salvar.');
    const ids=new Set();const results=parsed.map((raw,i)=>{
      const edit=action.rows[i];let p=edit.playerId?state.players.find(p=>p.id===edit.playerId):null;
      const byBandai=state.players.find(p=>p.bandai===raw.bandai);
      if(byBandai&&byBandai.id!==p?.id)throw Error('O Bandai de '+raw.name+' já pertence a '+byBandai.name+'.');
      if(p?.bandai&&p.bandai!==raw.bandai)throw Error('O jogador escolhido tem outro número Bandai: '+p.name);
      if(!p){p={id:'bandai-'+raw.bandai,name:raw.name,bandai:raw.bandai,aliases:[]};state.players.push(p);}
      p.bandai=raw.bandai;if(!p.aliases.includes(raw.name))p.aliases.push(raw.name);
      if(ids.has(p.id))throw Error('Um jogador foi associado a duas linhas.');ids.add(p.id);
      return {playerId:p.id,wins:wins(edit.wins),champion:!!edit.champion,rank:raw.rank,points:raw.points,omw:raw.omw,oomw:raw.oomw,carry:0};
    });
    if(results.filter(r=>r.champion).length!==1)throw Error('Marque exatamente um campeão.');
    const existing=state.events.find(e=>e.seasonId===s.id&&e.date===date);
    if(existing&&!action.replace)throw Error('Já existe um torneio nessa data. Marque a opção de substituir para corrigir o lançamento.');
    const event={id:existing?.id||s.id+'-'+date,seasonId:s.id,date,status:'published',source:text(action.filename||'CSV Bandai','Arquivo'),results,originalCsv:action.csv};
    if(existing)state.events[state.events.indexOf(existing)]=event;else state.events.push(event);
    description=(existing?'Substituiu':'Importou')+' torneio de '+date+' · '+s.code+' · '+results.length+' jogadores';
  } else if(action.type==='result') {
    const event=state.events.find(e=>e.id===action.eventId);if(!event)throw Error('Torneio não encontrado.');editableSeason(state,event.seasonId);
    if(event.status==='cancelled')throw Error('Restaure o torneio antes de editar.');
    if(!state.players.some(p=>p.id===action.playerId))throw Error('Jogador não encontrado.');
    if(action.remove)event.results=event.results.filter(r=>r.playerId!==action.playerId);
    else {const next={playerId:action.playerId,wins:wins(action.wins),champion:!!action.champion,carry:0,rank:null};const old=event.results.findIndex(r=>r.playerId===action.playerId);if(next.champion)for(const r of event.results)r.champion=false,r.carry=0; if(old<0)event.results.push(next);else event.results[old]={...event.results[old],...next};}
    description='Corrigiu resultado em '+event.date+' · '+state.players.find(p=>p.id===action.playerId).name;
  } else if(action.type==='event-status') {
    const event=state.events.find(e=>e.id===action.eventId);if(!event)throw Error('Torneio não encontrado.');editableSeason(state,event.seasonId);
    event.status=event.status==='cancelled'?'published':'cancelled';description=(event.status==='cancelled'?'Cancelou':'Restaurou')+' torneio de '+event.date;
  } else if(action.type==='player') {
    const p=state.players.find(p=>p.id===action.playerId);if(!p)throw Error('Jogador não encontrado.');
    const bandai=String(action.bandai||'').trim();if(bandai&&!/^\d{10}$/.test(bandai))throw Error('O número Bandai deve ter 10 dígitos, incluindo os zeros.');
    if(bandai&&state.players.some(q=>q.id!==p.id&&q.bandai===bandai))throw Error('Este número Bandai já está cadastrado.');
    if(bandai)p.bandai=bandai;description='Atualizou Bandai de '+p.name;
  } else if(action.type==='season') {
    const code=text(action.code,'Código',10).toUpperCase();if(!/^OP\d{2,3}$/.test(code))throw Error('Use um código como OP19.');
    if(state.seasons.some(s=>s.code===code))throw Error('Essa temporada já está cadastrada.');
    if(state.seasons.some(s=>s.status==='active'))throw Error('Encerre a temporada atual antes de criar a próxima.');
    const year=Number(action.year);if(!Number.isInteger(year)||year<2026||year>2100)throw Error('Ano inválido.');
    state.seasons.unshift({id:code.toLowerCase(),code,name:text(action.name,'Nome'),year,status:'active',rules:{winBounty:1000000,championBounty:100000,minPlayers:7},totals:{},titles:{}});description='Criou temporada '+code;
  } else if(action.type==='close-season') {
    const s=editableSeason(state,action.seasonId);const totals=seasonTotals(state,s.id);
    if(!Object.values(totals).some(t=>t.bounty>0))throw Error('A temporada não tem resultados para encerrar.');
    let ordered=Object.entries(totals).sort((a,b)=>b[1].bounty-a[1].bounty||(b[1].units%10)-(a[1].units%10)||a[0].localeCompare(b[0]));
    if(action.order){
      if(!Array.isArray(action.order)||action.order.length!==ordered.length||new Set(action.order).size!==ordered.length||action.order.some(id=>!totals[id]))throw Error('Cada jogador precisa aparecer uma vez na classificação.');
      ordered=action.order.map(id=>[id,totals[id]]);
      if(ordered.some((r,i)=>i>0&&r[1].bounty>ordered[i-1][1].bounty))throw Error('Só é possível reordenar jogadores empatados.');
    }
    // Equal bounties on a title boundary need a deliberate administrator order.
    for(const n of [1,5,12])if(!action.order&&ordered[n]&&ordered[n-1][1].bounty===ordered[n][1].bounty)throw Error('Há empate na faixa de títulos. Resolva a classificação antes de encerrar.');
    s.totals=totals;s.titles={};ordered.slice(0,12).forEach(([id],i)=>s.titles[id]=i===0?'Rei dos Piratas':i<5?'Yonkou':'Shichibukai');s.status='archived';description='Encerrou '+s.code+' e registrou os títulos';
  } else throw Error('Operação desconhecida.');
  return {state,description};
}
export function seasonCSV(state,id) {
  const s=state.seasons.find(s=>s.id===id);if(!s)throw Error('Temporada não encontrada.');const totals=seasonTotals(state,id);
  const events=state.events.filter(e=>e.seasonId===id&&e.status!=='cancelled').sort((a,b)=>a.date.localeCompare(b.date));
  const rows=[['Jogador','Bandai','Recompensa Atual','Título','Vitórias totais',...events.map(e=>e.date.slice(8)+'/'+e.date.slice(5,7))]];
  const included=new Set([...Object.keys(s.totals),...events.flatMap(e=>e.results.map(r=>r.playerId))]);
  for(const p of state.players.filter(p=>!included.size||included.has(p.id))){const t=totals[p.id]||{bounty:0,units:0};rows.push([p.name,p.bandai||'',t.bounty,s.titles[p.id]||'',t.units/10,...events.map(e=>{const r=e.results.find(r=>r.playerId===p.id);return !r?'':r.wins===null?'X':r.wins+(r.champion?Math.max(1,r.carry||0)/10:0);})]);}
  return rows.map(row=>row.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\r\n');
}
