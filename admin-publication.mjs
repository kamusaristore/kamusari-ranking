import {seasonCSV, eligible} from './admin-domain.mjs';
// Only the public projection leaves the administrator store. No source CSV,
// revisions, account identifiers or source workbook are included here.
export function publication(state) {
  return {seasons:state.seasons.map(s=>({id:s.id,code:s.code,name:s.name,year:s.year,status:s.status,
    rules:s.rules,events:state.events.filter(e=>e.seasonId===s.id&&e.status!=='cancelled').map(e=>({
      date:e.date,participants:e.results.length,eligible:eligible(e,s)
    }))})),csv:Object.fromEntries(state.seasons.map(s=>[s.id,seasonCSV(state,s.id)]))};
}
