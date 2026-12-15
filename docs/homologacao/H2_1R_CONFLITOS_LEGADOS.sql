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

-- H5. Executar antes das duas migrations candidatas, somente com autorização.
-- Saída agregada para triagem, sem nomes, contatos ou observações.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

SELECT count(*) AS active_slot_duplicate_groups
FROM (
  SELECT facility, reservation_date, slot_start
  FROM public.reservations WHERE status = 'active'
  GROUP BY facility, reservation_date, slot_start HAVING count(*) > 1
) AS duplicates;

SELECT count(*) AS active_apartment_duplicate_groups
FROM (
  SELECT facility, reservation_date, apartment_number
  FROM public.reservations WHERE status = 'active'
  GROUP BY facility, reservation_date, apartment_number HAVING count(*) > 1
) AS duplicates;

SELECT count(*) AS cinema_bookings_unknown_pax
FROM public.experience_bookings
WHERE experience = 'cinema' AND pax IS NULL;

COMMIT;
