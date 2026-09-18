-- Optimistic concurrency for the analysis + assumptions aggregate.
-- The legacy save_analysis RPC remains available during the rollout window.

alter table public.analyses
  add column version integer not null default 1,
  add constraint analyses_version_positive check (version > 0);

comment on column public.analyses.version is
  'Monotonic optimistic-concurrency revision for the analysis and assumptions aggregate.';

create or replace function public.touch_analysis_updated_at()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;

create function public.read_analyses_v2(p_id uuid default null)
returns setof jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'version', a.version, 'created_at', a.created_at,
    'updated_at', a.updated_at, 'input', a.input, 'assumptions', s.assumptions
  )
  from public.analyses a
  join public.analysis_assumptions s on s.analysis_id = a.id and s.user_id = a.user_id
  where a.user_id = auth.uid() and (p_id is null or a.id = p_id)
  order by a.updated_at desc;
$$;

create function public.save_analysis_v2(
  p_id uuid,
  p_expected_version integer,
  p_input jsonb,
  p_assumptions jsonb
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  saved_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_id is null then
    if p_expected_version is not null then
      raise exception 'Expected version is not valid for a new analysis' using errcode = '22023';
    end if;
    insert into public.analyses (user_id, input)
    values (current_user_id, p_input) returning id into saved_id;
  else
    if p_expected_version is null then
      raise exception 'Expected version is required' using errcode = '22004';
    end if;
    update public.analyses set input = p_input
    where id = p_id and user_id = current_user_id and version = p_expected_version
    returning id into saved_id;
    if saved_id is null then
      if exists (
        select 1 from public.analyses where id = p_id and user_id = current_user_id
      ) then
        raise exception 'Analysis version conflict' using errcode = '40001';
      end if;
      raise exception 'Analysis not found' using errcode = 'P0002';
    end if;
  end if;

  insert into public.analysis_assumptions (analysis_id, user_id, assumptions)
  values (saved_id, current_user_id, p_assumptions)
  on conflict (analysis_id) do update set assumptions = excluded.assumptions;
  return (select public.read_analyses_v2(saved_id));
end;
$$;

create function public.delete_analysis_v2(p_id uuid, p_expected_version integer)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  deleted_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_expected_version is null then
    raise exception 'Expected version is required' using errcode = '22004';
  end if;

  delete from public.analyses
  where id = p_id and user_id = current_user_id and version = p_expected_version
  returning id into deleted_id;
  if deleted_id is null then
    if exists (
      select 1 from public.analyses where id = p_id and user_id = current_user_id
    ) then
      raise exception 'Analysis version conflict' using errcode = '40001';
    end if;
    raise exception 'Analysis not found' using errcode = 'P0002';
  end if;
  return deleted_id;
end;
$$;

revoke all on function public.save_analysis_v2(uuid, integer, jsonb, jsonb) from public, anon;
revoke all on function public.delete_analysis_v2(uuid, integer) from public, anon;
grant execute on function public.save_analysis_v2(uuid, integer, jsonb, jsonb) to authenticated;
grant execute on function public.delete_analysis_v2(uuid, integer) to authenticated;
revoke all on function public.read_analyses_v2(uuid) from public, anon;
grant execute on function public.read_analyses_v2(uuid) to authenticated;
