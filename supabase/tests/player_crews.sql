-- Synthetic identities and storage metadata only; every write is rolled back.
begin;
create function pg_temp.expect_error(command text,pattern text) returns void language plpgsql as $$
begin
  begin execute command; exception when others then
    if sqlerrm ~ pattern then return; end if; raise;
  end;
  raise exception 'Expected rejection: %',command;
end; $$;
select set_config('crew.test.u'||n,gen_random_uuid()::text,true) from generate_series(1,5) n;
insert into auth.users(id,email,email_confirmed_at)
select current_setting('crew.test.u'||n)::uuid,'crew-test-'||n||'@example.invalid',now() from generate_series(1,5) n;
insert into auth.identities(user_id,provider_id,identity_data,provider)
select current_setting('crew.test.u'||n)::uuid,current_setting('crew.test.u'||n),jsonb_build_object('sub',current_setting('crew.test.u'||n)),'google' from generate_series(1,5) n;
insert into public.ranking_players(player_key,canonical_name)
select '__crew_test_'||n,'Crew test '||n from generate_series(1,5) n;
insert into ranking_private.links(player_key,user_id)
select '__crew_test_'||n,current_setting('crew.test.u'||n)::uuid from generate_series(1,4) n;
insert into ranking_private.profiles(user_id,display_name)
select current_setting('crew.test.u'||n)::uuid,'Crew test '||n from generate_series(1,4) n;
insert into storage.objects(bucket_id,name,owner_id)
select 'ranking-crews',current_setting('crew.test.u'||n)||'/'||current_setting('crew.test.u'||n)||'.jpg',current_setting('crew.test.u'||n) from generate_series(1,4) n;

set local role anon;
select pg_temp.expect_error('select public.ranking_my_crew()','permission denied');
select pg_temp.expect_error($q$select public.ranking_crew_action('create')$q$,'permission denied');
select pg_temp.expect_error('select * from ranking_private.crew_slots','permission denied');
select public.ranking_public_crews();
reset role;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u5'),true);
set local role authenticated;
select pg_temp.expect_error($q$select public.ranking_crew_action('create')$q$,'Vincule');
reset role;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u1'),true);
set local role authenticated;
select pg_temp.expect_error(format($q$select public.ranking_crew_action('create',null,null,'Test band',%L)$q$,current_setting('crew.test.u2')||'/'||current_setting('crew.test.u2')||'.jpg'),'Envie');
select public.ranking_crew_action('create',null,null,'__Crew Test A',current_setting('crew.test.u1')||'/'||current_setting('crew.test.u1')||'.jpg');
select set_config('crew.test.id',(public.ranking_my_crew()->'crew'->>'id'),true);
select pg_temp.expect_error(format($q$select public.ranking_crew_action('create',null,null,'__Second',%L)$q$,current_setting('crew.test.u1')||'/'||current_setting('crew.test.u1')||'.jpg'),'já faz parte');
select public.ranking_crew_action('invite',current_setting('crew.test.id')::uuid,'__crew_test_2');
select public.ranking_crew_action('invite',current_setting('crew.test.id')::uuid,'__crew_test_3');
select pg_temp.expect_error(format($q$select public.ranking_crew_action('invite',%L,'__crew_test_4')$q$,current_setting('crew.test.id')),'3 vagas');
do $$ begin
  if jsonb_array_length((select c->'members' from jsonb_array_elements(public.ranking_public_crews()) c where c->>'id'=current_setting('crew.test.id')))<>1 then raise exception 'Pending invitations counted as members'; end if;
end; $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u4'),true);
set local role authenticated;
select pg_temp.expect_error(format($q$select public.ranking_crew_action('accept',%L)$q$,current_setting('crew.test.id')),'Convite não encontrado');
select pg_temp.expect_error(format($q$select public.ranking_crew_action('update',%L,null,'Hijacked')$q$,current_setting('crew.test.id')),'Somente');
do $$ begin
  if jsonb_array_length(public.ranking_my_crew()->'invitations')<>0 then raise exception 'Other invitation leaked'; end if;
