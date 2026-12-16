-- Roles sintéticos; service_role foi configurado com BYPASSRLS somente neste cluster descartável.
begin;
set local role service_role;
insert into public.experience_sessions(experience,day,title,start_time,capacity) values ('cinema','2098-06-01','Fixture','19:00',3);
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-06-01',1,'guest','101','Fixture',2);
do $$ begin
 if has_function_privilege('service_role','public.h5b_lock_day(text,date)','EXECUTE') then raise exception 'internal lock exposed'; end if;
 begin update public.experience_bookings set day='2098-06-02' where experience='cinema' and day='2098-06-01'; raise exception 'direct move allowed'; exception when insufficient_privilege then null; end;
 begin update public.experience_bookings set cancelled_at=now() where experience='cinema' and day='2098-06-01'; raise exception 'direct cancel allowed'; exception when insufficient_privilege then null; end;
 begin delete from public.experience_bookings where experience='cinema' and day='2098-06-01'; raise exception 'physical delete allowed'; exception when insufficient_privilege then null; end;
 begin update public.h5b_experience_events set event='reopened'; raise exception 'event edit allowed'; exception when insufficient_privilege then null; end;
 begin truncate public.experience_bookings; raise exception 'truncate bookings allowed'; exception when insufficient_privilege then null; end;
 begin truncate public.experience_sessions; raise exception 'truncate sessions allowed'; exception when insufficient_privilege then null; end;
 begin truncate public.experience_cancelled_days; raise exception 'truncate marker allowed'; exception when insufficient_privilege then null; end;
 begin insert into public.experience_cancelled_days(experience,day) values('pizza','2098-06-02'); raise exception 'marker insert allowed'; exception when insufficient_privilege then null; end;
 begin delete from public.experience_cancelled_days; raise exception 'marker delete allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;
