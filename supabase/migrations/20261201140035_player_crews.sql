-- Membership belongs to approved ranking identities, never to a mutable nickname.
create table ranking_private.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  image_path text not null,
  captain_key text not null unique references ranking_private.links(player_key) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index ranking_crew_name_unique on ranking_private.crews(lower(btrim(name)));
create table ranking_private.crew_slots (
  crew_id uuid not null references ranking_private.crews(id) on delete cascade,
  player_key text not null references ranking_private.links(player_key) on delete cascade,
  slot smallint not null check (slot between 1 and 3),
  status text not null check (status in ('invited','accepted')),
  created_at timestamptz not null default now(),
  primary key(crew_id,player_key),
  unique(crew_id,slot)
);
-- Even concurrent accepts cannot put a player in two crews or exceed three slots.
create unique index ranking_one_crew_per_player on ranking_private.crew_slots(player_key) where status='accepted';
create index ranking_crew_invites_for_player on ranking_private.crew_slots(player_key,status);
alter table ranking_private.crews enable row level security;
alter table ranking_private.crew_slots enable row level security;
revoke all on ranking_private.crews,ranking_private.crew_slots from public,anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ranking-crews','ranking-crews',true,2097152,array['image/jpeg','image/png','image/webp']);
create policy ranking_crew_upload on storage.objects for insert to authenticated
with check(bucket_id='ranking-crews' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.ranking_has_link()));
create policy ranking_crew_own_files on storage.objects for select to authenticated
using(bucket_id='ranking-crews' and owner_id=(select auth.uid())::text);
create policy ranking_crew_remove_own_file on storage.objects for delete to authenticated
using(bucket_id='ranking-crews' and owner_id=(select auth.uid())::text);

create function ranking_private.ranking_public_crews() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'image_path',c.image_path,'captain_key',c.captain_key,
    'members',(select jsonb_agg(jsonb_build_object('player_key',s.player_key,'canonical_name',p.canonical_name) order by s.slot)
      from ranking_private.crew_slots s join public.ranking_players p using(player_key)
      where s.crew_id=c.id and s.status='accepted')) order by c.created_at),'[]'::jsonb)
  from ranking_private.crews c;
$$;
create function public.ranking_public_crews() returns jsonb language sql stable security invoker set search_path='' as $$
  select ranking_private.ranking_public_crews();
$$;
revoke all on function ranking_private.ranking_public_crews(),public.ranking_public_crews() from public,anon,authenticated;
grant execute on function ranking_private.ranking_public_crews(),public.ranking_public_crews() to anon,authenticated;

create function ranking_private.ranking_my_crew() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_user uuid := ranking_private.require_user(); v_key text; v_crew uuid;
begin
  select player_key into v_key from ranking_private.links where user_id=v_user;
  if v_key is null then return jsonb_build_object('approved',false); end if;
  select crew_id into v_crew from ranking_private.crew_slots where player_key=v_key and status='accepted';
  return jsonb_build_object('approved',true,'player_key',v_key,
    'crew',(select jsonb_build_object('id',c.id,'name',c.name,'image_path',c.image_path,'captain_key',c.captain_key,
      'slots',(select jsonb_agg(jsonb_build_object('player_key',s.player_key,'canonical_name',p.canonical_name,'status',s.status) order by s.slot)
        from ranking_private.crew_slots s join public.ranking_players p using(player_key) where s.crew_id=c.id)) from ranking_private.crews c where c.id=v_crew),
    'invitations',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'image_path',c.image_path,'captain_key',c.captain_key) order by s.created_at),'[]'::jsonb)
      from ranking_private.crew_slots s join ranking_private.crews c on c.id=s.crew_id where s.player_key=v_key and s.status='invited'),
    'available_players',(select coalesce(jsonb_agg(jsonb_build_object('player_key',l.player_key,'canonical_name',p.canonical_name) order by p.canonical_name),'[]'::jsonb)
      from ranking_private.links l join public.ranking_players p using(player_key) where l.player_key<>v_key
      and not exists(select 1 from ranking_private.crew_slots s where s.player_key=l.player_key and (s.status='accepted' or s.crew_id=v_crew))));
end; $$;
create function public.ranking_my_crew() returns jsonb language sql stable security invoker set search_path='' as $$
  select ranking_private.ranking_my_crew();
$$;
revoke all on function ranking_private.ranking_my_crew(),public.ranking_my_crew() from public,anon,authenticated;
grant execute on function ranking_private.ranking_my_crew(),public.ranking_my_crew() to authenticated;