end; $$;
select public.ranking_crew_action('create',null,null,'__Crew Test B',current_setting('crew.test.u4')||'/'||current_setting('crew.test.u4')||'.jpg');
select set_config('crew.test.other',(public.ranking_my_crew()->'crew'->>'id'),true);
select public.ranking_crew_action('invite',current_setting('crew.test.other')::uuid,'__crew_test_2');
reset role;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u2'),true);
set local role authenticated;
do $$ begin
  if jsonb_array_length(public.ranking_my_crew()->'invitations')<>2 then raise exception 'Missing invitations'; end if;
end; $$;
select public.ranking_crew_action('accept',current_setting('crew.test.id')::uuid);
select pg_temp.expect_error(format($q$select public.ranking_crew_action('accept',%L)$q$,current_setting('crew.test.other')),'Convite não encontrado');
select pg_temp.expect_error(format($q$select public.ranking_crew_action('invite',%L,'__crew_test_4')$q$,current_setting('crew.test.id')),'Somente');
do $$ begin
  if public.ranking_my_crew()->'crew'->>'id'<>current_setting('crew.test.id') then raise exception 'Acceptance not persisted'; end if;
end; $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u3'),true);
set local role authenticated;
select public.ranking_crew_action('decline',current_setting('crew.test.id')::uuid);
reset role;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u1'),true);
set local role authenticated;
select public.ranking_crew_action('invite',current_setting('crew.test.id')::uuid,'__crew_test_3');
reset role;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u3'),true);
set local role authenticated;
select public.ranking_crew_action('accept',current_setting('crew.test.id')::uuid);
do $$ begin
  if jsonb_array_length((select c->'members' from jsonb_array_elements(public.ranking_public_crews()) c where c->>'id'=current_setting('crew.test.id')))<>3 then raise exception 'Accepted members missing'; end if;
end; $$;
select public.ranking_crew_action('leave',current_setting('crew.test.id')::uuid);
reset role;
-- Storage policies reject another player's folder; cardinality constraints also
-- protect against code paths outside the API's serialized capacity check.
select set_config('request.jwt.claim.sub',current_setting('crew.test.u1'),true);
set local role authenticated;
select pg_temp.expect_error(format($q$insert into storage.objects(bucket_id,name,owner_id) values('ranking-crews',%L,%L)$q$,current_setting('crew.test.u2')||'/bad.jpg',current_setting('crew.test.u1')),'row-level security');
select pg_temp.expect_error(format($q$select public.ranking_crew_action('leave',%L)$q$,current_setting('crew.test.id')),'Encerrar');
select public.ranking_crew_action('update',current_setting('crew.test.id')::uuid,null,'__Renamed Test');
select public.ranking_crew_action('remove',current_setting('crew.test.id')::uuid,'__crew_test_2');
select public.ranking_crew_action('invite',current_setting('crew.test.id')::uuid,'__crew_test_3');
reset role;
delete from ranking_private.links where player_key='__crew_test_1';
do $$ begin
  if exists(select 1 from ranking_private.crews where id=current_setting('crew.test.id')::uuid) or exists(select 1 from ranking_private.crew_slots where crew_id=current_setting('crew.test.id')::uuid) then raise exception 'Revoked captain left crew or invitations'; end if;
end; $$;
select set_config('request.jwt.claim.sub',current_setting('crew.test.u4'),true);
set local role authenticated;
select public.ranking_crew_action('disband',current_setting('crew.test.other')::uuid);
do $$ begin
  if public.ranking_my_crew()->'crew'<>'null'::jsonb then raise exception 'Disband failed'; end if;
end; $$;
rollback;
select 'crew authorization, consent, capacity, ownership, and cleanup passed' as result;
