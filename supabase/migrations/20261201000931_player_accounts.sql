-- Google accounts personalize a verified ranking identity; they never write scores.
create schema if not exists ranking_private;
revoke all on schema ranking_private from public, anon, authenticated;

create table public.ranking_players (
  player_key text primary key check (length(player_key) between 1 and 120),
  canonical_name text not null check (length(canonical_name) between 1 and 120),
  aliases text[] not null default '{}'
);
alter table public.ranking_players enable row level security;
revoke all on public.ranking_players from anon, authenticated;
grant select on public.ranking_players to anon, authenticated;
create policy ranking_catalog_read on public.ranking_players for select to anon, authenticated using (true);

create table ranking_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table ranking_private.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 2 and 30),
  avatar_path text,
  updated_at timestamptz not null default now()
);
create table ranking_private.claims (
  user_id uuid primary key references auth.users(id) on delete cascade,
  player_key text not null references public.ranking_players(player_key),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create table ranking_private.links (
  player_key text primary key references public.ranking_players(player_key),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  approved_at timestamptz not null default now()
);
create table ranking_private.audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  target_id uuid references auth.users(id) on delete set null,
  player_key text not null,
  action text not null,
  created_at timestamptz not null default now()
);
alter table ranking_private.admins enable row level security;
alter table ranking_private.profiles enable row level security;
alter table ranking_private.claims enable row level security;
alter table ranking_private.links enable row level security;
alter table ranking_private.audit enable row level security;
revoke all on all tables in schema ranking_private from public, anon, authenticated;
create index ranking_claim_player on ranking_private.claims(player_key);
create index ranking_claim_reviewer on ranking_private.claims(reviewed_by);
create index ranking_audit_actor on ranking_private.audit(actor_id);
create index ranking_audit_target on ranking_private.audit(target_id);

create function ranking_private.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null or not exists (
    select 1 from auth.users u join auth.identities i on i.user_id=u.id
    where u.id=v_user and u.email_confirmed_at is not null and i.provider='google'
  ) then raise exception 'Entre com sua conta Google para continuar.' using errcode='42501'; end if;
  return v_user;
end; $$;

create function public.ranking_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ranking_private.admins where user_id=auth.uid());
$$;

