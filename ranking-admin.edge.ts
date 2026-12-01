import {applyAction} from './admin-domain.mjs';
import {publication} from './admin-publication.mjs';

const allowedOrigins = new Set(['https://kamusaristore.github.io','https://kamusari-ranking-testes.arkros.chatgpt.site']);
class HttpError extends Error { constructor(message: string, public status = 400) { super(message); } }
export async function handler(req: Request) {
  const origin=req.headers.get('origin');
  const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin']=origin;
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!allowedOrigins.has(origin))return reply({error:'Origem não autorizada.'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'Método não permitido.'},405);
  try {
    const authorization=req.headers.get('authorization');
    if(!authorization?.startsWith('Bearer '))throw new HttpError('Entre com sua conta de administrador.',401);
    const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_ANON_KEY')!;
    const rpc=async(name:string,args={})=>{
      const r=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(args)});
      const d=await r.json();
      if(!r.ok)throw new HttpError(d.message||'Não foi possível acessar os dados.',d.code==='40001'?409:r.status);
      return d;
    };
    // Auth server validates the caller. Authority comes exclusively from the
    // protected administrator table, never from user-editable metadata.
    const user=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:authorization}});
    if(!user.ok)throw new HttpError('Sua sessão expirou. Entre novamente.',401);
    if(await rpc('ranking_is_admin')!==true)throw new HttpError('Acesso exclusivo de administradores.',403);
    if(!req.headers.get('content-type')?.includes('application/json'))throw new HttpError('Envie JSON.',415);
    if(Number(req.headers.get('content-length')||0)>2_000_000)throw new HttpError('Arquivo muito grande.',413);
    const text=await req.text();if(text.length>2_000_000)throw new HttpError('Arquivo muito grande.',413);
    const body=JSON.parse(text);
    if(body.operation==='state')return reply(await rpc('ranking_admin_state'));
    if(body.operation==='audit')return reply(await rpc('ranking_admin_audit'));
    if(body.operation!=='action')throw new HttpError('Operação desconhecida.');
    const current=await rpc('ranking_admin_state');
    if(current.revision!==body.revision)throw new HttpError('Outra alteração foi salva. Atualize antes de tentar novamente.',409);
    let next;
    if(body.action?.type==='restore') {
      if(!Number.isSafeInteger(body.action.id)||body.action.id<1)throw new HttpError('Versão inválida.');
      const previous=await rpc('ranking_admin_state',{p_id:body.action.id});
      next={state:previous.state,description:'Restaurou a versão #'+body.action.id};
    } else next=applyAction(current.state,body.action||{});
    return reply(await rpc('ranking_admin_commit',{p_expected:body.revision,p_state:next.state,p_public:publication(next.state),p_action:next.description}));
  } catch(e) {return reply({error:e instanceof Error?e.message:'Falha ao processar a alteração.'},e instanceof HttpError?e.status:400);}
}
Deno.serve(handler);
