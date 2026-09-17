-- Preserve the invariant that every analysis has exactly one assumptions row.
-- Constraint triggers are deferred so save_analysis can create both rows atomically.

do $$
begin
  if exists (
    select 1
    from public.analyses analyses
    left join public.analysis_assumptions assumptions on assumptions.analysis_id = analyses.id
    where assumptions.analysis_id is null
  ) then
    raise exception 'Cannot enforce assumptions invariant while orphaned analyses exist';
  end if;
end;
$$;

create function public.assert_analysis_has_assumptions()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (
    select 1
    from public.analysis_assumptions
    where analysis_id = new.id and user_id = new.user_id
  ) then
    raise exception 'Analysis assumptions are required' using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger analyses_require_assumptions
after insert on public.analyses
deferrable initially deferred
for each row execute function public.assert_analysis_has_assumptions();

create function public.prevent_orphaned_analysis()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if exists (
    select 1
    from public.analyses
    where id = old.analysis_id and user_id = old.user_id
  ) and not exists (
    select 1
    from public.analysis_assumptions
    where analysis_id = old.analysis_id and user_id = old.user_id
  ) then
    raise exception 'Analysis assumptions are required' using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger assumptions_prevent_orphaned_analysis
after delete on public.analysis_assumptions
deferrable initially deferred
for each row execute function public.prevent_orphaned_analysis();

revoke all on function public.assert_analysis_has_assumptions(), public.prevent_orphaned_analysis()
  from public, anon;
grant execute on function public.assert_analysis_has_assumptions(), public.prevent_orphaned_analysis()
  to authenticated;
