begin;
insert into public.experience_sessions(experience,day,title,start_time,capacity) values ('cinema','2098-02-01','Fixture','19:00',3),('cinema','2098-02-02','Legado','19:00',3);
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-02-01',1,'guest','101','Grupo',2);
do $$ begin
  begin insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-02-01',2,'guest','102','Excesso',2); raise exception 'excesso aceito'; exception when check_violation then null; end;
  begin insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-02-01',2,'guest','102','Nulo',null); raise exception 'nulo aceito'; exception when check_violation then null; end;
  begin update public.experience_sessions set capacity=1 where experience='cinema' and day='2098-02-01'; raise exception 'redução aceita'; exception when check_violation then null; end;
end $$;
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-02-01',2,'guest','102','Pessoa',1);
alter table public.experience_bookings disable trigger h5b_guard_booking;
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-02-02',1,'guest','101','Legado',null);
alter table public.experience_bookings enable trigger h5b_guard_booking;
do $$ begin
  begin insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-02-02',2,'guest','102','Pessoa',1); raise exception 'legado desconhecido ignorado'; exception when check_violation then null; end;
end $$;
rollback;
