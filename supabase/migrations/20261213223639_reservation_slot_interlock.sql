BEGIN;

-- Serialize installation with writes and refuse ambiguous legacy data.
LOCK TABLE public.reservations, public.slot_blocks IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  conflict_count bigint;
BEGIN
  SELECT count(*) INTO conflict_count
  FROM public.reservations AS r
  JOIN public.slot_blocks AS b
    ON (b.facility, b.block_date, b.slot_start) = (r.facility, r.reservation_date, r.slot_start)
  WHERE r.status = 'active' AND b.released_at IS NULL;

  IF conflict_count > 0 THEN
    RAISE EXCEPTION 'Há reservas ativas em horários bloqueados.'
      USING ERRCODE = '23514',
            DETAIL = pg_catalog.format('Conflitos encontrados: %s.', conflict_count),
            HINT = 'Concilie as reservas e os bloqueios antes de reaplicar esta migration.';
  END IF;
END;
$$;

CREATE SCHEMA reservation_integrity;
REVOKE ALL ON SCHEMA reservation_integrity FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE reservation_integrity.slot_locks (
  facility text NOT NULL,
  day date NOT NULL,
  slot_start time NOT NULL,
  PRIMARY KEY (facility, day, slot_start)
);
ALTER TABLE reservation_integrity.slot_locks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON reservation_integrity.slot_locks FROM PUBLIC, anon, authenticated, service_role;

-- Seed the mutex for all occupancy inherited from the old schema. A transaction
-- with a pre-migration snapshot must conflict with this newer row version
-- before checking the opposite table. Both source tables are write-locked.
INSERT INTO reservation_integrity.slot_locks (facility, day, slot_start)
SELECT facility, reservation_date, slot_start
FROM public.reservations
WHERE status = 'active'
UNION
SELECT facility, block_date, slot_start
FROM public.slot_blocks
WHERE released_at IS NULL
ORDER BY 1, 2, 3;

CREATE FUNCTION reservation_integrity.check_slot_write()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  old_facility text;
  old_day date;
  old_start time;
  new_facility text;
  new_day date;
  new_start time;
  is_reservation boolean := TG_RELID = 'public.reservations'::pg_catalog.regclass;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF is_reservation THEN
      IF OLD.status = 'active' THEN
        old_facility := OLD.facility;
        old_day := OLD.reservation_date;
        old_start := OLD.slot_start;
      END IF;
    ELSIF OLD.released_at IS NULL THEN
      old_facility := OLD.facility;
      old_day := OLD.block_date;
      old_start := OLD.slot_start;
    END IF;
  END IF;

  IF TG_OP <> 'DELETE' THEN
    IF is_reservation THEN
      IF NEW.status = 'active' THEN
        new_facility := NEW.facility;
        new_day := NEW.reservation_date;
        new_start := NEW.slot_start;
      END IF;
    ELSIF NEW.released_at IS NULL THEN
      new_facility := NEW.facility;
      new_day := NEW.block_date;
      new_start := NEW.slot_start;
    END IF;
  END IF;

  IF (old_facility, old_day, old_start) IS DISTINCT FROM (new_facility, new_day, new_start) THEN
    -- A write (even on an existing lock row) prevents stale snapshots at REPEATABLE READ.
    -- Move operations acquire the two keys in the same order.
    INSERT INTO reservation_integrity.slot_locks AS held (facility, day, slot_start)
    SELECT key.facility, key.day, key.slot_start
    FROM (VALUES (old_facility, old_day, old_start), (new_facility, new_day, new_start))
      AS key(facility, day, slot_start)
    WHERE key.facility IS NOT NULL AND key.day IS NOT NULL AND key.slot_start IS NOT NULL
    ORDER BY key.facility, key.day, key.slot_start
    ON CONFLICT (facility, day, slot_start) DO UPDATE SET slot_start = EXCLUDED.slot_start;

    IF is_reservation AND EXISTS (
      SELECT 1 FROM public.slot_blocks AS b
      WHERE (b.facility, b.block_date, b.slot_start) = (new_facility, new_day, new_start)
        AND b.released_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Horário bloqueado pela recepção.'
        USING ERRCODE = 'P0001', DETAIL = 'reservations_slot_blocked';
    ELSIF NOT is_reservation AND EXISTS (
      SELECT 1 FROM public.reservations AS r
      WHERE (r.facility, r.reservation_date, r.slot_start) = (new_facility, new_day, new_start)
        AND r.status = 'active'
    ) THEN
      RAISE EXCEPTION 'Este horário tem reserva. Cancele a reserva antes de bloquear.'
        USING ERRCODE = 'P0001', DETAIL = 'slot_blocks_slot_occupied';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION reservation_integrity.check_slot_write() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER reservations_block_check ON public.reservations;

CREATE TRIGGER reservations_slot_interlock
  BEFORE INSERT OR UPDATE OF facility, reservation_date, slot_start, status OR DELETE
  ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION reservation_integrity.check_slot_write();

CREATE TRIGGER slot_blocks_slot_interlock
  BEFORE INSERT OR UPDATE OF facility, block_date, slot_start, released_at OR DELETE
  ON public.slot_blocks
  FOR EACH ROW EXECUTE FUNCTION reservation_integrity.check_slot_write();

COMMIT;

