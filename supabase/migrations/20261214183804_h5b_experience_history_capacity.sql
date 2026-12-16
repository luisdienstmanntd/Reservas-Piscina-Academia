-- H5.B — candidato local; não aplicar em ambiente hospedado sem reconciliação e autorização.
-- D09: capacidade do cinema é a soma de pax; legados nulos permanecem desconhecidos.
alter table public.experience_sessions
  add column capacity integer not null default 5 check (capacity between 1 and 5),
  add column cancelled_at timestamptz;
alter table public.experience_bookings
  add column id uuid not null default gen_random_uuid(),
  add column cancelled_at timestamptz;
-- Preserva pax nulo legado, mas o trigger exige valor para novas escritas de cinema.
alter table public.experience_bookings drop constraint experience_bookings_check2;
alter table public.experience_bookings add constraint experience_bookings_check2 check (
  (experience = 'cinema' and adults is null and children is null and notes is null)
  or (experience = 'wine' and pax is not null and adults is null and children is null)
  or (experience = 'pizza' and pax is null and adults is not null and children is not null and adults + children > 0)
);
alter table public.experience_bookings drop constraint experience_bookings_pkey;
alter table public.experience_bookings add primary key (id);
create unique index experience_bookings_active_line on public.experience_bookings(experience,day,line) where cancelled_at is null;

-- Um dia de pizza pode ter inscrições sem sessão. O marcador não cria sessão fictícia.
create table public.experience_cancelled_days (
  experience text not null check (experience in ('cinema','wine','pizza')),
  day date not null,
  cancelled_at timestamptz not null default now(),
  primary key (experience,day)
);
create table public.h5b_experience_events (
  id uuid primary key default gen_random_uuid(),
  experience text not null, day date not null, target_day date,
  event text not null check (event in ('cancelled','reopened','transferred','updated')),
  occurred_at timestamptz not null default now(),
  previous_state jsonb, next_state jsonb
);
alter table public.h5b_experience_events enable row level security;
revoke all on public.h5b_experience_events from public, anon, authenticated, service_role;
grant select on public.h5b_experience_events to service_role;
alter table public.experience_cancelled_days enable row level security;
revoke all on public.experience_cancelled_days from public, anon, authenticated, service_role;
grant select on public.experience_cancelled_days to service_role;
-- A imagem Supabase concede privilégios padrão amplos ao service_role: reduzi-los explicitamente.
revoke all on public.experience_sessions, public.experience_bookings from service_role;
grant select on public.experience_sessions, public.experience_bookings to service_role;
grant update (title, start_time, capacity) on public.experience_sessions to service_role;
-- A aplicação pode editar dados operacionais, mas não mover, cancelar ou forjar histórico diretamente.
revoke insert on public.experience_sessions from service_role;
grant insert (experience,day,title,start_time,capacity) on public.experience_sessions to service_role;
revoke insert, update on public.experience_bookings from service_role;
grant insert (experience,day,line,revision,customer,apartment,name,pax,adults,children,notes,price_cents,numbers,phone,complimentary) on public.experience_bookings to service_role;
grant update (revision,customer,apartment,name,pax,adults,children,notes,price_cents,numbers,phone,complimentary) on public.experience_bookings to service_role;


-- Atualizar a linha de controle também força conflito de serialização para snapshots antigos.
create table public.h5b_day_guards (experience text not null, day date not null, version bigint not null default 0, primary key(experience,day));
alter table public.h5b_day_guards enable row level security;
revoke all on public.h5b_day_guards from public, anon, authenticated, service_role;
insert into public.h5b_day_guards(experience,day)
  select experience,day from public.experience_sessions union select experience,day from public.experience_bookings;
create function public.h5b_lock_day(kind text, target_day date)
returns void language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(kind), target_day - date '2000-01-01');
  insert into public.h5b_day_guards(experience,day) values(kind,target_day)
    on conflict(experience,day) do update set version=public.h5b_day_guards.version+1;
$$;
revoke all on function public.h5b_lock_day(text,date) from public, anon, authenticated, service_role;
-- Somente as funções e triggers proprietários devem chamar o controle interno.

