-- D09: a inscrição sintética de duas pessoas deve ser aceita em sessão com capacidade 3.
begin;
insert into public.experience_sessions(experience,day,title,start_time,capacity) values ('cinema','2098-01-01','Fixture','19:00',3);
insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values ('cinema','2098-01-01',1,'guest','101','Grupo sintético',2);
rollback;
