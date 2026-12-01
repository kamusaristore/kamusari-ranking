-- A cosmetic choice; it never changes ranking identities or tournament results.
alter table ranking_private.profiles add column faction text not null default 'pirate'
  check (faction in ('pirate','marine'));

create function ranking_private.ranking_public_profiles_v2()
returns table(player_key text,display_name text,avatar_path text,updated_at timestamptz,faction text)
language sql stable security definer set search_path = '' as $$
  select l.player_key,p.display_name,p.avatar_path,p.updated_at,p.faction
  from ranking_private.links l join ranking_private.profiles p on p.user_id=l.user_id;
$$;
create function public.ranking_public_profiles_v2()
returns table(player_key text,display_name text,avatar_path text,updated_at timestamptz,faction text)
language sql stable security invoker set search_path = '' as $$
  select * from ranking_private.ranking_public_profiles_v2();
$$;
revoke all on function public.ranking_public_profiles_v2(),ranking_private.ranking_public_profiles_v2() from public,anon,authenticated;
grant execute on function public.ranking_public_profiles_v2(),ranking_private.ranking_public_profiles_v2() to anon,authenticated;

create or replace function ranking_private.ranking_my_account() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := ranking_private.require_user();
begin
  return jsonb_build_object(
    'profile',(select jsonb_build_object('display_name',p.display_name,'avatar_path',p.avatar_path,'faction',p.faction) from ranking_private.profiles p where p.user_id=v_user),
    'claim',(select jsonb_build_object('player_key',c.player_key,'status',c.status,'requested_at',c.requested_at) from ranking_private.claims c where c.user_id=v_user),
    'player_key',(select l.player_key from ranking_private.links l where l.user_id=v_user),
    'is_admin',public.ranking_is_admin());
end; $$;

-- Keep the original two-argument API for browsers still running the prior release.
create function ranking_private.ranking_save_profile_details(p_display_name text,p_avatar_path text,p_faction text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := ranking_private.require_user();
begin
  if p_faction is null or p_faction not in ('pirate','marine') then
    raise exception 'Escolha Pirata ou Marinha.' using errcode='22023';
  end if;
  -- Existing checks require an approved link, a valid nickname and an owned photo.
  perform ranking_private.ranking_save_profile(p_display_name,p_avatar_path);
  update ranking_private.profiles set faction=p_faction,updated_at=now() where user_id=v_user;
end; $$;
create function public.ranking_save_profile_details(p_display_name text,p_avatar_path text,p_faction text)
returns void language sql volatile security invoker set search_path = '' as $$
  select ranking_private.ranking_save_profile_details(p_display_name,p_avatar_path,p_faction);
$$;
revoke all on function public.ranking_save_profile_details(text,text,text),ranking_private.ranking_save_profile_details(text,text,text) from public,anon,authenticated;
grant execute on function public.ranking_save_profile_details(text,text,text),ranking_private.ranking_save_profile_details(text,text,text) to authenticated;