create function public.h5b_guard_booking()
returns trigger language plpgsql security definer set search_path = '' as $$
declare session_capacity integer; active_count bigint; unknown_count bigint; session_cancelled timestamptz;
begin
  if tg_op = 'UPDATE' and old.cancelled_at is not null then
    raise exception 'Inscrição cancelada é histórica e não pode ser alterada' using errcode='23514';
  end if;
  perform public.h5b_lock_day(new.experience,new.day);
  if new.cancelled_at is not null then return new; end if;
  if exists(select 1 from public.experience_cancelled_days d where d.experience=new.experience and d.day=new.day) then
    raise exception 'Dia cancelado; reabertura depende de decisão' using errcode='23514';
  end if;
  -- O trigger legado consulta antes desta trava; revalidar após esperar a transferência.
  if new.experience='wine' and not exists(select 1 from public.experience_sessions s where s.experience='wine' and s.day=new.day and s.cancelled_at is null) then
    raise exception 'Sessão de vinho indisponível' using errcode='23514';
  end if;
  if new.experience='pizza' and exists(select 1 from public.moved_pizza_days d where d.day=new.day) then
    raise exception 'Data da pizza transferida' using errcode='23514';
  end if;
  if new.experience='cinema' then
    if new.pax is null or new.pax < 1 then raise exception 'Informe a quantidade de pessoas' using errcode='23514'; end if;
    select capacity,cancelled_at into session_capacity,session_cancelled from public.experience_sessions
      where experience='cinema' and day=new.day;
    if not found or session_cancelled is not null then
      raise exception 'Sessão de cinema indisponível' using errcode='23514';
    end if;
    select coalesce(sum(b.pax),0), count(*) filter (where b.pax is null) into active_count,unknown_count from public.experience_bookings b
      where b.experience='cinema' and b.day=new.day and b.cancelled_at is null
      and b.id is distinct from new.id;
    if unknown_count > 0 then raise exception 'Ocupação legada desconhecida requer regularização' using errcode='23514'; end if;
    if active_count + new.pax > session_capacity then
      raise exception 'Capacidade de cinema atingida' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.h5b_guard_booking() from public, anon, authenticated, service_role;
create trigger h5b_guard_booking before insert or update on public.experience_bookings
for each row execute function public.h5b_guard_booking();

create function public.h5b_guard_session()
returns trigger language plpgsql security definer set search_path = '' as $$
declare active_count bigint; unknown_count bigint;
begin
  perform public.h5b_lock_day(new.experience,new.day);
  if tg_op='UPDATE' and old.cancelled_at is not null and not (new.cancelled_at is null and old.experience in ('wine','pizza') and (new.experience,new.day,new.title,new.start_time,new.capacity) is not distinct from (old.experience,old.day,old.title,old.start_time,old.capacity)) then
    raise exception 'Sessão cancelada é histórica e não pode ser alterada' using errcode='23514';
  end if;
  if new.cancelled_at is null and exists(select 1 from public.experience_cancelled_days d where d.experience=new.experience and d.day=new.day) then
    raise exception 'Dia cancelado; reabertura depende de decisão' using errcode='23514';
  end if;
  if new.experience='cinema' and new.cancelled_at is null then
    select coalesce(sum(b.pax),0), count(*) filter (where b.pax is null) into active_count,unknown_count from public.experience_bookings b
      where b.experience='cinema' and b.day=new.day and b.cancelled_at is null;
    if unknown_count > 0 then raise exception 'Ocupação legada desconhecida requer regularização' using errcode='23514'; end if;
    if active_count > new.capacity then
      raise exception 'Capacidade inferior à ocupação ativa' using errcode='23514';
    end if;
  end if;
  if tg_op='UPDATE' and old.cancelled_at is null and new.cancelled_at is not null then
    update public.experience_bookings set cancelled_at=new.cancelled_at
      where experience=new.experience and day=new.day and cancelled_at is null;
  end if;
  return new;
end;
$$;
revoke all on function public.h5b_guard_session() from public, anon, authenticated, service_role;
create trigger h5b_guard_session before insert or update on public.experience_sessions
for each row execute function public.h5b_guard_session();

-- Alterações de horário preservam os dois estados na mesma transação.
create function public.h5b_log_session_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (old.title,old.start_time) is distinct from (new.title,new.start_time) then
    insert into public.h5b_experience_events(experience,day,event,previous_state,next_state)
      values(new.experience,new.day,'updated',to_jsonb(old),to_jsonb(new));
  end if;
  return new;
end;
$$;
revoke all on function public.h5b_log_session_update() from public, anon, authenticated, service_role;
create trigger h5b_log_session_update after update of title,start_time on public.experience_sessions
for each row execute function public.h5b_log_session_update();

