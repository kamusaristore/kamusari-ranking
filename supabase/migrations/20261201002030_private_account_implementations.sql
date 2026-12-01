-- Keep privileged implementation outside the exposed API schema.
grant usage on schema ranking_private to anon,authenticated;
alter function public.ranking_is_admin() set schema ranking_private;
create function public.ranking_is_admin() returns boolean
language sql stable security invoker set search_path = '' as $$ select ranking_private.ranking_is_admin(); $$;
revoke all on function public.ranking_is_admin(),ranking_private.ranking_is_admin() from public,anon,authenticated;
grant execute on function public.ranking_is_admin(),ranking_private.ranking_is_admin() to authenticated;
alter function public.ranking_public_profiles() set schema ranking_private;
create function public.ranking_public_profiles() returns table(player_key text, display_name text, avatar_path text, updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from ranking_private.ranking_public_profiles(); $$;
revoke all on function public.ranking_public_profiles(),ranking_private.ranking_public_profiles() from public,anon,authenticated;
grant execute on function public.ranking_public_profiles(),ranking_private.ranking_public_profiles() to anon,authenticated;
alter function public.ranking_my_account() set schema ranking_private;
create function public.ranking_my_account() returns jsonb
language sql stable security invoker set search_path = '' as $$ select ranking_private.ranking_my_account(); $$;
revoke all on function public.ranking_my_account(),ranking_private.ranking_my_account() from public,anon,authenticated;
grant execute on function public.ranking_my_account(),ranking_private.ranking_my_account() to authenticated;
alter function public.ranking_request_claim(text) set schema ranking_private;
create function public.ranking_request_claim(p_player_key text) returns void
language sql volatile security invoker set search_path = '' as $$ select ranking_private.ranking_request_claim(p_player_key); $$;
revoke all on function public.ranking_request_claim(text),ranking_private.ranking_request_claim(text) from public,anon,authenticated;
grant execute on function public.ranking_request_claim(text),ranking_private.ranking_request_claim(text) to authenticated;
alter function public.ranking_save_profile(text,text) set schema ranking_private;
create function public.ranking_save_profile(p_display_name text,p_avatar_path text) returns void
language sql volatile security invoker set search_path = '' as $$ select ranking_private.ranking_save_profile(p_display_name,p_avatar_path); $$;
revoke all on function public.ranking_save_profile(text,text),ranking_private.ranking_save_profile(text,text) from public,anon,authenticated;
grant execute on function public.ranking_save_profile(text,text),ranking_private.ranking_save_profile(text,text) to authenticated;
alter function public.ranking_admin_claims() set schema ranking_private;
create function public.ranking_admin_claims() returns table(user_id uuid,player_key text,canonical_name text,account_name text,email text,status text,requested_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from ranking_private.ranking_admin_claims(); $$;
revoke all on function public.ranking_admin_claims(),ranking_private.ranking_admin_claims() from public,anon,authenticated;
grant execute on function public.ranking_admin_claims(),ranking_private.ranking_admin_claims() to authenticated;
alter function public.ranking_review_claim(uuid,text,boolean) set schema ranking_private;
create function public.ranking_review_claim(p_user_id uuid,p_player_key text,p_approve boolean) returns void
language sql volatile security invoker set search_path = '' as $$ select ranking_private.ranking_review_claim(p_user_id,p_player_key,p_approve); $$;
revoke all on function public.ranking_review_claim(uuid,text,boolean),ranking_private.ranking_review_claim(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.ranking_review_claim(uuid,text,boolean),ranking_private.ranking_review_claim(uuid,text,boolean) to authenticated;
alter function public.ranking_revoke_link(text) set schema ranking_private;
create function public.ranking_revoke_link(p_player_key text) returns void
language sql volatile security invoker set search_path = '' as $$ select ranking_private.ranking_revoke_link(p_player_key); $$;
revoke all on function public.ranking_revoke_link(text),ranking_private.ranking_revoke_link(text) from public,anon,authenticated;
grant execute on function public.ranking_revoke_link(text),ranking_private.ranking_revoke_link(text) to authenticated;
alter function public.ranking_has_link() set schema ranking_private;
create function public.ranking_has_link() returns boolean
language sql stable security invoker set search_path = '' as $$ select ranking_private.ranking_has_link(); $$;
revoke all on function public.ranking_has_link(),ranking_private.ranking_has_link() from public,anon,authenticated;
grant execute on function public.ranking_has_link(),ranking_private.ranking_has_link() to authenticated;
