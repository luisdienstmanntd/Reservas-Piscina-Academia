type OccupancyRow = { line: number; pax: number | null; adults: number | null; children: number | null };
/** Projeção informativa: não substitui a leitura após a gravação nem garante capacidade futura. */
export function projectOccupancy(kind: 'wine' | 'pizza', rows: OccupancyRow[], editedLine: number, quantity: number, capacity: number | null) {
  const other = rows.filter(row => row.line !== editedLine).reduce((sum, row) => sum + (kind === 'wine' ? row.pax ?? 0 : (row.adults ?? 0) + (row.children ?? 0)), 0);
  const total = other + quantity;
  return {total, excess: capacity === null ? null : Math.max(0,total-capacity)};
}