create or replace function public.delete_experience(kind text, session_day date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare present boolean; moment timestamptz := now();
begin
  if kind is null or kind not in ('cinema','wine','pizza') or session_day is null then return false; end if;
  perform public.h5b_lock_day(kind,session_day);
  select exists(select 1 from public.experience_sessions where experience=kind and day=session_day)
      or exists(select 1 from public.experience_bookings where experience=kind and day=session_day)
      or exists(select 1 from public.experience_cancelled_days where experience=kind and day=session_day)
    into present;
  if not present then return false; end if;
  if exists(select 1 from public.experience_cancelled_days where experience=kind and day=session_day) then return true; end if;
  insert into public.h5b_experience_events(experience,day,event,previous_state,next_state)
    values(kind,session_day,'cancelled',jsonb_build_object('status','active','session',(select to_jsonb(s) from public.experience_sessions s where s.experience=kind and s.day=session_day)),jsonb_build_object('status','cancelled'));
  insert into public.experience_cancelled_days(experience,day,cancelled_at) values(kind,session_day,moment);
  update public.experience_bookings set cancelled_at=moment where experience=kind and day=session_day and cancelled_at is null;
  update public.experience_sessions set cancelled_at=moment where experience=kind and day=session_day and cancelled_at is null;
  return true;
end;
$$;
revoke all on function public.delete_experience(text,date) from public, anon, authenticated;
grant execute on function public.delete_experience(text,date) to service_role;

-- Capacity may be edited through the authorized server path; lower values are checked by the trigger.
grant update (capacity) on public.experience_sessions to service_role;

create function public.h5b_cancel_booking(kind text, booking_day date, booking_line integer, expected_revision uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  if kind is null or kind not in ('cinema','wine','pizza') or booking_day is null or booking_line is null or expected_revision is null then return false; end if;
  perform public.h5b_lock_day(kind,booking_day);
  update public.experience_bookings set cancelled_at=now()
    where experience=kind and day=booking_day and line=booking_line and revision=expected_revision and cancelled_at is null;
  get diagnostics changed = row_count;
  return changed=1;
end;
$$;
revoke all on function public.h5b_cancel_booking(text,date,integer,uuid) from public, anon, authenticated;
grant execute on function public.h5b_cancel_booking(text,date,integer,uuid) to service_role;

-- Preserve cancelled rows at their original date; move only active data.
create or replace function public.move_experience(kind text, source_day date, target_day date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare moved integer; before_snapshot jsonb; after_snapshot jsonb;
begin
  if kind is null or kind not in ('cinema','wine','pizza') or source_day is null or target_day is null or source_day=target_day then return false; end if;
  perform public.h5b_lock_day(kind,least(source_day,target_day));
  perform public.h5b_lock_day(kind,greatest(source_day,target_day));
  if exists(select 1 from public.experience_sessions where experience=kind and day=target_day)
    or exists(select 1 from public.experience_bookings where experience=kind and day=target_day and cancelled_at is null)
    or exists(select 1 from public.experience_cancelled_days where experience=kind and day=target_day)
    or (kind='pizza' and exists(select 1 from public.pizza_daily_capacity where day=target_day))
    or (kind='wine' and exists(select 1 from public.wine_daily_capacity where day=target_day)) then return false; end if;
  if exists(select 1 from public.experience_cancelled_days where experience=kind and day=source_day) then return false; end if;
  if kind='pizza' and exists(select 1 from public.moved_pizza_days where day=source_day) then return false; end if;
  select jsonb_build_object('day',source_day,'session',(select to_jsonb(s) from public.experience_sessions s where s.experience=kind and s.day=source_day),
    'bookings',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'line',b.line,'pax',b.pax)) from public.experience_bookings b where b.experience=kind and b.day=source_day and b.cancelled_at is null),'[]'::jsonb)) into before_snapshot;
  update public.experience_sessions set day=target_day where experience=kind and day=source_day and cancelled_at is null;
  get diagnostics moved = row_count;
  if kind <> 'pizza' and moved=0 then return false; end if;
  if kind='pizza' then
    delete from public.moved_pizza_days where day=target_day;
    insert into public.moved_pizza_days values(source_day);
  end if;
  update public.experience_bookings set day=target_day,revision=gen_random_uuid()
    where experience=kind and day=source_day and cancelled_at is null;
  if kind='pizza' then update public.pizza_daily_capacity set day=target_day where day=source_day;
  elsif kind='wine' then update public.wine_daily_capacity set day=target_day where day=source_day; end if;
  select jsonb_build_object('day',target_day,'session',(select to_jsonb(s) from public.experience_sessions s where s.experience=kind and s.day=target_day),
    'bookings',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'line',b.line,'pax',b.pax)) from public.experience_bookings b where b.experience=kind and b.day=target_day and b.cancelled_at is null),'[]'::jsonb)) into after_snapshot;
  insert into public.h5b_experience_events(experience,day,target_day,event,previous_state,next_state) values(kind,source_day,target_day,'transferred',before_snapshot,after_snapshot);
  return true;
end;
$$;
revoke all on function public.move_experience(text,date,date) from public, anon, authenticated;
grant execute on function public.move_experience(text,date,date) to service_role;

-- A reabertura é restrita à RPC de serviço; inscrições canceladas permanecem históricas.
create function public.h5b_reopen_experience(kind text, session_day date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare previous_session jsonb;
begin
  if kind is null or kind not in ('wine','pizza') or session_day is null then return false; end if;
  perform public.h5b_lock_day(kind,session_day);
  if not exists(select 1 from public.experience_cancelled_days where experience=kind and day=session_day) then return false; end if;
  select to_jsonb(s) into previous_session from public.experience_sessions s where s.experience=kind and s.day=session_day;
  insert into public.h5b_experience_events(experience,day,event,previous_state,next_state)
    values(kind,session_day,'reopened',jsonb_build_object('status','cancelled','session',previous_session),jsonb_build_object('status','active'));
  delete from public.experience_cancelled_days where experience=kind and day=session_day;
  update public.experience_sessions set cancelled_at=null where experience=kind and day=session_day and cancelled_at is not null;
  return true;
end;
$$;
revoke all on function public.h5b_reopen_experience(text,date) from public, anon, authenticated;
grant execute on function public.h5b_reopen_experience(text,date) to service_role;
