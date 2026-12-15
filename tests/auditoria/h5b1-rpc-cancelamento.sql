\set ON_ERROR_STOP on
begin;
insert into public.experience_sessions(experience,day,title,start_time,capacity) values ('cinema','2096-01-01','Synthetic','19:00',3),('wine','2096-01-02','Synthetic','19:00',3);
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax,revision) values ('cinema','2096-01-01',1,'guest','101','Synthetic',2,'11111111-1111-4111-8111-111111111111'),('wine','2096-01-02',1,'guest','101','Synthetic',2,'22222222-2222-4222-8222-222222222222');
insert into public.experience_bookings(experience,day,line,customer,apartment,name,adults,children,revision) values ('pizza','2096-01-03',1,'guest','101','Synthetic',2,0,'33333333-3333-4333-8333-333333333333');
set local role service_role;
do $$ declare k text; d date; rev uuid; begin
 foreach k in array array['cinema','wine','pizza'] loop
 d:=case k when 'cinema' then date '2096-01-01' when 'wine' then date '2096-01-02' else date '2096-01-03' end;
 rev:=case k when 'cinema' then '11111111-1111-4111-8111-111111111111'::uuid when 'wine' then '22222222-2222-4222-8222-222222222222'::uuid else '33333333-3333-4333-8333-333333333333'::uuid end;
 if public.h5b_cancel_booking(k,d,1,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then raise exception 'stale accepted'; end if;
 if not public.h5b_cancel_booking(k,d,1,rev) then raise exception 'valid failed'; end if;
 if public.h5b_cancel_booking(k,d,1,rev) then raise exception 'repeat accepted'; end if;
 if not exists(select 1 from public.experience_bookings where experience=k and day=d and cancelled_at is not null) then raise exception 'history missing'; end if;
 end loop;
end $$;
reset role;
do $$ declare k text; begin
 foreach k in array array['anon','authenticated'] loop
 if has_function_privilege(k,'public.h5b_cancel_booking(text,date,integer,uuid)','EXECUTE') or has_function_privilege(k,'public.h5b_reopen_experience(text,date)','EXECUTE') or has_table_privilege(k,'public.experience_bookings','SELECT') or has_table_privilege(k,'public.h5b_experience_events','SELECT') then raise exception 'unexpected grant %',k; end if;
 end loop;
end $$;
rollback;
