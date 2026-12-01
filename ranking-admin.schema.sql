begin;
create table ranking_private.result_revisions (
  id bigint generated always as identity primary key,
  parent bigint not null unique,
  payload jsonb not null,
  action text not null,
  actor uuid,
  created_at timestamptz not null default now()
);
alter table ranking_private.result_revisions enable row level security;
create table ranking_private.result_publication (
  singleton boolean primary key default true check(singleton),
  revision bigint not null references ranking_private.result_revisions(id),
  payload jsonb not null
);
alter table ranking_private.result_publication enable row level security;
revoke all on ranking_private.result_revisions,ranking_private.result_publication from public,anon,authenticated;

create function ranking_private.admin_state(p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r ranking_private.result_revisions;
begin
  if auth.uid() is null or not ranking_private.ranking_is_admin() then raise exception 'Acesso exclusivo de administradores.' using errcode='42501'; end if;
  select * into r from ranking_private.result_revisions where p_id is null or id=p_id order by id desc limit 1;
  if not found then raise exception 'Versão não encontrada.'; end if;
  return jsonb_build_object('revision',r.id,'state',r.payload);
end $$;
create function ranking_private.admin_audit() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not ranking_private.ranking_is_admin() then raise exception 'Acesso exclusivo de administradores.' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(x order by x.id desc),'[]'::jsonb) from (select id,action,actor,created_at from ranking_private.result_revisions order by id desc limit 100) x);
end $$;
create function ranking_private.admin_commit(p_expected bigint,p_state jsonb,p_public jsonb,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare latest bigint; next_id bigint; p jsonb; k text;
begin
 if auth.uid() is null or not ranking_private.ranking_is_admin() then raise exception 'Acesso exclusivo de administradores.' using errcode='42501'; end if;
 if jsonb_typeof(p_state->'events') is distinct from 'array' or jsonb_typeof(p_state->'players') is distinct from 'array' or jsonb_typeof(p_public->'seasons') is distinct from 'array' or jsonb_typeof(p_public->'csv') is distinct from 'object' or octet_length(p_state::text)>6000000 or length(p_action)>500 then raise exception 'Dados inválidos.'; end if;
 perform pg_advisory_xact_lock(817182026);
 select id into latest from ranking_private.result_revisions order by id desc limit 1;
 if latest is distinct from p_expected then raise exception 'Outra alteração foi salva. Atualize antes de tentar novamente.' using errcode='40001'; end if;
 insert into ranking_private.result_revisions(parent,payload,action,actor) values(latest,p_state,p_action,auth.uid()) returning id into next_id;
 insert into ranking_private.result_publication(singleton,revision,payload) values(true,next_id,p_public)
 on conflict(singleton) do update set revision=excluded.revision,payload=excluded.payload;
 -- Register imported players without touching account links, photos or crews.
 for p in select value from jsonb_array_elements(p_state->'players') loop
   select player_key into k from public.ranking_players where player_key=p->>'profileKey' or lower(canonical_name)=lower(p->>'name') limit 1;
   k:=coalesce(k,p->>'id');
   insert into public.ranking_players(player_key,canonical_name,aliases)
   values(k,p->>'name',array(select jsonb_array_elements_text(p->'aliases')))
   on conflict(player_key) do update set aliases=array(select distinct a from unnest(public.ranking_players.aliases||excluded.aliases) a);
 end loop;
 return jsonb_build_object('revision',next_id,'state',p_state);
end $$;
create function ranking_private.public_results() returns jsonb
language sql stable security definer set search_path='' as $$
 select payload||jsonb_build_object('revision',revision) from ranking_private.result_publication where singleton;
$$;

create function public.ranking_admin_state(p_id bigint default null) returns jsonb language sql stable set search_path='' as $$select ranking_private.admin_state(p_id);$$;
create function public.ranking_admin_audit() returns jsonb language sql stable set search_path='' as $$select ranking_private.admin_audit();$$;
create function public.ranking_admin_commit(p_expected bigint,p_state jsonb,p_public jsonb,p_action text) returns jsonb language sql set search_path='' as $$select ranking_private.admin_commit(p_expected,p_state,p_public,p_action);$$;
create function public.ranking_public_state() returns jsonb language sql stable set search_path='' as $$select ranking_private.public_results();$$;

revoke all on function ranking_private.admin_state(bigint),ranking_private.admin_audit(),ranking_private.admin_commit(bigint,jsonb,jsonb,text),ranking_private.public_results(),public.ranking_admin_state(bigint),public.ranking_admin_audit(),public.ranking_admin_commit(bigint,jsonb,jsonb,text),public.ranking_public_state() from public,anon,authenticated;
grant execute on function ranking_private.admin_state(bigint),ranking_private.admin_audit(),ranking_private.admin_commit(bigint,jsonb,jsonb,text),public.ranking_admin_state(bigint),public.ranking_admin_audit(),public.ranking_admin_commit(bigint,jsonb,jsonb,text) to authenticated;
grant execute on function ranking_private.public_results(),public.ranking_public_state() to anon,authenticated;
commit;

-- Preserve distinct Bandai identities when an imported nickname matches another player.
create or replace function ranking_private.admin_commit(p_expected bigint,p_state jsonb,p_public jsonb,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare latest bigint; next_id bigint; p jsonb; k text;
begin
 if auth.uid() is null or not ranking_private.ranking_is_admin() then raise exception 'Acesso exclusivo de administradores.' using errcode='42501'; end if;
 if jsonb_typeof(p_state->'events') is distinct from 'array' or jsonb_typeof(p_state->'players') is distinct from 'array' or jsonb_typeof(p_public->'seasons') is distinct from 'array' or jsonb_typeof(p_public->'csv') is distinct from 'object' or octet_length(p_state::text)>6000000 or length(p_action)>500 then raise exception 'Dados inválidos.'; end if;
 perform pg_advisory_xact_lock(817182026);
 select id into latest from ranking_private.result_revisions order by id desc limit 1;
 if latest is distinct from p_expected then raise exception 'Outra alteração foi salva. Atualize antes de tentar novamente.' using errcode='40001'; end if;
 insert into ranking_private.result_revisions(parent,payload,action,actor) values(latest,p_state,p_action,auth.uid()) returning id into next_id;
 insert into ranking_private.result_publication(singleton,revision,payload) values(true,next_id,p_public)
 on conflict(singleton) do update set revision=excluded.revision,payload=excluded.payload;
 -- Register imported players without touching account links, photos or crews.
 for p in select value from jsonb_array_elements(p_state->'players') loop
   select player_key into k from public.ranking_players where player_key=coalesce(p->>'profileKey',p->>'id') or (p->>'id' like 'legacy-%' and lower(canonical_name)=lower(p->>'name')) limit 1;
   k:=coalesce(k,p->>'id');
   insert into public.ranking_players(player_key,canonical_name,aliases)
   values(k,p->>'name',array(select jsonb_array_elements_text(p->'aliases')))
   on conflict(player_key) do update set aliases=array(select distinct a from unnest(public.ranking_players.aliases||excluded.aliases) a);
 end loop;
 return jsonb_build_object('revision',next_id,'state',p_state);
end $$;
