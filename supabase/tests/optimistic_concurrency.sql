begin;

insert into auth.users (id, email) values
  ('30000000-0000-4000-8000-000000000001', 'optimistic-a@example.invalid'),
  ('30000000-0000-4000-8000-000000000002', 'optimistic-b@example.invalid');

create temporary table optimistic_fixture (input jsonb, assumptions jsonb);
insert into optimistic_fixture values (
  '{"name":"Concorrência","city":"Brasília","neighborhood":"Teste","propertyType":"Apartamento","area":70,"askingPrice":230000,"purchasePrice":200000,"itbi":0,"registry":0,"advisory":0,"acquisitionOther":0,"renovation":25000,"contingencyPercent":10,"furniture":0,"renovationOther":0,"months":6,"condoMonthly":800,"iptuMonthly":150,"utilitiesMonthly":0,"holdingOtherMonthly":0,"resalePrice":310000,"brokeragePercent":6,"saleOther":0,"saleTaxes":0}',
  '{"conservative":{"resalePercent":-5,"renovationPercent":15,"monthsDelta":2},"optimistic":{"resalePercent":5,"renovationPercent":-5,"monthsDelta":-1}}'
);
grant select on optimistic_fixture to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);

do $$
declare
  target_id uuid;
  fixture record;
  before_conflict timestamptz;
  confirmed jsonb;
begin
  select * into fixture from optimistic_fixture;
  target_id := (public.save_analysis_v2(null, null, fixture.input, fixture.assumptions) ->> 'id')::uuid;
  perform set_config('flipradar.optimistic_id', target_id::text, true);
  if (select version from public.analyses where id = target_id) <> 1 then
    raise exception 'New analysis did not start at version 1';
  end if;

  confirmed := public.save_analysis_v2(
    target_id,
    1,
    jsonb_set(fixture.input, '{purchasePrice}', '210000'),
    fixture.assumptions
  );
  if (select version from public.analyses where id = target_id) <> 2 then
    raise exception 'Aggregate update did not increment exactly once';
  end if;
  if (confirmed ->> 'version')::int <> 2
    or confirmed #>> '{input,purchasePrice}' <> '210000'
    or confirmed -> 'assumptions' <> fixture.assumptions
    or confirmed ->> 'created_at' is null or confirmed ->> 'updated_at' is null
  then raise exception 'Mutation response is not the confirmed aggregate'; end if;
  select updated_at into before_conflict from public.analyses where id = target_id;

  begin
    perform public.save_analysis_v2(
      target_id,
      1,
      jsonb_set(fixture.input, '{purchasePrice}', '190000'),
      jsonb_set(fixture.assumptions, '{conservative,resalePercent}', '-20')
    );
    raise exception 'Stale update was accepted';
  exception when serialization_failure then null;
  end;
  if (select input ->> 'purchasePrice' from public.analyses where id = target_id) <> '210000'
    or (select assumptions #>> '{conservative,resalePercent}' from public.analysis_assumptions where analysis_id = target_id) <> '-5'
    or (select version from public.analyses where id = target_id) <> 2
    or (select updated_at from public.analyses where id = target_id) <> before_conflict
  then raise exception 'Conflict changed persisted aggregate'; end if;

  begin
    perform public.save_analysis_v2(
      target_id,
      2,
      jsonb_set(fixture.input, '{purchasePrice}', '220000'),
      '{}'::jsonb
    );
    raise exception 'Invalid assumptions were accepted';
  exception when check_violation then null;
  end;
  if (select version from public.analyses where id = target_id) <> 2
    or (select input ->> 'purchasePrice' from public.analyses where id = target_id) <> '210000'
    or (select updated_at from public.analyses where id = target_id) <> before_conflict
    or (select assumptions from public.analysis_assumptions where analysis_id = target_id) <> fixture.assumptions
  then raise exception 'Invalid assumptions did not roll back the aggregate'; end if;

  perform public.save_analysis_v2(
    target_id,
    2,
    jsonb_set(fixture.input, '{purchasePrice}', '210000'),
    jsonb_set(fixture.assumptions, '{conservative,resalePercent}', '-10')
  );
  if (select version from public.analyses where id = target_id) <> 3
    or (select assumptions #>> '{conservative,resalePercent}' from public.analysis_assumptions where analysis_id = target_id) <> '-10'
  then raise exception 'Assumptions update did not increment the aggregate exactly once'; end if;
  if (confirmed ->> 'version')::int <> 2 or confirmed -> 'assumptions' <> fixture.assumptions
  then raise exception 'Earlier returned snapshot changed with later update'; end if;

  begin
    perform public.delete_analysis_v2(target_id, 2);
    raise exception 'Stale delete was accepted';
  exception when serialization_failure then null;
  end;
  if not exists (select 1 from public.analyses where id = target_id)
    or not exists (select 1 from public.analysis_assumptions where analysis_id = target_id)
  then raise exception 'Stale delete removed aggregate'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select 1 from public.read_analyses_v2(current_setting('flipradar.optimistic_id')::uuid))
  then raise exception 'Cross-user snapshot leaked'; end if;
  begin
    perform public.save_analysis_v2(
      current_setting('flipradar.optimistic_id')::uuid,
      3,
      (select input from optimistic_fixture),
      (select assumptions from optimistic_fixture)
    );
    raise exception 'Cross-user update was accepted';
  exception when no_data_found then null;
  end;
  begin
    perform public.delete_analysis_v2(current_setting('flipradar.optimistic_id')::uuid, 3);
    raise exception 'Cross-user delete was accepted';
  exception when no_data_found then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
select public.delete_analysis_v2(current_setting('flipradar.optimistic_id')::uuid, 3);
do $$ begin
  if exists (select 1 from public.analyses) or exists (select 1 from public.analysis_assumptions)
  then raise exception 'Current delete did not cascade'; end if;
end $$;

set local role anon;
do $$ begin
  begin
    perform public.read_analyses_v2(null);
    raise exception 'Anonymous read was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_analysis_v2(null, null, '{}'::jsonb, '{}'::jsonb);
    raise exception 'Anonymous save was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_analysis_v2(gen_random_uuid(), 1);
    raise exception 'Anonymous delete was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
