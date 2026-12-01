-- Integration test: fixtures and all mutations are rolled back. Never sends email.
begin;
select set_config('ranking.test.a',gen_random_uuid()::text,true);
select set_config('ranking.test.b',gen_random_uuid()::text,true);
select set_config('ranking.test.admin',gen_random_uuid()::text,true);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
select current_setting('ranking.test.'||k)::uuid,'ranking-test-'||k||'@example.invalid',now(),'{"is_admin":true}'::jsonb
from unnest(array['a','b','admin']) k;
insert into auth.identities(user_id,provider_id,identity_data,provider)
select current_setting('ranking.test.'||k)::uuid,current_setting('ranking.test.'||k),jsonb_build_object('sub',current_setting('ranking.test.'||k)),'google'
from unnest(array['a','b','admin']) k;
insert into ranking_private.admins(user_id) values(current_setting('ranking.test.admin')::uuid);
insert into public.ranking_players(player_key,canonical_name) values('__account_test_a','Test A'),('__account_test_b','Test B');

set local role anon;
do $$ begin
  if exists(select 1 from public.ranking_public_profiles() where player_key like '__account_test_%') then raise exception 'Unclaimed profile exposed'; end if;
  begin perform public.ranking_my_account(); raise exception 'Anonymous account access allowed'; exception when insufficient_privilege then null; end;
  begin perform public.ranking_request_claim('__account_test_a'); raise exception 'Anonymous claim allowed'; exception when insufficient_privilege then null; end;
  begin perform public.ranking_save_profile_details('Fake',null,'marine'); raise exception 'Anonymous faction edit allowed'; exception when insufficient_privilege then null; end;
end; $$;

reset role;
select set_config('request.jwt.claim.sub',current_setting('ranking.test.a'),true);
set local role authenticated;
do $$ begin
  if public.ranking_is_admin() then raise exception 'Metadata escalated admin'; end if;
  begin perform public.ranking_admin_claims(); raise exception 'Nonadmin saw claims'; exception when insufficient_privilege then null; end;
  begin perform public.ranking_review_claim(current_setting('ranking.test.a')::uuid,'__account_test_a',true); raise exception 'Self approval allowed'; exception when insufficient_privilege then null; end;
  begin update public.ranking_players set canonical_name='Changed' where player_key='__account_test_a'; raise exception 'Player modified catalog'; exception when insufficient_privilege then null; end;
  begin perform * from ranking_private.profiles; raise exception 'Private rows leaked'; exception when insufficient_privilege then null; end;
end; $$;
select public.ranking_request_claim('__account_test_a');
do $$ begin
  if public.ranking_my_account()->'claim'->>'status'<>'pending' then raise exception 'Missing pending claim'; end if;
  if exists(select 1 from public.ranking_public_profiles() where player_key='__account_test_a') then raise exception 'Pending profile exposed'; end if;
  begin perform public.ranking_save_profile('Fake',null); raise exception 'Pending account edited public profile'; exception when insufficient_privilege then null; end;
  begin perform public.ranking_save_profile_details('Fake',null,'marine'); raise exception 'Pending account edited faction'; exception when insufficient_privilege then null; end;
end; $$;

reset role;
select set_config('request.jwt.claim.sub',current_setting('ranking.test.admin'),true);
set local role authenticated;
do $$ begin
  if not public.ranking_is_admin() then raise exception 'Admin role missing'; end if;
  begin
    perform public.ranking_review_claim(current_setting('ranking.test.a')::uuid,'__account_test_b',true);
    raise exception 'Stale claim approved';
  exception when raise_exception then if sqlerrm='Stale claim approved' then raise; end if; end;
end; $$;
select public.ranking_review_claim(current_setting('ranking.test.a')::uuid,'__account_test_a',true);

reset role;
select set_config('request.jwt.claim.sub',current_setting('ranking.test.a'),true);
set local role authenticated;
select public.ranking_save_profile('Meu apelido',null);
select public.ranking_save_profile_details('Meu apelido',null,'marine');
-- Old clients must preserve a faction selected by a newer client.
select public.ranking_save_profile('Meu apelido',null);
do $$ begin
  if public.ranking_my_account()->'profile'->>'faction'<>'marine' then raise exception 'Faction not persisted'; end if;
  if not exists(select 1 from public.ranking_public_profiles_v2() where player_key='__account_test_a' and faction='marine') then raise exception 'Faction not public'; end if;
  begin perform public.ranking_save_profile_details('Must not save',null,'admin'); raise exception 'Invalid faction accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.ranking_save_profile_details('Must not save',null,null); raise exception 'Null faction accepted'; exception when invalid_parameter_value then null; end;
  if public.ranking_my_account()->'profile'->>'display_name'<>'Meu apelido' then raise exception 'Invalid faction partially saved'; end if;
  if not exists(select 1 from public.ranking_public_profiles() where player_key='__account_test_a' and display_name='Meu apelido') then raise exception 'Approved profile not published'; end if;
  if public.ranking_my_account()->>'player_key'<>'__account_test_a' then raise exception 'Nickname changed identity'; end if;
  begin
    perform public.ranking_request_claim('__account_test_b'); raise exception 'Approved identity changed';
  exception when raise_exception then if sqlerrm='Approved identity changed' then raise; end if; end;
  begin perform public.ranking_save_profile('Meu apelido',current_setting('ranking.test.b')||'/photo.jpg'); raise exception 'Foreign avatar accepted'; exception when insufficient_privilege then null; end;
end; $$;

reset role;
select set_config('request.jwt.claim.sub',current_setting('ranking.test.b'),true);
set local role authenticated;
do $$ begin
  if public.ranking_my_account()->>'player_key' is not null then raise exception 'Other user sees link'; end if;
  begin
    perform public.ranking_request_claim('__account_test_a'); raise exception 'Duplicate ownership permitted';
  exception when raise_exception then if sqlerrm='Duplicate ownership permitted' then raise; end if; end;
end; $$;
select public.ranking_request_claim('__account_test_b');

reset role;
select set_config('request.jwt.claim.sub',current_setting('ranking.test.admin'),true);
set local role authenticated;
select public.ranking_review_claim(current_setting('ranking.test.b')::uuid,'__account_test_b',false);
select public.ranking_revoke_link('__account_test_a');
do $$ begin
  if exists(select 1 from public.ranking_public_profiles() where player_key like '__account_test_%') then raise exception 'Rejected/revoked profile exposed'; end if;
  if exists(select 1 from public.ranking_public_profiles_v2() where player_key like '__account_test_%') then raise exception 'Rejected/revoked faction exposed'; end if;
end; $$;
reset role;
select 'PASS: anonymous access, private data, self approval, metadata escalation, catalog protection, pending/approved/rejected/revoked claims, stale approval, unique ownership, immutable identity, foreign avatar' as result;
rollback;
