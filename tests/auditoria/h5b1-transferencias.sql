begin;
insert into public.experience_sessions(experience,day,title,start_time,capacity) values ('cinema','2098-05-01','Movie','19:00',3);
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-05-01',1,'guest','101','Group',2);
do $$ begin
 if not public.move_experience('cinema','2098-05-01','2098-05-02') or not public.move_experience('cinema','2098-05-02','2098-05-03') then raise exception 'move failed'; end if;
 if (select count(*) from public.h5b_experience_events where experience='cinema' and event='transferred' and day in ('2098-05-01','2098-05-02'))<>2 then raise exception 'history lost'; end if;
 if (select sum(pax) from public.experience_bookings where experience='cinema' and day='2098-05-03' and cancelled_at is null)<>2 then raise exception 'occupancy lost'; end if;
 if (select next_state->>'day' from public.h5b_experience_events where experience='cinema' and day='2098-05-01' and event='transferred') <> '2098-05-02' then raise exception 'destination lost'; end if;
end $$;
rollback;
