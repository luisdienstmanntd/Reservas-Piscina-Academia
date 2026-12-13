-- H2.1R: execute somente após autorização para inspecionar o banco alvo.
-- Comparar exatamente o mesmo universo da precondição da migration.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

SELECT count(*) AS conflicting_slots
FROM public.reservations AS r
JOIN public.slot_blocks AS b
  ON (b.facility, b.block_date, b.slot_start)
   = (r.facility, r.reservation_date, r.slot_start)
WHERE r.status = 'active'
  AND b.released_at IS NULL;

-- Chaves operacionais para triagem. Limite de 100 para a primeira inspeção.
SELECT r.facility, r.reservation_date, r.slot_start
FROM public.reservations AS r
JOIN public.slot_blocks AS b
  ON (b.facility, b.block_date, b.slot_start)
   = (r.facility, r.reservation_date, r.slot_start)
WHERE r.status = 'active'
  AND b.released_at IS NULL
ORDER BY r.facility, r.reservation_date, r.slot_start
LIMIT 100;

COMMIT;
