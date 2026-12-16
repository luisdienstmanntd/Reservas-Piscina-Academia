\set ON_ERROR_STOP on
BEGIN;
-- H5A: dados sintéticos somente; executa no PostgreSQL descartável e sem rede.
DO $$
DECLARE deleted boolean; remaining integer;
BEGIN
  INSERT INTO public.experience_bookings(experience,day,line,customer,name,adults,children)
    VALUES ('pizza','2099-12-01',1,'external','CLIENTE SINTETICO',1,0);
  deleted := public.delete_experience('pizza','2099-12-01');
  SELECT count(*) INTO remaining FROM public.experience_bookings WHERE experience='pizza' AND day='2099-12-01';
  IF deleted IS DISTINCT FROM false OR remaining <> 1 THEN
    RAISE EXCEPTION 'Regressão H5A-P01: comportamento observado mudou';
  END IF;
  RAISE NOTICE 'H5A-P01: exclusão devolveu false e inscrição sem sessão permaneceu';
END $$;
DO $$
DECLARE total integer;
BEGIN
  INSERT INTO public.experience_sessions(experience,day,title,start_time) VALUES ('wine','2099-12-02','VINICOLA SINTETICA','20:00');
  INSERT INTO public.wine_daily_capacity(day,capacity) VALUES ('2099-12-02',1);
  INSERT INTO public.experience_bookings(experience,day,line,customer,name,pax) VALUES ('wine','2099-12-02',1,'external','CLIENTE SINTETICO',3);
  SELECT sum(pax) INTO total FROM public.experience_bookings WHERE experience='wine' AND day='2099-12-02';
  IF total <> 3 THEN RAISE EXCEPTION 'H5A-V01: comportamento observado mudou'; END IF;
  RAISE NOTICE 'H5A-V01: 3 participantes aceitos com capacidade 1';
END $$;
DO $$
DECLARE remaining integer; deleted boolean;
BEGIN
  INSERT INTO public.experience_sessions(experience,day,title,start_time) VALUES ('cinema','2099-12-03','FILME SINTETICO','20:00');
  INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name) VALUES ('cinema','2099-12-03',1,'guest','101','CLIENTE SINTETICO');
  deleted := public.delete_experience('cinema','2099-12-03');
  SELECT count(*) INTO remaining FROM public.experience_bookings WHERE experience='cinema' AND day='2099-12-03';
  IF deleted IS DISTINCT FROM true OR remaining <> 0 THEN RAISE EXCEPTION 'H5A-H01: comportamento observado mudou'; END IF;
  RAISE NOTICE 'H5A-H01: exclusão apagou fisicamente sessão e inscrição';
END $$;
DO $$
BEGIN
  IF has_table_privilege('anon','public.experience_bookings','SELECT') OR has_table_privilege('authenticated','public.experience_bookings','SELECT') OR has_function_privilege('anon','public.delete_experience(text,date)','EXECUTE') THEN
    RAISE EXCEPTION 'H5A-S01: privilégio inesperado';
  END IF;
  RAISE NOTICE 'H5A-S01: privilégios diretos testados negados aos papéis especificados';
END $$;
ROLLBACK;
