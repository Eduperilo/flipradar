-- FlipRadar: tenant-owned analyses with atomic input/assumption persistence.
-- Authentication identities live in auth.users; public.users is the app profile.

create function public.valid_analysis_input(value jsonb)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
  field text;
  amount numeric;
begin
  if jsonb_typeof(value) is distinct from 'object' then return false; end if;
  foreach field in array array['name', 'city', 'neighborhood', 'propertyType'] loop
    if jsonb_typeof(value -> field) is distinct from 'string' then return false; end if;
  end loop;
  if length(btrim(value ->> 'name')) not between 2 and 120
    or length(btrim(value ->> 'city')) not between 2 and 100
    or length(btrim(value ->> 'neighborhood')) not between 2 and 100
    or (value ->> 'propertyType') not in ('Apartamento', 'Casa', 'Studio', 'Cobertura', 'Outro')
  then return false; end if;

  foreach field in array array[
    'area', 'askingPrice', 'purchasePrice', 'itbi', 'registry', 'advisory',
    'acquisitionOther', 'renovation', 'contingencyPercent', 'furniture',
    'renovationOther', 'months', 'condoMonthly', 'iptuMonthly',
    'utilitiesMonthly', 'holdingOtherMonthly', 'resalePrice',
    'brokeragePercent', 'saleOther', 'saleTaxes'
  ] loop
    if jsonb_typeof(value -> field) is distinct from 'number' then return false; end if;
    amount := (value ->> field)::numeric;
    if amount < 0 or amount > 1000000000000 then return false; end if;
    if field not in ('area', 'months', 'contingencyPercent', 'brokeragePercent')
      and mod(amount * 100, 1) <> 0 then return false; end if;
  end loop;

  if (value ->> 'purchasePrice')::numeric <= 0
    or (value ->> 'resalePrice')::numeric <= 0
    or (value ->> 'area')::numeric <= 0
    or (value ->> 'area')::numeric > 10000000
    or (value ->> 'contingencyPercent')::numeric > 100
    or (value ->> 'brokeragePercent')::numeric >= 100
    or (value ->> 'months')::numeric not between 1 and 600
    or mod((value ->> 'months')::numeric, 1) <> 0
  then return false; end if;
  return true;
end;
$$;

create function public.valid_analysis_assumptions(value jsonb)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
  scenario text;
  field text;
  amount numeric;
begin
  if jsonb_typeof(value) is distinct from 'object' then return false; end if;
  foreach scenario in array array['conservative', 'optimistic'] loop
    if jsonb_typeof(value -> scenario) is distinct from 'object' then return false; end if;
    foreach field in array array['resalePercent', 'renovationPercent', 'monthsDelta'] loop
      if jsonb_typeof(value -> scenario -> field) is distinct from 'number' then return false; end if;
      amount := (value -> scenario ->> field)::numeric;
      if field = 'monthsDelta' then
        if amount not between -600 and 600 or mod(amount, 1) <> 0 then return false; end if;
      elsif amount not between -100 and 1000 then return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  input jsonb not null check (public.valid_analysis_input(input)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint analyses_id_owner_key unique (id, user_id)
);

create table public.analysis_assumptions (
  analysis_id uuid primary key,
  user_id uuid not null,
  assumptions jsonb not null check (public.valid_analysis_assumptions(assumptions)),
  constraint analysis_assumptions_analysis_owner_fkey
    foreign key (analysis_id, user_id) references public.analyses(id, user_id) on delete cascade
);

create index analyses_user_updated_idx on public.analyses(user_id, updated_at desc);
create index analysis_assumptions_user_idx on public.analysis_assumptions(user_id);

alter table public.users enable row level security;
alter table public.analyses enable row level security;
alter table public.analysis_assumptions enable row level security;

create policy users_select_own on public.users for select to authenticated
  using ((select auth.uid()) = id);
create policy analyses_select_own on public.analyses for select to authenticated
  using ((select auth.uid()) = user_id);
create policy analyses_insert_own on public.analyses for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy analyses_update_own on public.analyses for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy analyses_delete_own on public.analyses for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy assumptions_select_own on public.analysis_assumptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy assumptions_insert_own on public.analysis_assumptions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy assumptions_update_own on public.analysis_assumptions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy assumptions_delete_own on public.analysis_assumptions for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.users, public.analyses, public.analysis_assumptions from anon, authenticated;
grant select on table public.users to authenticated;
grant select, insert, delete on table public.analyses, public.analysis_assumptions to authenticated;
grant update (input) on table public.analyses to authenticated;
grant update (assumptions) on table public.analysis_assumptions to authenticated;

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
insert into public.users (id) select id from auth.users on conflict (id) do nothing;

create function public.touch_analysis_updated_at()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger analyses_updated_at before update on public.analyses
  for each row execute function public.touch_analysis_updated_at();

-- SECURITY INVOKER retains RLS. A failed assumption write rolls back the input.
create function public.save_analysis(p_id uuid, p_input jsonb, p_assumptions jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  saved_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_id is null then
    insert into public.analyses (user_id, input)
    values (current_user_id, p_input) returning id into saved_id;
  else
    update public.analyses set input = p_input
    where id = p_id and user_id = current_user_id returning id into saved_id;
    if saved_id is null then
      raise exception 'Analysis not found' using errcode = 'P0002';
    end if;
  end if;
  insert into public.analysis_assumptions (analysis_id, user_id, assumptions)
  values (saved_id, current_user_id, p_assumptions)
  on conflict (analysis_id) do update set assumptions = excluded.assumptions;
  return saved_id;
end;
$$;

revoke all on function public.save_analysis(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_analysis(uuid, jsonb, jsonb) to authenticated;
revoke all on function public.valid_analysis_input(jsonb), public.valid_analysis_assumptions(jsonb), public.touch_analysis_updated_at() from public, anon;
grant execute on function public.valid_analysis_input(jsonb), public.valid_analysis_assumptions(jsonb), public.touch_analysis_updated_at() to authenticated;