create function public.ranking_public_profiles()
returns table(player_key text, display_name text, avatar_path text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.player_key,p.display_name,p.avatar_path,p.updated_at
  from ranking_private.links l join ranking_private.profiles p on p.user_id=l.user_id;
$$;

create function public.ranking_my_account() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := ranking_private.require_user();
begin
  return jsonb_build_object(
    'profile',(select jsonb_build_object('display_name',p.display_name,'avatar_path',p.avatar_path) from ranking_private.profiles p where p.user_id=v_user),
    'claim',(select jsonb_build_object('player_key',c.player_key,'status',c.status,'requested_at',c.requested_at) from ranking_private.claims c where c.user_id=v_user),
    'player_key',(select l.player_key from ranking_private.links l where l.user_id=v_user),
    'is_admin',public.ranking_is_admin());
end; $$;

create function public.ranking_request_claim(p_player_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := ranking_private.require_user(); v_name text;
begin
  -- Serializes this user's requests, including simultaneous tabs.
  perform 1 from auth.users where id=v_user for update;
  select canonical_name into v_name from public.ranking_players where player_key=p_player_key;
  if v_name is null then raise exception 'Jogador não encontrado.'; end if;
  if exists(select 1 from ranking_private.links where user_id=v_user) then
    raise exception 'Seu perfil já está vinculado. Procure a loja para trocar o vínculo.';
  end if;
  if exists(select 1 from ranking_private.links where player_key=p_player_key) then
    raise exception 'Esse jogador já tem uma conta vinculada. Procure a loja.';
  end if;
  insert into ranking_private.profiles(user_id,display_name) values(v_user,left(v_name,30)) on conflict(user_id) do nothing;
  insert into ranking_private.claims(user_id,player_key) values(v_user,p_player_key)
    on conflict(user_id) do update set player_key=excluded.player_key,status='pending',requested_at=now(),reviewed_at=null,reviewed_by=null;
  insert into ranking_private.audit(actor_id,target_id,player_key,action) values(v_user,v_user,p_player_key,'requested');
end; $$;

create function public.ranking_save_profile(p_display_name text,p_avatar_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := ranking_private.require_user(); v_name text := btrim(p_display_name); v_key text;
begin
  select player_key into v_key from ranking_private.links where user_id=v_user;
  if v_key is null then raise exception 'Aguarde a aprovação da loja para personalizar o perfil.' using errcode='42501'; end if;
  if v_name is null or length(v_name) not between 2 and 30 or v_name ~ '[[:cntrl:]]' then
    raise exception 'Use um apelido de 2 a 30 caracteres.';
  end if;
  if p_avatar_path is not null and (
    p_avatar_path !~ ('^' || v_user::text || '/[0-9a-f-]+\.(jpg|png|webp)$') or not exists (
      select 1 from storage.objects where bucket_id='ranking-avatars' and name=p_avatar_path and owner_id=v_user::text
    )
  ) then raise exception 'Escolha uma foto enviada pela sua própria conta.' using errcode='42501'; end if;
  insert into ranking_private.profiles(user_id,display_name,avatar_path) values(v_user,v_name,p_avatar_path)
    on conflict(user_id) do update set display_name=excluded.display_name,avatar_path=excluded.avatar_path,updated_at=now();
end; $$;

create function public.ranking_admin_claims()
returns table(user_id uuid,player_key text,canonical_name text,account_name text,email text,status text,requested_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.ranking_is_admin() then raise exception 'Acesso restrito à organização.' using errcode='42501'; end if;
  return query select c.user_id,c.player_key,r.canonical_name,coalesce(u.raw_user_meta_data->>'full_name',''),u.email::text,c.status,c.requested_at
    from ranking_private.claims c join public.ranking_players r using(player_key) join auth.users u on u.id=c.user_id
    order by (c.status='pending') desc,c.requested_at desc limit 200;
end; $$;

create function public.ranking_review_claim(p_user_id uuid,p_player_key text,p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_claim ranking_private.claims;
begin
  if not public.ranking_is_admin() then raise exception 'Acesso restrito à organização.' using errcode='42501'; end if;
  select * into v_claim from ranking_private.claims where user_id=p_user_id for update;
  if not found or v_claim.status<>'pending' or v_claim.player_key<>p_player_key then
    raise exception 'A solicitação mudou. Atualize a lista antes de conferir.';
  end if;
  if p_approve is null then raise exception 'Escolha aprovar ou recusar.'; end if;
  if p_approve then
    -- The two unique constraints enforce one account per player and one player per account.
    begin
      insert into ranking_private.links(player_key,user_id) values(v_claim.player_key,p_user_id);
    exception when unique_violation then raise exception 'Esse jogador ou essa conta já possui um vínculo. Atualize a lista.';
    end;
  end if;
  update ranking_private.claims set status=case when p_approve then 'approved' else 'rejected' end,
    reviewed_by=auth.uid(),reviewed_at=now() where user_id=p_user_id;
  insert into ranking_private.audit(actor_id,target_id,player_key,action)
    values(auth.uid(),p_user_id,p_player_key,case when p_approve then 'approved' else 'rejected' end);
end; $$;

create function public.ranking_revoke_link(p_player_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.ranking_is_admin() then raise exception 'Acesso restrito à organização.' using errcode='42501'; end if;
  delete from ranking_private.links where player_key=p_player_key returning user_id into v_user;
  if v_user is null then raise exception 'Vínculo não encontrado. Atualize a lista.'; end if;
  update ranking_private.claims set status='rejected',reviewed_by=auth.uid(),reviewed_at=now() where user_id=v_user;
  insert into ranking_private.audit(actor_id,target_id,player_key,action) values(auth.uid(),v_user,p_player_key,'revoked');
end; $$;

create function public.ranking_has_link() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from ranking_private.links where user_id=auth.uid());
$$;

revoke all on all functions in schema ranking_private from public,anon,authenticated;
revoke all on function public.ranking_is_admin(),public.ranking_public_profiles(),public.ranking_my_account(),
  public.ranking_request_claim(text),public.ranking_save_profile(text,text),public.ranking_admin_claims(),
  public.ranking_review_claim(uuid,text,boolean),public.ranking_revoke_link(text),public.ranking_has_link() from public,anon,authenticated;
grant execute on function public.ranking_public_profiles() to anon,authenticated;
grant execute on function public.ranking_is_admin(),public.ranking_my_account(),public.ranking_request_claim(text),
  public.ranking_save_profile(text,text),public.ranking_admin_claims(),public.ranking_review_claim(uuid,text,boolean),
  public.ranking_revoke_link(text),public.ranking_has_link() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ranking-avatars','ranking-avatars',true,2097152,array['image/jpeg','image/png','image/webp']);
-- Only verified accounts can upload. Public uploads are photographs, never SVG/HTML.
create policy ranking_avatar_insert on storage.objects for insert to authenticated
with check(bucket_id='ranking-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.ranking_has_link()));
create policy ranking_avatar_select on storage.objects for select to authenticated
using(bucket_id='ranking-avatars' and owner_id=(select auth.uid())::text);
create policy ranking_avatar_delete on storage.objects for delete to authenticated
using(bucket_id='ranking-avatars' and owner_id=(select auth.uid())::text);
