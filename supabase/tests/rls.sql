-- Run only against a disposable Supabase test project after applying migrations.
-- psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql
-- All fixtures are fictitious, and the entire transaction is rolled back.
begin;

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'flipradar-rls-one@example.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'flipradar-rls-two@example.invalid');

create temporary table test_fixture (input jsonb, assumptions jsonb);
insert into test_fixture values (
  '{"name":"Imóvel de teste","city":"Brasília","neighborhood":"Teste","propertyType":"Apartamento","area":68,"askingPrice":230000,"purchasePrice":215000,"itbi":4300,"registry":2200,"advisory":1200,"acquisitionOther":0,"renovation":30000,"contingencyPercent":10,"furniture":0,"renovationOther":0,"months":6,"condoMonthly":650,"iptuMonthly":150,"utilitiesMonthly":100,"holdingOtherMonthly":0,"resalePrice":320000,"brokeragePercent":6,"saleOther":1500,"saleTaxes":0}',
  '{"conservative":{"resalePercent":-5,"renovationPercent":15,"monthsDelta":2},"optimistic":{"resalePercent":5,"renovationPercent":-5,"monthsDelta":-1}}'
);
grant select on test_fixture to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $$
declare
  analysis_id uuid;
  fixture record;
begin
  select * into fixture from test_fixture;
  analysis_id := public.save_analysis(null, fixture.input, fixture.assumptions);
  perform set_config('flipradar.test_analysis_id', analysis_id::text, true);
  if (select count(*) from public.analyses) <> 1 then raise exception 'Owner cannot read own analysis'; end if;
  if (select count(*) from public.analysis_assumptions) <> 1 then raise exception 'Owner cannot read own assumptions'; end if;
  perform public.save_analysis(analysis_id, jsonb_set(fixture.input, '{purchasePrice}', '210000'), fixture.assumptions);
  if (select input ->> 'purchasePrice' from public.analyses where id = analysis_id) <> '210000' then
    raise exception 'Owner update failed';
  end if;
  begin
    perform public.save_analysis(analysis_id, jsonb_set(fixture.input, '{purchasePrice}', '200000'), '{}'::jsonb);
    raise exception 'Invalid assumptions were accepted';
  exception when check_violation then null;
  end;
  if (select input ->> 'purchasePrice' from public.analyses where id = analysis_id) <> '210000' then
    raise exception 'Failed assumption write did not roll back input';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
declare fixture record;
begin
  if exists (select 1 from public.analyses) then raise exception 'Cross-user analysis read allowed'; end if;
  if exists (select 1 from public.analysis_assumptions) then raise exception 'Cross-user assumption read allowed'; end if;
  select * into fixture from test_fixture;
  begin
    perform public.save_analysis(current_setting('flipradar.test_analysis_id')::uuid, fixture.input, fixture.assumptions);
    raise exception 'Cross-user RPC update allowed';
  exception when no_data_found then null;
  end;
  delete from public.analyses where id = current_setting('flipradar.test_analysis_id')::uuid;
  if found then raise exception 'Cross-user delete allowed'; end if;
  update public.analyses set input = fixture.input
  where id = current_setting('flipradar.test_analysis_id')::uuid;
  if found then raise exception 'Cross-user update allowed'; end if;
  begin
    insert into public.analyses (user_id, input)
    values ('10000000-0000-4000-8000-000000000001', fixture.input);
    raise exception 'Cross-user insert allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.analysis_assumptions (analysis_id, user_id, assumptions)
    values (
      current_setting('flipradar.test_analysis_id')::uuid,
      '10000000-0000-4000-8000-000000000002',
      fixture.assumptions
    );
    raise exception 'Cross-user assumption association allowed';
  exception when insufficient_privilege or unique_violation or foreign_key_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
delete from public.analyses where id = current_setting('flipradar.test_analysis_id')::uuid;
do $$ begin
  if exists (select 1 from public.analysis_assumptions) then raise exception 'Assumptions were not cascade-deleted'; end if;
end $$;

set local role anon;
do $$ begin
  begin
    perform id from public.analyses;
    raise exception 'Anonymous read allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.analyses (user_id, input) values (
      '10000000-0000-4000-8000-000000000001', '{}'::jsonb
    );
    raise exception 'Anonymous insert allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.analyses set input = '{}'::jsonb;
    raise exception 'Anonymous update allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.analyses;
    raise exception 'Anonymous delete allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
