\set ON_ERROR_STOP on
BEGIN;
DO $$ DECLARE result boolean; n integer; BEGIN
  IF public.delete_experience('pizza','2099-04-01') THEN RAISE EXCEPTION 'dia vazio não deve fingir cancelamento'; END IF;
  INSERT INTO public.experience_bookings(experience,day,line,customer,name,adults,children) VALUES
    ('pizza','2099-04-02',1,'external','SINTETICO A',1,0),('pizza','2099-04-02',2,'external','SINTETICO B',1,1);
  result:=public.delete_experience('pizza','2099-04-02');
  SELECT count(*) INTO n FROM public.experience_bookings WHERE experience='pizza' AND day='2099-04-02' AND cancelled_at IS NOT NULL;
  IF NOT result OR n<>2 THEN RAISE EXCEPTION 'cancelamento pizza sem sessão falhou'; END IF;
  IF NOT public.delete_experience('pizza','2099-04-02') THEN RAISE EXCEPTION 'repetição deve refletir estado cancelado'; END IF;
  BEGIN
    INSERT INTO public.experience_bookings(experience,day,line,customer,name,adults,children) VALUES ('pizza','2099-04-02',3,'external','SINTETICO C',1,0);
    RAISE EXCEPTION 'dia cancelado aceitou reabertura';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF has_table_privilege('service_role','public.experience_bookings','DELETE') OR has_table_privilege('service_role','public.experience_sessions','DELETE') THEN RAISE EXCEPTION 'service_role ainda possui DELETE'; END IF;
  IF has_function_privilege('anon','public.h5b_cancel_booking(text,date,integer,uuid)','EXECUTE') OR has_function_privilege('authenticated','public.h5b_cancel_booking(text,date,integer,uuid)','EXECUTE') THEN RAISE EXCEPTION 'RPC exposta'; END IF;
END $$;
INSERT INTO public.experience_sessions(experience,day,title,start_time,capacity) VALUES ('cinema','2099-04-03','SINTETICO','20:00',2);
INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name,pax) VALUES ('cinema','2099-04-03',1,'guest','101','SINTETICO',1);
SAVEPOINT before_cancel;
SELECT public.delete_experience('cinema','2099-04-03');
ROLLBACK TO SAVEPOINT before_cancel;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.experience_sessions WHERE experience='cinema' AND day='2099-04-03' AND cancelled_at IS NULL) OR NOT EXISTS(SELECT 1 FROM public.experience_bookings WHERE experience='cinema' AND day='2099-04-03' AND cancelled_at IS NULL) THEN RAISE EXCEPTION 'rollback não restaurou estado ativo'; END IF;
END $$;
ROLLBACK;
