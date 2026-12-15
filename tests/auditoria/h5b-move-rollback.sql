-- Regression: reject a previously moved pizza day without moving its session.
begin;
insert into public.experience_sessions(experience,day,title,start_time)
  values ('pizza','2097-01-10','Teste sintetico','19:00');
insert into public.moved_pizza_days(day) values ('2097-01-10');
do $$ begin
  if public.move_experience('pizza','2097-01-10','2097-01-11') then raise exception 'move unexpectedly succeeded'; end if;
  if not exists(select 1 from public.experience_sessions where experience='pizza' and day='2097-01-10')
    or exists(select 1 from public.experience_sessions where experience='pizza' and day='2097-01-11') then
    raise exception 'failed move changed persisted date';
  end if;
end $$;
rollback;