create function ranking_private.ranking_crew_action(p_action text,p_crew_id uuid default null,p_player_key text default null,p_name text default null,p_image_path text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_user uuid := ranking_private.require_user(); v_key text; v_crew ranking_private.crews; v_slot smallint; v_new uuid;
begin
  -- A short transaction-level lock serializes crew edits, including invitation reservations.
  -- No network calls occur in this transaction; constraints independently enforce the limits.
  perform pg_advisory_xact_lock(718304,3);
  select player_key into v_key from ranking_private.links where user_id=v_user for key share;
  if v_key is null then raise exception 'Vincule seu perfil e aguarde a aprovação da loja.' using errcode='42501'; end if;
  if p_action in ('create','update') then
    if p_name is null or char_length(btrim(p_name)) not between 2 and 40 then
      raise exception 'Use um nome de bando entre 2 e 40 caracteres.' using errcode='22023'; end if;
    if p_action='create' or p_image_path is not null then
      if p_image_path is null or p_image_path !~ ('^'||v_user::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$') or not exists(
        select 1 from storage.objects where bucket_id='ranking-crews' and name=p_image_path and owner_id=v_user::text) then
        raise exception 'Envie uma imagem sua para o bando.' using errcode='42501'; end if;
    end if;
  end if;
  if p_action='create' then
    if exists(select 1 from ranking_private.crew_slots where player_key=v_key and status='accepted') then
      raise exception 'Você já faz parte de um bando.'; end if;
    if exists(select 1 from ranking_private.crews where lower(name)=lower(btrim(p_name))) then raise exception 'Já existe um bando com esse nome.'; end if;
    insert into ranking_private.crews(name,image_path,captain_key) values(btrim(p_name),p_image_path,v_key) returning id into v_new;
    insert into ranking_private.crew_slots(crew_id,player_key,slot,status) values(v_new,v_key,1,'accepted');
    delete from ranking_private.crew_slots where player_key=v_key and status='invited';
    return;
  end if;
  select * into v_crew from ranking_private.crews where id=p_crew_id for update;
  if v_crew.id is null then raise exception 'Bando não encontrado. Atualize a lista.'; end if;
  if p_action in ('update','invite','remove','disband') and v_crew.captain_key<>v_key then
    raise exception 'Somente quem criou o bando pode fazer essa alteração.' using errcode='42501'; end if;
  case p_action
    when 'update' then
      if exists(select 1 from ranking_private.crews where lower(name)=lower(btrim(p_name)) and id<>p_crew_id) then raise exception 'Já existe um bando com esse nome.'; end if;
      update ranking_private.crews set name=btrim(p_name),image_path=coalesce(p_image_path,image_path) where id=p_crew_id;
    when 'invite' then
      if p_player_key is null or not exists(select 1 from ranking_private.links where player_key=p_player_key) then raise exception 'Esse jogador ainda não tem cadastro aprovado.'; end if;
      if exists(select 1 from ranking_private.crew_slots where player_key=p_player_key and (status='accepted' or crew_id=p_crew_id)) then raise exception 'Esse jogador já tem bando ou convite neste bando.'; end if;
      select n into v_slot from generate_series(1,3) n where not exists(select 1 from ranking_private.crew_slots where crew_id=p_crew_id and slot=n) order by n limit 1;
      if v_slot is null then raise exception 'O bando já tem 3 vagas ocupadas, contando os convites pendentes.'; end if;
      insert into ranking_private.crew_slots(crew_id,player_key,slot,status) values(p_crew_id,p_player_key,v_slot,'invited');
    when 'accept' then
      if not exists(select 1 from ranking_private.crew_slots where crew_id=p_crew_id and player_key=v_key and status='invited') then raise exception 'Convite não encontrado ou já respondido.' using errcode='42501'; end if;
      if exists(select 1 from ranking_private.crew_slots where player_key=v_key and status='accepted') then raise exception 'Saia do seu bando antes de aceitar outro convite.'; end if;
      update ranking_private.crew_slots set status='accepted' where crew_id=p_crew_id and player_key=v_key;
      delete from ranking_private.crew_slots where player_key=v_key and status='invited';
    when 'decline' then
      delete from ranking_private.crew_slots where crew_id=p_crew_id and player_key=v_key and status='invited';
      if not found then raise exception 'Convite não encontrado ou já respondido.' using errcode='42501'; end if;
    when 'remove' then
      if p_player_key=v_key then raise exception 'Use Encerrar bando para sair como criador.'; end if;
      delete from ranking_private.crew_slots where crew_id=p_crew_id and player_key=p_player_key;
    when 'leave' then
      if v_crew.captain_key=v_key then raise exception 'Use Encerrar bando para sair como criador.'; end if;
      delete from ranking_private.crew_slots where crew_id=p_crew_id and player_key=v_key and status='accepted';
      if not found then raise exception 'Você não faz parte deste bando.' using errcode='42501'; end if;
    when 'disband' then delete from ranking_private.crews where id=p_crew_id;
    else raise exception 'Ação de bando inválida.' using errcode='22023';
  end case;
end; $$;
create function public.ranking_crew_action(p_action text,p_crew_id uuid default null,p_player_key text default null,p_name text default null,p_image_path text default null)
returns void language sql volatile security invoker set search_path='' as $$
  select ranking_private.ranking_crew_action(p_action,p_crew_id,p_player_key,p_name,p_image_path);
$$;
revoke all on function ranking_private.ranking_crew_action(text,uuid,text,text,text),public.ranking_crew_action(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function ranking_private.ranking_crew_action(text,uuid,text,text,text),public.ranking_crew_action(text,uuid,text,text,text) to authenticated;
