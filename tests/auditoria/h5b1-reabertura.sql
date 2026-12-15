begin;
insert into public.experience_sessions(experience,day,title,start_time) values ('wine','2098-04-01','Wine','19:00');
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('wine','2098-04-01',1,'guest','101','Wine guest',2);
insert into public.experience_bookings(experience,day,line,customer,apartment,name,adults,children) values ('pizza','2098-04-02',1,'guest','101','Pizza guest',2,0);
do $$ declare k text; d date; begin
 foreach k in array array['wine','pizza'] loop
  d:=case k when 'wine' then date '2098-04-01' else date '2098-04-02' end;
  if not public.delete_experience(k,d) then raise exception 'cancel failed'; end if;
  if not public.h5b_reopen_experience(k,d) then raise exception 'reopen failed'; end if;
  if exists(select 1 from public.experience_bookings where experience=k and day=d and cancelled_at is null) then raise exception 'booking reactivated'; end if;
  if public.h5b_reopen_experience(k,d) then raise exception 'repeat reopen succeeded'; end if;
  if not public.delete_experience(k,d) or not public.h5b_reopen_experience(k,d) then raise exception 'second cycle failed'; end if;
  if (select count(*) from public.h5b_experience_events where experience=k and day=d) <> 4 then raise exception 'cycle history lost'; end if;
 end loop;
 if exists(select 1 from public.experience_sessions where experience='pizza' and day='2098-04-02') then raise exception 'fake session'; end if;
 if public.h5b_reopen_experience('cinema',date '2098-04-03') then raise exception 'cinema reopened'; end if;
end $$;
rollback;
