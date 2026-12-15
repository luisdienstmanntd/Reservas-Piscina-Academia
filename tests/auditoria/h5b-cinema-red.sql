\set ON_ERROR_STOP on
BEGIN;
INSERT INTO public.experience_sessions(experience,day,title,start_time,capacity) VALUES ('cinema','2099-03-01','FILME SINTETICO','20:00',1);
INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name) VALUES ('cinema','2099-03-01',1,'guest','101','SINTETICO');
DO $$ BEGIN
  BEGIN
    INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name) VALUES ('cinema','2099-03-01',2,'guest','102','SINTETICO');
    RAISE EXCEPTION 'inscrição acima da capacidade foi aceita';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SELECT public.delete_experience('cinema','2099-03-01');
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.experience_bookings WHERE experience='cinema' AND day='2099-03-01' AND cancelled_at IS NOT NULL) THEN RAISE EXCEPTION 'histórico não preservado'; END IF;
END $$;
ROLLBACK;
