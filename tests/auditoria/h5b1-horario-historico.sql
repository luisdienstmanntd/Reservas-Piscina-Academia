begin;
insert into public.experience_sessions(experience,day,title,start_time) values('wine','2098-08-01','Original','19:00');
update public.experience_sessions set title='Novo',start_time='20:00' where experience='wine' and day='2098-08-01';
do $$ begin
 if not exists(select 1 from public.h5b_experience_events where experience='wine' and day='2098-08-01' and event='updated' and previous_state->>'title'='Original' and next_state->>'title'='Novo' and previous_state->>'start_time'='19:00:00' and next_state->>'start_time'='20:00:00') then raise exception 'update history missing'; end if;
end $$;
rollback;
