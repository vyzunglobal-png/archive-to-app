export function applyReadThrough<T extends { created_at: string; is_read: boolean }>(rows: T[], through?: string, visible = false): T[] {
  return rows.map(row => visible || (through && Date.parse(row.created_at) <= Date.parse(through)) ? { ...row, is_read: true } : row);
}